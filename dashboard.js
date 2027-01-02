"use strict";

const byId = id => document.getElementById(id);
const chartCategories = ["reference", "background", "task", "open"];
const chartModes = ["overview", ...chartCategories];
const narrow = matchMedia("(max-width: 640px)");
const rowTitle = row => [row.benchmark, row.edition].join(" · ");
const scoreText = row => row.reference_value === null ? row.score : row.score + " / " + row.reference_value;
const relativeNumber = new Intl.NumberFormat("en", {maximumFractionDigits: 1});
const chart = new TrendChart(byId("plot"), byId("plot-tip"), chartPointText, selectPlotPoint, t);

// The first five also form the mobile selection, spanning the 2010s and the latest contests.
const overviewOrder = [
  "imagenet", "squad", "mmlu", "imo", "arc-agi-2", "glue", "osworld", "simplebench", "charxiv",
  "gpqa", "hss", "ioi",
];
// Task percentages use a separate set. Start with benchmarks with multiple dates.
const taskOrder = [
  "charxiv", "gpqa", "glue", "swe-verified", "hle", "videomme", "arc-agi-2", "ioi", "mmlu",
  "webarena-verified", "mmmu", "frontiermath",
];
const spotlightOrder = [
  "imo", "osworld", "simplebench", "quickgamebench", "arc-agi-2", "ioi", "charxiv", "gpqa", "babyvision",
  "hss", "mathvista", "egoexo-next", "toc-bench", "clockbench", "arch-b", "imagenet", "squad", "glue", "webarena", "race", "mmlu", "gaia",
  "swe-verified", "hle", "longbench", "videomme", "osworld-verified", "gdpval",
];

const catalogHighlights = [
  "robodeliberator", "quickgamebench", "spreadsheetbench", "imo", "uzblimp", "genread-cn",
  "arc-agi-2", "toc-bench", "irokobench", "metr-horizon", "qfrblima", "australian-soc",
];
const localFile = location.protocol === "file:";
let records = [], catalog = [], catalogEn = {}, evidenceEn = {}, comparisons = [], methods = [];
let loadFailed = false, activePoint = null, groupFilter = "all", filteredRecords = [];
const projects = new Map(), recordsByProject = new Map(), colors = new Map();
const summaries = new Map(), catalogSearch = new Map(), recordSearch = new Map();
const caseByBaseline = new Map();
let catalogScope = new Set();
const graphs = {}, eligible = {}, views = {};
let mode = "overview", legendExpanded = false, recordLimit = 20, projectLimit = 12;

function projectText(item) {
  return language === "en" ? {...item, ...catalogEn[item.id]} : item;
}

function recordText(row) {
  if (language === "zh") return row;
  const baseline = evidenceEn.baselines?.[row.baseline];
  const observation = evidenceEn.observations?.[row.id];
  const directory = row.baseline === "frontiermath-open-ai-solved" && row.date_kind === "retrieved";
  return {...row, ...baseline, ...observation,
    model: directory ? "Epoch AI problem directory count" : observation?.model ?? row.model,
    track: observation?.track ?? evidenceEn.tracks?.[row.track] ?? row.track,
    protocol: observation?.protocol ?? evidenceEn.protocols?.[row.protocol] ?? row.protocol};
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
  // Preserve the first nine colours when adding the three extended picks.
  const order = mode === "overview" ? overviewOrder : mode === "task" ? taskOrder : spotlightOrder;
  const available = new Set(eligible[mode].map(item => item.id));
  const ranked = [...new Set([...order.filter(id => available.has(id)), ...available])];
  const selected = selectedProjects();
  const used = new Set();
  ranked.forEach((id, index) => {
    let color = palette[index % palette.length];
    if (selected.has(id)) {
      if (used.has(color)) color = palette.find(value => !used.has(value)) ?? color;
      used.add(color);
    }
    colors.set(id, color);
  });
}

