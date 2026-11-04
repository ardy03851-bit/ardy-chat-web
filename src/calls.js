import { auth, db, write } from './firebase.js';
import { collection, doc, onSnapshot, query, where, limit } from 'firebase/firestore';

let current=null, pc=null, stream=null, remoteStream=null, unsubs=[], callTimer=null, activeId=null, busy=false;
const $=selector=>document.querySelector(selector);
function status(text){$('#call-status').textContent=text;}
function cleanup(){
  unsubs.forEach(fn=>fn());unsubs=[];clearTimeout(callTimer);
  if(pc){pc.onconnectionstatechange=null;pc.close();pc=null;}
  stream?.getTracks().forEach(track=>track.stop());stream=null;remoteStream=null;
  $('#local-video').srcObject=null;$('#remote-video').srcObject=null;$('#call-panel').classList.add('hidden');
  current=null;activeId=null;
}
async function prepare(video,name,id){
  if(pc)throw new Error('Finish your current call first.');
  if(!navigator.mediaDevices?.getUserMedia)throw new Error('This browser cannot access a microphone. Open the HTTPS site in Safari or Chrome.');
  // Request media before committing signaling so denied permissions do not ring
  // another person or leave an abandoned call in Firestore.
  stream=await navigator.mediaDevices.getUserMedia({audio:true,video:video?{width:{ideal:1280},height:{ideal:720},facingMode:'user'}:false});
  activeId=id;$('#call-title').textContent=name;$('#call-panel').classList.remove('hidden');
  $('#call-avatar').textContent=name.split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
  $('#local-video').srcObject=stream;$('#local-video').classList.toggle('hidden',!video);
  for(const action of ['toggle-mic','toggle-camera'])$(`[data-action="${action}"]`).setAttribute('aria-pressed','false');
  pc=new RTCPeerConnection({iceServers:[{urls:['stun:stun.l.google.com:19302','stun:stun1.l.google.com:19302']}]});
  for(const track of stream.getTracks())pc.addTrack(track,stream);
  remoteStream=new MediaStream();$('#remote-video').srcObject=remoteStream;
  pc.ontrack=event=>{
    for(const track of event.streams[0]?.getTracks()||[event.track])remoteStream.addTrack(track);
    $('#remote-video').play().catch(()=>{});
  };
  pc.onconnectionstatechange=()=>{
    if(!pc)return;
    if(pc.connectionState==='connected'){status('You’re connected. Enjoy the conversation.');clearTimeout(callTimer);}
    if(pc.connectionState==='failed'){status('This network could not connect the call. Try another network; a TURN relay may be required.');stream?.getTracks().forEach(t=>t.stop());clearTimeout(callTimer);callTimer=setTimeout(()=>{if(activeId===id)endCall();},7000);}
    if(pc.connectionState==='disconnected')status('Connection interrupted. Trying to reconnect…');
  };
}
function watchSignaling(id){
  unsubs.push(onSnapshot(doc(db,'ardyCalls',id),async snap=>{
    if(activeId!==id||!pc)return;
    if(!snap.exists()){cleanup();return;}
    const data=snap.data();
    if(['ended','declined'].includes(data.status)){cleanup();return;}
    if(data.answer&&pc.signalingState==='have-local-offer')try{await pc.setRemoteDescription(data.answer);}catch{status('Could not establish this call. Please try again.');}
  },()=>{status('Call signaling is unavailable.');endCall();}));
  let pending=[];
  unsubs.push(onSnapshot(collection(db,'ardyCalls',id,'candidates'),snap=>{
    if(activeId!==id||!pc)return;
    for(const change of snap.docChanges()){
      const data=change.doc.data();if(change.type!=='added'||data.uid===auth.currentUser?.uid)continue;
      const {uid,...candidate}=data;
      if(pc.remoteDescription)pc.addIceCandidate(candidate).catch(()=>{});else pending.push(candidate);
    }
  },()=>{}));
  const flush=setInterval(()=>{if(pc?.remoteDescription){for(const candidate of pending)pc.addIceCandidate(candidate).catch(()=>{});pending=[];}},300);
  unsubs.push(()=>clearInterval(flush));
  pc.onicecandidate=event=>{
    if(event.candidate&&auth.currentUser&&activeId===id)
      write(`ardyCalls/${id}/candidates/${crypto.randomUUID()}`,{...event.candidate.toJSON(),uid:auth.currentUser.uid}).catch(()=>{});
  };
  callTimer=setTimeout(()=>{if(activeId===id&&pc?.connectionState!=='connected')endCall();},60000);
}
export async function startCall({roomId,toUid,name,fromName,video=false}){
  if(pc||busy)throw new Error('Finish your current call first.');
  busy=true;
  const id=crypto.randomUUID();
  try{
    await prepare(video,name,id);status('Calling… Your friend needs to have Ardy open.');
    current={id,roomId,toUid,fromUid:auth.currentUser.uid,fromName,video,createdAt:Date.now(),status:'ringing'};
    // Collect ICE only after the parent call exists, so the rules can authorize it.
    const offer=await pc.createOffer();
    await write(`ardyCalls/${id}`,{...current,offer:{type:offer.type,sdp:offer.sdp}});
    watchSignaling(id);
    await pc.setLocalDescription(offer);
  }catch(error){cleanup();throw error;}finally{busy=false;}
}
export async function acceptCall(call){
  if(pc||busy)throw new Error('Finish your current call first.');
  busy=true;
  try{
    await prepare(call.video,call.fromName,call.id);status('Connecting…');current=call;
    await pc.setRemoteDescription(call.offer);watchSignaling(call.id);
    const answer=await pc.createAnswer();await pc.setLocalDescription(answer);
    await write(`ardyCalls/${call.id}`,{answer:{type:answer.type,sdp:answer.sdp},status:'accepted'},{merge:true});
  }catch(error){cleanup();throw error;}finally{busy=false;}
}
export async function endCall(){
  const id=current?.id;cleanup();
  if(id&&auth.currentUser&&navigator.onLine)await write(`ardyCalls/${id}`,{status:'ended'},{merge:true}).catch(()=>{});
}
export function watchIncomingCalls(userId,onIncoming){
  const seen=new Set();
  return onSnapshot(query(collection(db,'ardyCalls'),where('toUid','==',userId),limit(50)),snap=>{
    for(const change of snap.docChanges()){
      const call={id:change.doc.id,...change.doc.data()};
      if(call.status==='ringing'&&!seen.has(call.id)&&Date.now()-call.createdAt<60000){
        seen.add(call.id);
        if(pc||busy){write(`ardyCalls/${call.id}`,{status:'declined'},{merge:true}).catch(()=>{});continue;}
        onIncoming(call);
      }
      if(window.ardyIncomingCall?.id===call.id&&['ended','declined','accepted'].includes(call.status)){
        if($('#modal').open&&$('#modal-content [data-action="accept-call"]'))$('#modal').close();
      }
    }
  },()=>{});
}
export function toggleMic(button){
  const track=stream?.getAudioTracks()[0];if(!track)return;track.enabled=!track.enabled;button.setAttribute('aria-pressed',String(!track.enabled));
}
export function toggleCamera(button){
  const track=stream?.getVideoTracks()[0];
  if(!track){status('This is a voice-only call. Start a video call to share your camera.');return;}
  track.enabled=!track.enabled;button.setAttribute('aria-pressed',String(!track.enabled));
}
window.addEventListener('pagehide',cleanup);
