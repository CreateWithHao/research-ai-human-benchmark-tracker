"use strict";

const captions = {
  above_human_mean: "超过人类样本均值",
  gold_standard: "达到金牌线",
  reference_only: "背景观测",
  threshold_not_met: "未跨越门槛",
};
const dateCaptions = { published: "发布", leaderboard: "榜单", retrieved: "首次收录", year: "年份" };
const evidenceCaptions = {
  organizer: "测评方公开",
  external_grading: "发布方披露外部评分",
  provider: "模型方报告",
  study: "论文",
  archived_leaderboard: "测评榜单存档",
};
const byId = (id) => document.getElementById(id);
const crossed = (row) => row.status === "above_human_mean" || row.status === "gold_standard";
const tint = (row) => row.status === "above_human_mean" ? "mean" : row.status === "gold_standard" ? "gold" : "";
const title = (row) => [row.benchmark, row.edition].join(" · ");
const scores = (row) => [row.score, row.reference_value].join(" / ");
const initialPageSize = 20;

let records = [];
let pageSize = initialPageSize;

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function sourceLine(titleText, urls) {
  const line = node("p");
  line.append(node("strong", titleText + " "));
  for (const [index, url] of urls.entries()) {
    if (!url.startsWith("https://")) continue;
    const link = node("a", "来源 " + (index + 1));
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    line.append(link, "　");
  }
  return line;
}

function showRecord(row) {
  const status = byId("status");
  const date = [row.date, dateCaptions[row.date_kind]].join(" · ");
  byId("search").value = "";
  status.value = row.status;
  pageSize = Math.max(initialPageSize, records.filter((item) => item.status === row.status).indexOf(row) + 1);
  renderRecords();
  const target = byId("entry-" + row.id);
  target.open = true;
  target.querySelector("summary").focus({ preventScroll: true });
  target.scrollIntoView({ block: "center" });
  byId("record-count").textContent += " · 已展开 " + row.benchmark + " · " + date;
}

function renderTimeline() {
  const milestones = new Map();
  for (const row of [...records].reverse()) {
    if (!crossed(row)) continue;
    const current = milestones.get(row.baseline);
    if (!current || (current.date === row.date && Number(row.score) * (row.direction === "lower" ? -1 : 1)
          > Number(current.score) * (current.direction === "lower" ? -1 : 1))) {
      milestones.set(row.baseline, row);
    }
  }
  const years = new Map();
  for (const row of milestones.values()) {
    const year = row.date.slice(0, 4);
    if (!years.has(year)) years.set(year, []);
    years.get(year).push(row);
  }
  const timeline = byId("timeline");
  timeline.replaceChildren();
  timeline.setAttribute("aria-busy", "false");
  if (!years.size) timeline.append(node("p", "暂无跨线记录。"));
  for (const [year, rows] of years) {
    const column = node("div", undefined, "year-column");
    const list = node("ul");
    column.append(node("h3", year), list);
    for (const row of rows) {
      const item = node("li");
      const button = node("button", undefined, "milestone");
      button.type = "button";
      const dot = node("span", undefined, ["dot", tint(row), row.date_kind].join(" "));
      dot.setAttribute("aria-hidden", "true");
      const label = node("span", title(row));
      label.append(node("small", [row.model, captions[row.status]].join(" · ")));
      button.title = [row.date, dateCaptions[row.date_kind]].join(" · ");
      button.append(dot, label);
      button.addEventListener("click", () => showRecord(row));
      item.append(button);
      list.append(item);
    }
    timeline.append(column);
  }
}

function recordElement(row) {
  const details = node("details", undefined, "record");
  details.id = "entry-" + row.id;
  const summary = node("summary");
  const name = node("span");
  name.append(node("span", title(row), "item-title"));
  name.append(node("span", [row.model, row.date, dateCaptions[row.date_kind]].join(" · "), "item-meta"));
  const score = node("span", scores(row), "datum");
  score.append(node("small", row.unit + " · AI / 参照"));
  summary.append(name, node("span", captions[row.status], "status-pill " + tint(row)), score);
  const body = node("div", undefined, "record-body");
  for (const [label, content] of [
    ["指标", row.metric + (row.direction === "lower" ? "（越低越好）" : "")],
    ["参照对象", row.reference],
    ["评测条件", row.protocol],
    ["证据", evidenceCaptions[row.evidence]],
  ]) {
    const p = node("p");
    p.append(node("strong", label + " "), content);
    body.append(p);
  }
  body.append(sourceLine("AI 成绩", row.sources), sourceLine("参照值", row.reference_sources));
  details.append(summary, body);
  return details;
}

function renderRecords() {
  const searchTerms = byId("search").value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const selected = byId("status").value;
  const filtered = records.filter((row) => {
    const statusMatches = selected === "all" || selected === row.status || (selected === "crossings" && crossed(row));
    const searchText = [row.benchmark, row.edition, row.metric, row.model, row.date, row.reference, row.protocol].join(" ").toLowerCase();
    return statusMatches && searchTerms.every((term) => searchText.includes(term));
  });
  const visible = filtered.slice(0, pageSize);
  byId("record-count").textContent = filtered.length ? "显示 " + visible.length + " / " + filtered.length + " 条" : "没有符合条件的记录。";
  byId("records").replaceChildren(...visible.map(recordElement));
  byId("more").hidden = visible.length >= filtered.length;
}

async function load() {
  try {
    const response = await fetch("./results.json", { cache: "no-cache" });
    if (!response.ok) throw new Error("HTTP " + response.status);
    records = await response.json();
    byId("mean-count").textContent = records.filter((row) => row.status === "above_human_mean").length;
    byId("gold-count").textContent = records.filter((row) => row.status === "gold_standard").length;
    byId("last-date").textContent = records[0]?.date ?? "—";
    renderTimeline();
    renderRecords();
  } catch (error) {
    const timeline = byId("timeline");
    timeline.textContent = "当前无法读取测评记录。请刷新页面或从 GitHub 查看。";
    timeline.setAttribute("aria-busy", "false");
    console.error(error);
  }
}

for (const [id, event] of [["search", "input"], ["status", "change"]]) {
  byId(id).addEventListener(event, () => {
    pageSize = initialPageSize;
    renderRecords();
  });
}
byId("more").addEventListener("click", () => {
  pageSize += initialPageSize;
  renderRecords();
});
load();
