"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const read = name => fs.readFileSync(path.resolve(__dirname, "..", name), "utf8");
const json = name => JSON.parse(read(name));
const records = json("results.json");
const catalog = json("data/catalog.json");
const views = json("data/comparisons.json");
const api = vm.runInNewContext(["i18n.js", "evidence.js", "trend.js"].map(read).join("\n") + `
  ;({copy, t, projectSummary, thresholdLeaders, catalogMatches, matchesRecord, matchesStatus, selectColumns, caseIncludes, matchedPairs, pairedDifference, csvText,
    valueOnChart, plotGroups, datedPoints, crossedReference, secondaryTrack, ioiReplay, focusYear, focusScore,
    yearValue, monotoneTangents, cubicAt, TrendChart})`, {
  ResizeObserver: class { observe() {} },
  window: {devicePixelRatio: 1},
  getComputedStyle: () => ({getPropertyValue: () => "#000"}),
  matchMedia: () => ({matches: false}),
});
const byProject = id => records.filter(row => row.project === id);
const summaries = new Map(catalog.map(item => [item.id, api.projectSummary(byProject(item.id))]));
const statuses = new Set(["above_human_mean", "gold_standard"]);

test("every card has a score supporting its badge and unique project group", () => {
  for (const [id, summary] of summaries) {
    const items = byProject(id);
    const passed = items.some(row => statuses.has(row.status));
    const tested = items.filter(row => row.margin !== null);
    const group = passed ? "passed" : tested.length ? "pending" : "context";
    assert.equal(summary.group, group, id);
    const {representative, thresholds} = summary;
    assert.ok(items.includes(representative), id);
    assert.equal(statuses.has(representative.status), passed, id);
    assert.equal(representative.status === "reference_only", !tested.length, id);
    assert.equal(summary.testedCount, new Set(tested.map(row => row.baseline)).size);
    assert.equal(summary.passedCount, thresholds.filter(row => statuses.has(row.status)).length);
    for (const best of thresholds) {
      const scores = tested.filter(r => r.baseline === best.baseline).map(r => +r.score);
      assert.equal(+best.score, (best.direction === "lower" ? Math.min : Math.max)(...scores));
    }
  }
  assert.equal(summaries.get("gpqa").representative.baseline, "gpqa-extended-human");
  assert.equal(summaries.get("iol").representative.status, "gold_standard");
  assert.equal(summaries.get("robodeliberator").passedCount, 4);
  assert.equal(summaries.get("robodeliberator").testedCount, 6);
  assert.equal(api.projectSummary([]).representative, undefined);
});

test("selects one comparison group and honors lower-is-better and recency", () => {
  const fixture = {date: "2026", baseline: "b", status: "threshold_not_met", direction: "lower"};
  const rows = [
    {...fixture, score: "100", status: "reference_only", baseline: "full"},
    {...fixture, score: "0.32"}, {...fixture, score: "0.21", date: "2025"},
    {...fixture, score: "0.01", baseline: "another", date: "2024"},
  ];
  assert.equal(api.projectSummary(rows).representative.score, "0.21");
});

test("per-threshold selection precedes the outcome filter and follows evidence filtering", () => {
  const leaders = api.thresholdLeaders(records);
  const eligible = records.filter(r => r.reference_kind === "human_mean" || r.reference_kind === "gold_cutoff");
  assert.equal(leaders.length, new Set(eligible.map(r => r.baseline)).size);
  const failures = leaders.filter(r => api.matchesStatus(r, "threshold_not_met"));
  const success = new Set(eligible.filter(r => statuses.has(r.status)).map(r => r.baseline));
  assert.ok(failures.every(r => !success.has(r.baseline)));
  assert.equal(leaders.length, success.size + failures.length);
  assert.ok(failures.some(r => r.baseline === "robodeliberator-l2"));
  assert.ok(!failures.some(r => r.baseline === "robodeliberator-l0"));
  assert.equal(leaders.find(r => r.baseline === "us-social-norms").score, "0.781");
  const remaining = api.thresholdLeaders(records.filter(r => r.evidence !== "provider"));
  assert.ok(!remaining.some(r => r.project === "ioi"));
  assert.equal(remaining.find(r => r.baseline === "charxiv-v1-human").status, "threshold_not_met");
  const newest = {baseline: "a", status: "gold_standard", score: "80"};
  const older = {...newest};
  assert.equal(api.thresholdLeaders([newest, older])[0], newest);
});

