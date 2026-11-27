"use strict";

const statuses = {
  above_human_mean: "超过人类样本均值",
  gold_standard: "达到金牌线",
  reference_only: "背景观测",
  threshold_not_met: "未跨越门槛",
};
const dateNames = { published: "发布", leaderboard: "榜单", retrieved: "检索", available: "公开可查", year: "年份", month: "月份" };
const evidenceNames = { organizer: "测评方公开", external_grading: "发布方披露外部评分", provider: "模型方报告", study: "论文", archived_leaderboard: "测评榜单存档" };
const byId = id => document.getElementById(id);
const crossed = row => row.status === "above_human_mean" || row.status === "gold_standard";
const rowTitle = row => [row.benchmark, row.edition].join(" · ");
const scoreText = row => row.reference_value === null ? row.score : row.score + " / " + row.reference_value;
const relativeNumber = new Intl.NumberFormat("zh-CN", {maximumFractionDigits: 1});
const chart = new TrendChart(byId("plot"), byId("plot-tip"), chartPointText, showPoint);

let records = [], catalog = [];
const projects = new Map(), recordsByProject = new Map(), colors = new Map();
const graphs = {}, selections = {}, eligible = {};
let mode = "reference", legendExpanded = false, recordLimit = 20, projectLimit = 12;

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(text, className, action) {
  const node = element("button", text, className);
  node.type = "button";
  node.addEventListener("click", action);
  return node;
}

function addSources(container, label, urls) {
  if (!urls.length) return;
  const line = element("p");
  line.append(element("strong", label + " "));
  for (const [index, url] of urls.entries()) {
    if (!url.startsWith("https://")) continue;
    const link = element("a", "来源 " + (index + 1));
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    line.append(link, "　");
  }
  container.append(line);
}

function chartPointText(point, chartMode) {
  const {row, value} = point;
  const label = chartMode === "task" ? "任务得分 " + relativeNumber.format(value) + "%" : "参照指数 " + relativeNumber.format(value);
  const reference = {human_mean: "人类样本均值", gold_cutoff: "当届金牌线", human_reference: "人类参照", task_maximum: "任务满分"};
  const date = (point.contest ? point.row.baseline.slice(-4) + " 届 · " : "") + row.date + "（" + dateNames[row.date_kind] + "）";
  return rowTitle(row) + "\n" + row.model + " · " + date + "\n" + label
    + " · " + scoreText(row) + " " + row.unit + " · " + reference[row.reference_kind];
}

function showPoint(point, chartMode) {
  const detail = byId("chart-detail");
  const text = chartPointText(point, chartMode).replaceAll("\n", " · ");
  detail.replaceChildren(element("span", text), button("查看证据", "text-button", () => openRecord(point.row.project, point.row.id)));
  detail.hidden = false;
}

function useFeatured() {
  const items = eligible[mode];
  const connected = new Set(graphs[mode].filter(points => datedPoints(points).length > 1)
    .map(points => points[0].row.project));
  const featured = items.filter(item => item.featured);
  selections[mode] = connected.size ? connected : new Set((featured.length ? featured : items).map(item => item.id));
}

function plot() {
  const selection = selections[mode];
  if (!selection) return;
  chart.update({groups: graphs[mode], selected: selection, mode, from: Number(byId("period").value), colors});
  byId("legend-count").textContent = "显示 " + selection.size + " / " + eligible[mode].length + " 个可绘项目";
  byId("chart-detail").hidden = true;
}

function renderLegend() {
  const selected = selections[mode];
  const expanded = legendExpanded;
  const items = expanded ? eligible[mode] : eligible[mode].filter(item => selected.has(item.id));
  byId("legend").classList.toggle("expanded", expanded);
  byId("legend-expand").setAttribute("aria-expanded", expanded);
  byId("legend-expand").textContent = expanded ? "收起项目" : "选择项目";
  const chips = items.map((item) => {
    const chip = button(undefined, "chip", () => {
      const selection = selections[mode];
      if (!selection.delete(item.id)) selection.add(item.id);
      chip.setAttribute("aria-pressed", selection.has(item.id));
      if (!selection.size) renderLegend();
      plot();
    });
    chip.setAttribute("aria-pressed", selections[mode].has(item.id));
    chip.title = item.name;
    const dot = element("i", undefined, "series-dot");
    dot.style.color = colors.get(item.id);
    dot.setAttribute("aria-hidden", "true");
    chip.append(dot, item.label);
    return chip;
  });
  byId("legend").replaceChildren(...chips);
}

