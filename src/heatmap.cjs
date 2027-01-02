const { today } = require("./core.cjs");
const { shift } = require("./periods.cjs");
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
function calendar(year, dates, through = today()) {
  const from = year + "-01-01",
    to = year + "-12-31",
    weekday = (new Date(from + "T12:00:00Z").getUTCDay() + 6) % 7,
    start = shift(from, -weekday),
    lastWeekday = (new Date(to + "T12:00:00Z").getUTCDay() + 6) % 7,
    end = shift(to, 6 - lastWeekday);
  const activity = new Map(
    dates.filter((d) => d.date <= through).map((d) => [d.date, d]),
  );
  const values = new Map(
      dates
        .filter(
          (d) =>
            d.date >= from &&
            d.date <= to &&
            d.date <= through &&
            !(d.messages && !d.requests),
        )
        .map((d) => [d.date, d.total]),
    ),
    positive = [...values.values()].filter((n) => n > 0).sort((a, b) => a - b),
    cuts = [0.25, 0.5, 0.75].map(
      (q) => positive[Math.floor((positive.length - 1) * q)] || 0,
    );
  const cells = [];
  for (let date = start; date <= end; date = shift(date, 1)) {
    const padding = date < from || date > to,
      future = !padding && date > through,
      known = !padding && !future && values.has(date),
      total = known ? values.get(date) : null;
    const level = total > 0 ? 1 + cuts.filter((c) => total > c).length : 0;
    cells.push({
      date,
      padding,
      future,
      known,
      total,
      level,
      ...(activity.get(date)?.messages
        ? { messages: activity.get(date).messages }
        : {}),
    });
  }
  const months = MONTHS.map((name, i) => ({
    name,
    column: Math.floor(
      (Date.parse(
        year + "-" + String(i + 1).padStart(2, "0") + "-01T12:00:00Z",
      ) -
        Date.parse(start + "T12:00:00Z")) /
        (7 * 86400000),
    ),
  }));
  return { year, cells, months, weeks: cells.length / 7, start };
}
function renderHeatmap(index, year, date, homeDate) {
  const c = calendar(year, index.dates),
    years = [...new Set([...index.dates.map((d) => d.date.slice(0, 4)), year])]
      .sort()
      .reverse();
  const cells = c.cells
    .map((d) => {
      if (d.padding)
        return '<span class="ai-heatmap-cell padding" aria-hidden="true"></span>';
      if (d.future)
        return `<span class="ai-heatmap-cell future" data-date="${d.date}" aria-hidden="true"></span>`;
      const label =
          d.date +
          " · " +
          (d.known
            ? Number(d.total).toLocaleString("en-US") + " tokens"
            : d.messages
              ? d.messages + (d.messages === 1 ? " chat message" : " chat messages")
              : "No records"),
        attrs = `class="ai-heatmap-cell${d.date === date ? " selected" : ""}" data-date="${d.date}" data-level="${d.level}" title="${label}" aria-label="${label}"`;
      return d.known || d.messages
        ? `<a ${attrs} ${d.known ? `data-tokens="${d.total}"` : ""} href="/ai/?date=${d.date}"></a>`
        : `<span ${attrs} role="img"></span>`;
    })
    .join("");
  return `<section class="ai-section ai-heatmap-section">
    <div class="ai-heatmap-heading"><h3>Token Activity</h3><nav aria-label="Activity year">${years.map((y) => `<a href="/?date=${homeDate}&amp;heatmapYear=${y}"${y === year ? ' aria-current="date"' : ""}>${y}</a>`).join("")}</nav></div>
    <div class="ai-heatmap-scroll"><div class="ai-heatmap" data-year="${year}" style="--weeks:${c.weeks}">
    <div class="ai-heatmap-months">${c.months.map((m) => `<span style="grid-column:${m.column + 1}">${m.name}</span>`).join("")}</div>
    <div class="ai-heatmap-weekdays" aria-hidden="true"><span>Mon</span><span>Wed</span><span>Fri</span></div>
    <div class="ai-heatmap-days" role="group" aria-label="${year} daily token usage">${cells}</div></div></div>
    <div class="ai-heatmap-legend"><span class="ai-heatmap-detail" aria-hidden="true"></span><span>Less</span>${[0, 1, 2, 3, 4].map((n) => `<i class="ai-heatmap-cell" data-level="${n}" aria-hidden="true"></i>`).join("")}<span>More</span></div>
  </section><script>(${wireHeatmap})();</script>`;
}
// Keep ordinary links usable without JavaScript. With it, Tab crosses the whole
// calendar in one step and arrows follow the day / week axes.
function wireHeatmap() {
  const section = document.querySelector(".ai-heatmap-section");
  const box = section.querySelector(".ai-heatmap-scroll");
  const days = box.querySelector(".ai-heatmap-days");
  const cells = Array.from(days.children);
  const links = Array.from(days.querySelectorAll("a"));
  const selected = days.querySelector(".selected");
  const detail = section.querySelector(".ai-heatmap-detail");
  const show = (cell) => {
    detail.textContent = cell?.getAttribute("aria-label") || "";
  };
  const restore = () => show(days.querySelector("a:focus") || selected);
  let active = days.querySelector("a.selected") || links.at(-1);
  const start = selected || active;
  if (start)
    box.scrollLeft = start.getBoundingClientRect().right - box.getBoundingClientRect().right + 20;
  restore();
  days.addEventListener("pointerover", (event) => {
    if (event.target.hasAttribute("aria-label") && event.target !== days)
      show(event.target);
  });
  days.addEventListener("pointerleave", restore);
  if (!active) return;
  for (const link of links) link.tabIndex = link === active ? 0 : -1;
  days.addEventListener("focusin", ({ target }) => {
    active.tabIndex = -1;
    active = target;
    active.tabIndex = 0;
    show(active);
  });
  days.addEventListener("focusout", restore);
  days.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const steps = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 };
    const step = steps[event.key];
    let next;
    if (event.key === "Home") next = links[0];
    else if (event.key === "End") next = links.at(-1);
    else if (step) {
      let i = cells.indexOf(active) + step;
      while (cells[i] && !cells[i].matches("a")) i += step;
      next = cells[i];
    } else return;
    event.preventDefault();
    next?.focus();
  });
}
const CSS = `
.ai-heatmap-section{max-width:900px;margin:0 auto 28px;text-align:left}.ai-heatmap-section .ai-heatmap-heading h3{font-family:var(--font-sans,system-ui,sans-serif);font-size:19px;font-weight:600;margin:0}
.ai-heatmap-heading{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px 16px;margin-bottom:14px}
.ai-heatmap-heading nav{display:flex;flex-wrap:wrap;gap:4px 6px;font-family:var(--font-ui);font-size:13px}
.ai-heatmap-heading nav a{display:inline-flex;align-items:center;min-height:36px;padding:0 10px;border-radius:6px;color:var(--muted);transition:background-color var(--dur-fast,150ms) var(--ease-in-out,cubic-bezier(0.4,0,0.2,1)),color var(--dur-fast,150ms) var(--ease-in-out,cubic-bezier(0.4,0,0.2,1)),transform var(--dur-press,90ms) var(--ease-out,cubic-bezier(0.22,1,0.36,1))}.ai-heatmap-heading nav a:active{transform:scale(0.97)}.ai-heatmap-heading nav a:focus-visible{outline-offset:-2px}.ai-heatmap-heading nav a[aria-current]{background:var(--soft);color:var(--link);font-weight:600}
.ai-heatmap-scroll{scroll-padding-inline:41px 4px;max-width:100%;overflow-x:auto;padding:3px 4px 8px;overscroll-behavior-x:contain}.ai-heatmap{display:grid;grid-template-columns:30px max-content;grid-template-rows:20px max-content;column-gap:7px;row-gap:4px;width:max-content;margin-inline:auto;font-family:var(--font-ui);font-size:10px;color:var(--muted)}.ai-heatmap-months{grid-column:2;display:grid;grid-template-columns:repeat(var(--weeks),12px);gap:3px;line-height:16px}.ai-heatmap-months span{grid-row:1}
.ai-heatmap-weekdays{position:sticky;left:0;background:#fff;z-index:1;box-shadow:-4px 0 #fff,3px 0 #fff;grid-column:1;grid-row:2;display:grid;grid-template-rows:repeat(7,12px);row-gap:3px;line-height:12px}.ai-heatmap-weekdays span:nth-child(1){grid-row:1}.ai-heatmap-weekdays span:nth-child(2){grid-row:3}.ai-heatmap-weekdays span:nth-child(3){grid-row:5}
.ai-heatmap-days{grid-column:2;grid-row:2;display:grid;grid-auto-flow:column;grid-template-rows:repeat(7,12px);grid-template-columns:repeat(var(--weeks),12px);gap:3px}.ai-heatmap-cell{display:block;width:12px;height:12px;border-radius:2px;background:#eeeeee;box-shadow:inset 0 0 0 1px rgba(0,0,0,.06);scroll-margin-inline-start:40px}.ai-heatmap-cell[data-level="1"]{background:#9be9a8}.ai-heatmap-cell[data-level="2"]{background:#40c463}.ai-heatmap-cell[data-level="3"]{background:#30a14e}.ai-heatmap-cell[data-level="4"]{background:#216e39}.ai-heatmap-cell.padding{visibility:hidden}.ai-heatmap-cell.future{opacity:.35}.ai-heatmap-days a:focus-visible,.ai-heatmap-cell.selected{outline:2px solid var(--link);outline-offset:1px}
@media(hover:hover){.ai-heatmap-heading nav a:hover{background:var(--hover,rgba(0,0,0,.04));color:#212121;text-decoration:none}.ai-heatmap-heading nav a[aria-current]:hover{background:rgba(24,103,192,.12);color:var(--link)}.ai-heatmap-days a:hover{outline:2px solid var(--link);outline-offset:1px}}
.ai-heatmap-legend{display:flex;align-items:center;justify-content:flex-end;gap:4px;font-family:var(--font-ui);font-size:11px;color:var(--muted);margin-top:8px}.ai-heatmap-legend span{margin-inline:4px}
.ai-heatmap-legend .ai-heatmap-detail{flex:1;overflow-wrap:anywhere;color:var(--ink,#212121);font-size:12px;line-height:1.5;min-height:1.5em}
@media(max-width:480px){.ai-heatmap-legend{flex-wrap:wrap}.ai-heatmap-legend .ai-heatmap-detail{flex-basis:100%;min-height:1.5em;margin-bottom:4px}}
`;
module.exports = { calendar, renderHeatmap, CSS };
