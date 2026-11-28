"use strict";

const byId = id => document.getElementById(id);
const chartModes = ["reference", "task", "open"];
const crossed = row => row.status === "above_human_mean" || row.status === "gold_standard";
const rowTitle = row => [row.benchmark, row.edition].join(" · ");
const scoreText = row => row.reference_value === null ? row.score : row.score + " / " + row.reference_value;
const relativeNumber = new Intl.NumberFormat("en", {maximumFractionDigits: 1});
const chart = new TrendChart(byId("plot"), byId("plot-tip"), chartPointText, showPoint, t);

// Iconic landmark benchmarks prioritized for the clean default spotlight view.
const spotlightOrder = [
  "imagenet", "squad", "glue", "gpqa", "imo", "ioi", "arc-agi-2",
  "frontiermath", "simplebench", "swe-verified", "hle", "osworld-verified",
  "webarena", "mmlu", "videomme", "charxiv",
];

let records = [], catalog = [], catalogEn = {}, evidenceEn = {}, loadFailed = false, activePoint = null;
const projects = new Map(), recordsByProject = new Map(), colorIndex = new Map(), colors = new Map();
const graphs = {}, selections = {}, eligible = {}, selectionPreset = {};
let mode = "reference", legendExpanded = false, activeDomain = "", recordLimit = 20, projectLimit = 12;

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

