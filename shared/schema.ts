// Firestore data contract. No email addresses are exposed in public profiles.
export interface Profile {
  uid: string;
  name: string;
  photoURL: string;
  bio: string;
}
export interface Room {
  name: string;
  description: string;
  ownerId: string;
  public: boolean;
  type: 'community' | 'group' | 'dm';
  memberIds: string[];
  inviteCode: string;
}
export interface Attachment {
  name: string;
  type: string;
  size: number;
  path: string;
  url: string;
}
export interface Message {
  senderId: string;
  senderName: string;
  senderPhoto: string;
  text: string;
  sentAt: number;
  attachments: Attachment[];
  reply: { id: string; name: string; text: string } | null;
  deleted: boolean;
}
// ardyRooms/{roomId}/channels/{channelId}/messages/{messageId}
// ardyRooms/{roomId}/members/{uid}
// ardyUsers/{uid}/rooms/{roomId}; ardyUsers/{uid}/saved/{messageId}
// ardyInvites/{code}; ardyCalls/{callId}/candidates/{candidateId}
