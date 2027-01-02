"use strict";

const seriesPaletteLight = [
  "#225bc4", "#007d67", "#7345a6", "#b32157", "#b15104", "#687807", "#007694", "#856117",
  "#b63424", "#304595", "#994980", "#00654b", "#1b65d6", "#158450", "#be3f36", "#00617e",
  "#8b4580", "#266ca6", "#b04b14", "#277535", "#b83f5d", "#007980", "#426e08", "#966d12",
];

const seriesPaletteDark = [
  "#81b6ff", "#53dbb5", "#bf9bff", "#ff81ac", "#ffae64", "#b9d75f", "#5ed6ff", "#e3c467",
  "#ff907b", "#a5afff", "#f694e4", "#87e794", "#7db1ff", "#65df9e", "#f4837a", "#5ec4e2",
  "#d592cc", "#7db8eb", "#ee9762", "#78d688", "#f085a0", "#58d3d9", "#98cc52", "#dfba5c",
];

function paletteForTheme() {
  return document.documentElement.dataset.theme === "dark" ? seriesPaletteDark : seriesPaletteLight;
}

// These evidence IDs refer to the same task and question set across reports.
const taskSeries = {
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
  const threshold = row.reference_kind === "human_mean" || row.reference_kind === "gold_cutoff";
  const background = row.reference_kind === "human_reference";
  if (!threshold && !background) return null;
  if (mode !== "overview" && mode !== (threshold ? "reference" : "background")) return null;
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
    const editionSeries = mode !== "task" && mode !== "open" && /^(?:imo-\d{4}|ioi-\d{4}|ioaa-(?:theory|analysis)-\d{4}|(?:icpc|ioi)-retro-\d{4})$/.test(row.baseline);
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
    const dense = mode !== "open" && points.length > 15 && points.every(point =>
      ["leaderboard", "retrieved", "model_release"].includes(point.row.date_kind));
    // Papers often report several models on one date. Keep the whole cross-section.
    if (!dense) return points.sort((a, b) => a.time - b.time || a.value - b.value);
    const best = new Map();
    for (const point of points) {
      const observed = point.row.date_kind === "retrieved";
      const time = Math.floor(point.time);
      const key = time + (observed ? "-retrieved" : "");
      const prior = best.get(key);
      if (!prior || point.value > prior.value || (point.value === prior.value && point.row.date < prior.row.date)) best.set(key, point);
    }
    return [...best.values()].sort((a, b) => a.time - b.time);
  });
}

function datedPoints(points, mode) {
  if (mode === "open") return points;
  // At most one vertex per date. Other observations remain selectable scatter points.
  const best = new Map();
  for (const point of points) {
    if (point.row.date_kind === "retrieved") continue;
    const previous = best.get(point.time);
    if (!previous || point.value > previous.value) best.set(point.time, point);
  }
  return [...best.values()];
}

function crossedReference(points) {
  return points.some(({row}) => row.status === "gold_standard" || row.status === "above_human_mean");
}

// The primary overview uses GPQA Extended and IOI medal cutoffs. Keep the other
// protocols available in the full chart, custom links and the Context tab.
function secondaryTrack(row) {
  return row.baseline === "gpqa-diamond-human" || row.baseline.startsWith("ioi-retro-");
}

function ioiReplay(row) {
  if (row.baseline.startsWith("ioi-retro-")) return "ioiArchive";
  if (row.id === "ioi-2024-o3-replay" || row.id === "ioi-2025-deepseek" || row.id.startsWith("ioi-2025-nvidia")) return "ioiRetest";
  return "";
}

function focusYear(value, start, end, divider) {
  if (!divider) return (value - start) / (end - start);
  if (value <= divider) return .34 * (value - start) / (divider - start);
  return .34 + .66 * (value - divider) / (end - divider);
}

function focusScore(value, lo, hi, focus) {
  if (!focus) return (value - lo) / (hi - lo);
  if (value <= 50) return .14 * (value - lo) / (50 - lo);
  if (value <= 160) return .14 + .65 * (value - 50) / 110;
  return .79 + .21 * Math.log1p((value - 160) / 75) / Math.log1p((hi - 160) / 75);
}