function addSources(container, label, urls) {
  if (!urls.length) return;
  const line = element("p");
  line.append(element("strong", label + " "));
  for (const [index, url] of urls.entries()) {
    if (!url.startsWith("https://")) continue;
    const address = new URL(url);
    const page = address.hash.match(/^#page=(\d+)$/)?.[1];
    const link = element("a", address.hostname.replace(/^www\./, "") + (page ? t("sourcePage", page) : urls.length > 1 ? " · " + (index + 1) : ""));
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    line.append(link, " ");
  }
  container.append(line);
}

function benchmarkLabel(project) {
  const label = projectText(projects.get(project)).label;
  if (mode === "overview" && !currentView().custom && project === "gpqa") return "GPQA Extended";
  if (mode === "background" && project === "ioi") return t("ioiArchive");
  return label;
}

function chartPointText(point, chartMode) {
  const row = recordText(point.row);
  const label = t(chartMode === "task" ? "taskScore" : "referenceIndex", relativeNumber.format(point.value));
  const date = (point.contest ? t("editionDate", point.contest) + " · " : "") + row.date + " (" + t(row.date_kind) + ") · " + t(row.evidence);
  const proximity = point.fromCurve ? t("nearestScore") + " · " : "";
  const replay = ioiReplay(row);
  const name = replay ? t(replay) : projectText(projects.get(row.project)).name;
  if (chartMode === "open") return name + "\n" + date + "\n" + t("problemsSolved", relativeNumber.format(point.value));
  return name + "\n" + row.edition + " · " + proximity + row.model + " · " + date
    + "\n" + label + " · " + scoreText(row) + " " + row.unit + " · " + t(row.reference_kind)
    + (chartMode === "reference" || chartMode === "overview" ? " · " + t(row.status) : "");
}

function clearPoint() {
  activePoint = null;
  chart.setHighlight(null, null);
  byId("point-select").value = "";
  byId("chart-detail").hidden = true;
  for (const item of byId("point-strip").querySelectorAll("[data-project]")) item.setAttribute("aria-pressed", "false");
}

function selectPlotPoint(point, chartMode) {
  if (point.muted && !chart.data.selected.has(point.row.project)) {
    if (currentView().domain !== projects.get(point.row.project).category) currentView().domain = "";
    toggleProject(point.row.project);
    renderChart(point);
    return;
  }
  showPoint(point, chartMode);
}

function showPoint(point, chartMode) {
  activePoint = point;
  chart.setHighlight(point.row.project, point.row.id);
  const scope = byId("point-project");
  if (!scope.hidden && scope.value !== point.row.project) {
    scope.value = point.row.project;
    renderPointOptions();
  }
  byId("point-select").value = point.row.id;
  const strip = byId("point-strip");
  for (const item of strip.querySelectorAll("[data-project]")) {
    const active = item.dataset.project === point.row.project && !point.muted;
    item.setAttribute("aria-pressed", active);
    if (active && strip.scrollHeight > strip.clientHeight) {
      if (item.offsetTop < strip.scrollTop) strip.scrollTop = item.offsetTop;
      else if (item.offsetTop + item.offsetHeight > strip.scrollTop + strip.clientHeight) {
        strip.scrollTop = item.offsetTop + item.offsetHeight - strip.clientHeight;
      }
    }
  }
  const detail = byId("chart-detail");
  const text = chartPointText(point, chartMode).replaceAll("\n", " · ");
  const info = element("div");
  const row = recordText(point.row);
  info.append(element("strong", text), element("p", row.protocol));
  if (row.margin !== null) info.append(element("p", marginText(row)));
  detail.replaceChildren(info, button(t("viewEvidence"), "text-button", () => openRecord(point.row.project, point.row.id)));

  const points = pointsByProject.get(row.project);
  if (points.length > 1) {
    const position = points.findIndex(p => p.row.id === row.id);
    const step = (key, delta) => {
      const next = points[position + delta];
      const control = button(t(key), "text-button", () => {
        showPoint(next, chartMode);
        const same = byId(key);
        (same.disabled ? byId(delta > 0 ? "earlierPoint" : "laterPoint") : same).focus({preventScroll: true});
      });
      control.id = key;
      control.disabled = !next;
      return control;
    };
    const steps = element("div", undefined, "point-steps");
    steps.append(step("earlierPoint", -1), element("span", (position + 1) + " / " + points.length), step("laterPoint", 1));
    detail.append(steps);
  }
  detail.append(button(t("clearPoint"), "text-button", () => {
    clearPoint();
    byId("point-select").focus({preventScroll: true});
  }));
  detail.hidden = false;
}

// Keep every plotted result accessible without opening a thousand-option menu.
const pointsByProject = new Map();
function renderPointOptions() {
  const project = byId("point-project").value;
  const picker = byId("point-select");
  picker.replaceChildren();
  let count = 0;
  for (const [id, points] of pointsByProject) {
    if (project && id !== project) continue;
    const group = element("optgroup");
    group.label = projectText(projects.get(id)).label;
    for (const point of points.slice().reverse()) {
      const row = recordText(point.row);
      const score = row.score + (row.unit === "%" ? "%" : " " + row.unit);
      const replay = ioiReplay(row);
      const date = (replay ? t(replay) + " · " : "") + (point.contest ?? row.date);
      group.append(new Option([date, row.model, score, row.edition, row.track].join(" · "), row.id));
    }
    count += points.length;
    picker.append(group);
  }
  picker.prepend(new Option(t("choosePoint", count), ""));
  picker.value = "";
}

function renderPointPicker() {
  byId("point-picker").hidden = !chart.points.length;
  pointsByProject.clear();
  const labels = new Map(eligible[mode].map(item => [item.id, projectText(item).label]));
  const order = new Intl.Collator(language);
  const sorted = chart.points.slice().sort((a, b) =>
    order.compare(labels.get(a.row.project), labels.get(b.row.project)) || a.time - b.time || a.value - b.value);
  for (const point of sorted) {
    if (!pointsByProject.has(point.row.project)) pointsByProject.set(point.row.project, []);
    pointsByProject.get(point.row.project).push(point);
  }
  const scope = byId("point-project");
  scope.hidden = pointsByProject.size < 2 || (!currentView().all && chart.points.length <= 100);
  scope.replaceChildren();
  if (!scope.hidden) {
    for (const id of pointsByProject.keys()) {
      const item = projectText(projects.get(id));
      scope.add(new Option(item.label, id));
    }
    const first = [...chart.data.selected].find(id => pointsByProject.has(id));
    if (first) scope.value = first;
  }
  renderPointOptions();
}

function newView() {
  return {size: null, all: false, custom: null, added: new Set(), removed: new Set(), domain: "", keep: ""};
}

function currentView() {
  return views[mode] ??= newView();
}

function tier(view) {
  return view.size ?? (narrow.matches ? 5 : 12);
}

function featuredSetFor(kind, keep = "") {
  const items = eligible[kind] ?? [];
  const limit = tier(views[kind] ?? {});
  const order = kind === "overview" ? overviewOrder : kind === "task" ? taskOrder : spotlightOrder;
  const ids = new Set(items.map(item => item.id));
  const ranked = new Set([...order, ...items.filter(item => item.featured).map(item => item.id), ...ids]);
  const picked = [...ranked].filter(id => ids.has(id)).slice(0, limit);
  if (keep && !picked.includes(keep) && ids.has(keep)) picked[picked.length - 1] = keep;
  return new Set(picked);
}

function selectedProjects() {
  const view = currentView();
  if (view.custom) return view.custom;
  const picked = featuredSetFor(mode, view.keep);
  for (const id of view.added) picked.add(id);
  for (const id of view.removed) picked.delete(id);
  return picked;
}

function toggleProject(id) {
  const view = currentView();
  const selected = selectedProjects().has(id);
  if (view.custom) {
    if (selected) view.custom.delete(id);
    else view.custom.add(id);
  } else if (selected) {
    view.added.delete(id);
    if (featuredSetFor(mode).has(id)) view.removed.add(id);
    if (id === view.keep) view.keep = "";
  } else {
    view.removed.delete(id);
    if (!featuredSetFor(mode, view.keep).has(id)) view.added.add(id);
  }
}

function updateLegendButtons() {
  const view = currentView();
  const count = eligible[mode].length;
  byId("series-controls").hidden = count <= 1 && selectedProjects().size > 0;
  byId("all-series").hidden = count <= 1;
  byId("clear-series").hidden = count <= 1;
  const defaults = !view.custom && !view.all && !view.added.size && !view.removed.size;
  byId("featured").setAttribute("aria-pressed", defaults);
  byId("featured").textContent = t(defaults ? "featured" : "restoreSeries");
  byId("featured").title = t("resetFeatured");
  for (const control of byId("featured-sizes").querySelectorAll("[data-size]")) {
    const size = Number(control.dataset.size);
    control.hidden = size > count;
    control.setAttribute("aria-pressed", !view.custom && size === tier(view));
    control.setAttribute("aria-label", t("pickSize", size));
  }
  byId("all-series").setAttribute("aria-pressed", view.all);
  byId("muted-key").hidden = !view.all;
}

function renderPointStrip() {
  const strip = byId("point-strip");
  strip.replaceChildren();
  strip.classList.toggle("many", chart.data.selected.size > 12);
  if (eligible[mode].length <= 1) return;
  for (const id of chart.data.selected) {
    const point = pointsByProject.get(id)?.findLast(p => !p.muted);
    const name = benchmarkLabel(id);
    const chip = button(name, "chip", () => {
      if (activePoint?.row.id === point.row.id) clearPoint();
      else showPoint(point, mode);
    });
    chip.dataset.project = id;
    chip.setAttribute("aria-pressed", "false");
    chip.disabled = !point;
    chip.title = point ? chartPointText(point, mode) : t("noPlot");
    const dot = element("i", undefined, "series-dot");
    dot.style.color = colors.get(id);
    dot.setAttribute("aria-hidden", "true");
    chip.prepend(dot);
    const remove = button("×", "remove-series", () => {
      const next = chip.parentElement.nextElementSibling ?? chip.parentElement.previousElementSibling;
      const nextId = next?.firstElementChild.dataset.project;
      toggleProject(id);
      renderChart(activePoint?.row.project === id ? null : activePoint);
      const nearby = [...strip.querySelectorAll("[data-project]")].find(b => b.dataset.project === nextId && !b.disabled);
      (nearby ?? byId("series-search")).focus({preventScroll: true});
    });
    remove.setAttribute("aria-label", t("removeSeries", name));
    const pair = element("div", undefined, "series-chip");
    pair.append(chip, remove);
    strip.append(pair);
  }
}

function renderPlotHeading() {
  const {projects, highlighted} = chart.summary;
  byId("plot-heading").hidden = !projects;
  byId("plot-study").hidden = !projects;
  byId("save-plot").disabled = !projects;
  const scope = [t(mode + "Mode"), t("plotShown", projects)];
  if (chart.data.showAll && highlighted) scope.push(t("plotHighlighted", highlighted));
  byId("plot-title").textContent = t("heroLead") + " " + t("heroSubject");
  byId("plot-scope").textContent = scope.join(" · ");
  byId("plot-unit").textContent = mode === "open" ? t("openUnit") : byId("reference-label").textContent;
}

function plot(keepPoint = null) {
  const view = currentView();
  const selected = selectedProjects();
  const focus = mode !== "open" && byId("scale").value === "focus";
  const names = new Map(eligible[mode].map(item => [item.id, benchmarkLabel(item.id)]));
  chart.update({groups: graphs[mode], selected, showAll: view.all, curated: !view.custom, mode,
    from: Number(byId("period").value), colors, focus, names});
  renderPlotHeading();
  const {projects: shownProjects, highlighted, connections, timeDivider, scoreFocus} = chart.summary;
  byId("legend-count").textContent = view.all
    ? t("allCount", shownProjects, highlighted, connections)
    : t("selectedCount", shownProjects, eligible[mode].length, connections);
  const note = byId("scale-note");
  note.hidden = !timeDivider && !scoreFocus;
  if (!note.hidden) note.textContent = t(timeDivider ? (scoreFocus ? "focusBoth" : "focusYears") : "focusScores", timeDivider);

  const notes = [];
  if (chart.points.some(p => p.row.baseline === "gpqa-extended-human" && !p.muted && p.row.status === "above_human_mean")) notes.push(t("gpqaNote"));
  if (chart.points.some(p => ioiReplay(p.row) === "ioiRetest" && !p.muted)) notes.push(t("ioiNote"));
  if (chart.points.some(p => ioiReplay(p.row) === "ioiArchive")) notes.push(t("ioiArchiveNote"));
  byId("series-note").hidden = notes.length === 0;
  byId("series-note").textContent = notes.join(" ");

  activePoint = null;
  byId("chart-detail").hidden = true;
  renderPointPicker();
  renderPointStrip();
  const point = keepPoint && chart.points.find(p => p.row.id === keepPoint.row.id);
  if (point) showPoint(point, mode);
}

function closeLegend() {
  legendExpanded = false;
  byId("series-search").value = "";
}

function renderDomainPills() {
  const container = byId("legend-domains");
  const categories = [...new Set(eligible[mode].map(item => item.category))];
  const view = currentView();
  container.hidden = categories.length <= 1 || !!byId("series-search").value.trim();
  if (container.hidden) return;
  const categoryNames = new Map(catalog.map(item => [item.category, projectText(item).category]));
  const pills = ["", ...categories].map(category => {
    const pill = button(category ? categoryNames.get(category) : t("allFieldsShort"), "domain-pill", () => {
      view.domain = view.domain === category ? "" : category;
      view.custom = view.domain ? new Set(eligible[mode].filter(item => item.category === view.domain).map(item => item.id)) : null;
      renderChart();
    });
    pill.setAttribute("aria-pressed", view.domain === category);
    return pill;
  });
  container.replaceChildren(...pills);
}

function seriesMatches() {
  const normalize = text => text.normalize("NFKC").toLowerCase().replace(/[\s._–—-]+/g, "");
  const query = normalize(byId("series-search").value);
  const domain = currentView().domain;
  return eligible[mode].filter(item => {
    if (!query) return !domain || item.category === domain;
    const en = catalogEn[item.id];
    return [item.id, item.name, item.label, item.category, en.name, en.label, en.category, benchmarkLabel(item.id)]
      .some(value => value && normalize(value).includes(query));
  });
}

function renderLegend() {
  const search = byId("series-search");
  const searching = !!search.value.trim();
  const items = legendExpanded ? seriesMatches() : eligible[mode];
  byId("series-options").hidden = !legendExpanded;
  byId("legend-expand").setAttribute("aria-expanded", legendExpanded);
  byId("legend-expand").textContent = legendExpanded ? t("hideProjects") : t("chooseProjects", items.length);
  byId("series-empty").hidden = !!items.length;
  if (!legendExpanded) return;
  renderDomainPills();
  const selected = selectedProjects();
  const chips = items.map(item => {
    const id = item.id;
    const chip = button(benchmarkLabel(id), "chip", () => {
      if (searching) {
        const view = currentView();
        if (view.domain && view.domain !== item.category) view.domain = "";
        if (!selected.has(id)) toggleProject(id);
        closeLegend();
        renderChart();
        const point = pointsByProject.get(id)?.findLast(p => !p.muted);
        if (point) showPoint(point, mode);
        search.focus({preventScroll: true});
      } else {
        toggleProject(id);
        const scroll = byId("legend").scrollTop;
        renderChart(activePoint?.row.project === id ? null : activePoint);
        byId("legend").scrollTop = scroll;
        [...byId("legend").children].find(node => node.dataset.project === id)?.focus({preventScroll: true});
      }
    });
    chip.dataset.project = id;
    chip.setAttribute("aria-pressed", selected.has(id));
    chip.title = projectText(item).name;
    chip.addEventListener("pointerenter", () => {
      if (selected.has(id) || currentView().all) chart.setHighlight(id);
    });
    chip.addEventListener("pointerleave", () => chart.setHighlight(activePoint?.row.project ?? null));
    const dot = element("i", undefined, "series-dot");
    dot.style.color = selected.has(id) ? colors.get(id) : "var(--outline)";
    dot.setAttribute("aria-hidden", "true");
    chip.prepend(dot);
    return chip;
  });
  byId("legend").replaceChildren(...chips);
}

function renderChart(keepPoint = null) {
  refreshColors();
  updateLegendButtons();
  renderLegend();
  plot(keepPoint);
}

function switchMode(next) {
  if (!eligible[next]) return;
  const same = mode === next;
  mode = next;
  closeLegend();
  for (const kind of chartModes) byId(kind + "-mode").setAttribute("aria-pressed", mode === kind);
  byId("chart-caption").textContent = t(mode + "Caption");
  byId("reference-label").textContent = t(mode === "task" ? "taskLine" : mode === "background" ? "backgroundLine" : "refLine");
  byId("below-key").hidden = mode !== "reference" && mode !== "overview";
  byId("background-key").hidden = mode !== "background" && mode !== "overview";
  byId("changed-key").hidden = mode === "background" || mode === "open";
  byId("reference-key").hidden = mode === "open";
  byId("scale-control").hidden = mode === "open";
  byId("chart-note").textContent = t(mode === "open" ? "openNote" : mode === "background" ? "backgroundNote" : "chartNote");
  renderChart(same ? activePoint : null);
}

function statusMeta(status) {
  if (status === "gold_standard") return {cls: "gold", shortKey: "badgeGold"};
  if (status === "above_human_mean") return {cls: "mean", shortKey: "badgeMean"};
  if (status === "threshold_not_met") return {cls: "below", shortKey: "badgeBelow"};
  return {cls: "reference", shortKey: "badgeRef"};
}

const groupNames = {all: "allProjects", passed: "groupPassed", pending: "groupPending", context: "groupContext"};

// The study counts cover all projects, independently of the chart's visible series and years.
function renderPlotStudy(counts, total, mean, gold) {
  const metric = (n, key, color = "text") => ({n, label: t(key), color});
  const study = [
    {detail: t("studyRecords", total), metrics: [metric(counts.all, "studyProjects")]},
    {detail: t("studyContext", counts.context), metrics: [metric(counts.passed + counts.pending, "studyMatched")]},
    {detail: t("studyBreakdown", mean, gold), metrics: [
      metric(counts.passed, "studyPassed", "mean"), metric(counts.pending, "studyPending", "gold"),
    ]},
  ];
  byId("plot-study").replaceChildren(...study.map(({detail, metrics}) => {
    const block = element("div");
    const line = element("div");
    for (const {n, label, color} of metrics) {
      const value = element("strong", n);
      value.style.color = "var(--" + color + ")";
      const span = element("span");
      span.append(value, " " + label);
      line.append(span);
    }
    block.append(line, element("small", detail));
    return block;
  }));
  byId("save-plot").onclick = () => downloadPlot(study);
}

function renderOverview() {
  const all = [...summaries.values()];
  const counts = {all: all.length};
  for (const kind of ["passed", "pending", "context"]) {
    counts[kind] = all.filter(summary => summary.group === kind).length;
    byId(kind + "-count").textContent = counts[kind];
  }
  byId("project-count").textContent = counts.all;
  const total = new Intl.NumberFormat(language).format(records.length);
  byId("total-observations").textContent = t("recordQuantity", total);
  const mean = all.filter(x => x.hasMean).length, gold = all.filter(x => x.hasGold).length;
  byId("passed-summary").textContent = t("passedSummary", mean, gold);
  renderPlotStudy(counts, total, mean, gold);
  byId("overview-note").textContent = t("countingNote", counts.passed + counts.pending, records[0].date, t(records[0].date_kind));
  const thresholdCount = all.reduce((sum, item) => sum + item.testedCount, 0);
  byId("inspect-thresholds").hidden = !thresholdCount;
  byId("inspect-thresholds").textContent = t("inspectThresholds", thresholdCount);
  byId("group-filters").replaceChildren(...Object.entries(groupNames).map(([id, key]) => {
    const chip = button(t(key) + " · " + counts[id], "domain-pill", () => selectGroup(id));
    chip.dataset.group = id;
    return chip;
  }));
}

function selectGroup(id, jump = false) {
  groupFilter = id;
  if (jump) {
    for (const name of ["category", "context", "catalog-search"]) byId(name).value = "";
    byId("catalog-order").value = "featured";
  }
  projectLimit = 12;
  renderCatalog();
  if (jump) {
    byId("group-filters").querySelector('[aria-pressed="true"]').focus({preventScroll: true});
    byId("catalog").scrollIntoView({block: "start"});
  }
}

function addComparisonButton(container, row) {
  const example = caseByBaseline.get(row.baseline);
  if (!caseIncludes(row, example)) return;
  container.append(button(t("openComparison"), "text-button", () => {
    byId("case").value = example.id;
    const inDefault = selectColumns(example).baselines.includes(row.baseline);
    renderComparison(inDefault ? "" : row.baseline, "");
    byId("case").focus({preventScroll: true});
    byId("conditions").scrollIntoView({block: "start"});
  }));
}

function renderComparison(left = byId("case-left").value, right = byId("case-right").value) {
  const local = pair => pair[language === "zh" ? 1 : 0];
  const source = comparisons.find(item => item.id === byId("case").value) ?? comparisons[0];
  const adjustable = source.baselines.length > 2;
  byId("case-columns").hidden = !adjustable;
  const example = adjustable ? selectColumns(source, left, right) : source;
  for (const [i, id] of ["case-left", "case-right"].entries()) {
    const select = byId(id);
    select.replaceChildren();
    if (!adjustable) continue;
    source.baselines.forEach((key, column) => {
      const option = new Option(local(source.labels[column]), key);
      option.disabled = key === example.baselines[1 - i];
      select.add(option);
    });
    select.value = example.baselines[i];
  }
  const pairs = matchedPairs(records, example);
  if (!pairs.length) {
    byId("case-body").textContent = t("noRecords");
    return;
  }
  const first = pairs[0][0];
  const percent = first.unit === "%";
  const minutes = first.unit === "分钟";
  const unit = recordText(first).unit;
  const scale = percent ? 100 : Math.max(1, ...pairs.flat().map(row => Number(row.score)));
  const grid = element("table", undefined, "comparison-grid");
  const caption = element("caption", t("differenceLabel", percent ? t("percentagePoints") : unit));
  if (first.direction === "lower") caption.append(" " + t("lowerChange"));
  grid.append(caption);
  const head = grid.createTHead().insertRow();
  for (const label of [t("model"), ...example.labels.map(local), t("difference")]) {
    const th = element("th", label);
    th.scope = "col";
    head.append(th);
  }
  const body = grid.createTBody();
  for (const [a, b] of pairs) {
    const row = body.insertRow();
    const model = element("th", recordText(a).model);
    model.scope = "row";
    row.append(model);
    for (const [i, observation] of [a, b].entries()) {
      const bar = button(undefined, "score-bar", () => openRecord(observation.project, observation.id));
      const score = minutes ? Number(observation.score).toFixed(2) : observation.score + (percent ? "%" : "");
      bar.setAttribute("aria-label", [recordText(observation).model, local(example.labels[i]), observation.score + " " + unit, t("viewEvidence")].join(" · "));
      const value = element("i");
      value.style.width = (100 * Number(observation.score) / scale) + "%";
      bar.append(value, element("span", score));
      row.insertCell().append(bar);
    }
    const change = pairedDifference(a, b);
    row.insertCell().textContent = minutes ? Number(change).toFixed(2) : change;
  }
  const info = element("div", undefined, "comparison-info");
  info.append(element("h3", projectText(projects.get(first.project)).name),
    element("p", local(example.note)), element("small", t(first.date_kind) + " · " + first.date));
  addSources(info, t(first.evidence), [...new Set(pairs[0].flatMap(row => row.sources))]);
  info.append(
    button(t("openRecords"), "text-button", () => openRecord(first.project)));
  byId("case-body").replaceChildren(grid, info);
}

function renderGuide() {
  const local = language === "zh" ? 1 : 0;
  const open = new Set([...byId("guide-list").querySelectorAll("[open]")].map(node => node.id));
  byId("guide-list").replaceChildren(...methods.map(item => {
    const detail = element("details");
    detail.id = "guide-" + item.id;
    detail.open = open.has(detail.id);
    detail.append(element("summary", item.title[local]), element("p", item.note[local]));
    const links = element("div", undefined, "method-links");
    for (const [title, href] of item.sources) {
      const link = element("a", title);
      link.href = href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      links.append(link);
    }
    detail.append(links);
    return detail;
  }));
}

function showInChart(row) {
  const next = chartCategories.find(kind => valueOnChart(row, kind) !== null);
  if (!next) return;
  byId("period").value = "0";
  views[next] = {...newView(), custom: new Set([row.project])};
  activePoint = null;
  switchMode(next);
  byId("trend").scrollIntoView({block: "start"});
}

function projectCard(project) {
  const item = projectText(project);
  const card = element("article", undefined, "project");
  const rows = recordsByProject.get(item.id);
  const {representative, passedCount, testedCount, thresholds} = summaries.get(item.id);
  const head = element("div", undefined, "project-head");
  const badge = representative ? statusMeta(representative.status) : {shortKey: "badgeAwaiting", cls: "reference"};
  head.append(element("h3", item.name), element("span", t(badge.shortKey), "status-pill " + badge.cls));
  const meta = [item.category, item.context && t("ctx_" + item.context), t("recordQuantity", rows.length)];
  card.append(head, element("p", [...new Set(meta.filter(Boolean))].join(" · ")));
  const foot = element("div", undefined, "project-foot");
  if (representative) {
    const row = recordText(representative);
    card.dataset.observation = row.id;
    card.dataset.status = row.status;
    const score = element("p", undefined, "project-score");
    score.append(element("strong", scoreText(row) + " " + row.unit), " · " + t(row.reference_kind));
    card.append(score, element("p", [row.model, row.edition, row.date].join(" · ")));
    if (testedCount > 1) {
      const details = element("details", undefined, "threshold-count");
      details.append(element("summary", t("thresholdCount", passedCount, testedCount)),
        element("p", t("thresholdBest")));
      for (const best of thresholds) {
        const entry = recordText(best);
        const label = [entry.edition, scoreText(entry) + " " + entry.unit, t(statusMeta(entry.status).shortKey)];
        const link = button(label.join(" · "), "text-button", () => openRecord(item.id, best.id));
        link.title = entry.model + " · " + entry.metric;
        details.append(link);
      }
      card.append(details);
    }
    if (item.note) card.append(element("p", item.note, "project-note"));
    foot.append(button(t("viewEvidence"), "text-button", () => openRecord(row.project, row.id)));
    addComparisonButton(foot, representative);
    if (chartCategories.some(kind => valueOnChart(row, kind) !== null)) {
      foot.append(button(t("viewPlot"), "text-button", () => showInChart(row)));
    }
  } else {
    card.append(element("p", item.note));
    addSources(foot, t("leads"), item.sources);
  }
  card.append(foot);
  return card;
}

function renderCatalog() {
  for (const chip of byId("group-filters").children) chip.setAttribute("aria-pressed", chip.dataset.group === groupFilter);
  const {matches: shown, categories, contexts} = catalogMatches(catalog, {
    query: byId("catalog-search").value, category: byId("category").value,
    context: byId("context").value, group: groupFilter,
  }, summaries, catalogSearch);
  const categoryNames = new Map(catalog.map(item => [item.category, projectText(item).category]));
  for (const [name, counts] of [["context", contexts], ["category", categories]]) {
    for (const option of byId(name).options) {
      if (!option.value) continue;
      const label = name === "context" ? t("ctx_" + option.value) : categoryNames.get(option.value);
      option.textContent = label + " · " + (counts.get(option.value) ?? 0);
    }
  }
  const order = byId("catalog-order").value;
  const dateOf = item => recordsByProject.get(item.id)[0]?.date ?? "";
  if (order === "name") {
    const collator = new Intl.Collator(language, {numeric: true, sensitivity: "base"});
    shown.sort((a, b) => collator.compare(projectText(a).name, projectText(b).name));
  } else {
    const ranks = new Map(catalogHighlights.map((id, i) => [id, i]));
    const rank = item => order === "featured" ? (ranks.get(item.id) ?? ranks.size) : 0;
    shown.sort((a, b) => rank(a) - rank(b) || dateOf(b).localeCompare(dateOf(a)));
  }
  catalogScope = new Set(shown.map(item => item.id));
  const count = shown.reduce((sum, item) => sum + recordsByProject.get(item.id).length, 0);
  byId("inspect-selection").textContent = t("inspectSelection", count);
  byId("inspect-selection").disabled = !count;
  byId("scope-label").textContent = t("scopeLabel", shown.length);
  if (byId("catalog-scope").checked) renderRecords();
  const visible = shown.slice(0, projectLimit);
  byId("catalog-count").textContent = shown.length ? t("projectsShown", visible.length, shown.length) : t("noProjects");
  byId("catalog-list").replaceChildren(...visible.map(projectCard));
  byId("more-projects").hidden = visible.length >= shown.length;
}

function marginText(row) {
  const sign = Number(row.margin) > 0 ? "+" : "";
  return t("margin", sign + row.margin, row.unit === "%" ? t("percentagePoints") : row.unit);
}

function renderRecord(observation) {
  const row = recordText(observation);
  const details = element("details", undefined, "record");
  details.id = "entry-" + row.id;
  const summary = element("summary");
  const title = element("span");
  const meta = element("span", undefined, "item-meta");
  meta.append(row.model + " · ", element("span", row.date + " · " + t(row.date_kind), "nowrap"));
  const tags = element("span", undefined, "record-tags");
  tags.append(element("span", t(row.evidence), row.evidence === "provider" ? "caution" : ""),
    element("span", t(row.reference_kind)));
  title.append(element("span", rowTitle(row), "item-title"), meta, tags);
  const st = statusMeta(row.status);
  const score = element("span", scoreText(row), "datum");
  score.append(element("small", row.unit + " · " + t(row.reference_value === null ? "rawMetric" : "scoreVsRef")));
  summary.append(title, element("span", t(row.status), "status-pill " + st.cls), score);
  const body = element("div", undefined, "record-body");
  if (row.margin !== null) body.append(element("strong", marginText(row), "margin"));
  for (const [label, content] of [
    ["metric", row.metric + (row.direction === "lower" ? t("lower") : "")],
    ["reference", row.reference], ["track", row.track], ["protocol", row.protocol],
  ]) {
    const line = element("p");
    line.append(element("strong", t(label) + " "), content);
    body.append(line);
  }
  const project = projectText(projects.get(row.project));
  const note = project.note;
  if (note) {
    const line = element("p");
    line.append(element("strong", t("benchmarkNote") + " "), note);
    body.append(line);
  }
  addSources(body, t("aiScore"), row.sources);
  const referenceLinks = row.reference_kind === "raw_metric"
    ? row.reference_sources.filter(url => !row.sources.includes(url)) : row.reference_sources;
  addSources(body, t("reference"), referenceLinks);
  addSources(body, t("projectSources"), project.sources.filter(url =>
    !row.sources.includes(url) && !row.reference_sources.includes(url)));
  addComparisonButton(body, observation);
  body.append(button(t(localFile ? "copyLocal" : "copyRecord"), "text-button", () => copyView("results", row.id)));
  details.append(summary, body);
  return details;
}

function setBaselineOptions() {
  const filter = byId("record-baseline");
  const old = filter.value;
  const versions = new Map();
  for (const row of recordsByProject.get(byId("record-project").value) ?? []) {
    const translated = recordText(row);
    versions.set(row.baseline, [translated.edition, translated.metric, t(row.reference_kind)].join(" · "));
  }
  filter.replaceChildren(new Option(t("allVersions"), ""));
  for (const [id, title] of versions) filter.add(new Option(title, id));
  if (versions.has(old)) filter.value = old;
  byId("baseline-filter").hidden = versions.size < 2;
}

function renderThresholdTotals(leaders, status) {
  const totals = byId("threshold-totals");
  totals.hidden = !leaders.length;
  if (totals.hidden) {
    totals.replaceChildren();
    return;
  }
  const reached = leaders.filter(row => matchesStatus(row, "crossings"));
  const distinct = rows => new Set(rows.map(row => row.project)).size;
  const column = (label, count, total) => {
    const node = element("div");
    const meter = element("meter");
    meter.max = total;
    meter.value = count;
    meter.setAttribute("aria-hidden", "true");
    node.append(element("span", t(label)), element("strong", count + " / " + total), meter);
    return node;
  };
  totals.replaceChildren(
    column("benchmarksReached", distinct(reached), distinct(leaders)),
    column("thresholdsReached", reached.length, leaders.length));
  if (status !== "all") totals.append(element("p", t("beforeOutcome")));
  if (byId("evidence").value === "exclude_provider") totals.append(element("p", t("excludedSources")));
}

function renderRecords() {
  const query = byId("search").value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const scope = byId("catalog-scope").checked ? catalogScope : null;
  const bestOnly = byId("threshold-best").checked;
  byId("threshold-hint").hidden = !bestOnly;
  for (const id of ["status", "basis"]) {
    const field = byId(id);
    for (const option of field.options) {
      option.disabled = bestOnly && ["reference_only", "task_maximum", "raw_metric", "human_reference"].includes(option.value);
    }
    if (field.selectedOptions[0]?.disabled) field.selectedIndex = 0;
  }
  const versions = byId("record-baseline");
  const thresholdIds = new Set(summaries.get(byId("record-project").value)?.thresholds.map(row => row.baseline));
  for (const option of versions.options) {
    option.disabled = bestOnly && Boolean(option.value) && !thresholdIds.has(option.value);
  }
  if (versions.selectedOptions[0]?.disabled) versions.selectedIndex = 0;
  const picker = byId("record-project");
  for (const option of picker.options) {
    const excluded = Boolean(scope && option.value && !scope.has(option.value));
    option.hidden = option.disabled = excluded;
  }
  if (scope && picker.value && !scope.has(picker.value)) {
    picker.value = "";
    setBaselineOptions();
  }
  const project = picker.value;
  const status = byId("status").value;
  const filters = {
    status: bestOnly ? "all" : status, basis: byId("basis").value,
    evidence: byId("evidence").value, baseline: byId("record-baseline").value, projects: scope,
  };
  const subset = project ? recordsByProject.get(project) : records;
  filteredRecords = subset.filter(row => {
    if (!matchesRecord(row, filters)) return false;
    return query.every(term => recordSearch.get(row.id).includes(term));
  });
  // A failed attempt on a previously passed test must not count as an unmet threshold.
  const leaders = bestOnly ? thresholdLeaders(filteredRecords) : [];
  renderThresholdTotals(leaders, status);
  if (bestOnly) filteredRecords = leaders.filter(row => matchesStatus(row, status));
  const visible = filteredRecords.slice(0, recordLimit);
  const n = filteredRecords.length;
  byId("record-count").textContent = n ? t(bestOnly ? "thresholdsShown" : "recordsShown", visible.length, n)
    : t(leaders.length ? "noOutcomes" : bestOnly ? "noThresholds" : "noRecords");
  const open = new Set([...byId("records").querySelectorAll("details[open]")].map(node => node.id));
  const entries = visible.map(renderRecord);
  for (const entry of entries) entry.open = open.has(entry.id);
  byId("records").replaceChildren(...entries);
  byId("more-records").hidden = visible.length >= n;
  byId("download-scope").textContent = t(n === records.length ? "downloadAll" : "downloadSelection", n);
  for (const type of ["csv", "json"]) byId("download-" + type).disabled = !n;
}

function clearRecordFilters(projectId = "") {
  byId("catalog-scope").checked = false;
  byId("threshold-best").checked = false;
  byId("record-project").value = projectId;
  byId("status").value = "all";
  for (const name of ["record-baseline", "basis", "evidence", "search"]) byId(name).value = "";
  setBaselineOptions();
  recordLimit = 20;
}

function highlightRecord(rowId) {
  const index = filteredRecords.findIndex(row => row.id === rowId);
  if (index < 0) return false;
  if (index >= recordLimit) {
    recordLimit = index + 1;
    renderRecords();
  }
  const entry = byId("entry-" + rowId);
  entry.open = true;
  entry.querySelector("summary").focus({preventScroll: true});
  entry.scrollIntoView({block: "center"});
  return true;
}

function openRecord(projectId, rowId) {
  clearRecordFilters(projectId);
  renderRecords();
  if (rowId) highlightRecord(rowId);
  else {
    byId("record-project").focus({preventScroll: true});
    byId("results").scrollIntoView({block: "start"});
  }
}

function saveFile(blob, name) {
  const anchor = element("a");
  anchor.href = URL.createObjectURL(blob);
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(anchor.href), 1000);
}

