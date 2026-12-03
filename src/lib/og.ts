import { readFileSync } from "node:fs";
import path from "node:path";
import satori from "satori";
import { Resvg } from "@resvg/resvg-js";

const fontDir = path.join(process.cwd(), "assets/fonts");
const regular = readFileSync(path.join(fontDir, "noto-sans-sc-400.ttf"));
const bold = readFileSync(path.join(fontDir, "noto-sans-sc-700.ttf"));

const fonts = [
  { name: "Noto Sans SC", data: regular, weight: 400 as const, style: "normal" as const },
  { name: "Noto Sans SC", data: bold, weight: 700 as const, style: "normal" as const },
];

function breakable(text: string) {
  return [...text].join("\u200b");
}

export async function renderOg(input: { title: string; kicker?: string; detail?: string }) {
  const title = input.title.trim();
  const size = title.length > 28 ? 46 : title.length > 18 ? 56 : 64;
  const svg = await satori(
    {
      type: "div",
      props: {
        style: {
          width: "1200px",
          height: "630px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px",
          backgroundImage: "linear-gradient(165deg, #d7eefc 0%, #9ed4f6 48%, #c5e4f8 100%)",
          color: "#1c1916",
          fontFamily: "Noto Sans SC",
        },
        children: [
          {
            type: "div",
            props: {
              style: { display: "flex", alignItems: "center", gap: "14px", fontSize: "28px", fontWeight: 700 },
              children: [
                {
                  type: "div",
                  props: {
                    style: {
                      width: "48px",
                      height: "48px",
                      borderRadius: "999px",
                      background: "#1c1916",
                      color: "#fbf7f2",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "18px",
                    },
                    children: "JY",
                  },
                },
                { type: "div", props: { style: { display: "flex" }, children: "Jason Yan" } },
              ],
            },
          },
          {
            type: "div",
            props: {
              style: {
                display: "flex",
                flexDirection: "column",
                gap: "18px",
                maxWidth: "1000px",
              },
              children: [
                input.kicker
                  ? {
                      type: "div",
                      props: {
                        style: { display: "flex", fontSize: "24px", fontWeight: 400, opacity: 0.72 },
                        children: input.kicker,
                      },
                    }
                  : null,
                {
                  type: "div",
                  props: {
                    style: {
                      display: "flex",
                      fontSize: `${size}px`,
                      fontWeight: 700,
                      lineHeight: 1.18,
                      letterSpacing: "-0.03em",
                    },
                    children: breakable(title),
                  },
                },
              ].filter(Boolean),
            },
          },
          {
            type: "div",
            props: {
              style: { display: "flex", fontSize: "26px", opacity: 0.75 },
              children: input.detail ?? "写代码，学 AI，把过程记下来。",
            },
          },
        ],
      },
    },
    { width: 1200, height: 630, fonts },
  );
  const png = new Resvg(svg, { fitTo: { mode: "width", value: 1200 } }).render().asPng();
  return png;
}