function refreshColors() {
  const palette = paletteForTheme();
  for (const [id, index] of colorIndex.entries()) colors.set(id, palette[index % palette.length]);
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

function featuredSetFor(kind) {
  const items = eligible[kind] ?? [];
  if (items.length <= 10) return new Set(items.map(item => item.id));
  const connected = new Set(graphs[kind].filter(points => datedPoints(points, kind).length > 1)
    .map(points => points[0].row.project));
  const picked = [];
  const add = id => {
    if (picked.length < 10 && !picked.includes(id) && items.some(item => item.id === id)) picked.push(id);
  };
  for (const id of spotlightOrder) if (connected.has(id)) add(id);
  for (const item of items) if (item.featured && connected.has(item.id)) add(item.id);
  for (const item of items) if (item.featured) add(item.id);
  for (const item of items) if (connected.has(item.id)) add(item.id);
  return new Set(picked);
}

function useFeatured() {
  selections[mode] = featuredSetFor(mode);
  selectionPreset[mode] = "featured";
  activeDomain = "";
}

function updateLegendButtons() {
  const preset = selectionPreset[mode] ?? "custom";
  byId("featured").setAttribute("aria-pressed", preset === "featured");
  byId("all-series").setAttribute("aria-pressed", preset === "all");
}

function plot() {
  const selection = selections[mode];
  if (!selection) return;
  const focus = mode !== "open" && byId("scale").value === "focus";
  const names = new Map(eligible[mode].map(item => [item.id, projectText(item).label]));
  chart.update({groups: graphs[mode], selected: selection, mode, from: Number(byId("period").value), colors, focus, names});
  const {projects: shownProjects, connections, timeDivider, scoreFocus} = chart.summary;
  byId("legend-count").textContent = t("selectedCount", shownProjects, eligible[mode].length, connections);
  const note = byId("scale-note");
  note.hidden = !timeDivider && !scoreFocus;
  if (!note.hidden) note.textContent = t(timeDivider ? (scoreFocus ? "focusBoth" : "focusYears") : "focusScores", timeDivider);
  activePoint = null;
  byId("chart-detail").hidden = true;
}

function renderDomainPills() {
  const container = byId("legend-domains");
  const categories = [...new Set((eligible[mode] ?? []).map(item => item.category))];
  if (categories.length <= 1) {
    container.hidden = true;
    return;
  }
  container.hidden = false;
  const categoryNames = new Map(catalog.map(item => [item.category, projectText(item).category]));
  const pills = [];
  const allBtn = button(t("allFieldsShort"), "domain-pill", () => {
    activeDomain = "";
    renderDomainPills();
    renderLegend();
  });
  allBtn.setAttribute("aria-pressed", activeDomain === "");
  pills.push(allBtn);

  for (const category of categories) {
    const pill = button(categoryNames.get(category) ?? category, "domain-pill", () => {
      activeDomain = activeDomain === category ? "" : category;
      if (activeDomain) {
        selections[mode] = new Set(eligible[mode].filter(item => item.category === activeDomain).map(item => item.id));
        selectionPreset[mode] = "domain";
        legendExpanded = true;
      } else {
        useFeatured();
      }
      updateLegendButtons();
      renderDomainPills();
      renderLegend();
      plot();
    });
    pill.setAttribute("aria-pressed", activeDomain === category);
    pills.push(pill);
  }
  container.replaceChildren(...pills);
}

function updateLegendOverflow() {
  const legend = byId("legend");
  const wrap = byId("legend-wrap");
  if (!legend || !wrap) return;
  const overflows = !legendExpanded && legend.scrollHeight > legend.clientHeight + 4;
  wrap.classList.toggle("has-overflow", overflows);
}

function renderLegend() {
  const selected = selections[mode];
  const expanded = legendExpanded;
  const pool = activeDomain ? eligible[mode].filter(item => item.category === activeDomain) : eligible[mode];
  const items = expanded ? pool : [...pool].sort((a, b) => Number(selected.has(b.id)) - Number(selected.has(a.id)));
  byId("legend").classList.toggle("expanded", expanded);
  byId("legend-expand").setAttribute("aria-expanded", expanded);
  byId("legend-expand").textContent = expanded ? t("hideProjects") : t("chooseProjects", pool.length);
  updateLegendButtons();

  const chips = items.map((item) => {
    const localized = projectText(item);
    const chip = button(undefined, "chip", () => {
      const selection = selections[mode];
      if (!selection.delete(item.id)) selection.add(item.id);
      selectionPreset[mode] = "custom";
      chip.setAttribute("aria-pressed", selection.has(item.id));
      updateLegendButtons();
      plot();
    });
    chip.setAttribute("aria-pressed", selections[mode].has(item.id));
    chip.title = localized.name;
    chip.addEventListener("pointerenter", () => {
      if (selections[mode].has(item.id)) chart.setHighlight(item.id);
    });
    chip.addEventListener("pointerleave", () => chart.setHighlight(null));
    const dot = element("i", undefined, "series-dot");
    const below = mode === "reference" && !graphs.reference.some(points => points[0].row.project === item.id && crossedReference(points));
    dot.style.color = below ? "var(--below)" : colors.get(item.id);
    dot.setAttribute("aria-hidden", "true");
    chip.append(dot, localized.label);
    return chip;
  });
  byId("legend").replaceChildren(...chips);
  requestAnimationFrame(updateLegendOverflow);
}

function switchMode(next) {
  if (!eligible[next]) return;
  mode = next;
  activeDomain = "";
  if (!selections[mode]) {
    selections[mode] = featuredSetFor(mode);
    selectionPreset[mode] = "featured";
  }
  for (const kind of chartModes) byId(kind + "-mode").setAttribute("aria-pressed", mode === kind);
  byId("chart-caption").textContent = t(mode + "Caption");
  byId("reference-label").textContent = t(mode === "reference" ? "refLine" : "taskLine");
  byId("below-key").hidden = mode !== "reference";
  byId("reference-key").hidden = mode === "open";
  byId("scale-control").hidden = mode === "open";
  byId("chart-note").textContent = t(mode === "open" ? "openNote" : "chartNote");
  renderDomainPills();
  renderLegend();
  plot();
}

function statusMeta(status) {
  if (status === "gold_standard") return {cls: "gold", shortKey: "badgeGold"};
  if (status === "above_human_mean") return {cls: "mean", shortKey: "badgeMean"};
  if (status === "threshold_not_met") return {cls: "below", shortKey: "badgeBelow"};
  return {cls: "reference", shortKey: "badgeRef"};
}

function bestStatusFor(rows) {
  if (!rows.length) return {cls: "reference", shortKey: "badgeAwaiting"};
  if (rows.some(r => r.status === "gold_standard")) return statusMeta("gold_standard");
  if (rows.some(r => r.status === "above_human_mean")) return statusMeta("above_human_mean");
  if (rows.some(r => r.status === "threshold_not_met")) return statusMeta("threshold_not_met");
  return statusMeta("reference_only");
}

function projectCard(project) {
  const item = projectText(project);
  const card = element("article", undefined, "project");
  const rows = recordsByProject.get(item.id) ?? [];
  const head = element("div", undefined, "project-head");
  const badge = bestStatusFor(rows);
  head.append(element("h3", item.name), element("span", t(badge.shortKey), "status-pill " + badge.cls));
  card.append(head);

  const meta = element("p");
  if (rows.length) {
    meta.append(item.category + " · " + t("recordQuantity", rows.length) + " · ", element("span", t("recentDate", rows[0].date), "nowrap"));
  } else {
    meta.textContent = item.category + " · " + t("awaiting");
  }
  card.append(meta);

  if (rows.length) {
    const latest = recordText(rows[0]);
    card.append(element("p", t("latestScore", scoreText(latest), latest.unit) + " · " + latest.model, "project-score"));
  } else if (item.note) {
    card.append(element("p", item.note));
  }

  const foot = element("div", undefined, "project-foot");
  if (rows.length) foot.append(button(t("openRecords"), "text-button", () => openRecord(item.id)));
  else addSources(foot, t("leads"), item.sources);
  card.append(foot);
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
  const meta = element("span", undefined, "item-meta");
  meta.append(row.model + " · ", element("span", row.date + " · " + t(row.date_kind), "nowrap"));
  title.append(element("span", rowTitle(row), "item-title"), meta);
  const st = statusMeta(row.status);
  const score = element("span", scoreText(row), "datum");
  score.append(element("small", row.unit + " · " + t(row.reference_value === null ? "rawMetric" : "scoreVsRef")));
  summary.append(title, element("span", t(row.status), "status-pill " + st.cls), score);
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

function jumpToRecordsWithStatus(statusValue) {
  byId("record-project").value = "";
  byId("status").value = statusValue;
  byId("search").value = "";
  recordLimit = 20;
  renderRecords();
  byId("results").scrollIntoView({block: "start"});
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
    for (const id of spotlightOrder) ordered.add(id);
    for (const kind of chartModes) {
      for (const points of graphs[kind]) {
        if (datedPoints(points, kind).length > 1) ordered.add(points[0].row.project);
      }
    }
    for (const item of catalog) ordered.add(item.id);
    [...ordered].forEach((id, index) => colorIndex.set(id, index));
    refreshColors();

    byId("project-count").textContent = catalog.length;
    byId("mean-count").textContent = records.filter(row => row.status === "above_human_mean").length;
    byId("gold-count").textContent = records.filter(row => row.status === "gold_standard").length;
    byId("last-date").textContent = records[0]?.date ?? "—";
    const year = records[0]?.date.slice(0, 4);
    if (year) byId("latest-period").value = year;
    byId("plot-wrap").classList.remove("is-loading");
    renderLanguage();
  } catch (error) {
    loadFailed = true;
    byId("plot-wrap").classList.remove("is-loading");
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

function toggleTheme() {
  const nextDark = document.documentElement.dataset.theme !== "dark";
  if (nextDark) document.documentElement.dataset.theme = "dark";
  else delete document.documentElement.dataset.theme;
  try { localStorage.setItem("benchmark-theme", nextDark ? "dark" : "light"); } catch (_) {}
  byId("theme").setAttribute("aria-label", t(nextDark ? "themeToLight" : "themeToDark"));
  refreshColors();
  if (eligible[mode]) {
    renderLegend();
    plot();
  }
}

byId("theme").addEventListener("click", toggleTheme);
byId("language").addEventListener("click", () => {
  language = language === "en" ? "zh" : "en";
  try { localStorage.setItem("benchmark-language", language); } catch (_) {}
  renderLanguage();
});

byId("metric-projects").addEventListener("click", () => byId("catalog").scrollIntoView({block: "start"}));
byId("metric-mean").addEventListener("click", () => jumpToRecordsWithStatus("above_human_mean"));
byId("metric-gold").addEventListener("click", () => jumpToRecordsWithStatus("gold_standard"));
byId("metric-recent").addEventListener("click", () => jumpToRecordsWithStatus("all"));

for (const kind of chartModes) byId(kind + "-mode").addEventListener("click", () => switchMode(kind));
byId("period").addEventListener("change", plot);
byId("scale").addEventListener("change", plot);
byId("legend-expand").addEventListener("click", () => {
  if (!eligible[mode]?.length) return;
  legendExpanded = !legendExpanded;
  renderLegend();
});
for (const id of ["featured", "all-series", "clear-series"]) {
  byId(id).addEventListener("click", () => {
    if (!eligible[mode]) return;
    if (id === "featured") {
      useFeatured();
      legendExpanded = false;
    } else if (id === "all-series") {
      activeDomain = "";
      selections[mode] = new Set(eligible[mode].map(item => item.id));
      selectionPreset[mode] = "all";
    } else {
      activeDomain = "";
      selections[mode] = new Set();
      selectionPreset[mode] = "custom";
      legendExpanded = true;
    }
    renderDomainPills();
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
window.addEventListener("resize", updateLegendOverflow);
applyLanguage();
load();
