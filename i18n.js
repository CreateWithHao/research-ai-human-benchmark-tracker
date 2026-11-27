"use strict";

const copy = {
  pageTitle: ["AI Benchmarks | Create with Hao", "AI 测评 | Create with Hao"],
  pageDescription: ["Track public AI benchmark results against human and competition standards.", "追踪 AI 相对人类水平和赛事门槛的公开测评成绩。"],
  nav: ["Page navigation", "页面导航"],
  trends: ["Trends", "趋势"],
  catalog: ["Benchmarks", "测评目录"],
  method: ["Method", "方法"],
  language: ["Switch to Chinese", "切换为英文"],
  hero: ["AI vs. human performance", "AI vs. 人类表现"],
  intro: ["Track when AI surpasses human benchmarks, reaches gold-medal scores, and improves on other public evaluations.", "从公开测评和竞赛成绩，追踪 AI 何时超过人类基准、达到金牌线，以及它在其他任务上的进展。"],
  chartHeading: ["Benchmark trends", "测评成绩变化"],
  chartModes: ["Chart metric", "图表指标"],
  referenceMode: ["Human & medal benchmarks", "人类与赛事参照"],
  taskMode: ["Task scores", "任务成绩"],
  loading: ["Loading benchmark data…", "正在读取测评数据…"],
  loadError: ["Could not load benchmark data. Reload or see the data on GitHub.", "当前无法载入测评数据。可刷新页面或在 GitHub 查看数据。"],
  noPlot: ["No results for this selection. Try other benchmarks or years.", "此范围暂无所选测评数据，请选择项目或更改时间。"],
  plotSummary: ["Trend chart with {0} curves and {1} observations. The scores and sources are listed below.", "测评趋势图，{0} 条曲线，{1} 个观测点。可在下方查看逐条证据。"],
  accessibleScores: ["Scores and sources are listed below.", "测评成绩和来源可在下方记录中查阅。"],
  referenceCaption: ["Relative index · 100 marks each benchmark’s human reference or gold-medal threshold", "相对参照指数 · 100 为各项测评的人类参照或当届金牌线"],
  taskCaption: ["Task score · percentage of each benchmark’s maximum", "任务得分 · 以各项指标的满分计算百分比"],
  refLine: ["100 = reference", "100 = 对应参照"],
  taskLine: ["100% = full score", "100% = 该任务满分"],
  belowLine: ["Threshold not passed", "尚未跨越参照线"],
  changedLine: ["Protocol or edition changed", "条件或届次变化"],
  retrievedLine: ["Snapshot date", "检索日观测"],
  time: ["Time", "时间"],
  allYears: ["All years", "全部年份"],
  sinceYear: ["Since {0}", "{0} 年起"],
  featured: ["With trends", "趋势精选"],
  chooseProjects: ["Choose benchmarks", "选择项目"],
  hideProjects: ["Hide unselected", "收起项目"],
  showAll: ["Show all", "显示全部"],
  clear: ["Clear", "清空"],
  filters: ["Benchmark chart filters", "测评曲线筛选"],
  selectedCount: ["{0} of {1} benchmarks selected", "显示 {0} / {1} 个可绘项目"],
  chartNote: ["IMO and IOI show the highest recorded ratio to the gold cutoff for each edition. Dense leaderboards show annual best scores. Hover for the nearest recorded score and click for evidence.", "IMO、IOI 按赛事届次显示已收录的最高达线比例，密集榜单按年取最高成绩。悬停显示最近的观测成绩，点击可查证据。"],
  overview: ["Coverage summary", "收录概况"],
  benchmarkCount: ["Benchmarks tracked", "测评项目"],
  meanCount: ["Scores above human mean", "条超过样本均值"],
  goldCount: ["Scores at gold level", "条达到金牌线"],
  recent: ["Latest observation", "最近观测日期"],
  coverage: ["Includes all {0} benchmarks from the original chart. {1} currently have source-linked observations.", "完整保留原 HTML 的 {0} 项测评。目前 {1} 项已有可追溯的观测。"],
  area: ["Field", "领域"],
  allAreas: ["All fields", "全部领域"],
  searchProject: ["Find a benchmark", "搜索项目"],
  projectPlaceholder: ["Name, field, or abbreviation", "名称、领域或测评缩写"],
  projectsShown: ["Showing {0} of {1} benchmarks", "显示 {0} / {1} 项"],
  noProjects: ["No matching benchmarks.", "没有符合条件的项目。"],
  moreProjects: ["Show more benchmarks", "显示更多项目"],
  awaiting: ["Awaiting verification", "待核验"],
  recordQuantity: ["{0} observations", "{0} 条记录"],
  recentDate: ["Latest observation {0}", "最近观测 {0}"],
  openRecords: ["View observations", "查看记录"],
  leads: ["Verification leads", "核验线索"],
  records: ["Score records", "逐条记录"],
  recordsIntro: ["Open a record to see the score, reference and original sources.", "展开记录查看得分、参照与原始来源。"],
  project: ["Benchmark", "项目"],
  allProjects: ["All benchmarks", "全部项目"],
  status: ["Result", "判定"],
  allRecords: ["All observations", "全部观测"],
  crossings: ["All thresholds crossed", "全部跨线记录"],
  above_human_mean: ["Above human mean", "超过人类样本均值"],
  gold_standard: ["At gold level", "达到金牌线"],
  reference_only: ["Reference observation", "背景观测"],
  threshold_not_met: ["Below threshold", "未跨越门槛"],
  search: ["Search", "搜索"],
  recordPlaceholder: ["Model, metric, or year", "模型、指标、年份"],
  recordsShown: ["Showing {0} of {1} observations", "显示 {0} / {1} 条"],
  noRecords: ["No matching observations.", "没有符合条件的记录。"],
  moreRecords: ["Show more observations", "显示更多记录"],
  readChart: ["How to read the chart", "如何读图"],
  readReference: ["A value of 100 marks the relevant reference. For metrics where higher is better, the index is the AI score divided by the reference and multiplied by 100. For errors and other metrics where lower is better, the index adds the percentage improvement to 100. The evidence identifies single-participant results, expert estimates, and other human samples.", "100 表示各自的参照。分数越高越好的指标用 AI 成绩 ÷ 参照 × 100。误差等越低越好的指标把相对改善幅度加到 100 上。单人结果、专家估计与精选人类样本等参考在证据中注明。"],
  readTask: ["100% is the full score for the task. Original values for Elo, solved open problems, and composite scales are in the benchmark records.", "100% 表示该项指标的满分。Elo、开放题解出数和综合量表等原始值可在目录或记录中查看。"],
  crossing: ["Threshold rules", "跨线判定"],
  readCrossing: ["A score must be strictly better than the comparable human mean to count as exceeding it. Gold uses the official cutoff for the edition. Records describe retrospective testing, tool access, and scoring.", "模型成绩需严格优于同指标的人类样本均值。比赛按每届官方门槛判定，回测、工具限制和评分方式随记录公开。"],
  fullMethod: ["Full methodology and updates", "完整方法与更新说明"],
  openLeads: ["Unverified leads", "待核验线索"],
  sourceCode: ["Source code", "查看源代码"],
  source: ["Source {0}", "来源 {0}"],
  rawMetric: ["Raw metric", "原始指标"],
  scoreVsRef: ["AI / reference", "AI / 参照"],
  metric: ["Metric", "指标"],
  lower: [" (lower is better)", "（越低越好）"],
  reference: ["Reference", "参照"],
  protocol: ["Protocol", "评测条件"],
  evidence: ["Evidence", "证据"],
  benchmarkNote: ["Benchmark notes", "口径说明"],
  aiScore: ["AI score", "AI 成绩"],
  organizer: ["Benchmark organizer", "测评方公开"],
  external_grading: ["External grading disclosed by publisher", "发布方披露外部评分"],
  provider: ["Model provider report", "模型方报告"],
  study: ["Research paper", "论文"],
  archived_leaderboard: ["Archived leaderboard", "测评榜单存档"],
  published: ["published", "发布"],
  leaderboard: ["leaderboard", "榜单"],
  retrieved: ["retrieved", "检索"],
  available: ["publicly available", "公开可查"],
  year: ["year", "年份"],
  month: ["month", "月份"],
  model_release: ["model date", "模型日期"],
  editionDate: ["{0} edition", "{0} 届"],
  human_mean: ["Human sample mean", "人类样本均值"],
  gold_cutoff: ["Gold-medal cutoff", "当届金牌线"],
  human_reference: ["Human reference", "人类参照"],
  task_maximum: ["Maximum score", "任务满分"],
  taskScore: ["Task score {0}%", "任务得分 {0}%"],
  referenceIndex: ["Reference index {0}", "参照指数 {0}"],
  nearestScore: ["Nearest recorded score", "最近的观测成绩"],
  viewEvidence: ["View evidence", "查看证据"],
};

let language = "en";
try {
  if (localStorage.getItem("benchmark-language") === "zh") language = "zh";
} catch (_) {}

function t(key, ...args) {
  const message = copy[key]?.[language === "zh" ? 1 : 0] ?? key;
  return message.replace(/\{(\d+)\}/g, (_, index) => args[index]);
}

function applyLanguage() {
  document.documentElement.lang = language === "zh" ? "zh-CN" : "en";
  document.title = t("pageTitle");
  document.querySelector('meta[name="description"]').content = t("pageDescription");
  for (const node of document.querySelectorAll("[data-text]")) node.textContent = t(node.dataset.text);
  for (const node of document.querySelectorAll("[data-aria]")) node.setAttribute("aria-label", t(node.dataset.aria));
  for (const node of document.querySelectorAll("[data-placeholder]")) node.placeholder = t(node.dataset.placeholder);
  for (const node of document.querySelectorAll("[data-year]")) node.textContent = t("sinceYear", node.value);
  const toggle = document.getElementById("language");
  toggle.textContent = language === "en" ? "中文" : "EN";
  toggle.lang = language === "en" ? "zh-CN" : "en";
}
