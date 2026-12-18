import { parse } from "@babel/parser";
import { readFileSync } from "node:fs";

const html = readFileSync("index.html", "utf8");
const scripts = [...html.matchAll(/<script\b[^>]*type=["']text\/babel["'][^>]*>([\s\S]*?)<\/script>/gi)];

if (scripts.length === 0) {
  throw new Error("No inline Babel/JSX application script was found in index.html");
}

for (const [index, match] of scripts.entries()) {
  parse(match[1], {
    sourceType: "script",
    plugins: ["jsx", "optionalChaining", "nullishCoalescingOperator"],
  });
  process.stdout.write(`Parsed inline JSX script ${index + 1}/${scripts.length}\n`);
}