function downloadRecords(type) {
  if (!filteredRecords.length) return;
  const text = type === "csv" ? "\ufeff" + csvText(filteredRecords) : JSON.stringify(filteredRecords, null, 2) + "\n";
  const blob = new Blob([text], {type: type === "csv" ? "text/csv;charset=utf-8" : "application/json"});
  saveFile(blob, (filteredRecords.length === records.length ? "results" : "results-filtered") + "." + type);
}

function downloadPlot(study) {
  if (!chart.points.length) return;
  const keys = [...byId("plot-key").children].filter(key => !key.hidden).map(key => ({
    symbol: key.firstElementChild.className, label: key.lastElementChild.textContent,
  }));
  const notes = [byId("scale-note"), byId("series-note")].filter(node => !node.hidden).map(node => node.textContent);
  if (mode === "open") {
    keys.unshift({label: t("openCaption")});
    notes.push(t("openNote"));
  }
  const name = `ai-benchmarks-${mode}-${language}-${records[0].date}.png`;
  const image = trendImage(chart, {
    title: byId("plot-title").textContent, scope: byId("plot-scope").textContent,
    date: t("byDate") + " " + records[0].date + " (" + t(records[0].date_kind) + ")",
    study, keys, notes,
  });
  image.toBlob(blob => {
    if (blob) saveFile(blob, name);
    else showNotice(t("savePlotError"));
  });
}