test("catalog facets count the other filters and record exports respect scope", () => {
  const search = new Map(catalog.map(p => [p.id, (p.name + " " + p.label).toLowerCase()]));
  const criteria = {group: "pending", query: "  UzBLImp  ", context: "central-asia", category: ""};
  const result = api.catalogMatches(catalog, criteria, summaries, search);
  assert.equal(result.matches.length, 1);
  assert.equal(result.matches[0].id, "uzblimp");
  assert.equal(result.contexts.get("central-asia"), 1);
  assert.equal(result.categories.get(result.matches[0].category), 1);
  const scope = new Set(result.matches.map(item => item.id));
  const filters = {projects: scope, status: "threshold_not_met", basis: "human_mean", evidence: "study"};
  const rows = records.filter(r => api.matchesRecord(r, filters));
  assert.equal(rows.length, byProject("uzblimp").length);
  assert.ok(rows.every(r => scope.has(r.project)));
  assert.ok(!api.matchesRecord(rows[0], {...filters, baseline: "wrong"}));
  const nonProvider = records.filter(r => api.matchesRecord(r, {status: "crossings", evidence: "exclude_provider"}));
  assert.ok(nonProvider.length);
  assert.ok(nonProvider.every(row => statuses.has(row.status) && row.evidence !== "provider"));
});

test("chart modes separate thresholds, other references, maxima and open problem counts", () => {
  for (const row of records) {
    const modes = ["reference", "background", "task", "open"].filter(mode =>
      api.valueOnChart(row, mode) !== null);
    assert.ok(modes.length <= 1, row.id);
    const overview = api.valueOnChart(row, "overview");
    if (modes[0] === "reference" || modes[0] === "background") {
      assert.equal(overview, api.valueOnChart(row, modes[0]), row.id);
    } else {
      assert.equal(overview, null, row.id);
    }
    if (row.margin !== null) assert.deepEqual(modes, ["reference"], row.id);
    if (row.reference_kind === "human_reference") assert.deepEqual(modes, ["background"], row.id);
    if (row.reference_kind === "task_maximum") assert.deepEqual(modes, ["task"], row.id);
    if (row.reference_kind === "raw_metric") assert.equal(modes.length, Number(row.project === "frontiermath-open"));
  }
  const bg = api.plotGroups(records, "background").flat();
  assert.ok(bg.some(point => point.value > 100));
  assert.ok(!api.crossedReference(bg));
  const lower = {score: "2", direction: "lower", reference_value: "4", reference_kind: "human_mean"};
  assert.equal(api.valueOnChart(lower, "reference"), 150);
  assert.equal(api.valueOnChart({...lower, reference_value: "0"}, "reference"), null);
});

test("the overview keeps the same series as the two reference categories, including historical points", () => {
  const overview = api.plotGroups(records, "overview");
  const separate = ["reference", "background"].flatMap(mode => api.plotGroups(records, mode));
  const signature = groups => Array.from(groups, series =>
    series.map(p => [p.row.id, p.time, p.value].join(" ")).join("|")).sort();
  assert.deepEqual(signature(overview), signature(separate));
  const first = overview.flat().sort((a, b) => a.time - b.time)[0];
  assert.equal(first.row.project, "imagenet");
  assert.equal(first.row.date, "2010");
  assert.equal(first.row.status, "reference_only");
  assert.equal(first.row.margin, null);
});

