"use strict";

function strongerScore(best, row) {
  if (!best) return row;
  const delta = Number(row.score) - Number(best.score);
  return (row.direction === "lower" ? delta < 0 : delta > 0) ? row : best;
}

// Rows arrive newest first. Keep the first tie and preserve the displayed date order.
function thresholdLeaders(rows) {
  const bestByThreshold = new Map();
  for (const row of rows) {
    if (row.status === "reference_only") continue;
    bestByThreshold.set(row.baseline, strongerScore(bestByThreshold.get(row.baseline), row));
  }
  return rows.filter(row => bestByThreshold.get(row.baseline) === row);
}

function projectSummary(rows) {
  const passed = rows.filter(row => row.status === "above_human_mean" || row.status === "gold_standard");
  const tested = rows.filter(row => row.status === "threshold_not_met");
  const group = passed.length ? "passed" : tested.length ? "pending" : "context";
  const thresholds = thresholdLeaders(rows);
  const first = passed[0] ?? tested[0] ?? rows[0];
  const representative = thresholds.find(row => row.baseline === first.baseline) ?? rows
    .filter(row => row.baseline === first.baseline && row.date === first.date)
    .reduce(strongerScore, first);
  return {
    group, representative,
    hasMean: passed.some(row => row.status === "above_human_mean"),
    hasGold: passed.some(row => row.status === "gold_standard"),
    passedCount: new Set(passed.map(row => row.baseline)).size,
    testedCount: thresholds.length, thresholds,
  };
}

function catalogMatches(items, filters, summaries, searchable) {
  const words = filters.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const contexts = new Map(), categories = new Map(), matches = [];
  const count = (map, id) => map.set(id, (map.get(id) ?? 0) + 1);
  for (const item of items) {
    if (filters.group !== "all" && summaries.get(item.id).group !== filters.group) continue;
    if (!words.every(term => searchable.get(item.id).includes(term))) continue;
    const context = item.context || "other";
    const inArea = !filters.category || item.category === filters.category;
    const inContext = !filters.context || context === filters.context;
    if (inArea) count(contexts, context);
    if (inContext) count(categories, item.category);
    if (inArea && inContext) matches.push(item);
  }
  return {matches, contexts, categories};
}

function matchesStatus(row, status) {
  return status === "all" || status === row.status
    || (status === "crossings" && ["above_human_mean", "gold_standard"].includes(row.status));
}

function matchesRecord(row, filters) {
  if (filters.projects && !filters.projects.has(row.project)) return false;
  const source = filters.evidence === "exclude_provider" ? row.evidence !== "provider"
    : !filters.evidence || row.evidence === filters.evidence;
  return matchesStatus(row, filters.status) && source && (!filters.basis || row.reference_kind === filters.basis)
    && (!filters.baseline || row.baseline === filters.baseline);
}

function selectColumns(example, left, right) {
  const columns = example.baselines;
  const first = columns.includes(left) ? left : columns[0];
  const second = [right, example.defaultRight, ...columns].find(id => columns.includes(id) && id !== first);
  const baselines = [first, second];
  return {...example, baselines, labels: baselines.map(id => example.labels[columns.indexOf(id)])};
}

function caseIncludes(row, example) {
  return Boolean(example && example.baselines.includes(row.baseline)
    && row.evidence === (example.evidence ?? "study")
    && (!example.source || row.sources[0].split("#")[0] === example.source));
}

// Page anchors can differ between the two tables of one paper.
function matchedPairs(rows, example) {
  const [left, right] = selectColumns(example).baselines.map(key =>
    rows.filter(row => row.baseline === key && caseIncludes(row, example)));
  const paper = row => row.sources[0].split("#")[0];
  const pairs = left.map(a => [a, right.find(b => a.model === b.model && a.project === b.project
    && paper(a) === paper(b)
    && a.date === b.date && a.date_kind === b.date_kind && a.unit === b.unit && a.direction === b.direction)]);
  return pairs.filter(pair => pair[1]).sort(([a], [b]) =>
    (a.direction === "lower" ? 1 : -1) * (Number(a.score) - Number(b.score)));
}

function pairedDifference(a, b) {
  const decimals = value => value.split(".")[1]?.length ?? 0;
  const precision = Math.max(decimals(a.score), decimals(b.score));
  const delta = Number(b.score) - Number(a.score);
  return (delta > 0 ? "+" : "") + delta.toFixed(precision);
}

function csvText(rows) {
  if (!rows.length) return "";
  const fields = Object.keys(rows[0]);
  const cell = value => {
    let s = Array.isArray(value) ? value.join(" ") : String(value ?? "");
    if (/^\s*[=+@-]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s;
  };
  return [fields.join(","), ...rows.map(row => fields.map(k => cell(row[k])).join(","))].join("\n") + "\n";
}