const viewFields = ["context", "category", "catalog-search", "catalog-order", "record-project", "record-baseline", "status", "basis", "evidence", "search", "case", "period", "scale"];

function viewUrl(section, entry) {
  const url = new URL(location.href);
  url.hash = section;
  url.search = "";
  url.searchParams.set("lang", language);
  if (groupFilter !== "all") url.searchParams.set("group", groupFilter);
  if (byId("catalog-scope").checked) url.searchParams.set("scope", "catalog");
  if (byId("threshold-best").checked) url.searchParams.set("best", "threshold");
  url.searchParams.set("view", mode);
  const view = currentView();
  if (view.all) url.searchParams.set("series", "all");
  if (view.custom) url.searchParams.set(view.all ? "pins" : "series", [...view.custom].join(","));
  else if (eligible[mode].length > 1) {
    url.searchParams.set("featured", tier(view));
    if (view.added.size) url.searchParams.set("add", [...view.added].join(","));
    if (view.removed.size) url.searchParams.set("omit", [...view.removed].join(","));
    if (view.keep) url.searchParams.set("keep", view.keep);
  }
  if (activePoint) url.searchParams.set("point", activePoint.row.id);
  if (view.domain) url.searchParams.set("domain", view.domain);
  if (!byId("case-columns").hidden) {
    for (const name of ["case-left", "case-right"]) url.searchParams.set(name, byId(name).value);
  }
  for (const id of viewFields) {
    const field = byId(id);
    if (field.value && field.value !== field.options?.[0]?.value) url.searchParams.set(id, field.value);
  }
  if (entry) url.searchParams.set("entry", entry);
  return url.href;
}