test("the expanded overview distinguishes contest dates, retrospective studies and GPQA editions", () => {
  const rows = api.plotGroups(records, "overview").flat().map(point => point.row);
  const primary = rows.filter(row => !api.secondaryTrack(row));
  assert.ok(primary.some(row => row.baseline === "gpqa-extended-human"));
  assert.ok(primary.some(row => row.baseline === "hss-human"));
  assert.ok(primary.filter(row => row.project === "ioi").every(row => row.reference_kind === "gold_cutoff"));
  assert.ok(rows.filter(row => row.baseline === "gpqa-diamond-human").every(api.secondaryTrack));
  const replay = rows.filter(row => row.baseline.startsWith("ioi-retro-"));
  assert.ok(replay.length > 0 && replay.every(row => api.secondaryTrack(row) && api.ioiReplay(row) === "ioiArchive"));
  assert.equal(api.ioiReplay(rows.find(row => row.id === "ioi-2024-o3-replay")), "ioiRetest");
  assert.equal(api.ioiReplay(rows.find(row => row.id === "ioi-2024-o1-live")), "");
  assert.equal(api.ioiReplay(rows.find(row => row.id === "ioi-2026-nemotron")), "");
});

test("showing all keeps every observation, labels only the foreground and preserves click targets on hover", () => {
  const noOp = () => {};
  const ctx = new Proxy({measureText: name => ({width: name.length * 7})}, {get: (obj, key) => obj[key] ?? noOp});
  const strokes = [];
  ctx.bezierCurveTo = () => strokes.push({width: ctx.lineWidth, alpha: ctx.globalAlpha});
  const canvas = {clientWidth: 1180, clientHeight: 550, getContext: () => ctx,
    getBoundingClientRect: () => ({left: 0, top: 0, width: 1180}), style: {}, setAttribute: noOp, addEventListener: noOp};
  const chart = new api.TrendChart(canvas, {style: {}, offsetWidth: 110, offsetHeight: 50}, noOp, noOp, api.t);
  const selected = new Set(["imagenet", "squad", "mmlu", "imo", "arc-agi-2", "glue", "osworld", "simplebench",
    "charxiv", "gpqa", "hss", "ioi"]);
  const groups = api.plotGroups(records, "overview");
  const names = new Map(catalog.map(item => [item.id, item.label]));
  names.set("gpqa", "GPQA Extended");
  const config = {groups, selected, mode: "overview", from: 0, focus: true, curated: true, colors: new Map(), names};
  chart.update(config);
  const ids = points => Array.from(points, p => p.row.id).sort();
  const foreground = ids(chart.points);
  assert.equal(chart.summary.projects, selected.size);
  assert.equal(chart.summary.connections, 13);
  assert.ok(chart.points.every(p => !api.secondaryTrack(p.row)));
  strokes.length = 0;
  chart.update({...config, showAll: true});
  const background = strokes.filter((_, index) => chart.curves[index].a.muted);
  assert.ok(background.length && background.every(s => s.width >= 1.5 && s.alpha === 1));
  assert.ok(strokes.filter((_, index) => !chart.curves[index].a.muted).every(s => s.width > background[0].width));
  assert.deepEqual(ids(chart.points), ids(groups.flat()));
  assert.deepEqual(ids(chart.points.filter(p => !p.muted)), foreground);
  assert.equal(chart.summary.highlighted, selected.size);
  assert.ok(chart.endLabels.length === selected.size);
  for (const box of chart.endLabels) {
    const event = {clientX: (box.left + box.right) / 2, clientY: (box.top + box.bottom) / 2, pointerType: "mouse"};
    assert.ok(selected.has(box.point.row.project));
    chart.hover(event);
    assert.equal(chart.nearest(event).row.id, box.point.row.id);
    chart.hideTip();
  }
  chart.update({...config, showAll: true, from: 2026});
  assert.ok(chart.points.length > 0 && chart.points.every(p => p.time >= 2026));
});