// Fritsch-Carlson monotone cubic Hermite slopes: smooth without overshooting extrema.
function monotoneTangents(pts) {
  const n = pts.length;
  const slopes = new Array(n).fill(0);
  if (n < 2) return slopes;
  const dx = [], dy = [], sec = [];
  for (let i = 0; i < n - 1; i++) {
    dx[i] = pts[i + 1].x - pts[i].x;
    dy[i] = pts[i + 1].y - pts[i].y;
    sec[i] = dx[i] > 1e-6 ? dy[i] / dx[i] : 0;
  }
  slopes[0] = sec[0];
  slopes[n - 1] = sec[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (sec[i - 1] * sec[i] <= 0) slopes[i] = 0;
    else slopes[i] = (sec[i - 1] + sec[i]) / 2;
  }
  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(sec[i]) < 1e-9) {
      slopes[i] = 0;
      slopes[i + 1] = 0;
    } else {
      const a = slopes[i] / sec[i];
      const b = slopes[i + 1] / sec[i];
      const h = Math.hypot(a, b);
      if (h > 3) {
        const scale = 3 / h;
        slopes[i] = scale * a * sec[i];
        slopes[i + 1] = scale * b * sec[i];
      }
    }
  }
  return slopes;
}

function cubicAt(seg, x) {
  const {a, b, cp1y, cp2y} = seg;
  const dx = b.x - a.x;
  if (dx <= 1e-6) return (a.y + b.y) / 2;
  const t = Math.min(1, Math.max(0, (x - a.x) / dx));
  const u = 1 - t;
  return u * u * u * a.y + 3 * u * u * t * cp1y + 3 * u * t * t * cp2y + t * t * t * b.y;
}

function segmentDistance(seg, x, y) {
  const {a, b} = seg;
  if (x < a.x - 10 || x > b.x + 10) return Infinity;
  const clampedX = Math.min(b.x, Math.max(a.x, x));
  const fittedY = cubicAt(seg, clampedX);
  return Math.hypot(clampedX - x, fittedY - y);
}