function restoreView() {
  const params = new URL(location.href).searchParams;
  if (["en", "zh"].includes(params.get("lang"))) language = params.get("lang");
  if (Object.keys(groupNames).includes(params.get("group"))) groupFilter = params.get("group");
  byId("catalog-scope").checked = params.get("scope") === "catalog";
  byId("threshold-best").checked = params.get("best") === "threshold";
  if (chartModes.includes(params.get("view"))) mode = params.get("view");
  // Older shared selections omitted the view when it was the mean and gold chart.
  else if (!params.has("view") && (params.has("series") || params.has("point"))) mode = "reference";
  const view = currentView();
  const size = Number(params.get("featured"));
  if ([5, 9, 12].includes(size)) view.size = size;
  const allowed = new Set(eligible[mode].map(item => item.id));
  const parseIds = value => new Set((value ?? "").split(",").filter(id => allowed.has(id)));
  view.added = parseIds(params.get("add"));
  view.removed = parseIds(params.get("omit"));
  if (allowed.has(params.get("keep"))) view.keep = params.get("keep");
  view.all = params.get("series") === "all" && allowed.size > 1;
  const requested = params.get(params.get("series") === "all" ? "pins" : "series");
  if (requested !== null) {
    const selected = parseIds(requested);
    // An empty selection is deliberate. Ignore a stale link with only unknown IDs.
    if (!requested || selected.size) {
      view.custom = selected;
      const domain = params.get("domain");
      if (domain && eligible[mode].some(item => item.category === domain)
          && [...selected].every(id => projects.get(id).category === domain)) view.domain = domain;
    }
  }
  for (const id of viewFields) {
    if (id === "record-baseline") setBaselineOptions();
    const field = byId(id);
    const value = params.get(id);
    if (value && (!field.options || [...field.options].some(option => option.value === value))) field.value = value;
  }
  renderLanguage();
  if (!byId("case-columns").hidden) renderComparison(params.get("case-left"), params.get("case-right"));
  const point = chart.points.find(item => item.row.id === params.get("point"));
  if (point) showPoint(point, mode);
  const entry = params.get("entry");
  if (entry && highlightRecord(entry)) return;
  if (["#catalog", "#results", "#trend", "#conditions", "#guide", "#method", "#beyond"].includes(location.hash)) {
    byId(location.hash.slice(1)).scrollIntoView({block: "start"});
  }
}

