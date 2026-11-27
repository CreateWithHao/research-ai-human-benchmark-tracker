"use strict";

const seriesPalette = [
  "#148258", "#146dcc", "#b86006", "#b63d67", "#007f99", "#587c09", "#bb4930", "#187fbc",
  "#2466a1", "#9b5719", "#087d70", "#8a6500", "#166bda", "#168a53", "#bd4339", "#006481",
  "#8e4883", "#2770aa", "#b24e16", "#287837", "#ba435f", "#007d84", "#427008", "#987014",
];

// These evidence IDs refer to the same task and question set across reports.
const taskSeries = {
  "arc-agi2-task": "arc2-semi-private",
  "audit-arc-agi-2-02": "arc2-semi-private",
  "audit-frontiermath-01": "frontiermath-v1",
  "audit-frontiermath-02": "frontiermath-v1",
  "audit-gpqa-01": "gpqa-diamond",
  "audit-gpqa-02": "gpqa-diamond",
  "audit-gpqa-03": "gpqa-diamond",
  "audit-otis-01": "otis-2024-2025",
  "audit-otis-02": "otis-2024-2025",
  "audit-hle-01": "hle-original",
  "audit-hle-04": "hle-original",
};

// These task baselines preserve the test set and metric even when protocols differ.
const taskProtocols = new Set([
  "audit-gsm8k-01", "audit-humaneval-01", "audit-mmmu-01", "audit-mmlu-pro-01",
  "audit-swe-pro-01", "audit-browsecomp-01", "swe-verified-full-500", "audit-tau2-01",
  "audit-apex-01", "audit-scicode-01", "audit-mmmlu-01", "audit-simpleqa-verified-01",
  "audit-rli-01", "videomme-with-subs",
  "glue-2018-test", "webarena-verified-812", "audit-deepswe-01",
  "audit-mlebench-01", "vsi-full-score",
]);

const pairedReferences = new Map([["aut-human", "aut-replication"], ["aut-2025-replication", "aut-replication"]]);

function valueOnChart(row, mode) {
  if (mode === "open") return row.baseline === "frontiermath-open-ai-solved" ? Number(row.score) : null;
  if (row.reference_value === null) return null;
  const reference = Number(row.reference_value);
  if (reference <= 0) return null;
  const score = Number(row.score);
  if (mode === "task") return row.reference_kind === "task_maximum" ? 100 * score / reference : null;
  if (row.reference_kind === "task_maximum") return null;
  return row.direction === "lower" ? 100 + 100 * (reference - score) / reference : 100 * score / reference;
}

function yearValue(date) {
  const [year, month = 7, day = 1] = date.split("-").map(Number);
  return year + (Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 1))
    / (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1));
}

function plotGroups(rows, mode) {
  const tracks = new Map();
  for (const row of rows) {
    const value = valueOnChart(row, mode);
    if (!Number.isFinite(value)) continue;
    const editionSeries = mode === "reference" && /^(?:imo-\d{4}|ioi-\d{4}|ioaa-(?:theory|analysis)-\d{4}|(?:icpc|ioi)-retro-\d{4})$/.test(row.baseline);
    const contest = editionSeries ? row.edition.match(/^\d{4}/)?.[0] : null;
    const series = mode === "task" ? taskSeries[row.baseline] : null;
    const time = yearValue(contest ?? row.date);
    const key = JSON.stringify(contest ? [row.project, row.metric, row.reference_kind]
      : series ? [series, row.project, row.project === "hle" ? row.track : ""]
        : [row.project, pairedReferences.get(row.baseline) ?? row.baseline, row.metric, row.direction,
          mode === "task" && !taskProtocols.has(row.baseline) ? row.track : ""]);
    if (!tracks.has(key)) tracks.set(key, []);
    tracks.get(key).push({row, value, time, contest});
  }
  return [...tracks.values()].map((points) => {
    const dense = mode !== "open" && points.length > 15;
    const best = new Map();
    for (const point of points) {
      const observed = point.row.date_kind === "retrieved";
      const time = dense ? Math.floor(point.time) : point.time;
      const key = time + (observed ? "-retrieved" : "");
      const prior = best.get(key);
      if (!prior || point.value > prior.value || (point.value === prior.value && point.row.date < prior.row.date)) best.set(key, point);
    }
    return [...best.values()].sort((a, b) => a.time - b.time);
  });
}

function datedPoints(points, mode) {
  return mode === "open" ? points : points.filter(point => point.row.date_kind !== "retrieved");
}