function switchMode(next) {
  if (!eligible[next]) return;
  mode = next;
  if (!selections[mode]) useFeatured();
  byId("reference-mode").setAttribute("aria-pressed", mode === "reference");
  byId("task-mode").setAttribute("aria-pressed", mode === "task");
  byId("chart-caption").textContent = mode === "reference"
    ? "相对参照指数 · 100 为各项测评的人类参照或当届金牌线"
    : "任务得分 · 以各项指标的满分计算百分比";
  byId("reference-label").textContent = mode === "reference" ? "100 = 对应参照" : "100% = 该任务满分";
  renderLegend();
  plot();
}

function projectCard(item) {
  const card = element("article", undefined, "project");
  const rows = recordsByProject.get(item.id) ?? [];
  card.append(element("h3", item.name), element("p", item.category + " · " + (rows.length ? rows.length + " 条记录" : "待核验")));
  if (rows.length) {
    card.append(element("p", "最近观测 " + rows[0].date));
  }
  if (item.note && !rows.length) card.append(element("p", item.note));
  if (rows.length) card.append(button("查看记录", "text-button", () => openRecord(item.id)));
  else addSources(card, "核验线索", item.sources);
  return card;
}

function renderCatalog() {
  const query = byId("catalog-search").value.trim().toLowerCase();
  const category = byId("category").value;
  const shown = catalog.filter(item => (!category || item.category === category)
    && [item.name, item.label, item.category].join(" ").toLowerCase().includes(query));
  const visible = shown.slice(0, projectLimit);
  byId("catalog-count").textContent = shown.length ? "显示 " + visible.length + " / " + shown.length + " 项" : "没有符合条件的项目。";
  byId("catalog-list").replaceChildren(...visible.map(projectCard));
  byId("more-projects").hidden = visible.length >= shown.length;
}

function renderRecord(row) {
  const details = element("details", undefined, "record");
  details.id = "entry-" + row.id;
  const summary = element("summary");
  const title = element("span");
  title.append(element("span", rowTitle(row), "item-title"), element("span", [row.model, row.date, dateNames[row.date_kind]].join(" · "), "item-meta"));
  const color = row.status === "gold_standard" ? "gold" : row.status === "above_human_mean" ? "mean" : "";
  const score = element("span", scoreText(row), "datum");
  score.append(element("small", row.unit + (row.reference_value === null ? " · 原始指标" : " · AI / 参照")));
  summary.append(title, element("span", statuses[row.status], "status-pill " + color), score);
  const body = element("div", undefined, "record-body");
  for (const [label, content] of [
    ["指标", row.metric + (row.direction === "lower" ? "（越低越好）" : "")],
    ["参照", row.reference], ["评测条件", row.protocol], ["证据", evidenceNames[row.evidence]],
  ]) {
    const line = element("p");
    line.append(element("strong", label + " "), content);
    body.append(line);
  }
  const note = projects.get(row.project)?.note;
  if (note) {
    const line = element("p");
    line.append(element("strong", "口径说明 "), note);
    body.append(line);
  }
  addSources(body, "AI 成绩", row.sources);
  addSources(body, "参照", row.reference_sources);
  details.append(summary, body);
  return details;
}

function renderRecords() {
  const query = byId("search").value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const project = byId("record-project").value;
  const status = byId("status").value;
  const subset = project ? recordsByProject.get(project) ?? [] : records;
  const shown = subset.filter((row) => {
    const matches = status === "all" || status === row.status || (status === "crossings" && crossed(row));
    const content = [row.benchmark, row.edition, row.metric, row.model, row.date, row.protocol].join(" ").toLowerCase();
    return matches && query.every(term => content.includes(term));
  });
  const visible = shown.slice(0, recordLimit);
  byId("record-count").textContent = shown.length ? "显示 " + visible.length + " / " + shown.length + " 条" : "没有符合条件的记录。";
  byId("records").replaceChildren(...visible.map(renderRecord));
  byId("more-records").hidden = visible.length >= shown.length;
}

