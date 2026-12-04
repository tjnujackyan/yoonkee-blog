import siteData from "./data/site.json";

/**
 * 全站站点配置（数据源位于 src/data/site.json，可直接通过 /admin「站点设置」可视化修改保存）。
 */
export const site = siteData;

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
