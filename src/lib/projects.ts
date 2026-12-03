import { site } from "../config";
import { projects, type Project } from "../data/projects";

export interface LiveProject extends Project {
  repoSlug: string;
  href: string;
}

async function withStars(project: Project): Promise<LiveProject> {
  const repoSlug = `${site.author.github}/${project.repo}`;
  const href = `https://github.com/${repoSlug}`;
  const live: LiveProject = { ...project, repoSlug, href, stars: project.stars };
  if (!site.author.github) return live;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 2500);
  try {
    const response = await fetch(`https://api.github.com/repos/${repoSlug}`, {
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "jason-yan-blog",
      },
      signal: ctrl.signal,
    });
    if (!response.ok) return live;
    const data = (await response.json()) as { stargazers_count?: number };
    if (typeof data.stargazers_count === "number") live.stars = data.stargazers_count;
  } catch {
    /* 离线、超时或仓库还不存在时，用数据文件里的数字。 */
  } finally {
    clearTimeout(timer);
  }
  return live;
}

let pending: Promise<LiveProject[]> | undefined;

export function loadProjects() {
  pending ??= Promise.all(projects.map((project) => withStars(project)));
  return pending;
}
