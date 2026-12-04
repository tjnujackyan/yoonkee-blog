import projectsData from "./projects.json";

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
  /** 仓库名（可写 repo、owner/repo 或完整链接）。 */
  repo: string;
  stars: number;
  language: string;
  featured?: boolean;
  poster: string;
  video?: string;
  duration?: string;
  url?: string;
}

export const projectFilters = [
  { id: "all", label: "全部" },
  { id: "video", label: "视频演示" },
  { id: "web", label: "Web" },
  { id: "agent", label: "AI-Agent" },
  { id: "tool", label: "工具" },
] as const;

export const projects: Project[] = projectsData as Project[];

export function projectCategoryLabel(id: ProjectCategory | "all") {
  return projectFilters.find((item) => item.id === id)?.label ?? id;
}
