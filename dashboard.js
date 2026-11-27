"use strict";

const byId = id => document.getElementById(id);
const chartModes = ["reference", "task", "open"];
const crossed = row => row.status === "above_human_mean" || row.status === "gold_standard";
const rowTitle = row => [row.benchmark, row.edition].join(" · ");
const scoreText = row => row.reference_value === null ? row.score : row.score + " / " + row.reference_value;
const relativeNumber = new Intl.NumberFormat("en", {maximumFractionDigits: 1});
const chart = new TrendChart(byId("plot"), byId("plot-tip"), chartPointText, showPoint, t);

let records = [], catalog = [], catalogEn = {}, evidenceEn = {}, loadFailed = false, activePoint = null;
const projects = new Map(), recordsByProject = new Map(), colors = new Map();
const graphs = {}, selections = {}, eligible = {};
let mode = "reference", legendExpanded = false, recordLimit = 20, projectLimit = 12;

function projectText(item) {
  return language === "en" ? {...item, ...catalogEn[item.id]} : item;
}

function recordText(row) {
  if (language === "zh") return row;
  const baseline = evidenceEn.baselines?.[row.baseline];
  const observation = evidenceEn.observations?.[row.id];
  return {...row, ...baseline, ...observation, protocol: observation?.protocol ?? evidenceEn.protocols?.[row.protocol] ?? row.protocol};
}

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
    const link = element("a", t("source", index + 1));
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    line.append(link, " ");
  }
  container.append(line);
}

function chartPointText(point, chartMode) {
  const row = recordText(point.row);
  const label = t(chartMode === "task" ? "taskScore" : "referenceIndex", relativeNumber.format(point.value));
  const date = (point.contest ? t("editionDate", point.contest) + " · " : "") + row.date + " (" + t(row.date_kind) + ")";
  const proximity = point.fromCurve ? t("nearestScore") + " · " : "";
  if (chartMode === "open") return projectText(projects.get(row.project)).name + "\n" + date + "\n" + t("problemsSolved", relativeNumber.format(point.value));
  return projectText(projects.get(row.project)).name + "\n" + row.edition + " · " + proximity + row.model + " · " + date
    + "\n" + label + " · " + scoreText(row) + " " + row.unit + " · " + t(row.reference_kind);
}

function showPoint(point, chartMode) {
  activePoint = point;
  const detail = byId("chart-detail");
  const text = chartPointText(point, chartMode).replaceAll("\n", " · ");
  detail.replaceChildren(element("span", text), button(t("viewEvidence"), "text-button", () => openRecord(point.row.project, point.row.id)));
  detail.hidden = false;
}

function useFeatured() {
  const items = eligible[mode];
  const connected = new Set(graphs[mode].filter(points => datedPoints(points, mode).length > 1)
    .map(points => points[0].row.project));
  const featured = items.filter(item => item.featured);
  selections[mode] = connected.size ? connected : new Set((featured.length ? featured : items).map(item => item.id));
}

function plot() {
  const selection = selections[mode];
  if (!selection) return;
  const focus = mode === "reference" && byId("scale").value === "focus";
  chart.update({groups: graphs[mode], selected: selection, mode, from: Number(byId("period").value), colors, focus});
  const {projects, connections, timeDivider, scoreFocus} = chart.summary;
  byId("legend-count").textContent = t("selectedCount", projects, eligible[mode].length, connections);
  const note = byId("scale-note");
  note.hidden = !timeDivider && !scoreFocus;
  if (!note.hidden) note.textContent = t(timeDivider ? (scoreFocus ? "focusBoth" : "focusYears") : "focusScores", timeDivider);
  activePoint = null;
  byId("chart-detail").hidden = true;
}