let noticeTimer;
function showNotice(text) {
  const notice = byId("notice");
  clearTimeout(noticeTimer);
  notice.textContent = text;
  notice.hidden = false;
  noticeTimer = setTimeout(() => { notice.hidden = true; }, 2400);
}

async function copyView(section, entry) {
  const link = viewUrl(section, entry);
  try {
    await navigator.clipboard.writeText(link);
    showNotice(t(localFile ? "copiedLocal" : "copied"));
  } catch (_) {
    window.prompt(t("copyManually"), link);
  }
}

async function getData(url) {
  if (window.benchmarkData) return window.benchmarkData[url];
  const response = await fetch(url, {cache: "no-cache"});
  if (!response.ok) throw new Error(url + " · HTTP " + response.status);
  return response.json();
}

async function load() {
  try {
    [records, catalog, catalogEn, evidenceEn, comparisons, methods] = await Promise.all([
      getData("./results.json"), getData("./data/catalog.json"), getData("./data/catalog-en.json"), getData("./data/evidence-en.json"),
      getData("./data/comparisons.json"), getData("./data/methods.json"),
    ]);
    for (const item of catalog) {
      projects.set(item.id, item);
      recordsByProject.set(item.id, []);
      const option = element("option");
      option.value = item.id;
      byId("record-project").append(option);
    }
    for (const item of catalog) {
      const english = catalogEn[item.id];
      catalogSearch.set(item.id, [item.id, item.name, item.label, item.category, item.note,
        english.name, english.category, english.note, ...(copy["ctx_" + (item.context || "other")] ?? [])]
        .join(" ").toLowerCase());
    }
    for (const row of records) {
      recordsByProject.get(row.project).push(row);
      recordSearch.set(row.id, [catalogSearch.get(row.project), row.id, row.baseline, row.benchmark,
        row.edition, row.metric, row.model, row.date, row.protocol, row.reference, row.track,
        ...row.sources, ...row.reference_sources, ...Object.values(evidenceEn.baselines[row.baseline]),
        ...Object.values(evidenceEn.observations[row.id] ?? {}), evidenceEn.protocols[row.protocol],
        evidenceEn.tracks[row.track]].join(" ").toLowerCase());
    }
    for (const [id, rows] of recordsByProject) summaries.set(id, projectSummary(rows));
    for (const value of new Set(catalog.map(item => item.context || "other").sort())) {
      byId("context").add(new Option("", value));
    }
    for (const example of comparisons) {
      byId("case").add(new Option("", example.id));
      for (const key of example.baselines) caseByBaseline.set(key, example);
    }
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
    // Keep older time filters in shared links when the next calendar year arrives.
    const period = byId("period");
    const lastYear = period.options[period.options.length - 1].value;
    for (const year of [...new Set(records.map(row => row.date.slice(0, 4)))].sort()) {
      if (year <= lastYear) continue;
      const option = new Option("", year);
      option.dataset.year = "";
      period.add(option);
    }
    byId("plot-wrap").classList.remove("is-loading");
    restoreView();
  } catch (error) {
    loadFailed = true;
    byId("plot-wrap").classList.remove("is-loading");
    byId("chart-caption").textContent = t("loadError");
    console.error(error);
  }
}

