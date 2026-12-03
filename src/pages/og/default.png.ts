import type { APIRoute } from "astro";
import { renderOg } from "../../lib/og";

export const GET: APIRoute = async () => {
  const png = await renderOg({ title: "写代码，学 AI，把过程记下来。" });
  return new Response(png, {
    headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=31536000, immutable" },
  });
};