function renderLegend() {
  const selected = selections[mode];
  const expanded = legendExpanded;
  const items = expanded ? eligible[mode] : eligible[mode].filter(item => selected.has(item.id));
  byId("legend").classList.toggle("expanded", expanded);
  byId("legend-expand").setAttribute("aria-expanded", expanded);
  byId("legend-expand").textContent = t(expanded ? "hideProjects" : "chooseProjects");
  const chips = items.map((item) => {
    const localized = projectText(item);
    const chip = button(undefined, "chip", () => {
      const selection = selections[mode];
      if (!selection.delete(item.id)) selection.add(item.id);
      chip.setAttribute("aria-pressed", selection.has(item.id));
      if (!selection.size) renderLegend();
      plot();
    });
    chip.setAttribute("aria-pressed", selections[mode].has(item.id));
    chip.title = localized.name;
    const dot = element("i", undefined, "series-dot");
    const below = mode === "reference" && !graphs.reference.some(points => points[0].row.project === item.id && crossedReference(points));
    dot.style.color = below ? "var(--below)" : colors.get(item.id);
    dot.setAttribute("aria-hidden", "true");
    chip.append(dot, localized.label);
    return chip;
  });
  byId("legend").replaceChildren(...chips);
}

function switchMode(next) {
  if (!eligible[next]) return;
  mode = next;
  if (!selections[mode]) selections[mode] = new Set(eligible[mode].map(item => item.id));
  for (const kind of chartModes) byId(kind + "-mode").setAttribute("aria-pressed", mode === kind);
  byId("chart-caption").textContent = t(mode + "Caption");
  byId("reference-label").textContent = t(mode === "reference" ? "refLine" : "taskLine");
  byId("below-key").hidden = mode !== "reference";
  byId("reference-key").hidden = mode === "open";
  byId("scale-control").hidden = mode !== "reference";
  byId("chart-note").textContent = t(mode === "open" ? "openNote" : "chartNote");
  renderLegend();
  plot();
}

function projectCard(project) {
  const item = projectText(project);
  const card = element("article", undefined, "project");
  const rows = recordsByProject.get(item.id) ?? [];
  card.append(element("h3", item.name), element("p", item.category + " · " + (rows.length ? t("recordQuantity", rows.length) : t("awaiting"))));
  if (rows.length) {
    card.append(element("p", t("recentDate", rows[0].date)));
  }
  if (item.note && !rows.length) card.append(element("p", item.note));
  if (rows.length) card.append(button(t("openRecords"), "text-button", () => openRecord(item.id)));
  else addSources(card, t("leads"), item.sources);
  return card;
}

function renderCatalog() {
  const query = byId("catalog-search").value.trim().toLowerCase();
  const category = byId("category").value;
  const shown = catalog.filter(item => {
    const english = catalogEn[item.id] ?? {};
    return (!category || item.category === category)
      && [item.name, item.label, item.category, english.name, english.category].join(" ").toLowerCase().includes(query);
  });
  const visible = shown.slice(0, projectLimit);
  byId("catalog-count").textContent = shown.length ? t("projectsShown", visible.length, shown.length) : t("noProjects");
  byId("catalog-list").replaceChildren(...visible.map(projectCard));
  byId("more-projects").hidden = visible.length >= shown.length;
}

