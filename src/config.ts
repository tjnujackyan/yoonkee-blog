/**
 * 全站只改这一份。
 * 带 example、your- 或留空的值都是占位，上线前换成你自己的。
 * 不要把密钥写进这个文件；Umami / Giscus / 订阅用的是公开的站点 id。
 */
export const site = {
  title: "Jason Yan",
  tagline: "写代码，学 AI，把过程记下来。",
  description:
    "我是一名程序员，正在从零学习 AI。这里记录 LLM 与 Agent 实验、TypeScript 与 Python 笔记，也放我在 GitHub 上做的小项目。",
  /** 带协议、不带末尾斜杠。站点地图、规范链接和 OG 都用它。 */
  url: "https://yoonkee.com",
  lang: "zh-CN",
  author: {
    name: "Jason Yan",
    /** 换成你的 GitHub 用户名。示例文章和项目里的仓库名也会跟着变。 */
    github: "tjnujackyan",
    email: "hello@example.com",
    initials: "JY",
    /** 关于页和首页用的自我介绍。 */
    bio: "我是一名程序员，正在从零学习 AI。这里记录 LLM 与 Agent 实验、TypeScript 与 Python 笔记，也放我在 GitHub 上做的小项目。",
    location: "某个时区里的书桌",
  },
  social: {
    github: "https://github.com/tjnujackyan",
    email: "mailto:hello@example.com",
  },
  /**
   * 留空则文章页不加载评论。
   * https://giscus.app 选好仓库后，把 repo / repoId / category / categoryId 填进来。
   */
  giscus: {
    repo: "tjnujackyan/yoonkee-blog",
    repoId: "R_kgDOWFZh9g",
    category: "Announcements",
    categoryId: "DIC_kwDOWFZh9s4DMkWC",
    mapping: "pathname",
    lang: "zh-CN",
  },
  /**
   * 两个都填上才会注入脚本，并且尊重浏览器的 Do Not Track。
   * scriptUrl 例：https://cloud.umami.is/script.js
   */
  umami: {
    scriptUrl: "",
    websiteId: "",
  },
  /**
   * 邮件订阅表单的 action。留空则表单禁用。
   * Buttondown 例：https://buttondown.com/api/emails/embed-subscribe/你的用户名
   */
  newsletter: {
    action: "",
    emailField: "email",
  },
  nav: [
    { href: "/", label: "首页" },
    { href: "/projects", label: "项目" },
    { href: "/posts", label: "文章" },
    { href: "/about", label: "关于" },
  ],
} as const;

export const categories = [
  {
    id: "notes",
    label: "学习笔记",
    description: "TypeScript、Python，还有读论文时真正留下来的部分。",
  },
  {
    id: "agent",
    label: "Agent 实验",
    description: "把循环拆开。框架能跑通示例的时候，我通常还不知道它在做什么。",
  },
  {
    id: "tools",
    label: "工具",
    description: "用过一阵、还打算继续用的东西。只写自己踩过的部分。",
  },
  {
    id: "project",
    label: "项目记录",
    description: "仓库背后的决定，不是 README 的另一种写法。",
  },
] as const;

export type CategoryId = (typeof categories)[number]["id"];

export function categoryLabel(id: string) {
  return categories.find((item) => item.id === id)?.label ?? id;
}

export function absoluteUrl(path = "/") {
  const base = site.url.replace(/\/$/, "");
  if (!path || path === "/") return base + "/";
  return base + (path.startsWith("/") ? path : `/${path}`);
}
