export type ProjectCategory = "video" | "web" | "agent" | "tool";

export interface Project {
  slug: string;
  name: string;
  /** 项目页标题冒号后面的那半句。 */
  summary: string;
  /** 首页精选卡片上的大标题。 */
  title: string;
  description: string;
  category: ProjectCategory;
  tags: string[];
  /** 仓库名，不含用户名。用户名来自 src/config.ts。 */
  repo: string;
  stars: number;
  language: string;
  featured?: boolean;
  poster: string;
  video?: string;
  duration?: string;
}

export const projectFilters = [
  { id: "all", label: "全部" },
  { id: "video", label: "视频演示" },
  { id: "web", label: "Web" },
  { id: "agent", label: "AI-Agent" },
  { id: "tool", label: "工具" },
] as const;

export const projects: Project[] = [
  {
    slug: "local-rag-notes",
    name: "local-rag-notes",
    summary: "本地笔记问答",
    title: "本地笔记问答助手",
    description: "在本机用小模型检索并回答自己的笔记。",
    category: "agent",
    tags: ["Python", "SQLite", "Ollama"],
    repo: "local-rag-notes",
    stars: 128,
    language: "Python",
    featured: true,
    poster: "/posters/local-rag.svg",
  },
  {
    slug: "pr-janitor",
    name: "pr-janitor",
    summary: "Agent 自动整理 PR",
    title: "Agent 自动整理 PR",
    description: "给 PR 自动写摘要、打标签、提醒缺失测试。",
    category: "video",
    tags: ["TypeScript", "GitHub API"],
    repo: "pr-janitor",
    stars: 86,
    language: "TypeScript",
    featured: true,
    poster: "/posters/pr-janitor.svg",
    video: "/media/pr-janitor.mp4",
    duration: "02:36",
  },
  {
    slug: "devlog-ui",
    name: "devlog-ui",
    summary: "提交记录变时间线",
    title: "提交记录变时间线",
    description: "把 GitHub 提交渲染成可筛选的开发日志页面。",
    category: "web",
    tags: ["Next.js", "Tailwind"],
    repo: "devlog-ui",
    stars: 41,
    language: "TypeScript",
    poster: "/posters/devlog-ui.svg",
  },
  {
    slug: "agent-loop",
    name: "agent-loop",
    summary: "六十行的工具调用循环",
    title: "六十行的工具调用循环",
    description: "一篇文章里的示例，拆成可以自己改的仓库。演示很短。",
    category: "video",
    tags: ["TypeScript", "Agent"],
    repo: "agent-loop",
    stars: 37,
    language: "TypeScript",
    poster: "/posters/agent-loop.svg",
    video: "/media/agent-loop.mp4",
    duration: "01:12",
  },
  {
    slug: "margin",
    name: "margin",
    summary: "给长文留一条边注",
    title: "给长文留一条边注",
    description: "读自己的笔记时，在段落旁写下还没想清楚的问题。",
    category: "web",
    tags: ["Astro", "TypeScript"],
    repo: "margin",
    stars: 22,
    language: "TypeScript",
    poster: "/posters/margin.svg",
  },
  {
    slug: "shelf",
    name: "shelf",
    summary: "把零散脚本收成一个命令",
    title: "把零散脚本收成一个命令",
    description: "学习时随手写的小工具，现在用一个入口调用。",
    category: "tool",
    tags: ["Python"],
    repo: "shelf",
    stars: 19,
    language: "Python",
    poster: "/posters/shelf.svg",
  },
];

export function projectCategoryLabel(id: ProjectCategory | "all") {
  return projectFilters.find((item) => item.id === id)?.label ?? id;
}