class TrendChart {
  constructor(canvas, tooltip, format, onSelect, labels) {
    this.canvas = canvas;
    this.tooltip = tooltip;
    this.format = format;
    this.onSelect = onSelect;
    this.labels = labels;
    this.ink = {};
    this.points = [];
    this.curves = [];
    this.endLabels = [];
    this.highlight = null;
    this.hoverSecondary = false;
    this.externalHighlight = null;
    this.selectedPoint = null;
    this.data = {groups: [], selected: new Set(), mode: "overview", from: 0, colors: new Map(), names: new Map()};
    this.summary = {projects: 0, connections: 0, timeDivider: null, scoreFocus: false};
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

  readTheme() {
    const style = getComputedStyle(this.canvas);
    const keys = [
      "muted", "outline", "outline-soft", "surface-white", "surface-low", "plot", "plot-above", "plot-secondary", "mean",
      "gold", "below", "primary", "plot-badge-bg", "plot-badge-ink", "text",
    ];
    this.ink = Object.fromEntries(keys.map(name => [name, style.getPropertyValue("--" + name).trim()]));
  }

  update(data) {
    this.data = data;
    this.externalHighlight = null;
    this.selectedPoint = null;
    this.hideTip();
    this.draw();
  }

  setHighlight(projectId, pointId = this.selectedPoint) {
    if (this.externalHighlight === projectId && this.selectedPoint === pointId) return;
    this.externalHighlight = projectId;
    this.selectedPoint = pointId;
    this.draw();
  }

  activeProject() {
    return this.highlight ?? this.externalHighlight;
  }

  hideTip() {
    this.tooltip.hidden = true;
    this.canvas.style.cursor = "default";
    if (this.highlight) {
      this.highlight = null;
      this.hoverSecondary = false;
      this.draw();
    }
  }

  nearest(event) {
    const rect = this.canvas.getBoundingClientRect();
    const x = event.clientX - rect.left, y = event.clientY - rect.top;
    const touch = event.pointerType === "touch" || matchMedia("(pointer: coarse)").matches;
    const label = this.endLabels.find(item => x >= item.left && x <= item.right && y >= item.top && y <= item.bottom);
    if (label) return label.point;
    let closest = null;
    let limit = touch ? 22 : 10;
    for (const point of this.points) {
      if (touch && point.muted) continue;
      const distance = Math.hypot(point.x - x, point.y - y) + (point.muted ? 3 : 0);
      if (distance <= limit) {
        closest = point;
        limit = distance;
      }
    }
    if (closest) return closest;
    limit = touch ? 18 : 11;
    for (const seg of this.curves) {
      if (touch && seg.a.muted) continue;
      const distance = segmentDistance(seg, x, y) + (seg.a.muted ? 3 : 0);
      if (distance < limit) {
        limit = distance;
        closest = Math.abs(seg.a.x - x) <= Math.abs(seg.b.x - x) ? seg.a : seg.b;
      }
    }
    return closest ? {...closest, fromCurve: true, cursorX: x, cursorY: y} : null;
  }

  hover(event) {
    const point = this.nearest(event);
    if (!point) return this.hideTip();
    const secondary = secondaryTrack(point.row);
    if (this.highlight !== point.row.project || this.hoverSecondary !== secondary) {
      this.highlight = point.row.project;
      this.hoverSecondary = secondary;
      this.draw();
    }
    const box = this.canvas.getBoundingClientRect();
    this.tooltip.textContent = this.format(point, this.data.mode);
    this.tooltip.hidden = false;
    const x = point.cursorX ?? point.x, y = point.cursorY ?? point.y;
    const left = x + this.tooltip.offsetWidth + 14 < box.width
      ? x + 12 : Math.max(8, x - this.tooltip.offsetWidth - 12);
    this.tooltip.style.left = left + "px";
    this.tooltip.style.top = Math.max(8, y - this.tooltip.offsetHeight - 12) + "px";
    this.canvas.style.cursor = "pointer";
  }

  draw() {
    this.readTheme();
    const activeId = this.activeProject();
    // In the overview a project can have both a matched score and a separate
    // contextual comparison. Highlight only the track the reader is inspecting.
    const activeSecondary = this.highlight ? this.hoverSecondary :
      this.points.some(p => p.row.id === this.selectedPoint && p.row.project === activeId && secondaryTrack(p.row));
    const frame = new TrendFrame(this);
    const resolution = Math.min(window.devicePixelRatio || 1, 2);
    frame.paint(this.canvas, this.canvas.clientWidth, this.canvas.clientHeight, resolution,
      activeId, activeSecondary, this.selectedPoint);
    this.summary = frame.summary;
    this.points = frame.points;
    this.curves = frame.curves;
    this.endLabels = frame.endLabels;
  }
}

// The screen and the downloadable image share the same geometry. A separate
// frame keeps export coordinates and highlights out of pointer hit testing.
class TrendFrame {
  constructor({data, ink, labels}) {
    this.data = data;
    this.ink = ink;
    this.labels = labels;
  }

