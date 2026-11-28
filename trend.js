"use strict";

const seriesPaletteLight = [
  "#0f7c55", "#1565c0", "#b85d06", "#b23764", "#007a94", "#557a08", "#bc452c", "#1976b8",
  "#2660a4", "#9a5418", "#0a7a6e", "#8c6300", "#1b65d6", "#158450", "#be3f36", "#00617e",
  "#8b4580", "#266ca6", "#b04b14", "#277535", "#b83f5d", "#007980", "#426e08", "#966d12",
];

const seriesPaletteDark = [
  "#4de0ad", "#6eb2ff", "#f6a94b", "#f281aa", "#4fd2ec", "#a7d44c", "#f3886c", "#74bff7",
  "#88b2f8", "#e3a669", "#54d9c8", "#efc554", "#7db1ff", "#65df9e", "#f4837a", "#5ec4e2",
  "#d592cc", "#7db8eb", "#ee9762", "#78d688", "#f085a0", "#58d3d9", "#98cc52", "#dfba5c",
];

function paletteForTheme() {
  return document.documentElement.dataset.theme === "dark" ? seriesPaletteDark : seriesPaletteLight;
}

const seriesPalette = seriesPaletteLight;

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
    this.highlight = null;
    this.externalHighlight = null;
    this.data = {groups: [], selected: new Set(), mode: "reference", from: 0, colors: new Map(), names: new Map()};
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
      "muted", "outline", "outline-soft", "surface-white", "plot", "plot-above",
      "gold", "below", "primary", "plot-badge-bg", "plot-badge-ink", "text",
    ];
    this.ink = Object.fromEntries(keys.map(name => [name, style.getPropertyValue("--" + name).trim()]));
  }

  update(data) {
    this.data = data;
    this.hideTip();
    this.draw();
  }

  setHighlight(projectId) {
    if (this.externalHighlight === projectId) return;
    this.externalHighlight = projectId;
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
      this.draw();
    }
  }

  nearest(event) {
    const rect = this.canvas.getBoundingClientRect();
    const x = event.clientX - rect.left, y = event.clientY - rect.top;
    const touch = event.pointerType === "touch" || matchMedia("(pointer: coarse)").matches;
    let closest = null;
    let limit = touch ? 22 : 10;
    for (const point of this.points) {
      const distance = Math.hypot(point.x - x, point.y - y);
      if (distance <= limit) {
        closest = point;
        limit = distance;
      }
    }
    if (closest) return closest;
    limit = touch ? 18 : 11;
    for (const seg of this.curves) {
      const distance = segmentDistance(seg, x, y);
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
    if (this.highlight !== point.row.project) {
      this.highlight = point.row.project;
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
    const {groups, selected, mode, from, colors, focus, names} = this.data;
    const activeId = this.activeProject();
    const lines = groups.filter(points => selected.has(points[0].row.project))
      .map(points => ({
        points: points.filter(point => point.time >= from),
        project: points[0].row.project,
        below: mode === "reference" && !crossedReference(points),
      })).filter(line => line.points.length);
    lines.sort((a, b) => Number(a.project === activeId) - Number(b.project === activeId)
      || Number(b.below) - Number(a.below));
    const visible = lines.flatMap(line => line.points);
    const projectSet = new Set(lines.map(line => line.project));
    const connections = lines.filter(line => datedPoints(line.points, mode).length > 1).length;
    this.summary = {projects: projectSet.size, connections, timeDivider: null, scoreFocus: false};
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
    const showEndLabels = !small && projectSet.size <= 14;
    const labelGutter = showEndLabels ? Math.min(148, Math.round(width * 0.165)) : 0;
    const left = small ? 42 : 58;
    const top = 16;
    const right = width - (small ? 14 : 20) - labelGutter;
    const bottom = height - (small ? 28 : 36);

    const minTime = Math.min(...visible.map(point => point.time));
    const maxTime = Math.max(...visible.map(point => point.time));
    const start = Math.max(from, Math.floor(minTime));
    let end = maxTime + (maxTime - start > 3 ? .25 : .08);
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
    const timeDivider = focus && end - start >= 6 && recent - start >= 2 ? recent : null;
    const scoreFocus = focus && mode === "reference" && maxValue >= 260;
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

    // Inline threshold callout pill inside the plot
    if (!counts) {
      const refY = y(100);
      const badgeText = this.labels(mode === "reference" ? "thresholdBadgeRef" : "thresholdBadgeTask");
      context.font = "600 " + (small ? 10 : 11) + "px system-ui, sans-serif";
      const tw = context.measureText(badgeText).width;
      const padX = 8, bh = small ? 18 : 20, bw = tw + padX * 2;
      const bx = left + 8;
      const by = top + 8;
      context.fillStyle = this.ink["plot-badge-bg"];
      context.beginPath();
      if (context.roundRect) context.roundRect(bx, by, bw, bh, 999);
      else context.rect(bx, by, bw, bh);
      context.fill();
      context.fillStyle = this.ink["plot-badge-ink"];
      context.textAlign = "left";
      context.textBaseline = "middle";
      context.fillText(badgeText, bx + padX, by + bh / 2 + .5);
    }

    // Vertical grid & year labels
    context.font = (small ? 11 : 12) + "px system-ui, sans-serif";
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

    // Draw monotone cubic curves
    for (const line of lines) {
      const active = line.project === activeId;
      const color = line.below && !active ? this.ink.below : colors.get(line.project);
      line.pixels = line.points.map(point => ({...point, x: x(point.time), y: y(point.value)}));
      const dated = datedPoints(line.pixels, mode);
      const tangents = monotoneTangents(dated);
      context.globalAlpha = activeId && !active ? .14 : 1;
      context.strokeStyle = color;
      context.lineWidth = active ? 3.5 : line.below ? 1.4 : small ? 2.1 : 2.6;
      context.lineCap = "round";
      for (let index = 1; index < dated.length; index++) {
        const a = dated[index - 1], b = dated[index];
        const dx = (b.x - a.x) / 3;
        const cp1x = a.x + dx, cp1y = a.y + tangents[index - 1] * dx;
        const cp2x = b.x - dx, cp2y = b.y - tangents[index] * dx;
        const changed = a.row.track !== b.row.track || a.row.baseline !== b.row.baseline || a.row.edition !== b.row.edition;
        context.setLineDash(changed ? [5, 4] : []);
        context.beginPath();
        context.moveTo(a.x, a.y);
        context.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, b.x, b.y);
        context.stroke();
        this.curves.push({a, b, cp1y, cp2y});
      }
      context.setLineDash([]);
    }

    // Draw observation points
    for (const line of lines) {
      const active = activeId === line.project;
      const color = line.below && !active ? this.ink.below : colors.get(line.project);
      context.globalAlpha = activeId && !active ? .14 : 1;
      for (const point of line.pixels) {
        const {x: col, y: row} = point;
        context.beginPath();
        context.arc(col, row, active ? 4.8 : line.below ? 2.8 : small ? 3.4 : 4.0, 0, 2 * Math.PI);
        context.fillStyle = point.row.date_kind === "retrieved" ? this.ink["surface-white"] : color;
        context.fill();
        context.strokeStyle = point.row.date_kind === "retrieved" ? color : this.ink["surface-white"];
        context.lineWidth = point.row.date_kind === "retrieved" ? 2 : 1.2;
        context.stroke();
        this.points.push(point);
      }
    }

    // Direct right-side end labels with vertical collision avoidance (when <= 14 projects on desktop)
    if (showEndLabels && names) {
      const endMap = new Map();
      for (const line of lines) {
        const last = line.pixels.at(-1);
        const prior = endMap.get(line.project);
        if (!prior || last.x > prior.x || (last.x === prior.x && last.y < prior.y)) {
          endMap.set(line.project, {
            project: line.project,
            x: last.x,
            y: last.y,
            rawY: last.y,
            color: line.below && line.project !== activeId ? this.ink.below : colors.get(line.project),
            label: names.get(line.project) ?? line.project,
          });
        }
      }
      const items = [...endMap.values()].sort((a, b) => a.y - b.y);
      const minGap = 15;
      for (let i = 1; i < items.length; i++) {
        if (items[i].y < items[i - 1].y + minGap) items[i].y = items[i - 1].y + minGap;
      }
      if (items.length && items.at(-1).y > bottom - 4) {
        items.at(-1).y = bottom - 4;
        for (let i = items.length - 2; i >= 0; i--) {
          if (items[i].y > items[i + 1].y - minGap) items[i].y = items[i + 1].y - minGap;
        }
      }
      for (const item of items) item.y = Math.max(top + 8, Math.min(bottom - 4, item.y));
      context.textAlign = "left";
      context.textBaseline = "middle";
      for (const item of items) {
        const isActive = item.project === activeId;
        context.globalAlpha = activeId && !isActive ? .2 : 1;
        // Subtle leader line from endpoint to right margin
        context.strokeStyle = item.color;
        context.lineWidth = isActive ? 1.5 : 0.85;
        context.setLineDash([2, 2]);
        context.beginPath();
        context.moveTo(item.x + 5, item.rawY);
        context.lineTo(right + 7, item.y);
        context.stroke();
        context.setLineDash([]);
        context.font = (isActive ? "700 " : "600 ") + "11.5px system-ui, sans-serif";
        context.fillStyle = item.color;
        context.fillText(item.label, right + 10, item.y, labelGutter - 14);
      }
    }

    context.globalAlpha = 1;
    canvas.setAttribute("aria-label", this.labels("plotSummary", connections, this.points.length));
  }
}
