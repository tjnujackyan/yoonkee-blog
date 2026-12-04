import { defineConfig } from "astro/config";
import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import { satteri } from "@astrojs/markdown-satteri";
import { site } from "./src/config";
import { lineNumberTransformer, mediaPlugin } from "./src/lib/markdown";

export default defineConfig({
  site: site.url,
  output: "static",
  compressHTML: true,
  trailingSlash: "never",
  build: {
    inlineStylesheets: "always",
  },
  integrations: [
    mdx(),
    sitemap({
      filter: (page) => !/\/og\/|\/admin(?:\/|$)|\/motion\/?$|search-index\.json|rss\.xml|feed\.json|robots\.txt/.test(page),
    }),
  ],
  markdown: {
    processor: satteri({
      features: {
        smartPunctuation: false,
        gfm: {
          footnotes: {
            label: "注",
            backContent: "↩",
            backLabel: "回到正文 {reference}",
          },
        },
      },
      hastPlugins: [mediaPlugin()],
    }),
    shikiConfig: {
      themes: {
        light: "github-light-high-contrast",
        dark: "github-dark-high-contrast",
      },
      defaultColor: false,
      wrap: false,
      transformers: [lineNumberTransformer()],
    },
  },
  server: {
    host: "127.0.0.1",
    port: 43123,
  },
});
