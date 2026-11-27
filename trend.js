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

function valueOnChart(row, mode) {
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
    const contest = row.reference_kind === "gold_cutoff" && /^(imo|ioi)-\d{4}$/.test(row.baseline);
    const series = mode === "task" ? taskSeries[row.baseline] : null;
    const time = yearValue(contest ? row.baseline.slice(-4) : row.date);
    const key = JSON.stringify(contest ? [row.project, row.metric, row.reference_kind]
      : series ? [series, row.project, row.project === "hle" ? row.track : ""]
        : [row.project, row.baseline, row.metric, row.direction, mode === "task" ? row.track : ""]);
    if (!tracks.has(key)) tracks.set(key, []);
    tracks.get(key).push({row, value, time, contest});
  }
  return [...tracks.values()].map((points) => {
    const dense = points.length > 15;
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

function datedPoints(points) {
  return points.filter(point => point.row.date_kind !== "retrieved");
}

class TrendChart {
  constructor(canvas, tooltip, format, onSelect) {
    this.canvas = canvas;
    this.tooltip = tooltip;
    this.format = format;
    this.onSelect = onSelect;
    const style = getComputedStyle(canvas);
    this.ink = Object.fromEntries(["muted", "outline-soft", "surface-white", "plot", "plot-above", "gold"]
      .map(name => [name, style.getPropertyValue("--" + name).trim()]));
    this.points = [];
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
  }

  nearest(event) {
    const rect = this.canvas.getBoundingClientRect();
    let closest = null;
    let limit = event.pointerType === "touch" ? 20 : 13;
    for (const point of this.points) {
      const distance = Math.hypot(point.x - (event.clientX - rect.left), point.y - (event.clientY - rect.top));
      if (distance <= limit) {
        closest = point;
        limit = distance;
      }
    }
    return closest;
  }

  hover(event) {
    const point = this.nearest(event);
    if (!point) return this.hideTip();
    const box = this.canvas.getBoundingClientRect();
    this.tooltip.textContent = this.format(point, this.data.mode);
    this.tooltip.hidden = false;
    const left = point.x + this.tooltip.offsetWidth + 14 < box.width
      ? point.x + 12 : Math.max(0, point.x - this.tooltip.offsetWidth - 10);
    this.tooltip.style.left = left + "px";
    this.tooltip.style.top = Math.max(0, point.y - this.tooltip.offsetHeight - 10) + "px";
    this.canvas.style.cursor = "pointer";
  }

  draw() {
    const {groups, selected, mode, from, colors} = this.data;
    const lines = groups.filter(points => selected.has(points[0].row.project))
      .map(points => points.filter(point => point.time >= from)).filter(points => points.length);
    const visible = lines.flat();
    const canvas = this.canvas;
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    const resolution = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * resolution);
    canvas.height = Math.round(height * resolution);
    const context = canvas.getContext("2d");
    context.setTransform(resolution, 0, 0, resolution, 0, 0);
    this.points = [];

    if (!visible.length) {
      canvas.setAttribute("aria-label", "当前没有可显示的测评数据。");
      context.fillStyle = this.ink.muted;
      context.font = "14px system-ui, sans-serif";
      context.textAlign = "center";
      context.fillText(groups.length ? "此范围暂无所选测评数据，请选择项目或更改时间。" : "正在读取测评数据…", width / 2, height / 2, width - 10);
      return;
    }

    const small = width < 560;
    const left = small ? 48 : 60, top = 14, right = width - (small ? 10 : 20), bottom = height - 36;
    const minTime = Math.min(...visible.map(point => point.time));
    const maxTime = Math.max(...visible.map(point => point.time));
    const start = Math.max(from, Math.floor(minTime));
    let end = maxTime + (maxTime - start > 3 ? .22 : .07);
    if (end - start < .75) end = start + 1;
    const minValue = Math.min(0, ...visible.map(point => point.value));
    const maxValue = Math.max(100, ...visible.map(point => point.value));
    const targetStep = (maxValue - minValue) / (small ? 4 : 6);
    const power = 10 ** Math.floor(Math.log10(targetStep));
    const step = [1, 2, 2.5, 5, 10].find(value => value * power >= targetStep) * power;
    const lo = Math.floor(minValue / step) * step;
    const hi = mode === "task" && maxValue <= 100 ? 100 : Math.ceil((maxValue + 2) / step) * step;
    const x = value => left + (right - left) * (value - start) / (end - start);
    const y = value => bottom - (bottom - top) * (value - lo) / (hi - lo);

    context.fillStyle = this.ink.plot;
    context.fillRect(left, top, right - left, bottom - top);
    if (mode === "reference" && hi > 100) {
      context.fillStyle = this.ink["plot-above"];
      context.fillRect(left, top, right - left, y(100) - top);
    }
    context.font = (small ? 11 : 12) + "px system-ui, sans-serif";
    context.lineWidth = 1;
    const horizontal = new Set([lo, hi, 100]);
    for (let tick = lo; tick <= hi; tick += step) horizontal.add(tick);
    for (const value of [...horizontal].sort((a, b) => a - b)) {
      if (value !== 100 && value !== lo && value !== hi && Math.abs(y(value) - y(100)) < 17) continue;
      const row = y(value);
      context.strokeStyle = value === 100 ? this.ink.gold : this.ink["outline-soft"];
      context.setLineDash(value === 100 ? [6, 4] : []);
      context.beginPath();
      context.moveTo(left, row);
      context.lineTo(right, row);
      context.stroke();
      context.fillStyle = value === 100 ? this.ink.gold : this.ink.muted;
      context.textAlign = "right";
      context.textBaseline = "middle";
      context.fillText(String(value) + (mode === "task" ? "%" : ""), left - 8, row);
    }
    context.setLineDash([]);
    context.textAlign = "center";
    context.textBaseline = "top";
    const yearStep = Math.max(1, Math.ceil((end - start) / (small ? 4 : 8)));
    const years = [];
    for (let year = start; year <= maxTime; year += yearStep) years.push(year);
    const recentYear = Math.floor(maxTime);
    if (years.at(-1) !== recentYear) {
      if (years.length > 1 && x(recentYear) - x(years.at(-1)) < 40) years.pop();
      years.push(recentYear);
    }
    for (const year of years) {
      const col = x(year);
      context.strokeStyle = this.ink["outline-soft"];
      context.beginPath();
      context.moveTo(col, top);
      context.lineTo(col, bottom);
      context.stroke();
      context.fillStyle = this.ink.muted;
      context.fillText(String(year), col, bottom + 9);
    }

    for (const line of lines) {
      const color = colors.get(line[0].row.project);
      const dated = datedPoints(line);
      context.strokeStyle = color;
      context.lineWidth = small ? 2.1 : 2.6;
      context.lineCap = "round";
      for (let index = 1; index < dated.length; index++) {
        const a = dated[index - 1], b = dated[index];
        const ax = x(a.time), bx = x(b.time), ay = y(a.value), by = y(b.value);
        const bend = (bx - ax) * .35;
        const changed = a.row.track !== b.row.track || a.row.baseline !== b.row.baseline || a.row.edition !== b.row.edition;
        context.setLineDash(changed ? [5, 4] : []);
        context.beginPath();
        context.moveTo(ax, ay);
        context.bezierCurveTo(ax + bend, ay, bx - bend, by, bx, by);
        context.stroke();
      }
      context.setLineDash([]);
    }
    for (const line of lines) {
      const color = colors.get(line[0].row.project);
      for (const point of line) {
        const col = x(point.time), row = y(point.value);
        context.beginPath();
        context.arc(col, row, small ? 3.6 : 4.5, 0, 2 * Math.PI);
        context.fillStyle = point.row.date_kind === "retrieved" ? this.ink["surface-white"] : color;
        context.fill();
        context.strokeStyle = point.row.date_kind === "retrieved" ? color : this.ink["surface-white"];
        context.lineWidth = point.row.date_kind === "retrieved" ? 2 : 1.1;
        context.stroke();
        this.points.push({...point, x: col, y: row});
      }
    }

    const connections = lines.filter(line => datedPoints(line).length > 1).length;
    canvas.setAttribute("aria-label", "测评趋势图，" + connections + " 条曲线，" + this.points.length + " 个观测点。可在下方查看逐条证据。");
  }
}