function crossedReference(points) {
  return points.some(({row, value}) => row.reference_kind === "gold_cutoff" ? value >= 100 : value > 100);
}

function focusYear(value, start, end, divider) {
  if (!divider) return (value - start) / (end - start);
  if (value <= divider) return .36 * (value - start) / (divider - start);
  return .36 + .64 * (value - divider) / (end - divider);
}

function focusScore(value, lo, hi, focus) {
  if (!focus) return (value - lo) / (hi - lo);
  if (value <= 50) return .14 * (value - lo) / (50 - lo);
  if (value <= 160) return .14 + .65 * (value - 50) / 110;
  return .79 + .21 * Math.log1p((value - 160) / 75) / Math.log1p((hi - 160) / 75);
}

function curveDistance(first, second, x, y) {
  if (x < first.x - 9 || x > second.x + 9) return Infinity;
  const width = second.x - first.x;
  const target = Math.min(1, Math.max(0, (x - first.x) / width));
  let low = 0, high = 1;
  // Find the position on the drawn Bézier with the same screen x.
  for (let index = 0; index < 10; index++) {
    const t = (low + high) / 2, u = 1 - t;
    const fraction = 3 * u * u * t * .35 + 3 * u * t * t * .65 + t ** 3;
    if (fraction < target) low = t;
    else high = t;
  }
  const t = (low + high) / 2;
  const fittedY = first.y + (second.y - first.y) * t * t * (3 - 2 * t);
  return Math.hypot(first.x + target * width - x, fittedY - y);
}

class TrendChart {
  constructor(canvas, tooltip, format, onSelect, labels) {
    this.canvas = canvas;
    this.tooltip = tooltip;
    this.format = format;
    this.onSelect = onSelect;
    this.labels = labels;
    const style = getComputedStyle(canvas);
    this.ink = Object.fromEntries(["muted", "outline", "outline-soft", "surface-white", "plot", "plot-above", "gold", "below"]
      .map(name => [name, style.getPropertyValue("--" + name).trim()]));
    this.points = [];
    this.curves = [];
    this.highlight = null;
    this.data = {groups: [], selected: new Set(), mode: "reference", from: 0, colors: new Map()};
    new ResizeObserver(() => this.draw()).observe(canvas);
    canvas.addEventListener("pointermove", (event) => {
      if (event.pointerType === "mouse") this.hover(event);
    });
    canvas.addEventListener("pointerleave", () => this.hideTip());
    canvas.addEventListener("click", (event) => {
      const point = this.nearest(event);
      if (point) {
        this.hideTip();
        this.onSelect(point, this.data.mode);
      }
    });
  }

  update(data) {
    this.data = data;
    this.hideTip();
    this.draw();
  }

  hideTip() {
    this.tooltip.hidden = true;
    this.canvas.style.cursor = "default";
    if (this.highlight) {
      this.highlight = null;
      this.draw();
    }
  }

  nearest(event) {
    const rect = this.canvas.getBoundingClientRect();
    const x = event.clientX - rect.left, y = event.clientY - rect.top;
    let closest = null;
    let limit = event.pointerType === "touch" ? 17 : 8;
    for (const point of this.points) {
      const distance = Math.hypot(point.x - x, point.y - y);
      if (distance <= limit) {
        closest = point;
        limit = distance;
      }
    }
    if (closest) return closest;
    limit = event.pointerType === "touch" ? 14 : 10;
    for (const [first, second] of this.curves) {
      const distance = curveDistance(first, second, x, y);
      if (distance < limit) {
        limit = distance;
        closest = Math.abs(first.x - x) <= Math.abs(second.x - x) ? first : second;
      }
    }
    return closest ? {...closest, fromCurve: true, cursorX: x, cursorY: y} : null;
  }

  hover(event) {
    const point = this.nearest(event);
    if (!point) return this.hideTip();
    if (this.highlight !== point.row.project) {
      this.highlight = point.row.project;
      this.draw();
    }
    const box = this.canvas.getBoundingClientRect();
    this.tooltip.textContent = this.format(point, this.data.mode);
    this.tooltip.hidden = false;
    const x = point.cursorX ?? point.x, y = point.cursorY ?? point.y;
    const left = x + this.tooltip.offsetWidth + 14 < box.width
      ? x + 12 : Math.max(0, x - this.tooltip.offsetWidth - 10);
    this.tooltip.style.left = left + "px";
    this.tooltip.style.top = Math.max(0, y - this.tooltip.offsetHeight - 10) + "px";
    this.canvas.style.cursor = "pointer";
  }

