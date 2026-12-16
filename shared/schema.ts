// Firestore data contract. No email addresses are exposed in public profiles.
export interface Profile {
  uid: string;
  name: string;
  photoURL: string;
  bio: string;
  // Additive: all fields below are optional for existing four-field profiles.
  pronouns?: string;
  status?: string;
  availability?: "online" | "away" | "busy" | "invisible";
  location?: string;
  website?: string;
  interests?: string[];
  accent?: string;
  banner?: "copper" | "ember" | "ocean" | "forest" | "moon" | "rose";
  bannerURL?: string;
  avatarShape?: "circle" | "squircle";
  frame?: "none" | "ring" | "glow" | "copper" | "pulse" | "aurora" | "orbit" | "comet" | "nebula" | "stardust" | "fire" | "frost" | "prism";
  nameStyle?: "sans" | "serif";
  effect?: "none" | "aurora";
}
export interface Room {
  name: string;
  description: string;
  ownerId: string;
  public: boolean;
  type: "community" | "group" | "dm";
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
