# Jason Yan

写代码，学 AI，把过程记下来。

这是一个中文个人博客。静态输出，天空跟着访客的本地时间变，文字颜色自动保证对比度。仓库里的文章、项目、友链和「现在」都是示例，可以整段删掉再换成自己的。

## 本地运行

需要 Node.js 22。

```bash
pnpm install
pnpm dev
```

开发服务器默认在 <http://127.0.0.1:43123>。

搜索索引由 Pagefind 在构建时生成。`pnpm dev` 里如果没有这份索引，搜索会退回 `search-index.json`，中文仍然能搜到。要看和生产一致的搜索：

```bash
pnpm build
pnpm preview
```

在地址后面加 `?t=06:47`、`?t=12:04` 或 `?t=18:22` 可以冻住这一次打开时的天空，方便对设计稿。页头的天空控制可以改成自动、正午、午夜，或拖动一天里的时刻。选择记在本地，文字颜色仍按天空自动保证对比度。

玻璃边缘的折射、按压回弹和分段指示器的弹簧，做法来自 [glisse](https://github.com/0kzh/glisse)（MIT，Copyright (c) 2026 Kelvin Zhang）。这里只把手法移植到没有 React 的页面上：Chromium 会加一层边缘折射，Safari 和 Firefox 退回模糊和边缘高光。

## 构建

```bash
pnpm build
```

产物在 `dist/`。命令会先跑 Astro，再跑 Pagefind（`--force-language zh`）。

## 部署

站点地址是 https://yoonkee.com ，已经写在 `src/config.ts` 的 `url` 里。

Cloudflare 用 Workers Builds。根目录的 [`wrangler.jsonc`](wrangler.jsonc) 把构建结果发布成只含静态资源的 Worker（没有 Worker 脚本）。`assets.directory` 是 `./dist`。Astro 没有设置 `build.format`，默认是 `directory`，页面在 `dist/<路径>/index.html`；`trailingSlash` 是 `never`，所以 `html_handling` 用 `drop-trailing-slash`：不带末尾斜杠的地址直接返回页面，带斜杠的会跳过去。`not_found_handling` 是 `404-page`，未知路径用 Astro 生成的 `404.html`。

在 Cloudflare 的构建设置里填：

- 构建命令：`pnpm run build`
- 部署命令：`npx wrangler deploy`
- 环境变量：`NODE_VERSION=22`

`npx` 会临时拉取 wrangler，这个仓库不把它列为依赖。Pagefind 的文件会一起出现在 `dist/pagefind/`。

域名加在这个 Worker 的 Settings > Domains & Routes 里的 Custom domains。

Vercel 用构建命令 `pnpm run build`、输出目录 `dist`、Node 22。

## 你需要填的配置

只改 [`src/config.ts`](src/config.ts)。

| 字段 | 作用 | 现在的占位 |
| --- | --- | --- |
| `url` | 域名，带协议，不带末尾斜杠 | `https://yoonkee.com` |
| `author.github` | GitHub 用户名。项目卡片和仓库链接用它 | `jasonyan` |
| `author.email` / `social` | 关于页和友链页的联系方式 | `hello@example.com` |
| `giscus.repo` | `用户名/仓库` | 空，评论不加载 |
| `giscus.repoId` | Giscus 给出的 repo id | 空 |
| `giscus.category` | 讨论分类名 | 空 |
| `giscus.categoryId` | 讨论分类 id | 空 |
| `umami.scriptUrl` | Umami 脚本地址 | 空，不注入 |
| `umami.websiteId` | Umami 站点 id | 空 |
| `newsletter.action` | 邮件订阅表单的第三方地址，例如 Buttondown | 空，表单禁用 |

Giscus 的四个 id 在 <https://giscus.app> 选好仓库后复制。四个都有值时，文章页滚到评论区才加载脚本，主题跟着当前文字颜色走（浅色文字用 dark，深色文字用 light）。

Umami 只有 `scriptUrl` 和 `websiteId` 都填了才注入，并且尊重 `Do Not Track`。脚本上还有 `data-do-not-track="true"`。

邮件表单是普通 POST，站点不保存邮箱。`action` 为空时按钮禁用，并说明去哪填。

构建时会请求 `https://api.github.com/repos/<用户名>/<仓库>` 更新星标。不需要 token。离线、超时或仓库不存在时，用 [`src/data/projects.ts`](src/data/projects.ts) 里写好的数字，构建不会因此失败。

## 怎么写一篇文章

```bash
pnpm new my-first-note
```

会在 `src/content/posts/my-first-note.md` 放一份带 frontmatter 的草稿（`draft: true`）。草稿不会进列表、RSS 和站点地图。写完把 `draft` 改成 `false`，或删掉这一行。

```yaml
---
title: 标题
description: 给搜索结果和摘要用的一两句。
date: 2026-11-28
category: notes        # notes | agent | tools | project
tags:
  - 笔记
draft: true
---
```

约定：

- 普通文章用 `.md`。需要组件时用 `.mdx`，参考 `markdown-conventions.mdx`。
- 代码块写上语言。需要行号时在语言后面加 `ln`。
- 图片放在 `public/`，写上宽高。Markdown 图片的 title 会变成图注。
- 脚注用 `[^id]`。
- 短想法放 `src/content/notes/`，可以没有标题。
- 「现在」改 `src/content/pages/now.md`。
- 项目改 `src/data/projects.ts`。类别是 `video`、`web`、`agent`、`tool`。视频项目填 `poster`、`video` 和 `duration`，播放器在点击后才加载。
- 友链改 `src/data/links.ts`。

分类名在 `src/config.ts` 的 `categories`。

## 页面

首页、项目、文章（含目录、上一篇下一篇、复制代码、阅读进度）、归档、分类、标签、关于、友链、现在、短想法、订阅、搜索（⌘K / Ctrl+K）、404。

另外有：

- `/rss.xml` 全文
- `/feed.json`
- `/sitemap-index.xml`
- `/robots.txt`
- 每篇文章一张 `/og/posts/<slug>.png`

文字颜色可以在导航右侧切换：自动、浅色文字、深色文字。选择记在 `localStorage` 的 `ink-pref`，脚本放在 `<head>` 里同步执行，避免闪一下。

## 字体

优先使用系统里的苹方、冬青黑体、SF。没有这些字体时，用仓库里的 Noto Sans SC 子集（GB2312 一级汉字加常用标点，400 和 700 两个字重）：

- 网页：`public/fonts/*.woff2`
- 构建 OG 图：`assets/fonts/*.ttf`

没有做 preload。在已经有苹方或系统黑体的设备上，preload 会多下一份用不到的字体。如果要把网页字体当成第一选择，再在基础布局的 `<head>` 里加上：

```html
<link rel="preload" href="/fonts/noto-sans-sc-700.woff2" as="font" type="font/woff2" crossorigin />
```

新文章如果用到子集里没有的生僻字，正文会落到下一种系统字体。OG 图可能缺字。需要扩大子集时，用完整的 Noto Sans SC，对 `public/fonts` 和 `assets/fonts` 重新做 `pyftsubset`。

## 已经核对过的

在本机构建通过。Pagefind 用「框架」能搜到中文文章。RSS 有 10 篇全文，站点地图不含 OG 图。Headless Chrome 在 1440×900 和 390×844、时间冻在 06:47 / 12:04 / 18:22，覆盖了首页、文章、项目、归档、标签、关于、404 和搜索框，没有控制台错误。文字对天空和卡片的对比度不低于 4.5:1。

Lighthouse（移动端，`?t=12:04`）：首页和示例文章的性能、无障碍、SEO 都是 100。

## 限制

- 示例仓库名不会真的存在，星标会停在数据文件里的数字，直到你换成自己的仓库。
- 评论、统计、邮件订阅在填配置之前都是关闭的。
- 视频文件是两秒纯色占位，只为了把 `<video>` 和 poster 的懒加载接上。换成真实文件时保持路径即可。
- 天空是 10 个 OKLab 关键帧。黎明、正午、傍晚对着设计稿调过；两个关键帧之间如果亮度会掉进对比度不够的区间，颜色会被推亮或推暗，保证文字始终可读。