test("unselected curves stay visible against both chart backgrounds in each theme", () => {
  const luminance = hex => hex.slice(1).match(/../g).reduce((sum, byte, index) => {
    const v = parseInt(byte, 16) / 255;
    const linear = v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
    return sum + linear * [.2126, .7152, .0722][index];
  }, 0);
  const themes = [...read("dashboard.css").matchAll(/:root(?:\[data-theme="dark"\])?\s*\{([^}]+)\}/g)];
  assert.equal(themes.length, 2);
  for (const [, block] of themes) {
    const colors = new Map([...block.matchAll(/--(plot(?:-above|-secondary)?):\s*(#[\da-f]{6});/gi)]
      .map(([, name, hex]) => [name, luminance(hex)]));
    for (const background of ["plot", "plot-above"]) {
      const a = colors.get("plot-secondary"), b = colors.get(background);
      assert.ok((Math.max(a, b) + .05) / (Math.min(a, b) + .05) >= 3);
    }
  }
});

test("all models on a paper date remain points but there is just one line vertex", () => {
  const rows = byProject("quickgamebench");
  const [series] = api.plotGroups(rows, "reference");
  assert.equal(series.length, rows.length);
  assert.equal(api.datedPoints(series, "reference").length, 1);
  assert.equal(api.datedPoints(series, "reference")[0].row.score, "0.605");
  const snapshots = series.map(item => ({...item, row: {...item.row, date_kind: "retrieved"}}));
  assert.equal(api.datedPoints(snapshots, "reference").length, 0);
  const [dense] = api.plotGroups(byProject("simplebench"), "reference");
  assert.ok(dense.length < byProject("simplebench").length);
  assert.ok(dense.every(point => records.includes(point.row)));
});

test("case studies match the same models, units, date and source", () => {
  for (const view of views) {
    const matches = api.matchedPairs(records, view);
    assert.ok(matches.length, view.id);
    assert.equal(matches.length, records.filter(r => r.baseline === view.baselines[0] && api.caseIncludes(r, view)).length);
    for (const [a, b] of matches) {
      assert.equal(a.evidence, view.evidence ?? "study");
      for (const field of ["project", "model", "unit", "date", "date_kind", "direction", "evidence"]) {
        assert.equal(a[field], b[field], view.id);
      }
      assert.equal(a.sources[0].split("#")[0], b.sources[0].split("#")[0]);
      assert.ok(Math.abs(+api.pairedDifference(a, b) - (+b.score - +a.score)) < 1e-9);
    }
    const [a, b] = matches[0];
    assert.equal(api.matchedPairs([a, {...b, sources: ["https://other.example/"]}], view).length, 0);
    const different = a.evidence === "study" ? "organizer" : "study";
    assert.equal(api.matchedPairs([a, {...b, evidence: different}], view).length, 0);
  }
  assert.equal(api.pairedDifference({score: "89.69"}, {score: "34.00"}), "-55.69");
  assert.equal(api.pairedDifference({score: "0.840"}, {score: "0.91"}), "+0.070");
});

test("provider comparisons use one release and keep development scores out of gold results", () => {
  const tools = views.find(item => item.id === "charxiv-tools");
  const historical = records.find(r => r.id === "charxiv-opus46-original");
  assert.equal(historical.score, "68.5");
  assert.equal(api.caseIncludes(historical, tools), false);
  const pairs = api.matchedPairs(records, tools);
  assert.equal(pairs.length, 2);
  const [a,b] = pairs.find(([row]) => row.model === historical.model);
  assert.equal(a.score, "69.1");
  assert.equal(b.score, "84.7");
  assert.equal(api.pairedDifference(a, b), "+15.6");
  assert.equal(b.status, "reference_only");
  assert.equal(api.matchedPairs(records, {...tools, evidence: "study"}).length, 0);
  const rounds = views.find(item => item.id === "ioi-rounds");
  const matches = api.matchedPairs(records, rounds);
  assert.equal(matches.length, 2);
  assert.ok(matches.every(([x,y]) => x.baseline.endsWith("-1") && y.baseline.endsWith("-5")));
  assert.ok(records.filter(row => api.caseIncludes(row, rounds)).every(row =>
    row.status === "reference_only" && row.reference_kind === "task_maximum"));
});

test("the METR archive compares only 1.1 systems at both reliability targets", () => {
  const pairs = api.matchedPairs(records, views.find(view => view.id === "time-horizon"));
  assert.equal(pairs.length, 23);
  for (const [a, b] of pairs) {
    assert.ok(+a.score > +b.score);
    assert.ok([a,b].every(r => r.evidence === "organizer" && r.reference_kind === "raw_metric"
      && r.status === "reference_only" && r.track.includes("v1.1") && r.unit === "分钟"));
  }
});

test("ClockBench compares the published subgroups without mixing in newer overall results", () => {
  const clock = views.find(item => item.id === "clock-reading");
  const pairs = api.matchedPairs(records, clock);
  assert.equal(pairs.length, 11);
  const [valid, invalid] = pairs.find(([a]) => a.model === "Grok 4");
  assert.equal(valid.score, "0.7");
  assert.equal(invalid.score, "64.9");
  assert.equal(valid.reference_value, "89.1");
  assert.equal(invalid.reference_value, "96.2");
  const all = api.matchedPairs(records, api.selectColumns(clock, "clockbench-human", "clockbench-valid"));
  assert.equal(all.length, 11);
  assert.ok(all.every(([r]) => r.reference_value === "90.7" && r.evidence === "study"));
  const summary = summaries.get("clockbench");
  assert.equal(summary.testedCount, 3);
  assert.ok(summary.representative.evidence === "organizer" && summary.representative.date_kind === "retrieved");
  assert.equal(summary.representative.reference_value, "90.7");
  assert.equal(summary.passedCount, 1);
});

test("every column pair is selectable, and malformed links cannot compare a column to itself", () => {
  for (const view of views.filter(item => item.baselines.length > 2)) {
    const fallback = api.selectColumns(view, "missing", "missing");
    assert.deepEqual(Array.from(fallback.baselines), [view.baselines[0], view.defaultRight ?? view.baselines[1]]);
    for (const left of view.baselines) {
      for (const right of view.baselines) {
        const pair = api.selectColumns(view, left, right);
        assert.notEqual(pair.baselines[0], pair.baselines[1]);
        assert.equal(pair.baselines[0], left);
        if (left === right) continue;
        assert.equal(pair.baselines[1], right);
        assert.equal(pair.labels[1], view.labels[view.baselines.indexOf(right)]);
        const matched = api.matchedPairs(records, pair);
        assert.equal(matched.length, records.filter(row => row.baseline === left && api.caseIncludes(row, view)).length);
        assert.ok(matched.every(([a,b]) => a.baseline === left && b.baseline === right));
      }
    }
  }
});

test("only the comparable editions count on benchmarks with overlapping names", () => {
  for (const key of ["longbench", "race", "gaia", "hellaswag", "piqa", "bbh",
                     "forecastbench", "osworld-verified", "arc-agi-1", "arc-agi-3"]) {
    assert.equal(summaries.get(key).group, "context", key);
  }
  assert.equal(summaries.get("gpqa").representative.score, "72.2");
  assert.equal(summaries.get("babyvision").representative.score, "49.7");
  assert.ok(byProject("gpqa").filter(row => row.margin !== null)
    .every(row => row.baseline === "gpqa-extended-human"));
  assert.ok(byProject("sl-tamil-asr").every(row => row.direction === "lower" && !row.reference_value));
});

test("browser CSV matches the generated file including numeric signs and source arrays", () => {
  assert.equal(api.csvText(records), read("results.csv"));
  const header = read("results.csv").split("\n", 1)[0];
  assert.ok(records.every(row => Object.keys(row).join(",") === header));
  assert.equal(api.csvText([]), "");
  const data = api.csvText([{label: '=one, "two"', score: "-5.50", src: ["a", "b"]}]);
  assert.equal(data, 'label,score,src\n"\'=one, ""two""",-5.50,a b\n');
});

test("the headline matches the page title and keeps the Chinese phrase together", () => {
  const {heroLead, heroSubject, pageTitle} = api.copy;
  for (const [i, title] of pageTitle.entries()) {
    assert.equal(`${heroLead[i]} ${heroSubject[i]}`, title.split(" | ")[0]);
  }
  assert.equal(heroLead[1], "AI");
});

test("static labels, dynamic keys, interpolation and both translations are available", () => {
  for (const [key, pair] of Object.entries(api.copy)) {
    assert.equal(pair.length, 2, key);
    assert.ok(pair.every(text => text.trim()), key);
    const placeholders = text => Array.from(text.matchAll(/\{\d+\}/g), m => m[0]).sort();
    assert.deepEqual(placeholders(pair[0]), placeholders(pair[1]), key);
  }
  const keys = [...read("index.html").matchAll(/data-(?:text|aria|placeholder)="([^"]+)"/g)].map(m => m[1]);
  keys.push(...[...read("dashboard.js").matchAll(/\bt\("([a-zA-Z_]+)"(?=\s*[,\)])/g)].map(m => m[1]));
  for (const row of records) keys.push(row.evidence, row.date_kind, row.status, row.reference_kind, "ctx_" + (row.context || "other"));
  for (const key of new Set(keys)) assert.ok(api.copy[key], key);
});

test("focused axes, leap years and flat segments preserve the chart domain", () => {
  assert.equal(api.yearValue("2024-07-02"), 2024.5);
  assert.ok(Math.abs(api.focusYear(2023, 2010, 2026, 2023) - .34) < 1e-12);
  assert.equal(api.focusYear(2026, 2010, 2026, 2023), 1);
  let prior = -1;
  for (let i = -100; i <= 1600; i++) {
    const value = api.focusScore(i, -100, 1600, true);
    assert.ok(value >= 0 && value <= 1 && value > prior);
    prior = value;
  }
  const slopes = api.monotoneTangents([{x: 0, y: 1}, {x: 1, y: 1}, {x: 2, y: 3}]);
  assert.equal(slopes[0], 0);
  assert.equal(slopes[1], 0);
});

test("canvas geometry stays finite for all modes and both viewport sizes", () => {
  const noOp = () => {};
  const ctx = new Proxy({}, {get: (obj, key) => obj[key] ?? noOp});
  for (const width of [270, 1200]) {
    const height = 320;
    const canvas = {clientWidth: width, clientHeight: height, getContext: () => ctx,
      getBoundingClientRect: () => ({left: 0, top: 0}), style: {}, setAttribute: noOp, addEventListener: noOp};
    const chart = new api.TrendChart(canvas, {}, noOp, noOp, api.t);
    for (const mode of ["overview", "reference", "task", "background", "open"]) {
      const groups = api.plotGroups(records, mode);
      const selected = new Set(groups.map(series => series[0].row.project));
      for (const focus of [false, true]) {
        const config = {groups, selected, mode, from: 0, focus, colors: new Map(), names: new Map()};
        chart.update(config);
        assert.ok(chart.points.length > 0);
        for (const point of chart.points) {
          if (point.row.reference_kind === "human_reference") assert.equal(point.below, false);
          assert.ok(point.x >= 0 && point.x <= width && point.y >= 0 && point.y <= height, point.row.id);
        }
        for (const seg of chart.curves) {
          assert.ok(seg.a.x < seg.b.x);
          const y = api.cubicAt(seg, (seg.a.x + seg.b.x) / 2);
          assert.ok(y >= Math.min(seg.a.y, seg.b.y) - 1e-9 && y <= Math.max(seg.a.y, seg.b.y) + 1e-9);
        }
        chart.update({...config, selected: new Set()});
        assert.equal(chart.points.length, 0);
      }
    }
  }
});