  paint(canvas, width, height, resolution, activeId = null, activeSecondary = false, selectedPoint = null) {
    const {groups, selected, mode, from, colors, focus, names, showAll, curated} = this.data;
    const inFocus = row => selected.has(row.project) && !(curated && mode === "overview" && secondaryTrack(row));
    const lines = groups.filter(points => showAll || inFocus(points[0].row))
      .map(points => points.filter(point => point.time >= from)).filter(points => points.length)
      .map(points => ({
        points,
        project: points[0].row.project,
        active: points[0].row.project === activeId &&
          (mode !== "overview" || secondaryTrack(points[0].row) === activeSecondary),
        muted: !inFocus(points[0].row),
        background: points[0].row.reference_kind === "human_reference",
        below: (mode === "reference" || mode === "overview")
          && points[0].row.reference_kind !== "human_reference" && !crossedReference(points),
      }));
    const layer = line => line.active ? 2 : line.muted ? 0 : 1;
    lines.sort((a, b) => layer(a) - layer(b));
    const visible = lines.flatMap(line => line.points);
    const projectSet = new Set(lines.map(line => line.project));
    const connections = lines.filter(line => datedPoints(line.points, mode).length > 1).length;
    const highlighted = new Set(lines.filter(line => !line.muted).map(line => line.project)).size;
    this.summary = {projects: projectSet.size, highlighted, connections, timeDivider: null, scoreFocus: false};
    this.points = [];
    this.curves = [];
    this.endLabels = [];
    if (!width || !height) return;
    canvas.width = Math.round(width * resolution);
    canvas.height = Math.round(height * resolution);
    const context = canvas.getContext("2d");
    context.setTransform(resolution, 0, 0, resolution, 0, 0);

    if (!visible.length) {
      context.fillStyle = this.ink.plot;
      context.fillRect(0, 0, width, height);
      canvas.setAttribute("aria-label", this.labels("noPlot"));
      context.fillStyle = this.ink.muted;
      context.font = "14px system-ui, sans-serif";
      context.textAlign = "center";
      context.fillText(this.labels(groups.length ? "noPlot" : "loading"), width / 2, height / 2, width - 20);
      return;
    }

    const small = width < 560;
    const left = small ? 42 : 58;
    const top = 16;
    const right = width - (small ? 14 : 20);
    const bottom = height - (small ? 28 : 36);

    const minTime = Math.min(...visible.map(point => point.time));
    const maxTime = Math.max(...visible.map(point => point.time));
    const singleTime = minTime === maxTime;
    const start = singleTime ? minTime - .5 : Math.max(from, Math.floor(minTime));
    let end = maxTime + (maxTime - start > 3 ? .25 : .08);
    if (singleTime || end - start < .75) end = start + 1;
    const minValue = Math.min(0, ...visible.map(point => point.value));
    const counts = mode === "open";
    const maxValue = Math.max(counts ? 1 : 100, ...visible.map(point => point.value));
    const targetStep = Math.max(counts ? 1 : 0, (maxValue - minValue) / (small ? 4 : 6));
    const power = 10 ** Math.floor(Math.log10(targetStep));
    const step = (counts ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10]).find(value => value * power >= targetStep) * power;
    const lo = Math.floor(minValue / step) * step;
    const hi = mode === "task" && maxValue <= 100 ? 100 : Math.ceil((maxValue + (counts ? .5 : 2)) / step) * step;
    const recent = Math.floor(maxTime) - 3;
    const timeDivider = focus && end - start >= 6 && recent - start >= 2 ? recent : null;
    const scoreFocus = focus && !counts && mode !== "task" && maxValue >= 260;
    this.summary.timeDivider = timeDivider;
    this.summary.scoreFocus = scoreFocus;
    const x = value => left + (right - left) * focusYear(value, start, end, timeDivider);
    const y = value => bottom - (bottom - top) * focusScore(value, lo, hi, scoreFocus);

    context.fillStyle = this.ink.plot;
    context.fillRect(0, 0, width, height);
    if (mode === "reference" && hi > 100) {
      context.fillStyle = this.ink["plot-above"];
      context.fillRect(left, top, right - left, y(100) - top);
    }

    context.font = (small ? 11 : 12) + "px system-ui, sans-serif";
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
      context.lineWidth = referenceLine ? 1.6 : 1;
      context.strokeStyle = referenceLine ? this.ink.gold : divider ? this.ink.outline : this.ink["outline-soft"];
      context.setLineDash(referenceLine ? [6, 4] : divider ? [2, 4] : []);
      context.beginPath();
      context.moveTo(left, row);
      context.lineTo(right, row);
      context.stroke();
      context.fillStyle = referenceLine ? this.ink.gold : this.ink.muted;
      context.font = (referenceLine ? "600 " : "") + (small ? 11 : 12) + "px system-ui, sans-serif";
      context.textAlign = "right";
      context.textBaseline = "middle";
      context.fillText(String(value) + (mode === "task" ? "%" : ""), left - 8, row);
    }
    context.setLineDash([]);
    context.lineWidth = 1;

