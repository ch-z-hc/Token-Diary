const http = require("node:http");
const path = require("node:path");
const { load } = require("./config.cjs");
const { DIR, read, today } = require("./core.cjs");
const view = require("./view.cjs");
const heatmap = require("./heatmap.cjs");
const esc = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const validDate = (date) =>
  /^\d{4}-\d{2}-\d{2}$/.test(date) &&
  !Number.isNaN(Date.parse(date + "T12:00:00Z")) &&
  new Date(date + "T12:00:00Z").toISOString().slice(0, 10) === date;
const faviconSvg =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#1867c0"/><rect x="7" y="16" width="4" height="9" rx="1.5" fill="#fff"/><rect x="14" y="11" width="4" height="14" rx="1.5" fill="#fff"/><rect x="21" y="7" width="4" height="18" rx="1.5" fill="#48a9a6"/></svg>';
const css = `:root{color-scheme:light;--font-sans:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;--font-ui:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;--bg:#fff;--surface-soft:#f5f6f8;--soft:rgba(24,103,192,.08);--ink:rgba(33,33,33,.87);--muted:rgba(33,33,33,.68);--subtle:#696969;--rule:rgba(0,0,0,.08);--border:rgba(0,0,0,.14);--hover:rgba(0,0,0,.04);--link:#1867c0;--link-dark:#1f5592;--secondary:#48a9a6;--ok:#216e39;--ok-bg:#edf6ef;--warn:#87600d;--warn-bg:#fdf6e7;--err:#b3261e;--err-bg:#fdeceb;--ease-out:cubic-bezier(0.22,1,0.36,1);--ease-in-out:cubic-bezier(0.4,0,0.2,1);--dur-press:90ms;--dur-fast:150ms;--dur-base:220ms}*,*::before,*::after{box-sizing:border-box}@keyframes ai-fade-in{from{opacity:0}to{opacity:1}}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.7 var(--font-sans);-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}::selection{background:rgba(24,103,192,.16)}header{position:sticky;top:0;z-index:20;background:var(--bg);border-bottom:1px solid var(--border);box-shadow:0 2px 12px rgba(33,33,33,.04)}.header-inner{display:flex;gap:12px;flex-wrap:wrap;justify-content:space-between;align-items:center;max-width:900px;min-height:60px;margin:auto;padding:0 24px}.header-inner>a{color:#212121;font-family:var(--font-sans);font-size:18px;font-weight:600;letter-spacing:-.01em;transition:opacity var(--dur-fast) var(--ease-in-out)}header nav{display:flex;align-items:center;gap:4px}header nav a{display:inline-flex;align-items:center;min-height:40px;padding:0 12px;border-radius:6px;color:var(--muted);font-size:14px;font-weight:500}header nav a[aria-current="page"]{color:var(--link);background:var(--soft)}a{color:var(--link);text-decoration:none;transition:color var(--dur-fast) var(--ease-in-out),background-color var(--dur-fast) var(--ease-in-out),border-color var(--dur-fast) var(--ease-in-out),transform var(--dur-press) var(--ease-out)}@media(hover:hover){.header-inner>a:hover{text-decoration:none;opacity:.75}header nav a:hover{background:var(--hover);color:#212121;text-decoration:none}header nav a[aria-current="page"]:hover{background:rgba(24,103,192,.12);color:var(--link)}a:hover{color:var(--link-dark);text-decoration:underline}}:focus-visible{outline:2px solid var(--link);outline-offset:2px}main{max-width:900px;margin:auto;padding:32px 24px 64px}h1,h2,h3{font-family:var(--font-sans);color:#212121}.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}.summary-picker>label{display:block;font-size:20px}.summary-controls{display:flex;gap:10px;align-items:center}.summary-controls input{flex:1;min-width:0;min-height:44px;border:1px solid var(--border);border-radius:6px;padding:8px 12px;background:#fff;color:var(--ink);font:15px var(--font-ui);font-variant-numeric:tabular-nums;transition:border-color var(--dur-fast) var(--ease-in-out),box-shadow var(--dur-fast) var(--ease-in-out)}.summary-controls input:focus{border-color:var(--link);box-shadow:0 0 0 3px rgba(24,103,192,.12)}.summary-controls button{min-height:44px;border:1px solid rgba(24,103,192,.28);background:var(--soft);color:var(--link);font:500 14px var(--font-sans);padding:0 18px;cursor:pointer;border-radius:6px;transition:background-color var(--dur-fast) var(--ease-in-out),border-color var(--dur-fast) var(--ease-in-out),color var(--dur-fast) var(--ease-in-out),transform var(--dur-press) var(--ease-out)}@media(hover:hover){.summary-controls button:hover{background:rgba(24,103,192,.14);border-color:rgba(24,103,192,.45);color:var(--link-dark)}}.summary-controls button:active{transform:scale(0.97)}.hint{color:var(--muted);font-size:13px}.intro{text-align:center;color:var(--muted);margin:12px 0 28px}.home-links{display:flex;justify-content:center;flex-wrap:wrap;gap:12px;margin:28px 0}.home-links a{display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border:1px solid var(--border);border-radius:6px;font-size:14px;font-weight:500}@media(hover:hover){.home-links a:hover{background:var(--soft);border-color:rgba(24,103,192,.35);text-decoration:none}}.home-links a:active{transform:scale(0.97)}.home-total{text-align:center;font-family:var(--font-ui);font-variant-numeric:tabular-nums;font-size:clamp(28px,4vw,36px);font-weight:600;color:#212121;margin:24px 0 32px}.home-total small{font:13px var(--font-sans);font-weight:400;display:block;color:var(--muted);margin-top:4px}@media(max-width:600px){main{padding:24px 16px 48px}.header-inner{min-height:55px;padding:0 16px}.summary-controls input{font-size:16px}.intro{margin:4px 0 20px}}@media(prefers-reduced-motion:reduce){*,*::before,*::after,::backdrop{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}}`;
function layout(body, options = false) {
  const { home, pathname } =
    typeof options === "object" && options !== null
      ? options
      : { home: Boolean(options), pathname: options ? "/" : "" };
  const nav = [
    ["/ai/", "Usage"],
    ["/ai/status/", "Status"],
  ]
    .map(
      ([href, label]) =>
        `<a href="${href}"${pathname === href ? ' aria-current="page"' : ""}>${label}</a>`,
    )
    .join("");
  return (
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="theme-color" content="#ffffff"><link rel="icon" type="image/svg+xml" href="/favicon.svg"><title>Token-Diary</title><style>' +
    css +
    (home ? heatmap.CSS : "") +
    '</style></head><body><header><div class="header-inner"><a href="/">Token-Diary</a><nav aria-label="Main navigation">' +
    nav +
    "</nav></div></header><main>" +
    body +
    "</main></body></html>"
  );
}
function createServer(config = load()) {
  return http.createServer((req, res) => {
    const host = req.headers.host || "";
    if (!/^(?:127\.0\.0\.1|localhost):\d+$/.test(host)) {
      res.writeHead(403);
      res.end("Local access only");
      return;
    }
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
    );
    try {
      if (req.method !== "GET" && req.method !== "HEAD") {
        res.writeHead(405, { Allow: "GET, HEAD" });
        res.end();
        return;
      }
      const url = new URL(req.url, "http://" + host);
      const date = url.searchParams.get("date") || today();
      if (!validDate(date) || date > today()) {
        res.writeHead(400);
        res.end("Invalid date");
        return;
      }
      let body;
      if (url.pathname === "/") {
        const year = url.searchParams.get("heatmapYear") || date.slice(0, 4);
        if (
          !/^\d{4}$/.test(year) ||
          year < "1900" ||
          year > today().slice(0, 4)
        ) {
          res.writeHead(400);
          res.end("Invalid year");
          return;
        }
        const index = read(path.join(DIR, "index.json"), { dates: [] });
        const total = index.dates.reduce((sum, day) => sum + day.total, 0);
        const measured = index.dates.some((day) => day.requests || day.total);
        body =
          '<p class="intro">AI usage, and what you did each day</p><div class="home-total">' +
          (measured ? total.toLocaleString("en-US") : "—") +
          "<small>recorded tokens · " +
          esc(config.timezone) +
          " · 00:00</small></div>" +
          heatmap.renderHeatmap(index, year, date, date) +
          '<nav class="home-links"><a href="/ai/?date=' +
          date +
          '">Daily journal →</a><a href="/ai/?period=total">Total →</a></nav>' +
          (index.dates.length
            ? ""
            : '<p class="intro hint">No records. Run <code>ai-log collect</code> to load usage.</p>');
      } else if (url.pathname === "/ai/status/") body = view.renderStatus();
      else if (url.pathname === "/ai/") {
        const kind = url.searchParams.get("period") || "day";
        if (!["day", "week", "month", "year", "total"].includes(kind)) {
          res.writeHead(400);
          res.end("Invalid period");
          return;
        }
        const picker =
          '<input type="date" id="ai-date" name="date" value="' +
          date +
          '" max="' +
          today() +
          '" required>';
        body = view.render(date, picker, "", kind);
      } else if (url.pathname === "/favicon.svg") {
        res.writeHead(200, {
          "Content-Type": "image/svg+xml",
          "Cache-Control": "public, max-age=86400",
        });
        res.end(req.method === "HEAD" ? "" : faviconSvg);
        return;
      } else if (url.pathname === "/healthz") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end('{"ok":true}');
        return;
      } else {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(
        req.method === "HEAD"
          ? ""
          : layout(body, {
              home: url.pathname === "/",
              pathname: url.pathname,
            }),
      );
    } catch {
      res.writeHead(500);
      res.end("Unable to read local data");
    }
  });
}
async function serve({ port = 4317 } = {}) {
  if (!Number.isInteger(port) || port < 0 || port > 65535)
    throw new Error("Invalid port");
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
  console.log("Token-Diary: http://127.0.0.1:" + server.address().port);
  return server;
}
module.exports = { createServer, serve, validDate, layout };
