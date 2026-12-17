"use strict";
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "../..");
const port = Number(process.env.PORT || 3000);
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
if (!supabaseUrl || !supabaseKey) throw new Error("Browser tests require disposable local Supabase credentials.");
const server = http.createServer((request, response) => {
  const pathname = new URL(request.url, `http://127.0.0.1:${port}`).pathname;
  if (pathname === "/credo-test-config.js") {
    response.writeHead(200, { "content-type": "application/javascript; charset=utf-8", "cache-control": "no-store" });
    response.end(`window.CREDO_SUPABASE_CONFIG = ${JSON.stringify({ url: supabaseUrl, key: supabaseKey })};`);
    return;
  }
  const requested = pathname === "/" ? "/index.html" : pathname;
  const target = path.resolve(root, `.${requested}`);
  if (!target.startsWith(root + path.sep) || !fs.existsSync(target) || !fs.statSync(target).isFile()) {
    response.writeHead(404); response.end("Not found"); return;
  }
  let body = fs.readFileSync(target);
  if (target === path.join(root, "index.html")) {
    let html = body.toString("utf8");
    html = html.replace('<script src="./identity-auth.js"></script>', '<script src="/credo-test-config.js"></script>\n<script src="./identity-auth.js"></script>');
    body = Buffer.from(html);
  }
  response.writeHead(200, { "content-type": target.endsWith(".html") ? "text/html; charset=utf-8" : "application/javascript; charset=utf-8", "cache-control": "no-store" });
  response.end(body);
});
server.listen(port, "127.0.0.1", () => process.stdout.write(`Credo browser test server listening on ${port}\n`));
