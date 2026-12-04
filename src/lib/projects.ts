import { site } from "../config";
import { projects, type Project } from "../data/projects";

export interface LiveProject extends Project {
  repoSlug: string;
  href: string;
}

function normalizeRepo(rawRepo: string, customUrl?: string) {
  const clean = (rawRepo || "").trim();
  if (/^https?:\/\/github\.com\/([^/]+\/[^/]+?)(?:\.git|\/)?$/i.test(clean)) {
    const m = /^https?:\/\/github\.com\/([^/]+\/[^/]+?)(?:\.git|\/)?$/i.exec(clean)!;
    return { repoSlug: m[1], href: customUrl || `https://github.com/${m[1]}`, isGithub: true };
  }
  if (/^https?:\/\//i.test(clean)) {
    return { repoSlug: clean.replace(/^https?:\/\//i, ""), href: customUrl || clean, isGithub: false };
  }
  if (clean.includes("/")) {
    return { repoSlug: clean, href: customUrl || `https://github.com/${clean}`, isGithub: true };
  }
  const slug = site.author.github ? `${site.author.github}/${clean}` : clean;
  return { repoSlug: slug, href: customUrl || `https://github.com/${slug}`, isGithub: Boolean(site.author.github && clean) };
}

async function withStars(project: Project): Promise<LiveProject> {
  const { repoSlug, href, isGithub } = normalizeRepo(project.repo, project.url);
  const live: LiveProject = { ...project, repoSlug, href, stars: project.stars ?? 0 };
  if (!isGithub) return live;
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