    // Vertical grid & year labels
    context.font = (small ? 11 : 12) + "px system-ui, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "top";
    const yearStep = Math.max(1, Math.ceil((end - start) / (small ? 4 : 8)));
    const years = [];
    const recentYear = Math.floor(maxTime);
    const priority = new Set([start, recentYear, ...(timeDivider ? [timeDivider] : [])]);
    // Leave a readable year between the start and the expanded recent years on phones.
    if (small && timeDivider) {
      const middle = Math.floor((start + timeDivider) / 2);
      if (x(middle) - x(start) >= 32 && x(timeDivider) - x(middle) >= 32) priority.add(middle);
    }
    for (let year = start; year <= recentYear; year++) {
      if (priority.has(year)) { years.push(year); continue; }
      if ((!timeDivider || year < timeDivider) && (year - start) % yearStep) continue;
      if ([...priority, ...years].every(mark => Math.abs(x(year) - x(mark)) >= (small ? 39 : 44))) years.push(year);
    }
    let timeLabels = years.map(year => [year, String(year)]);
    if (singleTime) {
      timeLabels = [[minTime, visible[0].contest ?? visible[0].row.date]];
    } else if (maxTime - start < 1.6) {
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

    // Paint the background first so dense snapshots cannot cover a selected curve.
    const compact = highlighted > (small ? 5 : 12);
    const ends = new Map();
    context.lineCap = "round";
    for (const line of lines) {
      const active = line.active;
      const faint = line.muted && !active;
      const color = faint ? this.ink["plot-secondary"] : colors.get(line.project);
      const pixels = line.points.map(point => ({
        ...point, below: line.below, muted: line.muted, x: x(point.time), y: y(point.value),
      }));
      const dated = datedPoints(pixels, mode);
      const vertices = new Set(dated);
      const tangents = monotoneTangents(dated);
      // Use the full contrast of the secondary ink until a project is inspected.
      let alpha = compact && !faint ? .8 : 1;
      if (active) alpha = 1;
      else if (activeId) alpha = faint ? .38 : .44;
      context.globalAlpha = alpha;
      context.strokeStyle = color;
      context.lineWidth = active ? 3.4 : faint ? 1.55 : compact ? 2 : 2.55;
      for (let index = 1; index < dated.length; index++) {
        const a = dated[index - 1], b = dated[index];
        const dx = (b.x - a.x) / 3;
        const cp1y = a.y + tangents[index - 1] * dx, cp2y = b.y - tangents[index] * dx;
        const changed = a.row.track !== b.row.track || a.row.baseline !== b.row.baseline || a.row.edition !== b.row.edition;
        context.setLineDash(line.background ? [1, 4] : changed ? [5, 4] : []);
        context.beginPath();
        context.moveTo(a.x, a.y);
        context.bezierCurveTo(a.x + dx, cp1y, b.x - dx, cp2y, b.x, b.y);
        context.stroke();
        this.curves.push({a, b, cp1y, cp2y});
      }
      context.setLineDash([]);
      for (const point of pixels) {
        this.points.push(point);
        const {x: col, y: row} = point;
        const hollow = point.row.date_kind === "retrieved";
        const prominent = vertices.has(point) || hollow;
        const r = faint ? (prominent ? 2 : 1.65) : active ? 4.3 : !prominent ? 2.2 : compact ? 3 : 3.7;
        context.globalAlpha = faint || prominent || active ? alpha : alpha * .76;
        context.beginPath();
        if (line.below && !faint) {
          context.moveTo(col, row - r * 1.35);
          context.lineTo(col + r * 1.22, row + r);
          context.lineTo(col - r * 1.22, row + r);
          context.closePath();
        } else context.arc(col, row, r, 0, 2 * Math.PI);
        context.fillStyle = hollow ? this.ink.plot : color;
        context.fill();
        if (hollow || (!faint && prominent)) {
          context.strokeStyle = hollow ? color : this.ink.plot;
          context.lineWidth = faint ? 1.25 : hollow ? 1.8 : 1;
          context.stroke();
        }
        if (line.muted) continue;
        const prior = ends.get(line.project);
        if (!prior || point.time > prior.time || (point.time === prior.time && point.value > prior.value)) {
          ends.set(line.project, point);
        }
      }
    }

    const picked = this.points.find(point => point.row.id === selectedPoint);
    context.globalAlpha = 1;
    if (picked && picked.row.project === activeId) {
      context.beginPath();
      context.arc(picked.x, picked.y, 8, 0, 2 * Math.PI);
      context.strokeStyle = this.ink.text;
      context.lineWidth = 1.8;
      context.stroke();
    }
    if (names && ends.size) {
      this.drawLabels(context, ends, activeId, picked?.row.project, {left, top, right, bottom, width, small, referenceY: counts ? null : y(100)});
    }
    canvas.setAttribute("aria-label", this.labels("plotSummary", connections, this.points.length));
  }