function renderLanguage() {
  applyLanguage();
  if (localFile) {
    for (const node of document.querySelectorAll(".share")) node.textContent = t("copyLocal");
  }
  if (loadFailed) byId("chart-caption").textContent = t("loadError");
  if (!eligible.reference) return;
  for (const option of byId("record-project").options) {
    if (option.value) option.textContent = projectText(projects.get(option.value)).name;
  }
  comparisons.forEach((example, i) => {
    byId("case").options[i].textContent = example.title[language === "zh" ? 1 : 0];
  });
  setBaselineOptions();
  renderOverview();
  renderComparison();
  renderGuide();
  const inherited = catalog.filter(item => item.legacy).length;
  const verified = catalog.filter(item => recordsByProject.get(item.id).length).length;
  const charted = new Set(chartModes.flatMap(kind => eligible[kind].map(item => item.id))).size;
  const pending = catalog.length - verified;
  byId("plot-coverage").textContent = t("plotCoverage", charted, catalog.length) + (pending ? " " + t("awaitingCoverage", pending) : "");
  byId("catalog-caption").textContent = t("coverage", inherited, verified);
  switchMode(mode);
  renderCatalog();
  if (!byId("catalog-scope").checked) renderRecords();
}

function toggleTheme() {
  const nextDark = document.documentElement.dataset.theme !== "dark";
  if (nextDark) document.documentElement.dataset.theme = "dark";
  else delete document.documentElement.dataset.theme;
  try { localStorage.setItem("benchmark-theme", nextDark ? "dark" : "light"); } catch (_) {}
  byId("theme").setAttribute("aria-label", t(nextDark ? "themeToLight" : "themeToDark"));
  if (eligible[mode]) renderChart(activePoint);
}