  draw() {
    const {groups, selected, mode, from, colors, focus} = this.data;
    const lines = groups.filter(points => selected.has(points[0].row.project))
      .map(points => ({points: points.filter(point => point.time >= from), project: points[0].row.project,
        below: mode === "reference" && !crossedReference(points)})).filter(line => line.points.length);
    lines.sort((a, b) => Number(a.project === this.highlight) - Number(b.project === this.highlight)
      || Number(b.below) - Number(a.below));
    const visible = lines.flatMap(line => line.points);
    const connections = lines.filter(line => datedPoints(line.points, mode).length > 1).length;
    this.summary = {projects: new Set(lines.map(line => line.project)).size, connections, timeDivider: null, scoreFocus: false};
    const canvas = this.canvas;
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    const resolution = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * resolution);
    canvas.height = Math.round(height * resolution);
    const context = canvas.getContext("2d");
    context.setTransform(resolution, 0, 0, resolution, 0, 0);
    this.points = [];
    this.curves = [];

    if (!visible.length) {
      canvas.setAttribute("aria-label", this.labels("noPlot"));
      context.fillStyle = this.ink.muted;
      context.font = "14px system-ui, sans-serif";
      context.textAlign = "center";
      context.fillText(this.labels(groups.length ? "noPlot" : "loading"), width / 2, height / 2, width - 10);
      return;
    }