function renderRecord(observation) {
  const row = recordText(observation);
  const details = element("details", undefined, "record");
  details.id = "entry-" + row.id;
  const summary = element("summary");
  const title = element("span");
  title.append(element("span", rowTitle(row), "item-title"), element("span", [row.model, row.date, t(row.date_kind)].join(" · "), "item-meta"));
  const color = row.status === "gold_standard" ? "gold" : row.status === "above_human_mean" ? "mean" : "";
  const score = element("span", scoreText(row), "datum");
  score.append(element("small", row.unit + " · " + t(row.reference_value === null ? "rawMetric" : "scoreVsRef")));
  summary.append(title, element("span", t(row.status), "status-pill " + color), score);
  const body = element("div", undefined, "record-body");
  for (const [label, content] of [
    ["metric", row.metric + (row.direction === "lower" ? t("lower") : "")],
    ["reference", row.reference], ["protocol", row.protocol], ["evidence", t(row.evidence)],
  ]) {
    const line = element("p");
    line.append(element("strong", t(label) + " "), content);
    body.append(line);
  }
  const note = projectText(projects.get(row.project)).note;
  if (note) {
    const line = element("p");
    line.append(element("strong", t("benchmarkNote") + " "), note);
    body.append(line);
  }
  addSources(body, t("aiScore"), row.sources);
  addSources(body, t("reference"), row.reference_sources);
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
    const localized = recordText(row);
    const content = [row.benchmark, row.edition, row.metric, row.model, row.date, row.protocol,
      rowTitle(localized), localized.metric, localized.model, localized.protocol].join(" ").toLowerCase();
    return matches && query.every(term => content.includes(term));
  });
  const visible = shown.slice(0, recordLimit);
  byId("record-count").textContent = shown.length ? t("recordsShown", visible.length, shown.length) : t("noRecords");
  const open = new Set([...byId("records").querySelectorAll("details[open]")].map(node => node.id));
  const entries = visible.map(renderRecord);
  for (const entry of entries) entry.open = open.has(entry.id);
  byId("records").replaceChildren(...entries);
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
    [records, catalog, catalogEn, evidenceEn] = await Promise.all([
      getData("./results.json"), getData("./data/catalog.json"), getData("./data/catalog-en.json"), getData("./data/evidence-en.json"),
    ]);
    for (const item of catalog) {
      projects.set(item.id, item);
      recordsByProject.set(item.id, []);
      const option = element("option");
      option.value = item.id;
      byId("record-project").append(option);
    }
    for (const row of records) recordsByProject.get(row.project).push(row);
    for (const category of new Set(catalog.map(item => item.category))) {
      const option = element("option");
      option.value = category;
      byId("category").append(option);
    }
    for (const kind of chartModes) {
      graphs[kind] = plotGroups(records, kind);
      const present = new Set(graphs[kind].map(points => points[0].row.project));
      eligible[kind] = catalog.filter(item => present.has(item.id));
    }
    const ordered = new Set();
    for (const kind of chartModes) {
      for (const points of graphs[kind]) {
        if (datedPoints(points, kind).length > 1) ordered.add(points[0].row.project);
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
    }
    renderLanguage();
  } catch (error) {
    loadFailed = true;
    byId("chart-caption").textContent = t("loadError");
    console.error(error);
  }
}

function renderLanguage() {
  applyLanguage();
  if (loadFailed) byId("chart-caption").textContent = t("loadError");
  if (!eligible.reference) return;
  const categoryNames = new Map(catalog.map(item => [item.category, projectText(item).category]));
  for (const option of byId("category").options) {
    if (option.value) option.textContent = categoryNames.get(option.value);
  }
  for (const option of byId("record-project").options) {
    if (option.value) option.textContent = projectText(projects.get(option.value)).name;
  }
  const inherited = catalog.filter(item => item.legacy).length;
  const verified = catalog.filter(item => recordsByProject.get(item.id).length).length;
  const charted = new Set(chartModes.flatMap(kind => eligible[kind].map(item => item.id))).size;
  const pending = catalog.length - verified;
  byId("plot-coverage").textContent = t("plotCoverage", charted, catalog.length) + (pending ? " " + t("awaitingCoverage", pending) : "");
  byId("catalog-caption").textContent = t("coverage", inherited, verified);
  const point = activePoint;
  switchMode(mode);
  if (point) showPoint(point, mode);
  renderCatalog();
  renderRecords();
}

byId("language").addEventListener("click", () => {
  language = language === "en" ? "zh" : "en";
  try { localStorage.setItem("benchmark-language", language); } catch (_) {}
  renderLanguage();
});
for (const kind of chartModes) byId(kind + "-mode").addEventListener("click", () => switchMode(kind));
byId("period").addEventListener("change", plot);
byId("scale").addEventListener("change", plot);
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
applyLanguage();
load();