byId("theme").addEventListener("click", toggleTheme);
const menu = byId("menu");
function setMenu(open) {
  menu.setAttribute("aria-expanded", open);
  byId("nav-links").classList.toggle("visible", open);
}
menu.addEventListener("click", () => setMenu(menu.getAttribute("aria-expanded") !== "true"));
document.addEventListener("click", event => {
  if (!menu.contains(event.target)) setMenu(false);
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
    setMenu(false);
    menu.focus();
  }
});
byId("language").addEventListener("click", () => {
  language = language === "en" ? "zh" : "en";
  try { localStorage.setItem("benchmark-language", language); } catch (_) {}
  renderLanguage();
});

for (const card of document.querySelectorAll(".metric-card")) {
  card.addEventListener("click", () => selectGroup(card.dataset.group, true));
}
byId("case").addEventListener("change", () => renderComparison("", ""));
for (const id of ["case-left", "case-right"]) byId(id).addEventListener("change", () => renderComparison());
byId("reset-catalog").addEventListener("click", () => selectGroup("all", true));
byId("inspect-thresholds").addEventListener("click", () => {
  clearRecordFilters();
  byId("threshold-best").checked = true;
  renderRecords();
  byId("threshold-best").focus({preventScroll: true});
  byId("results").scrollIntoView({block: "start"});
});
byId("inspect-selection").addEventListener("click", () => {
  clearRecordFilters();
  byId("catalog-scope").checked = true;
  renderRecords();
  byId("catalog-scope").focus({preventScroll: true});
  byId("results").scrollIntoView({block: "start"});
});
byId("reset-records").addEventListener("click", () => {
  clearRecordFilters();
  renderRecords();
});
for (const type of ["csv", "json"]) byId("download-" + type).addEventListener("click", () => downloadRecords(type));
for (const control of document.querySelectorAll(".share")) {
  control.addEventListener("click", () => copyView(control.dataset.section));
}

for (const kind of chartModes) byId(kind + "-mode").addEventListener("click", () => switchMode(kind));
byId("point-select").addEventListener("change", event => {
  const point = chart.points.find(item => item.row.id === event.target.value);
  if (point) showPoint(point, mode);
  else clearPoint();
});
byId("point-project").addEventListener("change", event => {
  renderPointOptions();
  const point = pointsByProject.get(event.target.value)?.at(-1);
  if (point) showPoint(point, mode);
});
for (const id of ["period", "scale"]) byId(id).addEventListener("change", () => {
  if (eligible[mode]) plot(activePoint);
});
byId("legend-expand").addEventListener("click", () => {
  if (!eligible[mode]) return;
  if (legendExpanded) closeLegend();
  else legendExpanded = true;
  renderLegend();
});
const seriesSearch = byId("series-search");
seriesSearch.addEventListener("input", () => {
  if (!eligible[mode]) return;
  legendExpanded = !!seriesSearch.value;
  renderLegend();
});
seriesSearch.addEventListener("keydown", event => {
  if (event.isComposing || !legendExpanded) return;
  if (event.key === "Enter") byId("legend").firstElementChild?.click();
  if (event.key === "ArrowDown") {
    event.preventDefault();
    byId("legend").firstElementChild?.focus();
  }
});
byId("trend").addEventListener("keydown", event => {
  if (event.key === "Escape" && legendExpanded) {
    closeLegend();
    renderLegend();
    seriesSearch.focus({preventScroll: true});
  }
});
byId("featured-sizes").addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button || !eligible[mode]) return;
  const view = currentView();
  if (button.id === "featured") views[mode] = {...newView(), size: view.size};
  else {
    view.size = Number(button.dataset.size);
    view.domain = "";
    view.custom = null;
    view.keep = "";
  }
  closeLegend();
  renderChart(button.id === "featured" ? null : activePoint);
});
byId("all-series").addEventListener("click", () => {
  if (!eligible[mode]) return;
  const view = currentView();
  view.all = !view.all;
  closeLegend();
  renderChart(activePoint);
});
byId("clear-series").addEventListener("click", () => {
  if (!eligible[mode]) return;
  views[mode] = {...newView(), size: currentView().size, custom: new Set()};
  seriesSearch.value = "";
  legendExpanded = true;
  renderChart();
  seriesSearch.focus();
});
for (const [id, event] of [["category", "change"], ["context", "change"], ["catalog-search", "input"], ["catalog-order", "change"]]) {
  byId(id).addEventListener(event, () => { projectLimit = 12; renderCatalog(); });
}
for (const id of ["record-project", "record-baseline", "status", "basis", "evidence", "search", "catalog-scope", "threshold-best"]) {
  byId(id).addEventListener(id === "search" ? "input" : "change", () => {
    if (id === "record-project") setBaselineOptions();
    recordLimit = 20;
    renderRecords();
  });
}
byId("more-projects").addEventListener("click", () => { projectLimit += 12; renderCatalog(); });
byId("more-records").addEventListener("click", () => { recordLimit += 20; renderRecords(); });
narrow.addEventListener("change", () => {
  if (!eligible[mode]) return;
  const view = currentView();
  if (!view.size && !view.custom) {
    const id = activePoint?.row.project;
    view.keep = id && !activePoint.muted && !view.added.has(id) ? id : "";
    renderChart(activePoint);
  }
});
byId("offline-download").hidden = localFile || Boolean(window.benchmarkData);
applyLanguage();
load();
