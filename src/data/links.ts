import linksData from "./links.json";

export interface FriendLink {
  name: string;
  url: string;
  avatar: string;
  description: string;
}

export const links: FriendLink[] = linksData as FriendLink[];
