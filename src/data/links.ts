export interface FriendLink {
  name: string;
  url: string;
  avatar: string;
  description: string;
}

/** 六条都是占位。换掉这个数组即可，不要链到不存在的真人站点却装作认识。 */
export const links: FriendLink[] = [
  {
    name: "北窗笔记",
    url: "https://bei-window.example",
    avatar: "/avatars/bei.svg",
    description: "示例友链。一个人慢慢写编译器和菜谱。",
  },
  {
    name: "慢半拍实验室",
    url: "https://half-beat.example",
    avatar: "/avatars/beat.svg",
    description: "示例友链。实验记录比结论多。",
  },
  {
    name: "纸上编译",
    url: "https://paper-cc.example",
    avatar: "/avatars/paper.svg",
    description: "示例友链。把类型错误写成能读的句子。",
  },
  {
    name: "周日重构",
    url: "https://sunday-refactor.example",
    avatar: "/avatars/sunday.svg",
    description: "示例友链。只在周日动架构，平日修 bug。",
  },
  {
    name: "本地先验",
    url: "https://local-prior.example",
    avatar: "/avatars/prior.svg",
    description: "示例友链。模型尽量留在自己的机器上。",
  },
  {
    name: "未命名草稿",
    url: "https://untitled-draft.example",
    avatar: "/avatars/draft.svg",
    description: "示例友链。大部分文章停在第三段。",
  },
];
