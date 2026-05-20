/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface AICharacter {
  id: string;
  name: string;
  phoneNumber: string;
  profilePic: string;
  description: string;
  personality: string;
  lastMessage?: string;
  lastMessageTime?: string;
  isPinned?: boolean;
}

export interface Message {
  id: string;
  senderId: 'user' | string; // character id
  text: string;
  image?: string; // base64 string
  timestamp: string;
  status: 'sent' | 'delivered' | 'read';
}

export interface UserProfile {
  name: string;
  profilePic: string;
  description: string;
}

export interface Group {
  id: string;
  name: string;
  profilePic: string;
  description: string;
  memberIds: string[]; // ids of AICharacter
  lastMessage?: string;
  lastMessageTime?: string;
  isPinned?: boolean;
  isGame?: boolean;
  storyPrompt?: string;
}

export interface FeedPost {
  id: string;
  authorId: string; // 'user' or character id
  text: string;
  image?: string;
  timestamp: string;
  likes?: number;
  userLiked?: boolean;
}

export interface ChatState {
  userProfile: UserProfile;
  characters: AICharacter[];
  groups: Group[];
  messages: Record<string, Message[]>; // id (character or group) -> messages
}