    const small = width < 560;
    const left = small ? 42 : 60, top = 14, right = width - (small ? 13 : 20), bottom = height - (small ? 27 : 36);
    const minTime = Math.min(...visible.map(point => point.time));
    const maxTime = Math.max(...visible.map(point => point.time));
    const start = Math.max(from, Math.floor(minTime));
    let end = maxTime + (maxTime - start > 3 ? .22 : .07);
    if (end - start < .75) end = start + 1;
    const minValue = Math.min(0, ...visible.map(point => point.value));
    const counts = mode === "open";
    const maxValue = Math.max(counts ? 1 : 100, ...visible.map(point => point.value));
    const targetStep = Math.max(counts ? 1 : 0, (maxValue - minValue) / (small ? 4 : 6));
    const power = 10 ** Math.floor(Math.log10(targetStep));
    const step = (counts ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10]).find(value => value * power >= targetStep) * power;
    const lo = Math.floor(minValue / step) * step;
    const hi = mode === "task" && maxValue <= 100 ? 100 : Math.ceil((maxValue + (counts ? .5 : 2)) / step) * step;
    const recent = Math.floor(maxTime) - 3;
    const timeDivider = focus && end - start >= 9 && recent - start >= 4 ? recent : null;
    const scoreFocus = focus && maxValue >= 260;
    this.summary.timeDivider = timeDivider;
    this.summary.scoreFocus = scoreFocus;
    const x = value => left + (right - left) * focusYear(value, start, end, timeDivider);
    const y = value => bottom - (bottom - top) * focusScore(value, lo, hi, scoreFocus);

    context.fillStyle = this.ink.plot;
    context.fillRect(left, top, right - left, bottom - top);
    if (mode === "reference" && hi > 100) {
      context.fillStyle = this.ink["plot-above"];
      context.fillRect(left, top, right - left, y(100) - top);
    }
    context.font = (small ? 11 : 12) + "px system-ui, sans-serif";
    context.lineWidth = 1;
    const horizontal = new Set(counts ? [lo, hi] : [lo, hi, 100]);
    if (scoreFocus) {
      for (const value of [25, 50, 75, 125, 150, 160, 200, 300, 600, 1000]) {
        if (value < hi) horizontal.add(value);
      }
    } else for (let tick = lo; tick <= hi; tick += step) horizontal.add(tick);
    const requiredTicks = new Set([...horizontal].filter(tick => tick === lo || tick === hi
      || (!counts && tick === 100) || (scoreFocus && (tick === 50 || tick === 160))));
    const usedLabels = [...requiredTicks];
    for (const value of [...horizontal].sort((a, b) => a - b)) {
      const divider = scoreFocus && (value === 50 || value === 160);
      if (!requiredTicks.has(value) && usedLabels.some(label => Math.abs(y(label) - y(value)) < 20)) continue;
      if (!requiredTicks.has(value)) usedLabels.push(value);
      const row = y(value);
      const referenceLine = !counts && value === 100;
      context.strokeStyle = referenceLine ? this.ink.gold : divider ? this.ink.outline : this.ink["outline-soft"];
      context.setLineDash(referenceLine ? [6, 4] : divider ? [2, 4] : []);
      context.beginPath();
      context.moveTo(left, row);
      context.lineTo(right, row);
      context.stroke();
      context.fillStyle = referenceLine ? this.ink.gold : this.ink.muted;
      context.textAlign = "right";
      context.textBaseline = "middle";
      context.fillText(String(value) + (mode === "task" ? "%" : ""), left - 8, row);
    }
    context.setLineDash([]);
    context.textAlign = "center";
    context.textBaseline = "top";
    const yearStep = Math.max(1, Math.ceil((end - start) / (small ? 4 : 8)));
    const years = [];
    const recentYear = Math.floor(maxTime);
    const priority = new Set([start, recentYear, ...(timeDivider ? [timeDivider] : [])]);
    for (let year = start; year <= recentYear; year++) {
      if (priority.has(year)) { years.push(year); continue; }
      if ((!timeDivider || year < timeDivider) && (year - start) % yearStep) continue;
      if ([...priority, ...years].every(mark => Math.abs(x(year) - x(mark)) >= (small ? 39 : 44))) years.push(year);
    }
    let timeLabels = years.map(year => [year, String(year)]);
    if (counts && maxTime - start < 1.6) {
      timeLabels = [];
      for (let month = 0; month < 24; month++) {
        const date = new Date(Date.UTC(start, month, 1)).toISOString().slice(0, 10);
        const time = yearValue(date);
        if (time > maxTime) break;
        if (!timeLabels.length || x(time) - x(timeLabels.at(-1)[0]) > 62) timeLabels.push([time, date.slice(0, 7)]);
      }
    }
    for (const [year, label] of timeLabels) {
      const col = x(year);
      context.strokeStyle = year === timeDivider ? this.ink.outline : this.ink["outline-soft"];
      context.setLineDash(year === timeDivider ? [2, 4] : []);
      context.beginPath();
      context.moveTo(col, top);
      context.lineTo(col, bottom);
      context.stroke();
      context.fillStyle = this.ink.muted;
      context.fillText(label, col, bottom + 9);
    }
    context.setLineDash([]);

    for (const line of lines) {
      const active = line.project === this.highlight;
      const color = line.below && !active ? this.ink.below : colors.get(line.project);
      line.pixels = line.points.map(point => ({...point, x: x(point.time), y: y(point.value)}));
      const dated = datedPoints(line.pixels, mode);
      context.globalAlpha = this.highlight && !active ? .21 : 1;
      context.strokeStyle = color;
      context.lineWidth = active ? 3.6 : line.below ? 1.25 : small ? 2.25 : 2.8;
      context.lineCap = "round";
      for (let index = 1; index < dated.length; index++) {
        const a = dated[index - 1], b = dated[index];
        const {x: ax, y: ay} = a, {x: bx, y: by} = b;
        const bend = (bx - ax) * .35;
        const changed = a.row.track !== b.row.track || a.row.baseline !== b.row.baseline || a.row.edition !== b.row.edition;
        context.setLineDash(changed ? [5, 4] : []);
        context.beginPath();
        context.moveTo(ax, ay);
        context.bezierCurveTo(ax + bend, ay, bx - bend, by, bx, by);
        context.stroke();
        this.curves.push([a, b]);
      }
      context.setLineDash([]);
    }
    for (const line of lines) {
      const active = this.highlight === line.project;
      const color = line.below && !active ? this.ink.below : colors.get(line.project);
      context.globalAlpha = this.highlight && !active ? .21 : 1;
      for (const point of line.pixels) {
        const {x: col, y: row} = point;
        context.beginPath();
        context.arc(col, row, active ? 4.6 : line.below ? 2.7 : small ? 3.5 : 4.1, 0, 2 * Math.PI);
        context.fillStyle = point.row.date_kind === "retrieved" ? this.ink["surface-white"] : color;
        context.fill();
        context.strokeStyle = point.row.date_kind === "retrieved" ? color : this.ink["surface-white"];
        context.lineWidth = point.row.date_kind === "retrieved" ? 2 : 1.1;
        context.stroke();
        this.points.push(point);
      }
    }

    canvas.setAttribute("aria-label", this.labels("plotSummary", connections, this.points.length));
  }
}