function openRecord(projectId, rowId) {
  byId("record-project").value = projectId;
  byId("status").value = "all";
  byId("search").value = "";
  recordLimit = rowId ? Math.max(20, recordsByProject.get(projectId).findIndex(row => row.id === rowId) + 1) : 20;
  renderRecords();
  if (rowId) {
    const entry = byId("entry-" + rowId);
    entry.open = true;
    entry.querySelector("summary").focus({preventScroll: true});
    entry.scrollIntoView({block: "center"});
  } else {
    byId("record-project").focus({preventScroll: true});
    byId("results").scrollIntoView({block: "start"});
  }
}

async function getData(url) {
  const response = await fetch(url, {cache: "no-cache"});
  if (!response.ok) throw new Error(url + " · HTTP " + response.status);
  return response.json();
}

async function load() {
  try {
    [records, catalog] = await Promise.all([getData("./results.json"), getData("./data/catalog.json")]);
    for (const item of catalog) {
      projects.set(item.id, item);
      recordsByProject.set(item.id, []);
      const option = element("option", item.name);
      option.value = item.id;
      byId("record-project").append(option);
    }
    for (const row of records) recordsByProject.get(row.project).push(row);
    for (const category of new Set(catalog.map(item => item.category))) byId("category").append(element("option", category));
    for (const kind of ["reference", "task"]) {
      graphs[kind] = plotGroups(records, kind);
      const present = new Set(graphs[kind].map(points => points[0].row.project));
      eligible[kind] = catalog.filter(item => present.has(item.id));
    }
    const ordered = new Set();
    for (const kind of ["reference", "task"]) {
      for (const points of graphs[kind]) {
        if (datedPoints(points).length > 1) ordered.add(points[0].row.project);
      }
    }
    for (const item of catalog) ordered.add(item.id);
    [...ordered].forEach((id, index) => colors.set(id, seriesPalette[index % seriesPalette.length]));
    byId("project-count").textContent = catalog.length;
    byId("mean-count").textContent = records.filter(row => row.status === "above_human_mean").length;
    byId("gold-count").textContent = records.filter(row => row.status === "gold_standard").length;
    byId("last-date").textContent = records[0]?.date ?? "—";
    const year = records[0]?.date.slice(0, 4);
    if (year) {
      byId("latest-period").value = year;
      byId("latest-period").textContent = year + " 年起";
    }
    const inherited = catalog.filter(item => item.legacy).length;
    const verified = catalog.filter(item => recordsByProject.get(item.id).length).length;
    byId("catalog-caption").textContent = "完整保留原 HTML 的 " + inherited + " 项测评。目前 " + verified + " 项已有可追溯的观测。";
    switchMode("reference");
    renderCatalog();
    renderRecords();
  } catch (error) {
    byId("chart-caption").textContent = "当前无法载入测评数据。可刷新页面或在 GitHub 查看数据。";
    console.error(error);
  }
}

byId("reference-mode").addEventListener("click", () => switchMode("reference"));
byId("task-mode").addEventListener("click", () => switchMode("task"));
byId("period").addEventListener("change", plot);
byId("legend-expand").addEventListener("click", () => {
  if (!eligible[mode]?.length) return;
  legendExpanded = !legendExpanded;
  renderLegend();
  plot();
});
for (const id of ["featured", "all-series", "clear-series"]) {
  byId(id).addEventListener("click", () => {
    if (!eligible[mode]) return;
    if (id === "featured") useFeatured();
    else {
      selections[mode] = new Set(id === "all-series" ? eligible[mode].map(item => item.id) : []);
      if (id === "clear-series") legendExpanded = true;
    }
    renderLegend();
    plot();
  });
}
for (const [id, event] of [["category", "change"], ["catalog-search", "input"]]) {
  byId(id).addEventListener(event, () => { projectLimit = 12; renderCatalog(); });
}
for (const [id, event] of [["record-project", "change"], ["status", "change"], ["search", "input"]]) {
  byId(id).addEventListener(event, () => { recordLimit = 20; renderRecords(); });
}
byId("more-projects").addEventListener("click", () => { projectLimit += 12; renderCatalog(); });
byId("more-records").addEventListener("click", () => { recordLimit += 20; renderRecords(); });
load();