  drawLabels(context, ends, activeId, pinnedId, {left, top, right, bottom, width, small, referenceY}) {
    const {names, colors, selected} = this.data;
    const limit = width < 510 ? 5 : 12;
    const order = [...selected].filter(id => ends.has(id));
    // Hover changes the ink only. Moving a label under the pointer would
    // cause the following click to select a different observation.
    if (ends.has(pinnedId)) order.unshift(...order.splice(order.indexOf(pinnedId), 1));
    const points = this.points.filter(point => !point.muted);
    const curves = this.curves.filter(seg => !seg.a.muted);
    context.font = "600 " + (small ? 11 : 12) + "px system-ui, sans-serif";
    context.textAlign = "left";
    context.textBaseline = "middle";

    // Try nearby locations first. The project list remains available for labels
    // that would overlap, including every project without a connected line.
    for (const id of order) {
      if (this.endLabels.length >= limit) break;
      const point = ends.get(id);
      const label = names.get(id);
      if (!label) continue;
      const w = Math.min(context.measureText(label).width + 8, small ? 116 : 155, right - left - 4);
      if (w < 20) continue;
      const h = 18;
      let best;
      for (const dy of [-18, 18, -35, 35, -52, 52, -72, 72, -94, 94]) {
        const y = Math.max(top + 1, Math.min(bottom - h - 1, point.y + dy - h / 2));
        for (const offset of [-w / 2, -w + 6, -6, 10, -w - 10, 30, -w - 30]) {
          const x = Math.max(left + 2, Math.min(right - w - 2, point.x + offset));
          if (this.endLabels.some(box => x < box.right + 3 && x + w + 3 > box.left
              && y < box.bottom + 3 && y + h + 3 > box.top)) continue;
          const distance = Math.abs(y + h / 2 - point.y) + Math.abs(x + w / 2 - point.x) * .4;
          if (best && distance >= best.cost) continue;
          const hits = points.some(p => p.x > x - 5 && p.x < x + w + 5 && p.y > y - 5 && p.y < y + h + 5);
          const crosses = curves.some(seg => [x + 4, x + w / 2, x + w - 4].some(col =>
            col >= seg.a.x && col <= seg.b.x && Math.abs(cubicAt(seg, col) - y - h / 2) < h / 2 + 1));
          const cost = distance + (hits ? 500 : 0) + (crosses ? 60 : 0)
            + (referenceY !== null && Math.abs(y + h / 2 - referenceY) < h / 2 ? 20 : 0);
          if (!best || cost < best.cost) best = {x, y, cost};
        }
      }
      if (!best || (best.cost >= 500 && id !== pinnedId)) continue;
      const {x, y} = best;
      this.endLabels.push({left: x, top: y, right: x + w, bottom: y + h, point});
      const endX = Math.max(x + 4, Math.min(x + w - 4, point.x));
      const endY = y > point.y ? y : y + h;
      const color = colors.get(id);
      context.globalAlpha = activeId && activeId !== id ? .42 : 1;
      if (Math.hypot(endX - point.x, endY - point.y) > 12) {
        context.lineWidth = .85;
        context.strokeStyle = color;
        context.beginPath();
        context.moveTo(point.x, point.y);
        context.lineTo(endX, endY);
        context.stroke();
      }
      context.fillStyle = this.ink.plot;
      context.fillRect(x, y, w, h);
      context.fillStyle = color;
      context.fillText(label, x + 4, y + h / 2, w - 8);
    }
    context.globalAlpha = 1;
  }
}

