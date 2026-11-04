import { createIcons, ArrowRight, ArrowUp, ArrowUpRight, AudioLines, Bookmark, ChevronDown, ChevronRight, CircleHelp, Cloud as CloudCheck, Compass, Copy, Download, File as FileIcon, Flag, Globe2, Hand, HardDrive, Hash, Headphones, Heart, Image, Images, Layers2, LockKeyhole, Menu, MessageCircle, MessageSquare, MessagesSquare, Mic, Orbit, PanelRight, Pencil, Phone, PhoneOff, Plus, Reply, Search, Settings2, SlidersHorizontal, Smile, SquarePen, Trash2, UserPlus, UsersRound, Video, X } from 'lucide';
import { doc, collection, getDoc, getDocFromServer, getDocs, onSnapshot, query, where, orderBy, limit } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { auth, db, storage, login, onAuthStateChanged, signOut, write, cacheGet, cacheSet, clearDeviceHistory } from './firebase.js';
import { startCall, acceptCall, watchIncomingCalls, endCall, toggleMic, toggleCamera } from './calls.js';

const $ = selector => document.querySelector(selector);
const icons = { ArrowRight, ArrowUp, ArrowUpRight, AudioLines, Bookmark, ChevronDown, ChevronRight, CircleHelp, CloudCheck, Compass, Copy, Download, File: FileIcon, Flag, Globe2, Hand, HardDrive, Hash, Headphones, Heart, Image, Images, Layers2, LockKeyhole, Menu, MessageCircle, MessageSquare, MessagesSquare, Mic, Orbit, PanelRight, Pencil, Phone, PhoneOff, Plus, Reply, Search, Settings2, SlidersHorizontal, Smile, SquarePen, Trash2, UserPlus, UsersRound, Video, X };
const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => crypto.randomUUID();
const state = {
  user:null, profile:null, offlineArchive:false, roomId:'lounge', channel:'general', view:'community',
  room:{name:'The Lounge',description:'For the long conversations, the quick hellos, and all the moments in between.',public:true,type:'community',ownerId:'system'},
  messages:[], members:[], rooms:[], dms:[], attachments:[], reply:null,
  unsub:[], globalUnsub:[], sending:false, muted:false, compact:false, search:'',
  lastTyping:0, ready:false, toastTimer:null, installPrompt:null, backendError:'', draftMap:new Map()
};
const channels = [
  ['general','A place for the everyday, and everything in between.'],
  ['introductions','A name, a little about you, and a first hello.'],
  ['showcase','Made something? Found something? Share it here.'],
  ['off-topic','Follow the conversation wherever it takes you.']
];
function iconsNow(){ createIcons({icons,attrs:{'aria-hidden':'true'}}); }
function setSidebar(open){$('#sidebar').classList.toggle('sidebar-open',open);$('#sidebar-toggle').setAttribute('aria-expanded',String(open));}
function syncDetails(){const details=$('#details');$('#members-toggle').setAttribute('aria-expanded',String(!details.classList.contains('hidden')&&(innerWidth>1240||details.classList.contains('details-open'))));}
function toast(message){ $('#toast').textContent=message; $('#toast').classList.remove('hidden');clearTimeout(state.toastTimer);state.toastTimer=setTimeout(()=>$('#toast').classList.add('hidden'),4500); }
function safeURL(value,{image=false}={}){
  try { const u=new URL(value); if(u.protocol==='https:' || (u.protocol==='http:' && ['localhost','127.0.0.1'].includes(u.hostname))) return u.href; if(image&&u.protocol==='blob:') return u.href; } catch {}
  return '';
}
function initials(name){return String(name||'You').trim().split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase();}
function avatar(profile,className='avatar'){
  const photo=safeURL(profile.photoURL||profile.senderPhoto,{image:true});
  return `<span class="${className}">${photo?`<img src="${esc(photo)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:esc(initials(profile.name||profile.senderName))}</span>`;
}
document.addEventListener('error',event=>{if(event.target instanceof HTMLImageElement){event.target.hidden=true;event.target.parentElement?.setAttribute('data-image-failed','true');}},true);
function errorText(error){
  const code=error?.code||'';
  if(code.includes('unauthorized-domain')) return 'Google sign-in needs this domain authorized in Firebase Authentication. Add ardy03851-bit.github.io in Authentication → Settings → Authorized domains.';
  if(code.includes('operation-not-allowed')||code.includes('configuration-not-found')) return 'Google sign-in is not enabled yet. Enable Google in Firebase Authentication → Sign-in method.';
  if(code.includes('popup-blocked')) return 'Your browser blocked the Google window. Allow pop-ups for this site, then try again.';
  if(code.includes('popup-closed')||code.includes('cancelled-popup')) return 'Sign-in was cancelled. You can try again whenever you’re ready.';
  if(code.includes('permission-denied')||code==='PERMISSION_DENIED') return 'Firebase denied this request. The project owner needs to publish the included Firestore and Storage rules before live chat can be used.';
  if(code.includes('storage/unauthorized')) return 'Upload access is not configured. The project owner needs to publish storage.rules.';
  if(code.includes('storage/unknown')||code.includes('storage/bucket-not-found')) return 'Firebase Storage is not available yet. The project owner needs to enable the configured Storage bucket.';
  if(code.includes('network')||error?.name==='AbortError') return 'The connection was interrupted. Nothing was queued to send; check your connection and try again.';
  return error?.message||'That didn’t go through. Please try again.';
}
function showError(error){
  const message=errorText(error); const target=$('#modal-error');
  if($('#modal').open&&target){target.textContent=message;target.classList.remove('hidden');}else toast(message);
}
function connectionError(error){
  state.backendError=errorText(error);
  $('#connection-banner').textContent=state.backendError;
  $('#connection-banner').classList.remove('hidden');
}
function ensureUser(){if(!navigator.onLine){toast('You’re offline. You can read visited conversations, but you can’t send or make changes.');return false;}if(!state.user||state.offlineArchive){openLogin();return false;}return true;}
function modal(title,body){
  $('#modal-content').innerHTML=`<header class="modal-header"><h2 id="modal-title">${esc(title)}</h2><button class="icon-button" data-action="close-modal" aria-label="Close dialog" title="Close dialog"><i data-lucide="x"></i></button></header><div class="modal-body">${body}<div id="modal-error" class="modal-error hidden" role="alert"></div></div>`;
  if(!$('#modal').open)$('#modal').showModal();iconsNow();
}
function openLogin(){
  modal('Good company starts here.',`<p>A place for your friends, your ideas, and the conversations worth having. Sign in with Google to join the Lounge or make a private space of your own.</p><button class="google-button full-width" data-action="google-login"><span class="google-g">G</span> Continue with Google <i data-lucide="arrow-up-right"></i></button><p class="modal-hint">Your name and profile picture are visible to people in your spaces. Your email stays private. Ardy does not use AI to generate or answer messages.</p><div class="modal-divider"></div><p class="modal-hint">Conversations are protected by Firebase access rules, not end-to-end encryption. Avoid sharing sensitive information in the public Lounge.</p>`);
}
async function signIn(){
  if(!navigator.onLine)return toast('Reconnect to sign in with Google.');
  const button=$('[data-action="google-login"]'); if(button)button.disabled=true;
  try{await login();$('#modal').close();toast('You’re in. Make yourself at home.');}catch(error){showError(error);}finally{if(button)button.disabled=false;}
}
function renderChannels(){
  $('#channels').innerHTML=channels.map(([id])=>`<button class="nav-item ${state.channel===id&&state.view==='community'?'active':''}" data-action="channel" data-id="${id}" aria-current="${state.channel===id?'page':'false'}"><i data-lucide="${id==='introductions'?'hand':id==='showcase'?'layers-2':'hash'}"></i><span>${id}</span>${id===state.channel?'<span class="small-dot"></span>':''}</button>`).join('');
  if(state.view==='dms'){
    $('#channels').innerHTML=`<button class="nav-item" data-action="new-dm"><i data-lucide="square-pen"></i><span>New direct message</span></button>`;
    $('#channel-label').textContent='DIRECT MESSAGES';
    $('#dm-list').innerHTML=state.dms.length?state.dms.map(r=>`<button class="nav-item ${state.roomId===r.id?'active':''}" data-action="open-room" data-id="${esc(r.id)}"><i data-lucide="message-circle"></i><span>${esc(dmName(r))}</span></button>`).join(''):'<p class="dm-empty">Your one-to-one conversations will feel right at home here.</p>';
  }else{$('#channel-label').textContent='CONVERSATIONS';$('#dm-list').innerHTML='';}
  $('#space-shortcuts').innerHTML=state.rooms.filter(r=>r.id!=='lounge'&&r.type!=='dm').map(r=>`<button class="rail-button space-shortcut ${r.id===state.roomId?'active':''}" data-action="open-room" data-id="${esc(r.id)}" aria-label="${esc(r.name)}" title="${esc(r.name)}">${esc(initials(r.name))}</button>`).join('');
  document.querySelectorAll('.rail-upper>.rail-button[data-action]').forEach(b=>b.classList.toggle('active',(b.dataset.action==='community'&&state.view==='community'&&state.roomId==='lounge')||(b.dataset.action==='dms'&&state.view==='dms')));
  iconsNow();
}
function dmName(room){ return room.memberNames?.[room.memberIds?.find(id=>id!==state.user?.uid)]||room.name||'Direct message'; }
function renderRoom(){
  const dm=state.room.type==='dm';const name=dm?dmName(state.room):state.room.name;
  $('#space-title').textContent=state.view==='dms'?'Your people':name;
  $('#space-subtitle').textContent=dm?'A conversation just for two.':state.room.public?'An open door. A good conversation.':'A private space for your circle.';
  $('#channel-title').textContent=dm?name:state.channel;
  $('#channel-description').textContent=dm?'Just you and your person.':channels.find(c=>c[0]===state.channel)?.[1]||'Make yourself at home.';
  $('#details-space-name').textContent=name;
  $('#details-space-description').textContent=state.room.description||'A private place for your people to be together.';
  $('#privacy-label').textContent=dm?'Private conversation':state.room.public?'Community space · Sign-in required':'Private space · Invite only';
  $('#welcome').classList.toggle('hidden',state.roomId!=='lounge'||state.channel!=='general'||state.messages.length>0);
  $('#preview-banner').classList.toggle('hidden',!!state.user);
  $('#message-input').placeholder=!navigator.onLine?'Offline · Read-only':state.user?`Message ${dm?name:'#'+state.channel}`:'Sign in to join the conversation';
  $('#message-input').disabled=!navigator.onLine;
  $('#send-button').disabled=!navigator.onLine||state.sending;
  renderChannels();
}
function textHTML(value){
  return esc(value).replace(/https?:\/\/[^\s<]+/g,text=>{
    const decoded=text.replace(/&amp;/g,'&');const url=safeURL(decoded);
    return url?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${text}</a>`:text;
  });
}
function renderMessages({scroll=false}={}){
  const pane=$('#message-scroll'),nearBottom=pane.scrollHeight-pane.scrollTop-pane.clientHeight<180;
  $('#messages').innerHTML=state.messages.map(m=>{
    const own=m.senderId===state.user?.uid;
    const date=new Date(m.sentAt||Date.now());
    return `<article class="message ${m.deleted?'deleted':''}" data-message-id="${esc(m.id)}" id="msg-${esc(m.id)}">
    ${avatar(m)}<div class="message-body"><div class="message-meta"><strong>${esc(m.senderName)}</strong><time datetime="${date.toISOString()}" title="${esc(date.toLocaleString())}">${date.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</time>${m.editedAt?'<span class="muted system-label">edited</span>':''}</div>
    ${m.reply&&!m.deleted?`<div class="message-reply">${esc(m.reply.name)}: ${esc(m.reply.text.slice(0,120))}</div>`:''}
    <p class="message-text">${m.deleted?'This message was deleted.':textHTML(m.text)}</p>
    ${!m.deleted?(m.attachments||[]).map(a=>attachmentHTML(a)).join(''):''}
    ${!m.deleted?`<div class="message-actions"><button class="icon-button" data-action="reply" data-id="${esc(m.id)}" aria-label="Reply to message" title="Reply"><i data-lucide="reply"></i></button><button class="icon-button" data-action="react" data-id="${esc(m.id)}" aria-label="Like message" title="Like"><i data-lucide="heart"></i></button><button class="icon-button" data-action="save-message" data-id="${esc(m.id)}" aria-label="Save message" title="Save for later"><i data-lucide="bookmark"></i></button>${own?`<button class="icon-button" data-action="edit-message" data-id="${esc(m.id)}" aria-label="Edit message" title="Edit"><i data-lucide="pencil"></i></button><button class="icon-button" data-action="delete-message" data-id="${esc(m.id)}" aria-label="Delete message" title="Delete"><i data-lucide="trash-2"></i></button>`:`<button class="icon-button" data-action="report" data-id="${esc(m.id)}" aria-label="Report message" title="Report"><i data-lucide="flag"></i></button>`}</div>`:''}
    <div class="message-reactions" id="reactions-${esc(m.id)}"></div></div></article>`;
  }).join('');
  $('#empty-conversation').classList.toggle('hidden',state.messages.length>0);
  if(state.user&&state.messages.length===0)$('#empty-conversation').innerHTML=`<div class="system-avatar">a.</div><div><strong>You’re here early.</strong><p>There’s a little room for the first hello. Why not make it yours?</p><p class="muted">Messages you send here will be visible to ${state.room.public?'everyone signed in to this community':'members of this space'}.</p></div>`;
  $('#history-divider span').textContent=state.messages.length?`${state.messages.length>=100?'Latest 100 messages · ':''}${new Date(state.messages[0].sentAt).toLocaleDateString([],{month:'long',day:'numeric',year:'numeric'})}`:'A fresh start';
  renderRoom();iconsNow();
  if(scroll||nearBottom)requestAnimationFrame(()=>{if(state.messages.length)pane.scrollTop=pane.scrollHeight;});
}
function attachmentHTML(a){
  const url=safeURL(a.url);if(!url)return '';
  if(a.type.startsWith('image/'))return `<button class="attachment-image" data-action="lightbox" data-url="${esc(url)}" data-name="${esc(a.name)}" aria-label="Open image: ${esc(a.name)}"><img src="${esc(url)}" alt="${esc(a.name)}" loading="lazy" decoding="async" width="400" height="260"></button>`;
  return `<a class="attachment-file" href="${esc(url)}" target="_blank" rel="noopener noreferrer"><i data-lucide="file"></i><div>${esc(a.name)}<small>${formatSize(a.size)} · Open file</small></div><i data-lucide="arrow-up-right"></i></a>`;
}
function formatSize(n){return n>1048576?`${(n/1048576).toFixed(1)} MB`:`${Math.max(1,Math.round(n/1024))} KB`;}
let typingExpiry;
function renderMembers(){
  $('#member-count').textContent=String(state.members.length);
  $('#members-list').innerHTML=state.members.length?state.members.map(m=>`<button class="member-row" data-action="person" data-id="${esc(m.id)}">${avatar(m)}<div><strong>${esc(m.name)}${m.id===state.user?.uid?' (you)':''}</strong><span>${Date.now()-m.lastSeen<90000?'Around now':'Member'}</span></div><span class="presence-dot ${Date.now()-m.lastSeen<90000?'online':''}"></span></button>`).join(''):`<div class="people-empty"><i data-lucide="users-round"></i><p>Good company starts with you.</p><span>${state.user?'Invite someone to settle in.':'Sign in to see who’s here.'}</span></div>`;
  const typing=navigator.onLine?state.members.filter(m=>m.id!==state.user?.uid&&m.typingChannel===state.channel&&Date.now()-m.typingAt<7000):[];
  $('#typing-status').textContent=typing.length?`${typing.slice(0,2).map(m=>m.name).join(' and ')} ${typing.length===1?'is':'are'} typing…`:'';
  clearTimeout(typingExpiry);
  if(typing.length)typingExpiry=setTimeout(renderMembers,Math.max(100,Math.min(...typing.map(m=>m.typingAt+7000-Date.now()))+30));
  iconsNow();
}
const messagePath=id=>`ardyRooms/${state.roomId}/channels/${state.channel}/messages${id?'/'+id:''}`;
function clearRoomListeners(){state.unsub.forEach(fn=>fn());state.unsub=[];}
async function subscribeRoom({scroll=true}={}){
  clearRoomListeners();const roomId=state.roomId,channel=state.channel,userId=state.user?.uid;
  const cached=userId?await cacheGet(`${userId}:${roomId}:${channel}`):null;
  if(cached){state.messages=cached.messages;state.members=cached.members||[];state.room=cached.room;renderMessages({scroll});renderMembers();}
  else{state.messages=[];state.members=[];renderMessages();renderMembers();}
  if(!state.user||!navigator.onLine)return;
  const roomRef=doc(db,'ardyRooms',roomId);
  state.unsub.push(onSnapshot(roomRef,snap=>{
    if(state.roomId!==roomId)return;
    if(snap.exists()){state.room={id:roomId,...snap.data()};renderRoom();}else if(roomId==='lounge')connectionError(new Error('The Lounge has not been initialized. Follow the Firebase setup guide in the repository.'));
  },connectionError));
  const messagesQuery=query(collection(db,messagePath()),orderBy('sentAt','desc'),limit(100));
  state.unsub.push(onSnapshot(messagesQuery,{includeMetadataChanges:true},snap=>{
    if(state.roomId!==roomId||state.channel!==channel)return;
    state.messages=snap.docs.map(d=>({id:d.id,...d.data()})).reverse();renderMessages({scroll:scroll&&!state.ready});state.ready=true;
    cacheSet(`${userId}:${roomId}:${channel}`,{messages:state.messages,members:state.members,room:state.room});
    subscribeReactions();
    if(!snap.metadata.fromCache){state.backendError='';updateNetwork();}
  },connectionError));
  state.unsub.push(onSnapshot(query(collection(db,'ardyRooms',roomId,'members'),limit(100)),snap=>{
    if(state.roomId!==roomId)return;
    state.members=snap.docs.map(d=>({id:d.id,...d.data()}));renderMembers();
    cacheSet(`${userId}:${roomId}:${channel}`,{messages:state.messages,members:state.members,room:state.room});
  },connectionError));
  await updatePresence();
}
let reactionUnsub=[];
function subscribeReactions(){
  reactionUnsub.forEach(fn=>fn());reactionUnsub=[];
  if(!navigator.onLine)return;
  for(const m of state.messages.filter(m=>!m.deleted).slice(-40)){
    reactionUnsub.push(onSnapshot(collection(db,messagePath(m.id),'reactions'),snap=>{
      const target=$(`#reactions-${CSS.escape(m.id)}`);if(!target)return;
      const selected=snap.docs.some(d=>d.id===state.user?.uid);
      target.innerHTML=snap.size?`<button class="reaction-button ${selected?'selected':''}" data-action="react" data-id="${esc(m.id)}" aria-label="${selected?'Remove':'Add'} like" aria-pressed="${selected}"><i data-lucide="heart"></i>${snap.size}</button>`:'';iconsNow();
    },()=>{}));
  }
}
async function updatePresence(typing=false){
  if(!state.user||!navigator.onLine||document.visibilityState==='hidden')return;
  const profile=state.profile||{};
  try{await write(`ardyRooms/${state.roomId}/members/${state.user.uid}`,{uid:state.user.uid,name:profile.name||'Member',photoURL:profile.photoURL||'',lastSeen:Date.now(),typingAt:typing?Date.now():0,typingChannel:state.channel},{merge:true});}catch{/* Main listener supplies setup errors. */}
}
async function openRoom(id,channel='general'){
  state.draftMap.set(`${state.roomId}:${state.channel}`,$('#message-input').value);
  state.roomId=id;state.channel=channel;state.messages=[];state.ready=false;state.reply=null;renderReply();clearAttachments();
  if(id==='lounge'){state.view='community';state.room={name:'The Lounge',public:true,type:'community',description:'For the long conversations, the quick hellos, and all the moments in between.'};}
  else{
    const known=[...state.rooms,...state.dms].find(r=>r.id===id);
    if(known){state.room=known;state.view=known.type==='dm'?'dms':'community';}
    else if(state.user&&navigator.onLine){try{const snap=await getDocFromServer(doc(db,'ardyRooms',id));if(!snap.exists())throw new Error('That space could not be found.');state.room={id,...snap.data()};state.view=state.room.type==='dm'?'dms':'community';}catch(e){showError(e);return openRoom('lounge');}}
  }
  $('#message-input').value=state.draftMap.get(`${id}:${channel}`)||'';
  setSidebar(false);
  await subscribeRoom();
}
async function sendMessage(event){
  event?.preventDefault();
  if(!ensureUser()||state.sending)return;
  const text=$('#message-input').value.trim();if(!text&&!state.attachments.length)return;
  if(text.length>4000)return toast('Keep each message under 4,000 characters.');
  state.sending=true;$('#send-button').disabled=true;
  const roomId=state.roomId,channel=state.channel,id=uid();
  try{
    const attachments=[];
    for(const item of state.attachments){
      const path=`ardy/${roomId}/${state.user.uid}/${id}/${uid()}-${item.file.name.replace(/[^a-zA-Z0-9._-]/g,'_').slice(-100)}`;
      const storageRef=ref(storage,path);
      await uploadBytes(storageRef,item.file,{contentType:item.file.type||'application/octet-stream'});
      attachments.push({path,url:await getDownloadURL(storageRef),name:item.file.name,type:item.file.type||'application/octet-stream',size:item.file.size});
    }
    const data={senderId:state.user.uid,senderName:state.profile.name,senderPhoto:state.profile.photoURL||'',text,sentAt:Date.now(),attachments,reply:state.reply,deleted:false};
    await write(`ardyRooms/${roomId}/channels/${channel}/messages/${id}`,data);
    if(roomId===state.roomId&&channel===state.channel){$('#message-input').value='';$('#message-input').style.height='auto';clearAttachments();state.reply=null;renderReply();state.draftMap.delete(`${roomId}:${channel}`);}
    await updatePresence();
  }catch(error){connectionError(error);}
  finally{state.sending=false;$('#send-button').disabled=!navigator.onLine;}
}
function clearAttachments(){for(const a of state.attachments)if(a.preview)URL.revokeObjectURL(a.preview);state.attachments=[];renderAttachments();}
async function compressImage(file){
  if(!file.type.startsWith('image/')||file.type==='image/gif'||file.size<800000)return file;
  try{
    const bitmap=await createImageBitmap(file);
    const scale=Math.min(1,1920/Math.max(bitmap.width,bitmap.height));const canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
    canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.84));
    return blob&&blob.size<file.size?new File([blob],file.name.replace(/\.[^.]+$/,'')+'.webp',{type:'image/webp'}):file;
  }catch{return file;}
}
async function addFiles(files){
  if(!ensureUser())return;
  for(const original of Array.from(files)){
    if(state.attachments.length>=4){toast('You can attach up to four files per message.');break;}
    if(original.size>10*1024*1024){toast(`${original.name} is too large. The limit is 10 MB.`);continue;}
    const allowed=/^(image\/(jpeg|png|webp|gif|avif|heic|heif)|video\/(mp4|webm|quicktime)|audio\/[\w.+-]+|application\/(pdf|zip)|text\/plain)$/;
    if(!allowed.test(original.type)){toast('Use a photo, video, audio file, PDF, text file, or ZIP.');continue;}
    const file=await compressImage(original);state.attachments.push({file,preview:file.type.startsWith('image/')?URL.createObjectURL(file):null});
  }
  renderAttachments();$('#message-input').focus();
}
function renderAttachments(){
  $('#attachment-preview').classList.toggle('hidden',!state.attachments.length);
  $('#attachment-preview').innerHTML=state.attachments.map((a,i)=>`<div class="attachment-chip">${a.preview?`<img src="${a.preview}" alt="">`:'<i data-lucide="file"></i>'}<span>${esc(a.file.name)}<br>${formatSize(a.file.size)}</span><button class="icon-button" data-action="remove-attachment" data-index="${i}" title="Remove attachment" aria-label="Remove attachment"><i data-lucide="x"></i></button></div>`).join('');iconsNow();
}
function renderReply(){
  $('#reply-preview').classList.toggle('hidden',!state.reply);
  $('#reply-preview').innerHTML=state.reply?`<span>Replying to ${esc(state.reply.name)}: ${esc(state.reply.text.slice(0,80))}</span><button class="icon-button" data-action="cancel-reply" aria-label="Cancel reply" title="Cancel reply"><i data-lucide="x"></i></button>`:'';iconsNow();
}
function newSpace(tab='create'){
  if(!ensureUser())return;
  modal('Room for your people.',`<div class="modal-tabs"><button class="${tab==='create'?'active':''}" data-action="create-tab">Create a space</button><button class="${tab==='join'?'active':''}" data-action="join-tab">Join a space</button></div>${tab==='create'?`<p>A private place for your circle. Only people with an invite can join.</p><form id="create-space-form"><label for="new-space-name">SPACE NAME</label><input class="field" id="new-space-name" maxlength="48" required placeholder="The Friday people"><label for="new-space-description">A LITTLE ABOUT IT</label><input class="field" id="new-space-description" maxlength="180" placeholder="Long conversations. Good company."><button class="primary-button full-width">Create space <i data-lucide="arrow-right"></i></button></form>`:`<p>Someone saved you a seat. Paste their invite link or code.</p><form id="join-space-form"><label for="invite-code">INVITE LINK OR CODE</label><input id="invite-code" class="field" required placeholder="Paste your invite here"><button class="primary-button full-width">Join space <i data-lucide="arrow-right"></i></button></form>`}`);
}
async function createSpace(event){
  event.preventDefault();if(!ensureUser())return;
  const name=$('#new-space-name').value.trim(),description=$('#new-space-description').value.trim();
  if(!name)return;
  const button=event.target.querySelector('button[type=submit],button:not([type])');button.disabled=true;
  try{
    const id=uid(),code=uid(),room={name,description,ownerId:state.user.uid,public:false,type:'group',memberIds:[],inviteCode:code};
    await write(`ardyRooms/${id}`,room);
    await write(`ardyRooms/${id}/members/${state.user.uid}`,{uid:state.user.uid,name:state.profile.name,photoURL:state.profile.photoURL||'',lastSeen:Date.now(),typingAt:0,typingChannel:'general',inviteCode:code});
    await write(`ardyInvites/${code}`,{roomId:id,roomName:name,ownerId:state.user.uid,active:true});
    await write(`ardyUsers/${state.user.uid}/rooms/${id}`,{name,type:'group',roomId:id});
    state.rooms.push({id,...room});$('#modal').close();await openRoom(id);toast('Your space is ready. Invite someone to pull up a chair.');
  }catch(e){showError(e);}finally{button.disabled=false;}
}
function extractCode(input){
  try{const url=new URL(input);return url.searchParams.get('invite')||url.hash.replace('#invite=','');}catch{return input.trim();}
}
async function joinSpace(event,provided){
  event?.preventDefault();if(!ensureUser())return;
  const code=extractCode(provided||$('#invite-code').value);
  if(!/^[\w-]{20,80}$/.test(code))return showError(new Error('That invite doesn’t look quite right. Ask your friend to copy it again.'));
  try{
    const invite=await getDocFromServer(doc(db,'ardyInvites',code));
    if(!invite.exists()||!invite.data().active)throw new Error('This invite is no longer available. Ask for a fresh invite.');
    const {roomId,roomName}=invite.data();
    await write(`ardyRooms/${roomId}/members/${state.user.uid}`,{uid:state.user.uid,name:state.profile.name,photoURL:state.profile.photoURL||'',lastSeen:Date.now(),typingAt:0,typingChannel:'general',inviteCode:code});
    await write(`ardyUsers/${state.user.uid}/rooms/${roomId}`,{name:roomName,type:'group',roomId});
    const room=await getDocFromServer(doc(db,'ardyRooms',roomId));
    state.rooms.push({id:roomId,...room.data()});$('#modal').close();await openRoom(roomId);toast('Welcome in.');
  }catch(e){showError(e);}
}
async function invite(){
  if(!ensureUser())return;
  const url=new URL(import.meta.env.BASE_URL,location.href);url.search='';url.hash='';
  if(state.roomId!=='lounge'){
    if(state.room.type==='dm')return toast('Direct messages are just for two people. Create a private space to bring in more friends.');
    if(state.room.ownerId!==state.user.uid)return toast('Ask this space’s creator to share its invite.');
    if(!state.room.inviteCode)return toast('This space does not have an invite code.');
    url.searchParams.set('invite',state.room.inviteCode);
  }
  modal('There’s always another seat.',`<p>${state.room.public?'Share the Lounge with your people. They’ll sign in with their own Google account.':'Anyone with this link can join your private space. Only share it with people you trust.'}</p><label for="share-link">INVITE LINK</label><input id="share-link" class="field" readonly value="${esc(url.href)}"><button class="primary-button full-width" data-action="copy-invite"><i data-lucide="copy"></i> Copy invite link</button>${!state.room.public?'<button class="secondary-button full-width" data-action="rotate-invite">Replace invite link</button><p class="modal-hint">Replacing the link stops future joins with the old invite. Existing members keep access.</p>':''}`);
}
async function rotateInvite(){
  if(state.room.ownerId!==state.user.uid||!ensureUser())return;
  try{
    const old=state.room.inviteCode,code=uid();
    await write(`ardyInvites/${code}`,{roomId:state.roomId,roomName:state.room.name,ownerId:state.user.uid,active:true});
    await write(`ardyRooms/${state.roomId}`,{inviteCode:code},{merge:true});
    await write(`ardyInvites/${old}`,{active:false},{merge:true});
    state.room.inviteCode=code;await invite();toast('Invite replaced. The old link no longer accepts new members.');
  }catch(e){showError(e);}
}
function newDM(){
  if(!ensureUser())return;
  modal('A conversation just for two.',`<p>Paste a friend’s Ardy ID. You can find and copy your own in Settings.</p><form id="new-dm-form"><label for="friend-id">THEIR ARDY ID</label><input id="friend-id" class="field" maxlength="128" required placeholder="Paste your friend’s ID"><button class="primary-button full-width">Start conversation <i data-lucide="arrow-right"></i></button></form>`);
}
async function createDM(friendId){
  if(!ensureUser())return;
  if(friendId===state.user.uid)return showError(new Error('That’s your ID. Ask a friend to share theirs.'));
  if(!/^[\w-]{1,128}$/.test(friendId))return showError(new Error('That ID doesn’t look right.'));
  try{
    const profile=await getDocFromServer(doc(db,'ardyUsers',friendId));
    if(!profile.exists())throw new Error('No one with that ID yet. Your friend needs to sign in to Ardy first.');
    const person=profile.data(),ids=[state.user.uid,friendId].sort(),id='dm_'+ids.join('_');
    const existing=await getDoc(doc(db,'ardyRooms',id));
    let room=existing.exists()?existing.data():null;
    if(!room){room={name:'Direct message',description:'Just you and your person. Make time for a good conversation.',public:false,type:'dm',ownerId:state.user.uid,memberIds:ids,inviteCode:'',memberNames:{[state.user.uid]:state.profile.name,[friendId]:person.name}};await write(`ardyRooms/${id}`,room);}
    state.dms=[...state.dms.filter(r=>r.id!==id),{id,...room}];$('#modal').close();await openRoom(id);
  }catch(e){showError(e);}
}
function showPerson(id){
  const person=state.members.find(m=>m.id===id);if(!person)return;
  modal(person.name,`${avatar(person)}<p class="full-width">${id===state.user?.uid?'That’s you. Looking right at home.':'Good conversations start with a hello.'}</p><label>ARDY ID</label><div class="code-box">${esc(id)}</div>${id!==state.user?.uid?`<button class="primary-button full-width" data-action="dm-person" data-id="${esc(id)}"><i data-lucide="message-circle"></i> Send a direct message</button>`:''}`);
}
async function react(id){
  if(!ensureUser())return;
  try{const path=`${messagePath(id)}/reactions/${state.user.uid}`;const existing=await getDoc(doc(db,path));await write(path,{kind:'heart'},{remove:existing.exists()});}catch(e){showError(e);}
}
async function saveMessage(id){
  if(!ensureUser())return;const m=state.messages.find(m=>m.id===id);if(!m)return;
  try{await write(`ardyUsers/${state.user.uid}/saved/${id}`,{...m,roomId:state.roomId,channel:state.channel,roomName:state.room.name});toast('Saved. A good thought for later.');}catch(e){showError(e);}
}
async function showSaved(){
  if(!state.user)return openLogin();
  let items=await cacheGet(`${state.user.uid}:saved`)||[];
  modal('Good thoughts, kept.',`<p>Messages you’ve saved for another day.</p><div class="search-results" id="saved-results"><p class="modal-hint">Finding your saved messages…</p></div>`);
  if(navigator.onLine)try{const snap=await getDocs(query(collection(db,'ardyUsers',state.user.uid,'saved'),limit(100)));items=snap.docs.map(d=>({id:d.id,...d.data()}));cacheSet(`${state.user.uid}:saved`,items);}catch(e){showError(e);}
  const target=$('#saved-results');if(!target)return;
  target.innerHTML=items.length?items.map(m=>`<div class="search-result"><button class="icon-button" data-action="unsave" data-id="${esc(m.id)}" aria-label="Remove saved message" title="Remove saved message"><i data-lucide="x"></i></button><strong>${esc(m.senderName)} · ${esc(m.roomName)} / ${esc(m.channel)}</strong><p>${esc(m.text||'[Attachment]')}</p><button class="secondary-button full-width" data-action="go-saved" data-room="${esc(m.roomId)}" data-channel="${esc(m.channel)}" data-id="${esc(m.id)}">Open conversation <i data-lucide="arrow-up-right"></i></button></div>`).join(''):'<p class="modal-hint">A sentence worth keeping? Use the bookmark on a message, and it’ll be right here.</p>';iconsNow();
}
function search(){
  modal('Find a little something.',`<label for="message-search">SEARCH THIS CONVERSATION</label><input class="field" id="message-search" placeholder="A word, a name, a thought…" autocomplete="off"><p class="modal-hint">Searches the latest 100 loaded messages in this conversation.</p><div class="search-results" id="search-results"></div>`);
  $('#message-search').focus();
}
function searchResults(value){
  const results=value.trim()?state.messages.filter(m=>!m.deleted&&(m.text+' '+m.senderName).toLowerCase().includes(value.toLowerCase())):[];
  $('#search-results').innerHTML=results.length?results.map(m=>`<button class="search-result" data-action="jump-message" data-id="${esc(m.id)}"><strong>${esc(m.senderName)}</strong><p>${esc(m.text)}</p><small>${new Date(m.sentAt).toLocaleString()}</small></button>`).join(''):`<p class="modal-hint">${value?'Nothing quite matches. Try another word.':'Start typing to find a message.'}</p>`;
}
async function jumpMessage(id){
  $('#modal').close();const node=$(`#msg-${CSS.escape(id)}`);
  if(node){node.scrollIntoView({behavior:'smooth',block:'center'});node.classList.add('highlight-message');setTimeout(()=>node.classList.remove('highlight-message'),2200);}else toast('That message is outside the latest 100 loaded messages.');
}
function editMessage(id){
  if(!ensureUser())return;const m=state.messages.find(m=>m.id===id);if(m?.senderId!==state.user.uid)return;
  modal('A second thought.',`<form id="edit-message-form" data-id="${esc(id)}"><label for="edit-text">EDIT MESSAGE</label><textarea id="edit-text" class="field" maxlength="4000" rows="5">${esc(m.text)}</textarea><p class="modal-hint">Edited messages show a small “edited” label.</p><button class="primary-button full-width">Save changes</button></form>`);
}
function deleteMessage(id){
  if(!ensureUser())return;
  modal('Remove this message?',`<p>The message will be removed from this conversation. Copies that someone has already saved or downloaded cannot be recalled.</p><button class="danger-button full-width" data-action="confirm-delete" data-id="${esc(id)}">Delete message</button>`);
}
function settings(){
  const p=state.profile;
  modal('Make yourself at home.',`${p?`<form id="profile-form"><label for="profile-name">DISPLAY NAME</label><input id="profile-name" class="field" maxlength="48" required value="${esc(p.name)}"><label for="profile-bio">A LITTLE ABOUT YOU</label><input id="profile-bio" class="field" maxlength="160" value="${esc(p.bio||'')}" placeholder="A few words, if you like."><button class="secondary-button full-width">Save profile</button></form><label>YOUR ARDY ID</label><div class="code-box">${esc(state.user.uid)}</div><button class="secondary-button full-width" data-action="copy-id"><i data-lucide="copy"></i> Copy ID to share with a friend</button>`:`<p>Sign in to set up your profile and make this space your own.</p><button class="google-button full-width" data-action="google-login"><span class="google-g">G</span> Continue with Google</button>`}
    <div class="setting-row"><div><strong>Compact conversations</strong><span>A little more room on the screen.</span></div><button class="switch" role="switch" aria-checked="${state.compact}" data-action="compact" aria-label="Compact conversations"></button></div>
    <div class="setting-row"><div><strong>In-app message notices</strong><span>Show a notice when messages arrive.</span></div><button class="switch" role="switch" aria-checked="${!state.muted}" data-action="notices" aria-label="In-app message notices"></button></div>
    <button class="secondary-button full-width" data-action="clear-cache"><i data-lucide="hard-drive"></i> Clear offline history on this device</button><p class="modal-hint">Offline history is stored on this device. Clear it on shared devices. Signing out also clears the Ardy archive.</p>${p?'<button class="danger-button full-width" data-action="signout">Sign out</button>':''}`);
}
function help(section='help'){
  if(section==='offline')return modal('Here, even when you’re away.',`<p>Ardy caches its app shell and the latest 100 loaded messages per visited conversation on this device. Previously opened media may be cached too; media caching is best-effort, and uncached files still need a connection.</p><p>When offline, you can open visited conversations and read. Sending, joining spaces, uploads, and calls are disabled. Messages are never queued for later sending.</p><p class="modal-hint">Open Ardy online at least once before going offline. Browser storage limits and private browsing may limit offline availability. Clear history in Settings on shared devices.</p>`);
  if(section==='install')return modal('A place on your Home Screen.',`<p>On iPad or iPhone, open the public Ardy link in Safari. Tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>, and choose <strong>Open as Web App</strong> if available.</p><p>On desktop or Android, use the browser’s install option in its address bar or menu.</p><button class="primary-button full-width" data-action="install-now"><i data-lucide="download"></i> Install Ardy</button><p class="modal-hint">A Home Screen icon, full-screen layout, and read-only offline conversations. Calls require the app to be open; background calls and push notifications are not supported.</p>`);
  modal('A little help.',`<h3>Your way around</h3><p>The Lounge is a signed-in public community. Create a private space for a group, or start a direct message using someone’s Ardy ID.</p><h3>Talk, share, keep</h3><p>Send a message with Enter and add a new line with Shift + Enter. Share up to four attachments per message, each under 10 MB. Hover over a message, or use its controls on touch screens, to reply, like, save, or report it.</p><h3>A little closer</h3><p>Voice and video calls are one-to-one. Open a direct conversation to call. Calls use peer-to-peer WebRTC with public STUN; some restrictive networks need a TURN relay, which is not configured. Keep the app open to receive a call.</p><h3>Privacy, thoughtfully</h3><p>Access is controlled by Firebase security rules. Messages are not end-to-end encrypted. Public Lounge messages are visible to any signed-in user; private spaces are limited to members. Attachment links can be opened by anyone who has the exact link.</p><button class="secondary-button full-width" data-action="install"><i data-lucide="download"></i> Add Ardy to your Home Screen</button><button class="secondary-button full-width" data-action="offline"><i data-lucide="cloud-check"></i> About offline conversations</button>`);
}
function showMedia(){
  const attachments=state.messages.filter(m=>!m.deleted).flatMap(m=>m.attachments||[]);
  modal('Shared, together.',`<p>Photos and files from the latest loaded messages.</p>${attachments.length?`<div class="media-grid">${attachments.map(a=>attachmentHTML(a)).join('')}</div>`:'<p class="modal-hint">A photo, a document, a little something worth sharing. Attach it to a message and it will appear here.</p>'}`);
}
function report(id){
  if(!ensureUser())return;
  modal('Keep this space thoughtful.',`<p>Tell the space owner what’s wrong. Reports include the message and reporter ID, and are visible only to the space owner.</p><form id="report-form" data-id="${esc(id)}"><label for="report-reason">WHAT’S THE CONCERN?</label><select class="field" id="report-reason"><option value="harassment">Harassment or hateful content</option><option value="spam">Spam or scam</option><option value="privacy">Privacy concern</option><option value="unsafe">Unsafe content</option></select><button class="primary-button full-width">Submit report</button></form>`);
}
async function placeCall(video=false){
  if(!ensureUser())return;
  if(state.room.type!=='dm'){modal('Make it a little more personal.',`<p>Voice and video calls happen in direct conversations, just between two people. Start a direct message to call someone.</p><button class="primary-button full-width" data-action="new-dm"><i data-lucide="message-circle"></i> Start a direct conversation</button>`);return;}
  try{await startCall({roomId:state.roomId,toUid:state.room.memberIds.find(id=>id!==state.user.uid),name:dmName(state.room),fromName:state.profile.name,video});}catch(e){showError(e);}
}
async function copy(text){try{await navigator.clipboard.writeText(text);toast('Copied. Pass it on.');}catch{toast('Press and hold the text, then choose Copy.');$('#share-link')?.select();}}
async function action(name,button){
  const id=button?.dataset.id;
  switch(name){
    case 'login': return state.user?$('#message-input').focus():openLogin();
    case 'google-login':return signIn();
    case 'close-modal':return $('#modal').close();
    case 'toggle-sidebar':return setSidebar(!$('#sidebar').classList.contains('sidebar-open'));
    case 'community':return openRoom('lounge');
    case 'dms':if(!state.user)return openLogin();state.view='dms';renderChannels();if(innerWidth<=700)setSidebar(true);return;
    case 'channel':return openRoom(state.roomId,button.dataset.id);
    case 'open-room':return openRoom(id);
    case 'overview':if(state.roomId!=='lounge'||state.channel!=='general')await openRoom('lounge');$('#welcome').classList.remove('hidden');$('#message-scroll').scrollTo({top:0,behavior:'smooth'});return;
    case 'space-info':return modal(state.room.name,`<p>${esc(state.room.description)}</p><p class="modal-hint">${state.room.public?'This is a public community. Any signed-in person can read and write here.':'Only members of this space can read its conversations.'}</p><button class="secondary-button full-width" data-action="invite"><i data-lucide="user-plus"></i> Invite someone</button>`);
    case 'members':{const details=$('#details');if(innerWidth<=1240){details.classList.toggle('details-open');details.classList.remove('hidden');}else details.classList.toggle('hidden');$('#members-toggle').setAttribute('aria-expanded',String(!details.classList.contains('hidden')&&(innerWidth>1240||details.classList.contains('details-open'))));return;}
    case 'new-space':return newSpace();
    case 'create-tab':return newSpace('create');
    case 'join-tab':return newSpace('join');
    case 'invite':return invite();
    case 'rotate-invite':return rotateInvite();
    case 'copy-invite':return copy($('#share-link').value);
    case 'new-dm':return newDM();
    case 'dm-person':return createDM(id);
    case 'person':return showPerson(id);
    case 'settings':return settings();
    case 'help':return help();
    case 'offline':return help('offline');
    case 'install':return help('install');
    case 'install-now':if(state.installPrompt){await state.installPrompt.prompt();state.installPrompt=null;}else toast('Use Safari’s Share → Add to Home Screen, or your browser’s install menu.');return;
    case 'voice':return placeCall();
    case 'video':return placeCall(true);
    case 'search':return search();
    case 'media':return showMedia();
    case 'saved':return showSaved();
    case 'attach':if(ensureUser())$('#file-input').click();return;
    case 'image':if(ensureUser())$('#image-input').click();return;
    case 'reactions-help':return toast('Use the heart on a message to leave a reaction. A small gesture goes a long way.');
    case 'remove-attachment':{const [a]=state.attachments.splice(Number(button.dataset.index),1);if(a.preview)URL.revokeObjectURL(a.preview);renderAttachments();return;}
    case 'reply':if(!ensureUser())return;{const m=state.messages.find(m=>m.id===id);if(!m)return;state.reply={id,name:m.senderName,text:m.text||'[Attachment]'};renderReply();$('#message-input').focus();return;}
    case 'cancel-reply':state.reply=null;renderReply();return;
    case 'react':return react(id);
    case 'save-message':return saveMessage(id);
    case 'unsave':await write(`ardyUsers/${state.user.uid}/saved/${id}`,{},{remove:true});return showSaved();
    case 'go-saved':await openRoom(button.dataset.room,button.dataset.channel);return jumpMessage(id);
    case 'jump-message':return jumpMessage(id);
    case 'edit-message':return editMessage(id);
    case 'delete-message':return deleteMessage(id);
    case 'confirm-delete':if(!ensureUser())return;await write(messagePath(id),{text:'',attachments:[],deleted:true,editedAt:Date.now()},{merge:true});$('#modal').close();return;
    case 'lightbox':return modal(button.dataset.name,`<img class="lightbox-image" src="${esc(safeURL(button.dataset.url))}" alt="${esc(button.dataset.name)}"><p class="modal-hint"><a href="${esc(safeURL(button.dataset.url))}" target="_blank" rel="noopener noreferrer">Open original image</a></p>`);
    case 'report':return report(id);
    case 'compact':state.compact=!state.compact;document.body.classList.toggle('compact',state.compact);button.setAttribute('aria-checked',String(state.compact));return;
    case 'notices':state.muted=!state.muted;button.setAttribute('aria-checked',String(!state.muted));return;
    case 'copy-id':return copy(state.user.uid);
    case 'clear-cache':clearRoomListeners();reactionUnsub.forEach(fn=>fn());state.globalUnsub.forEach(fn=>fn());await clearDeviceHistory();location.reload();return;
    case 'signout':await endCall();clearRoomListeners();reactionUnsub.forEach(fn=>fn());state.globalUnsub.forEach(fn=>fn());await signOut(auth);await clearDeviceHistory();$('#modal').close();location.reload();return;
    case 'toggle-mic':return toggleMic(button);
    case 'toggle-camera':return toggleCamera(button);
    case 'end-call':return endCall();
    case 'accept-call':{const call=window.ardyIncomingCall;$('#modal').close();if(call)await acceptCall(call);return;}
    case 'decline-call':{const call=window.ardyIncomingCall;if(call)await write(`ardyCalls/${call.id}`,{status:'declined'},{merge:true});$('#modal').close();return;}
  }
}
document.addEventListener('click',event=>{
  const button=event.target.closest('[data-action]');if(!button)return;
  if(button.tagName==='BUTTON')event.preventDefault();
  action(button.dataset.action,button).catch(showError);
});
document.addEventListener('submit',async event=>{
  const form=event.target;if(form.id==='composer')return sendMessage(event);
  event.preventDefault();
  try{
    if(form.id==='create-space-form')return createSpace(event);
    if(form.id==='join-space-form')return joinSpace(event);
    if(form.id==='new-dm-form')return createDM($('#friend-id').value.trim());
    if(form.id==='profile-form'){
      if(!ensureUser())return;
      const name=$('#profile-name').value.trim(),bio=$('#profile-bio').value.trim();if(!name)throw new Error('Give yourself a name first.');
      await write(`ardyUsers/${state.user.uid}`,{name,bio},{merge:true});state.profile={...state.profile,name,bio};renderUser();await updatePresence();toast('Looking like you. Profile saved.');
    }
    if(form.id==='edit-message-form'){
      if(!ensureUser())return;
      const text=$('#edit-text').value.trim();const m=state.messages.find(m=>m.id===form.dataset.id);
      if(!text&&!m?.attachments.length)throw new Error('A message needs a little something. Add text or delete it instead.');
      await write(messagePath(form.dataset.id),{text,editedAt:Date.now()},{merge:true});$('#modal').close();
    }
    if(form.id==='report-form'){
      if(!ensureUser())return;const m=state.messages.find(m=>m.id===form.dataset.id);
      await write(`ardyRooms/${state.roomId}/reports/${uid()}`,{reporterId:state.user.uid,messageId:m.id,channel:state.channel,reason:$('#report-reason').value,text:m.text,senderId:m.senderId,sentAt:Date.now()});$('#modal').close();toast('Report recorded for review. Thank you for looking out for others.');
    }
  }catch(error){showError(error);}
});
$('#composer').addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();sendMessage();}});
$('#message-input').addEventListener('input',event=>{
  const input=event.target;input.style.height='auto';input.style.height=Math.min(input.scrollHeight,160)+'px';
  if(state.user&&Date.now()-state.lastTyping>3000){state.lastTyping=Date.now();updatePresence(true);}
});
document.addEventListener('input',event=>{if(event.target.id==='message-search')searchResults(event.target.value);});
document.addEventListener('keydown',event=>{if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='k'){event.preventDefault();search();}if(event.key==='Escape'){setSidebar(false);$('#details').classList.remove('details-open');syncDetails();}});
window.addEventListener('resize',syncDetails);
for(const id of ['file-input','image-input'])$('#'+id).addEventListener('change',event=>{addFiles(event.target.files);event.target.value='';});
$('#modal').addEventListener('click',event=>{if(event.target===$('#modal')){const r=$('#modal').getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)$('#modal').close();}});
let dragDepth=0;
document.addEventListener('dragenter',e=>{if(e.dataTransfer?.types.includes('Files')){e.preventDefault();dragDepth++;document.body.classList.add('drop-active');}});
document.addEventListener('dragover',e=>{if(e.dataTransfer?.types.includes('Files'))e.preventDefault();});
document.addEventListener('dragleave',()=>{if(--dragDepth<=0)document.body.classList.remove('drop-active');});
document.addEventListener('drop',e=>{if(e.dataTransfer?.files.length){e.preventDefault();dragDepth=0;document.body.classList.remove('drop-active');addFiles(e.dataTransfer.files);}});
document.addEventListener('paste',e=>{if(e.target===$('#message-input')&&e.clipboardData?.files.length){e.preventDefault();addFiles(e.clipboardData.files);}});
function updateNetwork(){
  const online=navigator.onLine;
  $('#network-status').classList.toggle('offline',!online);
  $('#network-status').innerHTML=`<span class="status-dot"></span><span>${online?'Online':'Offline<span class="network-extra"> · Read-only</span>'}</span>`;
  if(!online){$('#connection-banner').textContent='You’re offline. Your visited conversations are here to read. Sending, uploads, and calls will return when you reconnect.';$('#connection-banner').classList.remove('hidden');}
  else if(!state.backendError)$('#connection-banner').classList.add('hidden');
  renderRoom();
}
window.addEventListener('offline',()=>{updateNetwork();renderUser();renderMembers();restoreOfflineArchive();endCall();});
window.addEventListener('online',async()=>{
  updateNetwork();
  if(state.offlineArchive){
    await auth.authStateReady();
    if(!auth.currentUser){state.user=null;state.profile=null;state.offlineArchive=false;state.messages=[];state.members=[];state.rooms=[];state.dms=[];await cacheSet('active-profile',null);renderUser();renderMessages();renderMembers();openLogin();}
    return;
  }
  if(state.user){await subscribeGlobal();await subscribeRoom();}
});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();state.installPrompt=e;});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){updatePresence();renderMembers();}});
setInterval(()=>{updatePresence();renderMembers();},30000);
function renderUser(){
  const p=state.profile;
  $('#login-top').classList.toggle('hidden',!!p);$('#profile-top').classList.toggle('hidden',!p);
  $('#profile-top').innerHTML=p?avatar(p):'';
  $('#user-name').textContent=p?p.name:'Your space awaits';
  $('#user-status').textContent=p?(!navigator.onLine?'Offline · Saved on this device':'Here for good company'):'Sign in to join in';
  $('#user-avatar').innerHTML=p?(p.photoURL?`<img src="${esc(safeURL(p.photoURL))}" alt="">`:esc(initials(p.name))):'Y';
  renderRoom();
}
async function subscribeGlobal(){
  state.globalUnsub.forEach(fn=>fn());state.globalUnsub=[];
  const userId=state.user.uid;
  state.rooms=await cacheGet(`${userId}:rooms`)||[];state.dms=await cacheGet(`${userId}:dms`)||[];renderChannels();
  if(!navigator.onLine)return;
  state.globalUnsub.push(onSnapshot(collection(db,'ardyUsers',userId,'rooms'),snap=>{
    state.rooms=snap.docs.map(d=>({id:d.id,...d.data()}));cacheSet(`${userId}:rooms`,state.rooms);renderChannels();
  },connectionError));
  state.globalUnsub.push(onSnapshot(query(collection(db,'ardyRooms'),where('memberIds','array-contains',userId),limit(100)),snap=>{
    state.dms=snap.docs.map(d=>({id:d.id,...d.data()}));cacheSet(`${userId}:dms`,state.dms);renderChannels();
  },connectionError));
  state.globalUnsub.push(watchIncomingCalls(userId,call=>{
    if(Date.now()-call.createdAt>60000)return;
    window.ardyIncomingCall=call;
    modal(`${call.fromName} is calling.`,`<p>A ${call.video?'video':'voice'} call, just for you. Accepting shares your ${call.video?'camera and microphone':'microphone'} with the caller.</p><button class="primary-button full-width" data-action="accept-call"><i data-lucide="phone"></i> Answer call</button><button class="secondary-button full-width" data-action="decline-call">Not right now</button>`);
  }));
}
let offlineRestore;
async function restoreOfflineArchive(){
  if(navigator.onLine||state.user&&!state.offlineArchive)return;
  if(offlineRestore)return offlineRestore;
  offlineRestore=(async()=>{
    const profile=await cacheGet('active-profile');
    if(!profile?.uid||navigator.onLine||state.user&&!state.offlineArchive)return;
    // This is a local archive identity, never an authenticated Firebase user.
    // ensureUser and write both independently prevent archive identities sending.
    state.user={uid:profile.uid};state.profile=profile;state.offlineArchive=true;
    renderUser();await subscribeGlobal();await subscribeRoom({scroll:true});
  })();
  try{await offlineRestore;}finally{offlineRestore=null;}
}
onAuthStateChanged(auth,async user=>{
  if(!user){
    if(!navigator.onLine){await restoreOfflineArchive();return;}
    state.user=null;state.profile=null;state.offlineArchive=false;await cacheSet('active-profile',null);
    clearRoomListeners();state.globalUnsub.forEach(fn=>fn());state.globalUnsub=[];state.rooms=[];state.dms=[];state.messages=[];state.members=[];renderUser();renderMessages();renderMembers();return;
  }
  state.user=user;state.offlineArchive=false;
  state.profile={uid:user.uid,name:(user.displayName||'Member').slice(0,48),photoURL:user.photoURL||'',bio:''};
  try{
    if(navigator.onLine){
      const profile=await getDoc(doc(db,'ardyUsers',user.uid));
      if(profile.exists())state.profile={uid:user.uid,...profile.data()};
      else await write(`ardyUsers/${user.uid}`,state.profile);
    }else{const cached=await cacheGet(`${user.uid}:profile`);if(cached)state.profile=cached;}
    await cacheSet(`${user.uid}:profile`,state.profile);
    await cacheSet('active-profile',state.profile);
    renderUser();await subscribeGlobal();await subscribeRoom({scroll:true});
    const code=new URLSearchParams(location.search).get('invite');
    if(code&&navigator.onLine)await joinSpace(null,code);
  }catch(error){renderUser();connectionError(error);}
});
iconsNow();renderChannels();renderMembers();updateNetwork();syncDetails();
restoreOfflineArchive();
if('serviceWorker' in navigator&&location.protocol!=='file:'){
  try{if(window.self===window.top&&!import.meta.env.DEV)navigator.serviceWorker.register(new URL('sw.js',document.baseURI),{scope:new URL('./',document.baseURI).pathname}).catch(()=>{});}catch{}
}
// Explicitly identified, in-app notices only. This is not background push.
let previousMessageIds=new Set();
const noticesObserver=new MutationObserver(()=>{
  const ids=new Set(state.messages.map(m=>m.id));const fresh=state.messages.filter(m=>!previousMessageIds.has(m.id)&&m.senderId!==state.user?.uid);
  if(previousMessageIds.size&&fresh.length&&state.muted===false&&document.visibilityState==='hidden')document.title=`(${fresh.length}) New message · Ardy`;
  previousMessageIds=ids;
});
noticesObserver.observe($('#messages'),{childList:true});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')document.title='Ardy · Your people, a little closer';});
