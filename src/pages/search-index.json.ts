import type { APIRoute } from "astro";
import { getNotes, getPosts, noteHref, postHref } from "../lib/content";
import { loadProjects } from "../lib/projects";

function plain(markdown: string) {
  return markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*]\([^)]*\)/g, " ")
    .replace(/[#>*_[\]()`~-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export const GET: APIRoute = async () => {
  const posts = await getPosts();
  const notes = await getNotes();
  const projects = await loadProjects();
  const items = [
    ...posts.map((post) => ({
      url: postHref(post.id),
      title: post.data.title,
      kind: "文章",
      text: `${post.data.description} ${plain(post.body ?? "")}`,
    })),
    ...notes.map((note) => ({
      url: noteHref(note.id),
      title: note.data.title ?? "短想法",
      kind: "短想法",
      text: plain(note.body ?? ""),
    })),
    ...projects.map((project) => ({
      url: `/projects#${project.slug}`,
      title: `${project.name}：${project.summary}`,
      kind: "项目",
      text: `${project.description} ${project.tags.join(" ")}`,
    })),
  ];
  return new Response(JSON.stringify({ items }), {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
};