// Use a desktop-size plot even on a phone. Repaint the series without transient
// hover, pinned-point dimming or a tooltip, then add the same study figures.
function trendImage(chart, {title, scope, date, study, keys, notes}) {
  const width = 1200, inset = 26, plotHeight = 520, plotTop = 82, scale = 2;
  const plot = document.createElement("canvas");
  const frame = new TrendFrame(chart);
  frame.paint(plot, width - 24, plotHeight, scale);
  const {ink} = frame;
  const image = document.createElement("canvas");
  const ctx = image.getContext("2d");
  const font = (size, weight = 400) => `${weight} ${size}px system-ui, sans-serif`;
  ctx.font = font(13);
  const lines = [];
  for (const sentence of notes.join(" ").split(/(?<=[.。])\s+/)) {
    if (!sentence) continue;
    const joined = [lines.at(-1), sentence].join(" ");
    if (lines.length && ctx.measureText(joined).width <= width - 2 * inset) lines[lines.length - 1] = joined;
    else lines.push(sentence);
  }
  const band = plotTop + plotHeight + 4, footer = band + 87;
  const height = footer + 46 + lines.length * 20;
  image.width = width * scale;
  image.height = height * scale;
  ctx.scale(scale, scale);
  ctx.fillStyle = ink.plot;
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(plot, 12, plotTop, width - 24, plotHeight);
  function text(value, x, y, size, weight, color, align = "left") {
    ctx.font = font(size, weight);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(value, x, y);
    return x + ctx.measureText(value).width;
  }
  const titleEnd = text(title, inset, 38, 25, 700, ink.text);
  text(scope, titleEnd + 24, 37, 15, 500, ink.muted);
  text("Create with Hao", width - inset, 37, 16, 650, ink.primary, "right");

  let x = inset;
  ctx.lineCap = "round";
  for (const {symbol, label} of keys) {
    const y = 65;
    const color = symbol === "key-reference" ? ink.gold : symbol === "key-muted" ? ink["plot-secondary"] : ink.primary;
    if (symbol === "key-below" || symbol === "key-hollow") {
      x = text(symbol === "key-below" ? "▲" : "○", x, y + 4, 14, 650, ink.muted) + 6;
    } else if (symbol) {
      ctx.strokeStyle = color;
      ctx.lineWidth = symbol === "key-muted" ? 1.55 : 2.3;
      ctx.setLineDash(symbol === "key-background" ? [1, 4] : symbol === "key-muted" ? [] : [5, 4]);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 22, y);
      ctx.stroke();
      x += 30;
    }
    x = text(label, x, y + 5, 13, 500, ink.muted) + 24;
  }

  ctx.fillStyle = ink["surface-low"];
  ctx.fillRect(0, band, width, footer - band);
  study.forEach(({metrics, detail}, i) => {
    const start = [inset, 365, 736][i];
    if (i) {
      ctx.fillStyle = ink["outline-soft"];
      ctx.fillRect(start - 24, band + 15, 1, 56);
    }
    let cursor = start;
    for (const {n, label, color} of metrics) {
      cursor = text(n, cursor, band + 37, 26, 700, ink[color]) + 6;
      cursor = text(label, cursor, band + 36, 16, 600, ink.text) + 24;
    }
    text(detail, start, band + 64, 14, 400, ink.muted);
  });
  lines.forEach((line, i) => text(line, inset, footer + 22 + i * 20, 13, 400, ink.muted));
  text(date, inset, height - 16, 13, 500, ink.muted);
  text("createwithhao.github.io/research-ai-human-benchmark-tracker/", width - inset, height - 16, 13, 500, ink.primary, "right");
  return image;
}
