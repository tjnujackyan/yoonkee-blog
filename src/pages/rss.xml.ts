import rss from "@astrojs/rss";
import type { APIRoute } from "astro";
import { site } from "../config";
import { getPosts, postHref } from "../lib/content";

export const GET: APIRoute = async (context) => {
  const posts = await getPosts();
  return rss({
    title: site.title,
    description: site.description,
    site: context.site ?? site.url,
    xmlns: { atom: "http://www.w3.org/2005/Atom" },
    customData: "<language>zh-CN</language>",
    items: posts.map((post) => {
      const html = (post as { rendered?: { html?: string } }).rendered?.html;
      return {
        title: post.data.title,
        description: post.data.description,
        pubDate: post.data.date,
        link: postHref(post.id),
        categories: post.data.tags,
        content: html || `<p>${post.data.description}</p>`,
      };
    }),
  });
};
