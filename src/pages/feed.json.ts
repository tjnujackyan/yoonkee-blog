import type { APIRoute } from "astro";
import { site } from "../config";
import { getPosts, postHref } from "../lib/content";

export const GET: APIRoute = async () => {
  const posts = await getPosts();
  const body = {
    version: "https://jsonfeed.org/version/1.1",
    title: site.title,
    home_page_url: site.url,
    feed_url: new URL("/feed.json", site.url).href,
    description: site.description,
    language: "zh-CN",
    authors: [{ name: site.author.name, url: site.social.github }],
    items: posts.map((post) => {
      const html = (post as { rendered?: { html?: string } }).rendered?.html;
      return {
        id: new URL(postHref(post.id), site.url).href,
        url: new URL(postHref(post.id), site.url).href,
        title: post.data.title,
        summary: post.data.description,
        content_html: html || `<p>${post.data.description}</p>`,
        date_published: post.data.date.toISOString(),
        tags: post.data.tags,
      };
    }),
  };
  return new Response(JSON.stringify(body, null, 2), {
    headers: { "Content-Type": "application/feed+json; charset=utf-8" },
  });
};
