# 全球 AI 测评研究报告

**2027 年 1 月 1 日快照** · 记录日期从 1996 年至 2027 年 1 月 1 日，含检索日 · [完整记录](results.json) · [CSV](results.csv) · [复算与维护](README.md)

## 先看结论

在收录的 **192 个项目** 中，33 个能找到对应题集、指标与人类样本均值或金牌线。其中 **20 项**出现过优于样本均值的分数，**4 项**出现过达到金牌线的分数，**9 项**还没有跨线记录。其余 **159 项**可以研究任务表现、历史变化与测评条件，无法据此判断是否超过人类均值。

这里的“曾经”只需一个模型在一个版本的一种条件下做到过。把 33 个项目拆成 55 个门槛，有 36 个门槛出现过跨线成绩。19 个尚未跨线的门槛中，10 个属于已有其他成绩跨线的项目。这个差别会改变读者对能力范围的判断。

例如，一个系统在仿真基础操作上以 95% 超过 91% 的人类均值，换到需要组合多种能力的任务后只得到 60%，人类均值为 93.33%。同样，在财务电子表格里匹配接近九成目标单元格，也可能只有约三分之一的工作簿整体正确。

这是一份有明确纳入规则的公开证据整理。它未独立运行被测模型，也没有对全球工作任务作随机抽样。**24 ÷ 33 不能解读为 AI 已能替代多少人、胜任多少职业或掌握多少通用能力。**

## 覆盖和方法

以仓库版本 `dfa08d1` 为起点，保留原有全部 79 项，其中包括最初交互页的 57 项。此次新增 113 个项目。参照口径从 151 增至 381，观测记录从 621 增至 2,215。新增项目本身贡献 1,375 条记录，另有既有项目的新成绩、口径修订和榜单变化。按目录主领域计数，每项只出现一次。

| 主领域 | 项目 | 本次新增 | 有门槛 | 曾跨线 | 尚未跨线 | 仅背景或任务分 | 记录 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 多语言与文化 | 29 | 29 | 1 | 0 | 1 | 28 | 303 |
| 智能体与任务 | 23 | 9 | 1 | 0 | 1 | 22 | 154 |
| 视觉与多模态 | 21 | 10 | 9 | 4 | 5 | 12 | 206 |
| 数学与科学 | 17 | 9 | 2 | 2 | 0 | 15 | 294 |
| 编程与工程 | 15 | 4 | 1 | 0 | 1 | 14 | 82 |
| 语言与知识 | 14 | 3 | 0 | 0 | 0 | 14 | 289 |
| 通用与抽象推理 | 14 | 8 | 3 | 3 | 0 | 11 | 423 |
| 国际竞赛 | 10 | 0 | 5 | 5 | 0 | 5 | 99 |
| 医学 | 8 | 6 | 5 | 5 | 0 | 3 | 47 |
| 安全与可靠性 | 8 | 8 | 0 | 0 | 0 | 8 | 64 |
| 专业工作 | 8 | 8 | 1 | 1 | 0 | 7 | 55 |
| 游戏与策略 | 8 | 8 | 1 | 0 | 1 | 7 | 43 |
| 语音与音频 | 5 | 5 | 0 | 0 | 0 | 5 | 32 |
| 创造力与社会 | 4 | 1 | 3 | 3 | 0 | 1 | 41 |
| 综合量表 | 3 | 0 | 0 | 0 | 0 | 3 | 10 |
| 内容生成 | 3 | 3 | 0 | 0 | 0 | 3 | 19 |
| 机器人与具身智能 | 2 | 2 | 1 | 1 | 0 | 1 | 54 |
| **合计** | 192 | 113 | 33 | 24 | 9 | 159 | 2215 |

地区按题目、语料、比赛或试验背景标记，不能据此识别模型开发地。72 项有明确的地区、跨语言或国际竞赛标签。其余 120 项为通用或尚未标注地区。一个跨地区项目可以覆盖多种语言，项目数量无法表示各语言的样本量。

| 任务背景 | 项目 | 数据中的例子 |
| --- | ---: | --- |
| 跨地区与多语言 | 10 | MMMLU、Belebele、INCLUDE、CulturalBench |
| 国际竞赛 | 9 | AlphaGeometry2、IMO、IOI、IPhO |
| 东亚 | 12 | RACE、CLUE、CMO、C-Eval |
| 东南亚 | 6 | IndoMMLU、SEA-HELM、DeepSEA、SEA-SpeechBench |
| 南亚 | 6 | MILU、UrduMMLU、BaLeQA、HalluSination |
| 中亚 | 2 | KazMMLU、UzBLiMP |
| 西亚与北非 | 5 | ArabicMMLU、TurkishMMLU、DAR-MGSM、Anesthesiology IL |
| 非洲 | 5 | Uhura、IrokoBench、Maswao、AfriBizClaims |
| 欧洲 | 5 | MERA、PorTEXTO、Mental rotation、Wound images |
| 拉丁美洲 | 4 | BLUEX、Colombian law、Brazil UD-POS、PeruMedQA |
| 北美 | 7 | AIME 2025、日常社会规范估计、Switchboard、Putnam |
| 大洋洲 | 1 | Australian SOC |

### 如何形成这份快照

1. 从原有清单出发，检查竞赛年鉴、原始论文及附录、主办方榜单、模型报告和数据存档。定向扩展非英语本土考试、手语和无障碍、音频、仿真与机器人、实务操作、科学预测、内容生成、可靠性和人机对局。原生题、翻译题和多语言平均分别核对。
2. 逐项记录试卷或数据版本、评分单位、分数方向、受试者及聚合方式。核对题集或指标有明显差异时分列。仅把可对应的样本均值与同届金牌分数作为门槛。均值要求严格优于，金牌线允许相等。保留人类可用时间、模型工具、输入、重试与评分者差异，数值对照不意味着资源对等。
3. 对论文版本日期的记录要求带版本及页码的 arXiv PDF 链接。期刊研究尽量定位表格或小节。榜单保留可追踪的行或配置标识。插入新数据前检查分值范围、计分方向、来源类型、日期精度及双语描述。跨条件对照核查来源文档、模型、项目、单位、日期和方向。本次还从 111 份带版本的 arXiv PDF 中提取了 119 页文本。全部 1,335 条以论文版本日标记的成绩，都能在首个引用指向的页面找到对应数值。这一步能筛查错页或抄写错误，仅凭数值出现无法核实表格行列、条件或统计方法。
4. 自动检索覆盖 arXiv、Crossref、Europe PMC 和 Google DeepMind 公告，默认近 45 天。关键词涉及中、英、西、法、葡、德、日、韩、阿拉伯语。定向人工检索不受 45 天限制。当前 [35 条候选](candidates.md) 中 arXiv 19 条、Crossref 9 条、Europe PMC 7 条，均未凭题名或摘要直接计入成绩。
5. 结果按原始十进制数判定，先按门槛聚合再按项目去重。相同项目的历史记录、不同模型与重复尝试不增加项目数。上游榜单会覆盖同一 ID 的订正，旧值需通过仓库历史查阅。

### 分母和证据来源

| 参照类型 | 独立口径 | 成绩条数 | 跨线口径 | 跨线成绩 |
| --- | ---: | ---: | ---: | ---: |
| 人类样本均值 | 47 | 423 | 29 | 91 |
| 当届金牌线 | 8 | 22 | 7 | 12 |
| 其他人类参照 | 95 | 464 | 不判定 | 不判定 |
| 任务满分 | 206 | 1191 | 不判定 | 不判定 |
| 原始指标 | 25 | 115 | 不判定 | 不判定 |

1,762 条由人工整理，453 条来自自动维护的榜单与目录。按来源标签另分为 1,507 条论文、439 条测评方公开、134 条榜单存档、123 条模型方报告、12 条发布方披露外部评分。人工整理的成绩也可以来自官方榜单。按成绩计，91 条超均值、12 条达到金牌线、342 条没有跨线、1,770 条仅供背景查看。

**来源筛选会同时改变分子和分母。** 在每个筛选范围内重新寻找最优成绩，再判定哪些门槛有跨线证据。

| 保留的成绩来源 | 有门槛的项目 | 曾跨线的项目 | 有成绩的门槛 | 曾跨线的门槛 | 参与判定的成绩 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 全部来源 | 33 | 24 | 55 | 36 | 445 |
| 去掉模型方报告 | 32 | 21 | 50 | 30 | 421 |
| 仅标注为论文 | 27 | 14 | 44 | 22 | 202 |

去掉模型方报告后，IOI 在该筛选范围内没有可用于金牌对照的成绩。CharXiv 和 MathVista 仍有可比记录，但原有的跨线成绩被排除了。论文可能来自开发团队，主办方也可能使用开发方的配置。筛选证据类型无法替代对独立性和复现性的核查。

## 哪些结果值得细看

### 一项跨线，未必每个子任务都跨线

- [RoboDeliberator 表 1](https://arxiv.org/pdf/2612.10561v1#page=7) 中，GPT-6 Astra + Codex 的基础操作为 95%，人类为 91%。综合任务分别为 60% 与 93.33%。基础操作 100 项，综合任务 20 项。按[附录 C.5](https://arxiv.org/pdf/2612.10561v1#page=31)先取每题三人成功率，再按任务等权平均。六个门槛中有四个被某种配置超过，恢复能力和综合任务仍未跨线。这些结果来自仿真环境。
- [心理旋转与图形推理研究](https://pmc.ncbi.nlm.nih.gov/articles/PMC13608630/#jintelligence-14-00219-t002)中，六个子测验仅一个超过人类样本均值。Gemini 3 Thinking 在 R-Cube 前一组得到 24 题，人类均值为 23.15 题。另一组仅得 11 题，人类均值为 21.93 题。不能合并成一条关于空间能力的结论。
- [FrontierMath 23 题样本](https://epoch.ai/gradient-updates/is-ai-already-superhuman-on-frontiermath)中，o4-mini 得到 22%，八支队伍平均为 19%，把所有队伍的成功解答合并后为 35%。这三个分数使用不同的汇总方式。
- [GPQA Extended](https://arxiv.org/pdf/2311.12022v1#page=10) 的 546 题按专家验证者作答汇总为 65.4%。[DASE 表 4](https://arxiv.org/pdf/2605.04236v2#page=8)中，五个模型实例协作的两种设置总体准确率为 70.9% 和 72.2%。这是协作系统的成绩。GPQA Diamond 的 198 题另列，不能借用 Extended 的分母。

### 换个测法，同一个模型可能差很多

| 研究与系统 | 第一种条件 | 第二种条件 | 读数时要问什么 |
| --- | --- | --- | --- |
| [SpreadsheetBench 2 · Claude Opus 4.6](https://arxiv.org/pdf/2606.29955v2#page=6) | 目标单元格匹配率 89.69% | 整项全对率 34.00% | 业务是否允许某一格出错？ |
| [CharXiv · Claude Opus 4.6](https://www-cdn.anthropic.com/files/4zrzovbb/website/037f06850df7fbe871e206dad004c3db5fd50340.pdf#page=204) | 无工具 69.1% | 允许 Python 84.7% | 同一份 4 月报告中，1,000 道验证题各测五次。2 月报告的 [68.5%](https://www-cdn.anthropic.com/0816a4f29610cb87da10f40c6f78b499a7bf722f.pdf#page=36) 用了不同评分设置。 |
| [IOI 2025 · Nemotron Ultra-CC](https://arxiv.org/pdf/2609.02849v1#page=9) | 首轮每题提交 10 次，343.9 分 | 五轮累计每题提交 50 次，502.0 分 | 五次运行的累计分数取均值。反馈、计算预算与轮次一起变化。团队用这届题目开发方案，成绩不计入金牌判定。 |
| [OLMES · Llama3-70B](https://arxiv.org/pdf/2406.08446v2#page=19) | ARC-Challenge 选项字母 93.7% | 续写概率 69.0% | 汇总分是否挑选了两种答题格式中的较高值？ |
| [IOL 2026 · Claude Opus 4.8](https://arxiv.org/pdf/2608.18011v1#page=12) | 裁判评分 79.5 分 | 自动评分 75.1 分 | 解释是否得分？各题分值是否相同？ |
| [IOL 2026 · BoN Open](https://arxiv.org/pdf/2608.18011v1#page=12) | 裁判评分 20.3 分 | 自动评分 33.5 分 | 自动指标在不同系统上可能高估或低估。该组合事后按任务挑选模型。 |
| [CulturalBench · Claude 3.5 Sonnet](https://arxiv.org/pdf/2410.02677v2#page=26) | 单选 87.28% | 四个选项均须判断正确 53.46% | 猜中某个选项与逐项判断能否等同？ |
| [中国国家通用手语 · GPT-4o](https://arxiv.org/pdf/2604.22367v1#page=5) | 阅读手势描述 69.03% | 直接看手语视频 28.43% | 文字描述已经提供了哪些视觉信息？研究排除了失败调用。 |
| [GENREAD-CN · Claude Opus 4.5](https://arxiv.org/pdf/2612.32301v1#page=6) | 只看局部 68.60% | 提供整张海报 84.56% | 同一块区域的文字能否借上下文推断？ |
| [IrokoBench · GPT-4o](https://arxiv.org/pdf/2406.03368v2#page=6) | 原语言 60.0% | 先译成英语 54.1% | 两列均取论文选出的最佳提示，其他模型的变化方向不同。 |
| [澳大利亚 308 块田地 · Claude Sonnet 5](https://arxiv.org/pdf/2610.18201v1#page=8) | 仅地点与土层，误差 9.87 g C/kg | 加入土壤信息，误差 6.65 g C/kg | 此处平均绝对误差越低越好。 |

网站共提供 45 个可交互的[条件对照](data/comparisons.json)。同一数据来源便于核查，但两列有时同时改变题目、提示或评分。差值未必能归因于单一因素。OLMES 收录 15 个模型、10 项测评、两种答题方式，共 300 条。逐模型逐任务取较高值的 150 个结果与论文汇总表一致。[AfriNameBench](https://arxiv.org/pdf/2612.38467v1#page=11)覆盖 14 个模型和 10 种语言，支持任选两列。各语言的人名、题数和分布不同，不宜据此给语言排难度。

### 创意打分中的人类样本和评分者

[创意用途复现实验的表 5](https://pmc.ncbi.nlm.nih.gov/articles/PMC12181282/#Tab5)分别列出绳子、盒子、铅笔和蜡烛的创意评分。按原版条件四种物品等权平均，AI 组为 (2.09 + 2.63 + 3.14 + 2.11) ÷ 4 = 2.4925，人类组为 (1.70 + 2.16 + 2.33 + 1.59) ÷ 4 = 1.945。小数位来自对表格数值的计算，不能据此推断测量精度。

[原版条件](https://pmc.ncbi.nlm.nih.gov/articles/PMC12181282/#Sec11)有 50 名人类参与者，CopyAI、ChatGPT 3.5 和 ChatGPT 4 各贡献 11 次作答，Bard 未按要求作答而被排除。研究采用盲评，[评分者总体一致性](https://pmc.ncbi.nlm.nih.gov/articles/PMC12181282/#Sec16)较低，Krippendorff α 为 0.41。这个差异只描述该样本在这四道题上的评分。

### 可靠性和实际工作

[METR 官方数据](https://metr.org/assets/benchmark_results_1_1.yaml)的 26 个系统中，3 个仍标为 1.0 版。这份快照只比较 23 个标为 1.1 版的系统。以 o3 为例，成功概率从 50% 提高至 80% 时，对应的人类专家任务用时估计从 119.73 分钟缩短至 29.98 分钟。前者公布区间约 74.62–190.94 分钟，后者约 15.13–57.82 分钟。这是任务难度的估计，不能读作智能体可连续运行的时长。[METR 说明](https://metr.org/time-horizons/)还指出超过 16 小时的估计不可靠，该页面已经停止主动更新。

人使用 AI 时的实际效果需要另外的试验。下列研究作为方法背景，不进入 AI 独立答题的跨线计数。

- [Copilot 随机实验](https://arxiv.org/pdf/2302.06590v1#page=5)招募 95 名开发者编写 JavaScript HTTP 服务器。只看完成者，使用组平均 71.17 分钟，对照组 160.89 分钟。任务完成率的差异没有达到统计显著。
- [METR 早期实验](https://arxiv.org/pdf/2507.09089v2#page=1)按真实项目问题随机决定是否允许使用 AI，16 位熟悉项目的开发者完成 246 个任务。允许 AI 时耗时增加约 19%。[后续研究说明](https://metr.org/blog/2026-02-24-uplift-update/)指出愿意接受随机分组的开发者与任务可能已发生变化。不能把这两种编程实验的差异解释为工具变差。
- [Noy 和 Zhang 的正式发表版本](https://doi.org/10.1126/science.adh2586)报告 453 名专业人士的写作实验，用时减少 40%，质量评分提高 18%。早期工作论文的人数和效应表达不同，此处采用正式版本。
- [瑞典 MASAI 试验的早期分析](https://pubmed.ncbi.nlm.nih.gov/37541274/)报告辅助筛查减少 44.3% 的阅片工作量。工作量、癌症检出率和患者长期结局应分开看。

### 哪些任务还没达到

下面列出 9 个有明确门槛、当前收录范围内没有任何跨线成绩的项目。“最优”只对本站已核对的记录成立，不能当作全球实时最高纪录。

| 项目与试卷 | 收录的最优系统 | AI | 样本均值 | 比较条件 |
| --- | --- | ---: | ---: | --- |
| [OSWorld 原版 · 原版 · 论文表 5](https://openai.com/index/computer-using-agent/) | OpenAI CUA | 38.1% | [72.36 %](https://arxiv.org/html/2404.07972v2) | 原论文第 3.4 节和表 5。计算机专业大学生覆盖每项任务，他们具备基本软件操作能力，未事先接触样题或相关软件。 |
| [HSS · 原版 · 522 道自由作答题](https://labs.scale.com/leaderboard/hss) | Gemini 4 Neon (xhigh) | 75.86% | [93.1 %](https://arxiv.org/html/2610.08966v1) | 20 位标注者在同样的自由作答条件下参与评测。 |
| [EgoMonth · 原版 · 14 项任务](https://arxiv.org/html/2608.13113) | Gemini 2.5 Pro | 71.8% | [94.2 %](https://arxiv.org/html/2608.13113) | 3 名独立受训标注者答全部 1,443 题，可不限次数回看。 |
| [EgoExo-Next · 原版 · 2,503 项](https://arxiv.org/html/2610.04506) | Gemini 3.1 Pro | 43.81% | [98.55 %](https://arxiv.org/html/2610.04506) | 三名未参与标注的成年受试者用相同图像答同批题目。 |
| [IEEEXtreme · 五届可取得赛题 · 102 题](https://pmc.ncbi.nlm.nih.gov/articles/PMC10638003/#tbl0020) | ChatGPT (Java 7) | 11.46 分 | [44.5 分](https://pmc.ncbi.nlm.nih.gov/articles/PMC10638003/#tbl0020) | 论文表 3 按相同题目汇总的人类参赛队平均表现，队伍最多三人。未给出同语言、同重试条件下的个人均分。 |
| [TOC-Bench · 200 题 · 相同 32 帧](https://arxiv.org/pdf/2605.09904v3#page=8) | InternVL3.5-8B | 30.5% | [86.0 %](https://arxiv.org/pdf/2605.09904v3#page=8) | 另外三位未看过原视频的参与者，使用模型获得的同一组画面，作答均值为 86.0%。 |
| [QuickGameBench · 20 款单人游戏 · 实时运行](https://arxiv.org/pdf/2612.40075v1#page=11) | GPT-6.1 Terra · Skydive | 0.605 分 | [0.793 分](https://arxiv.org/pdf/2612.40075v1#page=4) | 5 人都在浏览器中依次玩完同样的 20 款游戏。逐游戏取五人均值后等权汇总，95% 区间为 0.74–0.85。 |
| [UzBLiMP · 同题核验 · 320 组句对](https://arxiv.org/pdf/2612.01807v1#page=20) | GF-L full · Latin | 98.8% | [99.2 %](https://arxiv.org/pdf/2612.01807v1#page=5) | 五位母语者的个人正确率均值。每种语法现象抽 20 组。多数票正确率为 100%，不作均值。 |
| [BabyVision · 完整题集 · 388 题](https://arxiv.org/pdf/2601.06521v2#page=9) | Gemini3-Pro-Preview | 49.7% | [94.1 %](https://arxiv.org/pdf/2601.06521v2#page=1) | 16 名至少持有学士学位的成年人全部完成 388 题，摘要和表 1 给出平均准确率。 |

BabyVision 的 16 名成年人都做了全部 388 题。TOC-Bench 仅将使用同一组 32 帧的 200 题纳入判定，完整视频与抽帧模型放在背景组。UzBLiMP 同 320 组句对只差 0.4 个百分点，五人多数票的 100% 只作注释。QuickGameBench 以五人玩同一批 20 款游戏的平均表现为参照。样本量、受试者熟练度和估计误差都要与分数一起读。

## 复核中改变或暂缓的判定

| 项目 | 处理及依据 |
| --- | --- |
| [RACE](https://arxiv.org/pdf/1704.04683v5#page=8) | 73.3% 来自 500 题抽样，初中和高中各半。全卷模型不直接对照这个均值。 |
| [GAIA](https://arxiv.org/pdf/2311.12983v1#page=21) | 92% 来自制题验证阶段对有效问题的估计。保留背景标记。 |
| [LongBench v2](https://aclanthology.org/2025.acl-long.183.pdf#page=7) | 专家在三分钟内答对会触发改题。53.7% 反映审题环节，55.7% 还加入随机猜测校正。 |
| [ClockBench 样例](https://github.com/aleksafar/clockbench)及 [AI Index 2026](https://hai.stanford.edu/assets/files/ai_index_report_2026_chapter_2_technical.pdf#page=30) | 公开样例只含 10 面，原论文第 3 页却明确说明人类与模型均完成全部 180 面钟的读时题。AI Index 图 2.4.8 与官网总体均值一致，正文另述 90.1%。采用原论文图 3 分列的总体与分组数值。 |
| [HellaSwag](https://arxiv.org/pdf/1905.07830v1#page=6)、[PIQA](https://arxiv.org/pdf/1911.11641v1#page=5)、[WinoGrande](https://arxiv.org/pdf/1907.10641v2#page=5) | 多位答题者多数票的正确率不同于逐人正确率的平均。 |
| [OpenBookQA](https://arxiv.org/pdf/1809.02789v1#page=9)、[BIG-Bench Hard](https://arxiv.org/pdf/2210.09261v1#page=9) | 前者的 91.7% 是筛题阶段结果扣除三个百分点的保守估计。后者的人工抽样、工具和题目格式存在差异。 |
| [ForecastBench](https://arxiv.org/pdf/2409.19839v5#page=7) | 先对每道题取群体中位预测，再计算预测误差。与先计算每个人的误差再取均值不同。 |
| [ARC Prize](https://arcprize.org/blog/announcing-arc-agi-2-and-arc-prize-2025) | 第一代公开题的人类成绩不用于半私有试题。第二代半私有集只采用 60% 的平均成绩。每题至少两人能解出的 100% 属于合并覆盖率。第三代效率使用人类动作数锚点。 |
| [OSWorld 论文](https://arxiv.org/html/2404.07972v2) | 72.36% 对应原版任务。Verified 版本单列，避免用版本更新后的成绩直接对照原版人类样本。 |
| [IOI 2024 图 4 与图 7](https://arxiv.org/pdf/2502.06807v1#page=5) | o1-ioi 在每题最多 50 次提交时为 213 分。将提交上限放宽到 10,000 次后得到 362.14 分，超过当年 359.71 分的金牌线数值。放宽上限的结果只作为任务分。 |
| [IOI 2026 表 4](https://arxiv.org/pdf/2609.02849v1#page=12) | NVIDIA 团队在题目公开前、比赛时段内运行一次，得 535.4 分，未计入正式名次。另行测试通用流程的五次均值为 521.72 分，两者使用不同的候选程序预算。 |
| [IOL 2026](https://arxiv.org/pdf/2608.18011v1#page=12) | 裁判考虑解题说明，自动分将一道只需解释的任务排除。两列分开收录，只有裁判分对照当届金牌线。 |
| [CMO 2025](https://www.shlab.org.cn/news/5444307) | 78 分金牌线来自受邀参测方披露，记录中保留来源身份。另一份[模型技术报告](https://arxiv.org/pdf/2512.02556v1#page=14)使用英文题面。 |

### ClockBench 的人类均值能否复算

[原论文第 3 页](https://clockbench.ai/ClockBench.pdf#page=3)说明，五名非专业成人和模型均回答了同一批钟面的读时问题。模型还要回答每面钟的三道追问，下面的比较只使用第一问。[图 3](https://clockbench.ai/ClockBench.pdf#page=5)给出了 11 个模型的分组和总体成绩。

| 题集 | 钟面数 | 人类公布值 | 原论文 Gemini 2.5 Pro | 原论文 Grok 4 |
| --- | ---: | ---: | ---: | ---: |
| 读出有效时间 | 143 | 89.1% | 13.3% | 0.7% |
| 识别不可能的时间 | 37 | 96.2% | 40.5% | 64.9% |
| 全部钟面 | 180 | 90.7% | 18.9% | 13.9% |

- Grok 4 把 63.3% 的钟面都判断为无效。只看它在无效钟面上的正确率，会高估其读时表现。
- 人类分组公布值按题数加权为 (143 × 89.1% + 37 × 96.2%) ÷ 180 ≈ 90.56%。与论文和[官网](https://clockbench.ai/)标注的总体均值 90.7% 相差约 0.14 个百分点。常规的一位小数舍入不足以解释全部差异。未取得逐人答卷，本站沿用各列公布值，保留这一不一致。
- 本次检索到的 43 条官网模型记录中，Claude Opus 5.6 Max 为 96.1%，超过公布的总体均值 5.4 个百分点。95% 是最高个人成绩。官网没有公布新模型的分组成绩或运行日期，不能推断它在哪一组领先或最早何时跨线。原论文和官网出现同名同分的情况按不同出处保留，不能当作独立重复实验。

### 编程竞赛中候选数量和提交上限的影响

NVIDIA 的 [GenCluster 图 3](https://arxiv.org/pdf/2510.14232v1#page=6)用 gpt-oss-120b 在 IOI 2025 赛后复测。每个子任务生成 K 个候选程序，正式计分上限是每道题 50 次提交。末列计算所有候选都可提交时的得分上界，只记作任务分。

| 每个子任务的 K | 运行次数 | 每题至多 50 次提交 | 不限提交的上界 |
| ---: | ---: | ---: | ---: |
| 50 | 5 次均值 | 332.27 | 335.45 |
| 100 | 5 次均值 | 339.15 | 351.31 |
| 500 | 5 次均值 | 374.69 | 398.86 |
| 1,000 | 5 次均值 | 418.07 | 442.21 |
| 5,000 | 单次 | 446.75 | 499.51 |

当 K 为 1,000 时，只有不限提交的上界高于[当届金牌线 438.30 分](https://stats.ioinformatics.org/olympiads/2025)。K 为 5,000 时，[团队公开的 446.75 分](https://huggingface.co/blog/nvidia/ioi-gold-medal-with-open-weight)来自一次运行，无法从中估计稳定通过的概率。这个实验改变候选数量，与前文按轮次累计提交的 GenCorrect 实验分开看。

### Putnam 均分如何复算

MAA 的两则网页公告本轮返回 HTTP 403。改用 Kiran Kedlaya 维护的[历年档案](https://kskedlaya.org/putnam-archive/)中的正式获奖公告。两份 PDF 第 6 页给出了每个得分及其起始名次，包含零分。设下一个更低分值的首名名次为 r₂，本分值首名名次为 r₁，则本分值的人数是 r₂ − r₁。最后一组使用总人数加一作为下一名次。乘分求和后除以全体参赛者人数。

| 届次与原表 | 参赛者 | 总分之和 | 全体均分，满分 120 | 零分人数 |
| --- | ---: | ---: | ---: | ---: |
| [2024](https://kskedlaya.org/putnam-archive/AnnouncementOfWinners2024.pdf#page=6) | 3,988 | 32,964 | 8.266 | 1,182 |
| [2025](https://kskedlaya.org/putnam-archive/AnnouncementOfWinners2025.pdf#page=6) | 4,329 | 42,959 | 9.924 | 1,712 |

[168 个分数与名次组合](data/putnam-ranks.csv)可供复算，均分保存至小数点后三位。2025 年 [MathArena 六份答卷](https://matharena.ai/putnam/#methodology)仅参加第二轮评阅，裁判知道答卷来自 AI，模型身份匿名。该组最高 103 分。[DeepSeek-V4 的 120 分](https://arxiv.org/pdf/2606.19348v1#page=40)来自后续扩展计算与形式化验证。不同的实验条件需分别引用。

### 尚未纳入的研究例子

- [乳腺影像研究正文](https://arxiv.org/pdf/2609.14676v1#page=6)将 Sonnet 的四分类 57.21% 写在有掩膜条件下。[表 1](https://arxiv.org/pdf/2609.14676v1#page=15)把 57.21% 列在无掩膜条件，给有掩膜列 51.16%。未据此建立跨线项目。
- [波兰放射学考试研究](https://pmc.ncbi.nlm.nih.gov/articles/PMC12624502/)说明 94.86% 是多届考生通过率。不能将其当作人均答题正确率。
- [AwarenessBench 正文](https://arxiv.org/pdf/2609.35409v1#page=6)报告人工子集的模型总分最高为 66.8，工程师组为 66.7。[附录抽样列](https://arxiv.org/pdf/2609.35409v1#page=38)的最高总分为 64.699。没有充分信息解释这两个数使用的计算方法，暂缓跨线判定。

## 如何选择测评

| 想回答的问题 | 可以从哪里开始 | 首先核对 |
| --- | --- | --- |
| 综合榜单把哪些能力加在了一起？ | [HELM](https://arxiv.org/abs/2211.09110)、[OpenCompass](https://github.com/open-compass/opencompass)、[Artificial Analysis](https://artificialanalysis.ai/methodology/intelligence-benchmarking) | 榜单版本、子任务权重、推理预算和是否取最优提示。 |
| 用户更喜欢哪个回答？ | [Chatbot Arena](https://arxiv.org/abs/2403.04132)、[compar:IA](https://comparia.beta.gouv.fr/) | 对手、语言、提示分布。偏好票数不能直接表示事实正确率。 |
| 换到另一种语言或地区还成立吗？ | [SEA-HELM](https://leaderboard.sea-lion.ai/)、[Japanese LLM Leaderboard](https://github.com/wandb/llm-leaderboard)、[MasakhaNER](https://github.com/masakhane-io/masakhane-ner) | 本土命题和译题的区别、方言、文化知识以及每种语言的权重。 |
| 智能体能把工作做完吗？ | [SWE-bench](https://www.swebench.com/)、[OSWorld](https://os-world.github.io/)、[METR](https://metr.org/time-horizons/) | 通过测试、环境终态、允许的重试次数和对应的人类专家时间。 |
| 同一个分数能复现吗？ | [Inspect](https://inspect.aisi.org.uk/)、[LM Evaluation Harness](https://github.com/EleutherAI/lm-evaluation-harness)、[LiveBench](https://arxiv.org/abs/2406.19314) | 模型标识、题目发布时间、提示、工具、判分器版本和训练泄漏风险。 |
| 投入实际使用后，节省了什么？ | [MLPerf Inference](https://mlcommons.org/benchmarks/inference-datacenter/)、[METR developer study](https://metr.org/blog/2025-07-10-early-2025-ai-experienced-os-dev-study/)、[Stanford AI Index](https://hai.stanford.edu/ai-index/) | 吞吐量、延迟、能耗、质量、成本与对使用者的影响应分别衡量。 |
| 为什么编程研究对节省时间的结论不同？ | [Copilot · p. 5](https://arxiv.org/pdf/2302.06590v1#page=5)、[METR · 2025](https://arxiv.org/pdf/2507.09089v2#page=1)、[METR · 2026](https://metr.org/blog/2026-02-24-uplift-update/) | 按人还是按任务随机，是否只分析完成者，项目熟悉度如何。 |
| 在真实工作中，应该衡量什么？ | [Noy &amp; Zhang · Science](https://doi.org/10.1126/science.adh2586)、[MASAI · 2023](https://pubmed.ncbi.nlm.nih.gov/37541274/) | 哪些结果由人和 AI 共同完成，是否测量长期结果与副作用。 |

## 各门槛的最优记录

每个门槛单列一条。原始分值后分别链接成绩和参照，箭头表示原指标的有利方向。同分优先较新的记录。各列的日期按证据类型解释，不能推断历史上第一次跨线的时间。旧版网页、模型卡和动态榜单会变动，查阅时可对照存档 ID 和版本。

**曾超过人类样本均值的项目**包括 GPQA、ARC-AGI-2、FrontierMath、SimpleBench、CharXiv、Remote Associates Task、MIRA、日常社会规范估计、ClockBench、MathVista、AUT、mARC-QA、Putnam、Mental rotation、Anesthesiology IL、Clinical chemistry、Wound images、ARCH-B、RoboDeliberator、SVLAT。

**曾达到同届金牌线的项目**包括 IMO、IOI、IOL、CMO。

### 人类样本均值（47 个门槛）

| 项目及版本 | 收录最优系统 | AI | 参照 | 判定 | 资料日期与类型 |
| --- | --- | ---: | ---: | --- | --- |
| GPQA · Extended · 546 题 · v1 表 5 | DASE-Spatial (120B ensemble, dense) | [72.2%](https://arxiv.org/pdf/2605.04236v2#page=8) | [65.4%](https://arxiv.org/pdf/2311.12022v1#page=10) ↑ | 超过 | 2026-05-14 · 论文版本 · 论文 |
| ARC-AGI-2 · 半私有题集 | GPT-6.3 Astra (Max) | [95.8%](https://arcprize.org/results/openai-gpt-6-3-astra) | [60%](https://arcprize.org/blog/announcing-arc-agi-2-and-arc-prize-2025) ↑ | 超过 | 2026-12-11 · 模型日期 · 测评方公开 |
| FrontierMath · 人类对照竞赛 · 23 题 | OpenAI o4-mini (medium) | [22%](https://epoch.ai/gradient-updates/is-ai-already-superhuman-on-frontiermath) | [19%](https://epoch.ai/gradient-updates/is-ai-already-superhuman-on-frontiermath) ↑ | 超过 | 2025-05-23 · 发布 · 测评方公开 |
| SimpleBench · 选择题 | Claude Fable 5.2 (unknown) | [94.9%](https://epoch.ai/data/external_benchmarks/simplebench.csv) | [83.7%](https://simple-bench.com/) ↑ | 超过 | 2026-11-09 · 模型日期 · 测评榜单存档 |
| CharXiv · 原版 Reasoning | Claude Opus 4.7 | [82.1%](https://www-cdn.anthropic.com/files/4zrzovbb/website/037f06850df7fbe871e206dad004c3db5fd50340.pdf#page=204) | [80.5%](https://arxiv.org/pdf/2406.18521v1#page=7) ↑ | 超过 | 2026-04-16 · 发布 · 模型方报告 |
| Remote Associates Task · Carolus 等 · 研究 2 | Bard / CopyAI / ChatGPT 3.5 / ChatGPT 4 | [18.03 题（满分 30）](https://www.nature.com/articles/s41598-025-05745-z) | [13.24 题（满分 30）](https://www.nature.com/articles/s41598-025-05745-z) ↑ | 超过 | 2025-06-20 · 发布 · 论文 |
| MIRA 医学诊断模拟 · Ferber 等 · 图 3a | MIRA | [87.8%](https://www.nature.com/articles/s41586-026-10675-5) | [78.1%](https://www.nature.com/articles/s41586-026-10675-5) ↑ | 超过 | 2026-06-17 · 发布 · 论文 |
| 日常社会规范估计 · Eriksson 等 · 图 2 | Gemini 3 Flash | [0.781 分](https://www.nature.com/articles/s44488-026-00018-8) | [1.77 分](https://www.nature.com/articles/s44488-026-00018-8) ↓ | 超过 | 2025-12-17 · 模型日期 · 论文 |
| OSWorld 原版 · 原版 · 论文表 5 | OpenAI CUA | [38.1%](https://openai.com/index/computer-using-agent/) | [72.36%](https://arxiv.org/html/2404.07972v2) ↑ | 未跨线 | 2025-01-23 · 发布 · 模型方报告 |
| HSS · 原版 · 522 道自由作答题 | Gemini 4 Neon (xhigh) | [75.86%](https://labs.scale.com/leaderboard/hss) | [93.1%](https://arxiv.org/html/2610.08966v1) ↑ | 未跨线 | 2026-11-18 · 模型日期 · 测评方公开 |
| ClockBench · 全部 180 面钟 | Claude Opus 5.6 Max | [96.1%](https://clockbench.ai/) | [90.7%](https://clockbench.ai/) ↑ | 超过 | 2027-01-01 · 检索 · 测评方公开 |
| ClockBench · 37 面无效钟 | Grok 4 | [64.9%](https://clockbench.ai/ClockBench.pdf#page=5) | [96.2%](https://clockbench.ai/ClockBench.pdf#page=5) ↑ | 未跨线 | 2025-09-02 · 发布 · 论文 |
| ClockBench · 143 面有效钟 | Gemini 2.5 Pro | [13.3%](https://clockbench.ai/ClockBench.pdf#page=5) | [89.1%](https://clockbench.ai/ClockBench.pdf#page=5) ↑ | 未跨线 | 2025-09-02 · 发布 · 论文 |
| MathVista · testmini | Qwen3.5-27B | [87.8%](https://modelscope.cn/models/Qwen/Qwen3.5-27B) | [60.3%](https://arxiv.org/pdf/2310.02255v3#page=7) ↑ | 超过 | 2026-02-24 · 模型日期 · 模型方报告 |
| EgoMonth · 原版 · 14 项任务 | Gemini 2.5 Pro | [71.8%](https://arxiv.org/html/2608.13113) | [94.2%](https://arxiv.org/html/2608.13113) ↑ | 未跨线 | 2025-06-17 · 模型日期 · 论文 |
| EgoExo-Next · 原版 · 2,503 项 | Gemini 3.1 Pro | [43.81%](https://arxiv.org/html/2610.04506) | [98.55%](https://arxiv.org/html/2610.04506) ↑ | 未跨线 | 2026-02-19 · 模型日期 · 论文 |
| AUT · 四种日常物品 · 复现实验 | Combined AI group | [2.4925 分](https://pmc.ncbi.nlm.nih.gov/articles/PMC12181282/#Tab5) | [1.945 分](https://pmc.ncbi.nlm.nih.gov/articles/PMC12181282/#Tab5) ↑ | 超过 | 2025-06-20 · 发布 · 论文 |
| AUT · 四种日常物品 · 表 1 | ChatGPT3 / ChatGPT4 / Copy.Ai | [2.91 分](https://www.nature.com/articles/s41598-023-40858-3.pdf) | [2.47 分](https://www.nature.com/articles/s41598-023-40858-3.pdf) ↑ | 超过 | 2023-09-14 · 发布 · 论文 |
| mARC-QA · 100 道高难临床推理题 | Claude 4.1 Opus | [75.1%](https://arxiv.org/html/2601.11866) | [66.0%](https://www.nature.com/articles/s41598-025-22940-0) ↑ | 超过 | 2026-01-17 · 发布 · 论文 |
| Putnam · 2024 | DeepSeekMath-V2 | [118 分](https://arxiv.org/pdf/2511.22570v1#page=8) | [8.266 分](https://kskedlaya.org/putnam-archive/AnnouncementOfWinners2024.pdf#page=6) ↑ | 超过 | 2025-11-27 · 论文版本 · 模型方报告 |
| Putnam · 2025 | DeepSeek-V4 | [120 分](https://arxiv.org/pdf/2606.19348v1#page=40) | [9.924 分](https://kskedlaya.org/putnam-archive/AnnouncementOfWinners2025.pdf#page=6) ↑ | 超过 | 2026-04-26 · 论文版本 · 模型方报告 |
| Mental rotation · 3D-FR · 三维图形旋转 | Gemini 3 Thinking | [14 题](https://pmc.ncbi.nlm.nih.gov/articles/PMC13608630/#jintelligence-14-00219-t002) | [22.62 题](https://pmc.ncbi.nlm.nih.gov/articles/PMC13608630/#jintelligence-14-00219-t001) ↑ | 未跨线 | 2026-09-11 · 发布 · 论文 |
| Mental rotation · HMT · 黑白矩阵推理 | Gemini 3 Thinking | [12 题](https://pmc.ncbi.nlm.nih.gov/articles/PMC13608630/#jintelligence-14-00219-t002) | [12.31 题](https://pmc.ncbi.nlm.nih.gov/articles/PMC13608630/#jintelligence-14-00219-t001) ↑ | 未跨线 | 2026-09-11 · 发布 · 论文 |
| Mental rotation · MaRs · 矩阵推理题库抽样 | Gemini 3 Thinking | [15 题](https://pmc.ncbi.nlm.nih.gov/articles/PMC13608630/#jintelligence-14-00219-t002) | [18.28 题](https://pmc.ncbi.nlm.nih.gov/articles/PMC13608630/#jintelligence-14-00219-t001) ↑ | 未跨线 | 2026-09-11 · 发布 · 论文 |
| Mental rotation · OMIB · 开放矩阵题库抽样 | Gemini 3 Thinking | [5 题](https://pmc.ncbi.nlm.nih.gov/articles/PMC13608630/#jintelligence-14-00219-t002) | [19.64 题](https://pmc.ncbi.nlm.nih.gov/articles/PMC13608630/#jintelligence-14-00219-t001) ↑ | 未跨线 | 2026-09-11 · 发布 · 论文 |
| Mental rotation · R-Cube-SR-1 · 单色立方体旋转 | Gemini 3 Thinking | [24 题](https://pmc.ncbi.nlm.nih.gov/articles/PMC13608630/#jintelligence-14-00219-t002) | [23.15 题](https://pmc.ncbi.nlm.nih.gov/articles/PMC13608630/#jintelligence-14-00219-t001) ↑ | 超过 | 2026-09-11 · 发布 · 论文 |
| Mental rotation · R-Cube-SR-2 · 双色立方体旋转 | Gemini 3 Thinking | [11 题](https://pmc.ncbi.nlm.nih.gov/articles/PMC13608630/#jintelligence-14-00219-t002) | [21.93 题](https://pmc.ncbi.nlm.nih.gov/articles/PMC13608630/#jintelligence-14-00219-t001) ↑ | 未跨线 | 2026-09-11 · 发布 · 论文 |
| Anesthesiology IL · 2023 年第 1 场 · 150 题 | Claude Sonnet 3.7 | [72.33%](https://pmc.ncbi.nlm.nih.gov/articles/PMC13171908/#Tab1) | [62.90%](https://pmc.ncbi.nlm.nih.gov/articles/PMC13171908/#Tab1) ↑ | 超过 | 2026-03-25 · 发布 · 论文 |
| Anesthesiology IL · 2024 年第 1 场 · 150 题 | Claude Sonnet 3.7 | [73.00%](https://pmc.ncbi.nlm.nih.gov/articles/PMC13171908/#Tab1) | [63.43%](https://pmc.ncbi.nlm.nih.gov/articles/PMC13171908/#Tab1) ↑ | 超过 | 2026-03-25 · 发布 · 论文 |
| Anesthesiology IL · 2024 年第 2 场 · 150 题 | Claude Sonnet 3.7 | [75.67%](https://pmc.ncbi.nlm.nih.gov/articles/PMC13171908/#Tab1) | [61.98%](https://pmc.ncbi.nlm.nih.gov/articles/PMC13171908/#Tab1) ↑ | 超过 | 2026-03-25 · 发布 · 论文 |
| Clinical chemistry · 临床化学 · 60 题 | ChatGPT-4 | [54 题](https://pmc.ncbi.nlm.nih.gov/articles/PMC11421444/#s0003-s2001) | [40.05 题](https://pmc.ncbi.nlm.nih.gov/articles/PMC11421444/#s0003-s2001) ↑ | 超过 | 2024-09-20 · 发布 · 论文 |
| Wound images · 30 张图像 · 二分类 | MobileNetV2-based CNN | [0.900 比例](https://pmc.ncbi.nlm.nih.gov/articles/PMC12361858/#ocaf116-T2) | [0.793 比例](https://pmc.ncbi.nlm.nih.gov/articles/PMC12361858/#ocaf116-T2) ↑ | 超过 | 2025-07-16 · 发布 · 论文 |
| IEEEXtreme · 五届可取得赛题 · 102 题 | ChatGPT (Java 7) | [11.46 分](https://pmc.ncbi.nlm.nih.gov/articles/PMC10638003/#tbl0020) | [44.5 分](https://pmc.ncbi.nlm.nih.gov/articles/PMC10638003/#tbl0020) ↑ | 未跨线 | 2023-10-29 · 发布 · 论文 |
| ARCH-B · 354 题 · 四选一 | Gemini 3.1 Pro Preview | [83.90%](https://arxiv.org/pdf/2609.34047v2#page=5) | [35.37%](https://arxiv.org/pdf/2609.34047v2#page=6) ↑ | 超过 | 2026-11-23 · 论文版本 · 论文 |
| TOC-Bench · 200 题 · 相同 32 帧 | InternVL3.5-8B | [30.5%](https://arxiv.org/pdf/2605.09904v3#page=8) | [86.0%](https://arxiv.org/pdf/2605.09904v3#page=8) ↑ | 未跨线 | 2026-12-31 · 论文版本 · 论文 |
| RoboDeliberator · L1 获取信息 · 30 项 | Opus 5.5 + Claude Code | [90.00%](https://arxiv.org/pdf/2612.10561v1#page=7) | [82.22%](https://arxiv.org/pdf/2612.10561v1#page=31) ↑ | 超过 | 2026-12-07 · 论文版本 · 论文 |
| RoboDeliberator · L0 基础操作 · 100 项 | GPT-6 Astra + Codex | [95.00%](https://arxiv.org/pdf/2612.10561v1#page=7) | [91.00%](https://arxiv.org/pdf/2612.10561v1#page=31) ↑ | 超过 | 2026-12-07 · 论文版本 · 论文 |
| RoboDeliberator · L2 综合任务 · 20 项 | GPT-6 Astra + Codex | [60.00%](https://arxiv.org/pdf/2612.10561v1#page=7) | [93.33%](https://arxiv.org/pdf/2612.10561v1#page=31) ↑ | 未跨线 | 2026-12-07 · 论文版本 · 论文 |
| RoboDeliberator · L1 记忆 · 30 项 | GPT-6 Astra + Codex | [90.00%](https://arxiv.org/pdf/2612.10561v1#page=7) | [85.56%](https://arxiv.org/pdf/2612.10561v1#page=31) ↑ | 超过 | 2026-12-07 · 论文版本 · 论文 |
| RoboDeliberator · L1 物理推理 · 30 项 | GPT-6 Astra | [86.67%](https://arxiv.org/pdf/2612.10561v1#page=7) | [81.11%](https://arxiv.org/pdf/2612.10561v1#page=31) ↑ | 超过 | 2026-12-07 · 论文版本 · 论文 |
| RoboDeliberator · L1 验证与恢复 · 30 项 | GPT-6 Astra + Codex | [83.33%](https://arxiv.org/pdf/2612.10561v1#page=7) | [91.11%](https://arxiv.org/pdf/2612.10561v1#page=31) ↑ | 未跨线 | 2026-12-07 · 论文版本 · 论文 |
| SVLAT · 全部 49 题 | Gemini 3.1 Pro Preview | [88.6%](https://arxiv.org/pdf/2607.15176v2#page=2) | [75.6%](https://arxiv.org/pdf/2607.15176v2#page=2) ↑ | 超过 | 2026-07-20 · 论文版本 · 论文 |
| SVLAT · 动画题 | Gemini 3.1 Pro Preview | [82.9%](https://arxiv.org/pdf/2607.15176v2#page=2) | [73.9%](https://arxiv.org/pdf/2607.15176v2#page=2) ↑ | 超过 | 2026-07-20 · 论文版本 · 论文 |
| SVLAT · 静态图题 | Gemini 3.1 Pro Preview | [90.9%](https://arxiv.org/pdf/2607.15176v2#page=2) | [76.2%](https://arxiv.org/pdf/2607.15176v2#page=2) ↑ | 超过 | 2026-07-20 · 论文版本 · 论文 |
| QuickGameBench · 20 款单人游戏 · 实时运行 | GPT-6.1 Terra · Skydive | [0.605 分](https://arxiv.org/pdf/2612.40075v1#page=11) | [0.793 分](https://arxiv.org/pdf/2612.40075v1#page=4) ↑ | 未跨线 | 2026-12-23 · 论文版本 · 论文 |
| UzBLiMP · 同题核验 · 320 组句对 | GF-L full · Latin | [98.8%](https://arxiv.org/pdf/2612.01807v1#page=20) | [99.2%](https://arxiv.org/pdf/2612.01807v1#page=5) ↑ | 未跨线 | 2026-12-01 · 论文版本 · 论文 |
| BabyVision · 完整题集 · 388 题 | Gemini3-Pro-Preview | [49.7%](https://arxiv.org/pdf/2601.06521v2#page=9) | [94.1%](https://arxiv.org/pdf/2601.06521v2#page=1) ↑ | 未跨线 | 2026-07-07 · 论文版本 · 论文 |

### 当届金牌线（8 个门槛）

| 项目及版本 | 收录最优系统 | AI | 参照 | 判定 | 资料日期与类型 |
| --- | --- | ---: | ---: | --- | --- |
| IMO · 2024 | AlphaProof + AlphaGeometry 2 | [28 分](https://deepmind.google/blog/ai-solves-imo-problems-at-silver-medal-level/) | [29 分](https://www.imo-official.org/editions/2024/) ↑ | 未跨线 | 2024-07-25 · 发布 · 模型方报告 |
| IMO · 2025 | DeepSeek-V3.2-Speciale | [35 分](https://arxiv.org/pdf/2512.02556v1#page=15) | [35 分](https://www.imo-official.org/editions/2025/) ↑ | 达到 | 2025-12-02 · 论文版本 · 模型方报告 |
| IMO · 2026 | dots-note-3.0 internal | [42 分](https://huggingface.co/datasets/dots-studio/dots-imo2026) | [29 分](https://www.imo-official.org/editions/2026/) ↑ | 达到 | 2026-07-21 · 发布 · 发布方披露外部评分 |
| IOI · 2024 | OpenAI 早期 o3 | [395.64 分](https://arxiv.org/pdf/2502.06807v1#page=7) | [359.71 分](https://stats.ioinformatics.org/olympiads/2024) ↑ | 达到 | 2025-02-03 · 论文版本 · 模型方报告 |
| IOI · 2025 | DeepSeek-V3.2-Speciale | [492 分](https://arxiv.org/pdf/2512.02556v1#page=15) | [438.30 分](https://stats.ioinformatics.org/olympiads/2025) ↑ | 达到 | 2025-12-02 · 论文版本 · 模型方报告 |
| IOI · 2026 | NVIDIA Nemotron Ultra-CC + GenCorrect | [535.4 分](https://arxiv.org/pdf/2609.02849v1#page=12) | [361.12 分](https://stats.ioinformatics.org/olympiads/2026) ↑ | 达到 | 2026-09-02 · 论文版本 · 模型方报告 |
| IOL · 2026 个人赛 | Claude Opus 4.8 | [79.5 分](https://arxiv.org/pdf/2608.18011v1#page=12) | [70 分](https://www.ioling.org/results/2026) ↑ | 达到 | 2026-08-18 · 论文版本 · 论文 |
| CMO · 2025 | 上海 AI 实验室 Intern-S1 | [102 分](https://www.shlab.org.cn/news/5444307) | [78 分](https://www.shlab.org.cn/news/5444307) ↑ | 达到 | 2026-01-04 · 发布 · 发布方披露外部评分 |

## 新增项目索引

下表按主领域列出本轮新增的 113 个项目。项目名称链接到该项目的一份代表性原始来源，部分项目使用多篇论文或多个榜单。完整的成绩链接、参照链接和评测设置保留在 [CSV](results.csv)、[JSON](results.json) 和 [结果摘要](results.md) 中。原有项目的新增记录未重复计入此表。

| 项目与原始资料 | 主领域 | 任务背景 | 参照口径 | 记录 |
| --- | --- | --- | ---: | ---: |
| [C-Eval 中文多学科考试](https://arxiv.org/pdf/2305.08322v3#page=7) | 多语言与文化 | 东亚 | 1 | 4 |
| [CMMLU 中文知识与本土常识](https://arxiv.org/pdf/2306.09212v2#page=5) | 多语言与文化 | 东亚 | 1 | 4 |
| [KMMLU 韩语资格考试](https://arxiv.org/pdf/2402.11548v2#page=7) | 多语言与文化 | 东亚 | 1 | 4 |
| [IndoMMLU 印尼学校考试与地方文化](https://arxiv.org/pdf/2310.04928v2#page=6) | 多语言与文化 | 东南亚 | 1 | 3 |
| [ArabicMMLU 阿拉伯语本土试题](https://arxiv.org/pdf/2402.12840v2#page=6) | 多语言与文化 | 西亚与北非 | 1 | 4 |
| [TurkishMMLU 土耳其语高中学科](https://arxiv.org/pdf/2407.12402v2#page=6) | 多语言与文化 | 西亚与北非 | 1 | 4 |
| [MILU 印度多语种学科与地方知识](https://arxiv.org/pdf/2411.02538v3#page=6) | 多语言与文化 | 南亚 | 1 | 4 |
| [SEA-HELM 东南亚语言综合评估](https://arxiv.org/pdf/2502.14301v2#page=7) | 多语言与文化 | 东南亚 | 1 | 4 |
| [Uhura 非洲语言科学问答与事实辨识](https://arxiv.org/pdf/2412.00948v1#page=3) | 多语言与文化 | 非洲 | 2 | 8 |
| [IrokoBench 非洲语言学科问答](https://arxiv.org/pdf/2406.03368v2#page=6) | 多语言与文化 | 非洲 | 2 | 8 |
| [Belebele 122 种语言变体平行阅读](https://arxiv.org/pdf/2308.16884v2#page=5) | 多语言与文化 | 跨地区与多语言 | 1 | 3 |
| [INCLUDE 各地本土语言与知识考试](https://arxiv.org/pdf/2411.19799v1#page=7) | 多语言与文化 | 跨地区与多语言 | 1 | 4 |
| [BLUEX 巴西大学入学开放题](https://arxiv.org/pdf/2606.22723v2#page=9) | 多语言与文化 | 拉丁美洲 | 1 | 4 |
| [MERA 俄语数学与逻辑](https://arxiv.org/pdf/2401.04531v3#page=7) | 多语言与文化 | 欧洲 | 1 | 3 |
| [CulturalBench 跨文化知识判断](https://arxiv.org/pdf/2410.02677v2#page=26) | 多语言与文化 | 跨地区与多语言 | 2 | 6 |
| [KazMMLU 哈萨克斯坦本土知识](https://arxiv.org/pdf/2502.12829v2#page=7) | 多语言与文化 | 中亚 | 1 | 4 |
| [DeepSEA 东南亚低资源语言科学推理](https://arxiv.org/pdf/2610.26155v1#page=5) | 多语言与文化 | 东南亚 | 1 | 4 |
| [DAR-MGSM 阿拉伯方言数学应用题](https://arxiv.org/pdf/2610.28607v1#page=6) | 多语言与文化 | 西亚与北非 | 2 | 8 |
| [UrduMMLU 乌尔都语知识与考试](https://arxiv.org/pdf/2606.07167v2#page=6) | 多语言与文化 | 南亚 | 2 | 14 |
| [Maswao 南非手语转文字](https://arxiv.org/pdf/2611.02903v2#page=10) | 多语言与文化 | 非洲 | 1 | 4 |
| [巴西原住民与低资源语言词性标注](https://arxiv.org/pdf/2404.18286v2#page=4) | 多语言与文化 | 拉丁美洲 | 1 | 3 |
| [UzBLiMP 乌兹别克语语法](https://arxiv.org/pdf/2612.01807v1#page=20) | 多语言与文化 | 中亚 | 1 | 7 |
| [QFrBLiMa 魁北克法语地域标记](https://arxiv.org/pdf/2611.41884v1#page=12) | 多语言与文化 | 北美 | 2 | 10 |
| [myFineNER 缅甸语实体识别](https://arxiv.org/pdf/2612.39351v1#page=6) | 多语言与文化 | 东南亚 | 2 | 10 |
| [FLORES-200 多语种翻译](https://arxiv.org/pdf/2207.04672v1#page=104) | 多语言与文化 | 跨地区与多语言 | 4 | 4 |
| [WISDOM 跨文化谚语对应](https://arxiv.org/pdf/2611.38711v1#page=9) | 多语言与文化 | 跨地区与多语言 | 1 | 7 |
| [LFBx 欧洲语言流畅度](https://arxiv.org/pdf/2612.38906v1#page=6) | 多语言与文化 | 欧洲 | 1 | 9 |
| [布里布里语与库克群岛毛利语变音符号恢复](https://arxiv.org/pdf/2512.19630v1#page=5) | 多语言与文化 | 跨地区与多语言 | 2 | 12 |
| [AfriNameBench 非洲十种语言中的人名含义](https://arxiv.org/pdf/2612.38467v1#page=11) | 多语言与文化 | 非洲 | 10 | 140 |
| [J-tau 日本客服工具调用](https://arxiv.org/pdf/2610.19638v1#page=3) | 智能体与任务 | 东亚 | 3 | 12 |
| [W3B 旧式企业软件操作](https://arxiv.org/pdf/2612.33378v1#page=5) | 智能体与任务 | 通用或未标注 | 1 | 4 |
| [VisualWebArena 视觉网页操作](https://arxiv.org/pdf/2401.13649v2#page=8) | 智能体与任务 | 通用或未标注 | 1 | 2 |
| [AndroidWorld 安卓应用操作](https://arxiv.org/pdf/2405.14573v5#page=8) | 智能体与任务 | 通用或未标注 | 1 | 3 |
| [TheAgentCompany 模拟公司工作流](https://arxiv.org/pdf/2412.14161v3#page=7) | 智能体与任务 | 通用或未标注 | 2 | 14 |
| [PaperBench 机器学习论文复现](https://arxiv.org/pdf/2504.01848v3#page=7) | 智能体与任务 | 通用或未标注 | 2 | 6 |
| [冈山大学医院日语地点检索](https://pmc.ncbi.nlm.nih.gov/articles/PMC13824329/#s3h) | 智能体与任务 | 东亚 | 1 | 1 |
| [τ-bench 零售与航空客服](https://arxiv.org/pdf/2406.12045v1#page=7) | 智能体与任务 | 通用或未标注 | 2 | 24 |
| [METR 智能体任务时长与成功率](https://metr.org/assets/benchmark_results_1_1.yaml) | 智能体与任务 | 通用或未标注 | 2 | 46 |
| [PorTEXTO 欧洲葡萄牙语图文识别](https://arxiv.org/pdf/2606.19096v4#page=9) | 视觉与多模态 | 欧洲 | 1 | 4 |
| [The Prestige 魔术视频推理](https://arxiv.org/pdf/2610.38103v1#page=6) | 视觉与多模态 | 通用或未标注 | 1 | 4 |
| [WildHandBench 真实手写文档识别](https://arxiv.org/pdf/2608.22959v1#page=6) | 视觉与多模态 | 通用或未标注 | 1 | 4 |
| [TOC-Bench 视频中物体的时间一致性](https://arxiv.org/pdf/2605.09904v3#page=7) | 视觉与多模态 | 通用或未标注 | 2 | 6 |
| [SVLAT 科学可视化读图](https://arxiv.org/pdf/2607.15176v2#page=2) | 视觉与多模态 | 通用或未标注 | 3 | 8 |
| [CNSL-bench 中国国家通用手语理解](https://arxiv.org/pdf/2604.22367v1#page=5) | 视觉与多模态 | 东亚 | 3 | 12 |
| [VISTA 盲人与低视力者第一视角辅助](https://arxiv.org/pdf/2610.22822v1#page=8) | 视觉与多模态 | 通用或未标注 | 1 | 5 |
| [GENREAD-CN 中文海报文字还原](https://arxiv.org/pdf/2612.32301v1#page=6) | 视觉与多模态 | 东亚 | 2 | 10 |
| [BabyVision 基础视觉推理](https://arxiv.org/pdf/2601.06521v2#page=10) | 视觉与多模态 | 通用或未标注 | 1 | 12 |
| [SPLICE 教学视频片段排序](https://arxiv.org/pdf/2509.24640v1#page=6) | 视觉与多模态 | 通用或未标注 | 2 | 12 |
| [InSitu-Bench 科学实验过程理解](https://arxiv.org/pdf/2612.08676v1#page=7) | 数学与科学 | 通用或未标注 | 2 | 6 |
| [澳大利亚土壤有机碳评测](https://arxiv.org/pdf/2610.18201v1#page=8) | 数学与科学 | 大洋洲 | 3 | 21 |
| [CounterPhys 反事实视频物理推理](https://arxiv.org/pdf/2612.43170v1#page=6) | 数学与科学 | 通用或未标注 | 1 | 5 |
| [ExtremeOceanBench 极端海洋事件预报](https://arxiv.org/pdf/2612.26048v1#page=7) | 数学与科学 | 跨地区与多语言 | 2 | 8 |
| [Numina-HARD-guess 数学解答核验](https://arxiv.org/pdf/2612.02543v1#page=7) | 数学与科学 | 通用或未标注 | 2 | 16 |
| [AI2 ARC 学校科学选择题](https://arxiv.org/pdf/2406.08446v2#page=19) | 数学与科学 | 通用或未标注 | 6 | 74 |
| [OpenBookQA 开卷科学常识](https://arxiv.org/pdf/2406.08446v2#page=19) | 数学与科学 | 通用或未标注 | 3 | 37 |
| [SciQ 众包科学问题](https://arxiv.org/pdf/1707.06209v1#page=7) | 数学与科学 | 通用或未标注 | 1 | 5 |
| [GSM-Symbolic 数学题改写与干扰信息](https://arxiv.org/pdf/2410.05229v2#page=17) | 数学与科学 | 通用或未标注 | 3 | 75 |
| [PostTrainBench-Pro 模型后训练代理](https://arxiv.org/pdf/2612.33171v1#page=8) | 编程与工程 | 通用或未标注 | 2 | 8 |
| [IEEEXtreme 团队编程赛回测](https://pmc.ncbi.nlm.nih.gov/articles/PMC10638003/#tbl0020) | 编程与工程 | 国际竞赛 | 1 | 3 |
| [BigCodeBench 库调用与代码生成](https://arxiv.org/pdf/2406.15877v5#page=44) | 编程与工程 | 通用或未标注 | 2 | 16 |
| [SWE-bench 原版和 Lite｜代码库修复](https://arxiv.org/pdf/2310.06770v3#page=6) | 编程与工程 | 通用或未标注 | 4 | 24 |
| [IFEval 可验证的指令遵循](https://arxiv.org/pdf/2311.07911v1#page=5) | 语言与知识 | 通用或未标注 | 2 | 4 |
| [Watson 电视知识竞答](https://www.ibm.com/history/watson-jeopardy) | 语言与知识 | 北美 | 1 | 1 |
| [BoolQ 自然是非问答](https://arxiv.org/pdf/2406.08446v2#page=19) | 语言与知识 | 通用或未标注 | 3 | 34 |
| [心理旋转与图形推理测试](https://pmc.ncbi.nlm.nih.gov/articles/PMC13608630/#jintelligence-14-00219-t002) | 通用与抽象推理 | 欧洲 | 6 | 12 |
| [ARC-AGI-1 图形推理](https://arxiv.org/pdf/2505.11831v2#page=8) | 通用与抽象推理 | 通用或未标注 | 1 | 34 |
| [ForecastBench 概率预测](https://arxiv.org/pdf/2409.19839v5#page=9) | 通用与抽象推理 | 通用或未标注 | 1 | 8 |
| [HellaSwag 判断事件后续](https://arxiv.org/pdf/2406.08446v2#page=19) | 通用与抽象推理 | 通用或未标注 | 3 | 38 |
| [WinoGrande 常识指代消解](https://arxiv.org/pdf/2406.08446v2#page=19) | 通用与抽象推理 | 通用或未标注 | 3 | 36 |
| [PIQA 日常物理常识](https://arxiv.org/pdf/2406.08446v2#page=19) | 通用与抽象推理 | 通用或未标注 | 3 | 33 |
| [CommonsenseQA 常识知识问答](https://arxiv.org/pdf/2406.08446v2#page=19) | 通用与抽象推理 | 通用或未标注 | 3 | 35 |
| [BIG-Bench Hard 困难推理任务](https://arxiv.org/pdf/2210.09261v1#page=5) | 通用与抽象推理 | 通用或未标注 | 2 | 6 |
| [以色列麻醉学专科考试](https://pmc.ncbi.nlm.nih.gov/articles/PMC13171908/#Tab1) | 医学 | 西亚与北非 | 3 | 6 |
| [约旦临床化学硕士课程考试](https://pmc.ncbi.nlm.nih.gov/articles/PMC11421444/#s0003-s2001) | 医学 | 西亚与北非 | 1 | 4 |
| [伤口图像浸渍识别](https://pmc.ncbi.nlm.nih.gov/articles/PMC12361858/#ocaf116-T2) | 医学 | 欧洲 | 1 | 1 |
| [HealthBench 医疗对话与评分](https://arxiv.org/pdf/2505.08775v1#page=18) | 医学 | 通用或未标注 | 2 | 10 |
| [ViMed-Rad 越南语放射报告](https://arxiv.org/pdf/2612.32104v1#page=9) | 医学 | 东南亚 | 4 | 20 |
| [PeruMedQA 秘鲁西班牙语医学考试](https://arxiv.org/pdf/2509.11517v2#page=13) | 医学 | 拉丁美洲 | 1 | 3 |
| [JSocialFact2 日本社媒错误信息回应](https://arxiv.org/pdf/2612.41841v1#page=7) | 安全与可靠性 | 东亚 | 1 | 4 |
| [FACTS Grounding 长文依据核查](https://arxiv.org/pdf/2501.03200v1#page=7) | 安全与可靠性 | 通用或未标注 | 2 | 14 |
| [TruthfulQA 事实性与信息量](https://arxiv.org/pdf/2109.07958v2#page=21) | 安全与可靠性 | 通用或未标注 | 2 | 12 |
| [XSTest 无害请求误拒答](https://arxiv.org/pdf/2308.01263v3#page=7) | 安全与可靠性 | 通用或未标注 | 1 | 5 |
| [AbstentionBench 识别无法作答的问题](https://arxiv.org/pdf/2506.09038v1#page=27) | 安全与可靠性 | 通用或未标注 | 1 | 6 |
| [HalluSination 僧伽罗语事实性](https://arxiv.org/pdf/2612.09668v1#page=5) | 安全与可靠性 | 南亚 | 1 | 14 |
| [AfriBizClaims 非洲企业信息检索与引文核查](https://arxiv.org/pdf/2611.19900v1#page=5) | 安全与可靠性 | 非洲 | 2 | 6 |
| [SinhalaSafe 僧伽罗语安全性](https://arxiv.org/pdf/2612.48917v1#page=9) | 安全与可靠性 | 南亚 | 3 | 3 |
| [哥伦比亚法律知识与可靠性](https://arxiv.org/pdf/2610.03639v1#page=13) | 专业工作 | 拉丁美洲 | 1 | 4 |
| [SpreadsheetBench 业务电子表格](https://arxiv.org/pdf/2606.29955v2#page=6) | 专业工作 | 通用或未标注 | 2 | 8 |
| [ARCH-B 建筑图纸与实景推理](https://arxiv.org/pdf/2609.34047v2#page=5) | 专业工作 | 北美 | 1 | 4 |
| [LawBench 中国法律任务](https://arxiv.org/pdf/2309.16289v1#page=13) | 专业工作 | 东亚 | 2 | 12 |
| [OR-License 运筹优化交付](https://arxiv.org/pdf/2610.24087v4#page=8) | 专业工作 | 通用或未标注 | 1 | 5 |
| [InventoryBench 库存管理与运筹决策](https://arxiv.org/pdf/2602.12631v2#page=3) | 专业工作 | 通用或未标注 | 1 | 4 |
| [BaLeQA 孟加拉语法律问答](https://arxiv.org/pdf/2612.25477v1#page=6) | 专业工作 | 南亚 | 2 | 14 |
| [CASP 临床论文批判性评价](https://pmc.ncbi.nlm.nih.gov/articles/PMC13792887/#T1) | 专业工作 | 通用或未标注 | 4 | 4 |
| [AI GameStore 百款游戏交互](https://arxiv.org/pdf/2602.17594v2#page=22) | 游戏与策略 | 通用或未标注 | 1 | 6 |
| [SpireBench 长程策略决策](https://arxiv.org/pdf/2610.12596v2#page=5) | 游戏与策略 | 通用或未标注 | 1 | 6 |
| [Atari 57 跨游戏强化学习](https://arxiv.org/pdf/2003.13350v1#page=6) | 游戏与策略 | 通用或未标注 | 1 | 6 |
| [国际象棋 · 深蓝对卡斯帕罗夫](https://www.ibm.com/history/deep-blue) | 游戏与策略 | 通用或未标注 | 2 | 2 |
| [围棋 · AlphaGo 公开对局](https://deepmind.google/research/breakthroughs/alphago/) | 游戏与策略 | 通用或未标注 | 2 | 2 |
| [AlphaStar 星际争霸 II 对局](https://deepmind.google/blog/alphastar-mastering-the-real-time-strategy-game-starcraft-ii/) | 游戏与策略 | 通用或未标注 | 2 | 2 |
| [OpenAI Five 团队对局](https://openai.com/index/openai-five-defeats-dota-2-world-champions/) | 游戏与策略 | 通用或未标注 | 1 | 1 |
| [QuickGameBench 实时游戏操作](https://arxiv.org/pdf/2612.40075v1#page=11) | 游戏与策略 | 通用或未标注 | 1 | 18 |
| [Omnilingua-AudioMC 多轮语音与文字对照](https://arxiv.org/pdf/2611.04390v1#page=6) | 语音与音频 | 跨地区与多语言 | 2 | 8 |
| [MMAU 声音、语音与音乐推理](https://arxiv.org/pdf/2410.19168v1#page=7) | 语音与音频 | 通用或未标注 | 1 | 5 |
| [MMAU-Pro 复合音频与空间听觉](https://arxiv.org/pdf/2508.13992v1#page=6) | 语音与音频 | 通用或未标注 | 1 | 5 |
| [SEA-SpeechBench 东南亚语音识别](https://arxiv.org/pdf/2609.09672v1#page=7) | 语音与音频 | 东南亚 | 1 | 6 |
| [斯里兰卡泰米尔语方言单词识别](https://arxiv.org/pdf/2612.26525v1#page=4) | 语音与音频 | 南亚 | 3 | 8 |
| [Social IQa 社交情境推理](https://arxiv.org/pdf/2406.08446v2#page=19) | 创造力与社会 | 通用或未标注 | 3 | 33 |
| [GenEval 文生图与提示词一致性](https://arxiv.org/pdf/2310.11513v1#page=8) | 内容生成 | 通用或未标注 | 1 | 5 |
| [VBench 视频生成的对象与空间关系](https://arxiv.org/pdf/2311.17982v1#page=6) | 内容生成 | 通用或未标注 | 2 | 8 |
| [TailNLG 冷门实体的多语言文本生成](https://arxiv.org/pdf/2612.40836v1#page=11) | 内容生成 | 跨地区与多语言 | 6 | 6 |
| [RoboDyna 动态环境机器人操控](https://arxiv.org/pdf/2611.26969v1#page=6) | 机器人与具身智能 | 通用或未标注 | 2 | 6 |
| [RoboDeliberator 仿真环境中的具身任务](https://arxiv.org/pdf/2612.10561v1#page=7) | 机器人与具身智能 | 通用或未标注 | 6 | 48 |

## 引用与局限

引用时建议同时写出项目版本、模型完整名称、原始分数和单位、对照样本、日期类型与主要限制。查到新分数时，先看同一份试卷是否仍使用同样的输入、工具预算与评分方式。

- **选择偏差。** 公开资料偏向英文、可自动评分、愿意报告结果的系统和可获得全文的论文。小语种、资源较少地区、手语和残障使用者的覆盖仍不均衡。未收录不等于从未发生。
- **最优成绩偏差。** 报告中的最优值可能来自多种配置、模型组合或额外计算。比较系统稳定性还需要重复实验、失败分布与费用。跨线不表示超过所有人、具备职业资格或在正式比赛中获奖。
- **不确定性。** 本站没有跨论文合并显著性。比如 [mARC-QA](https://www.nature.com/articles/s41598-025-22940-0) 的五位医生均值为 66.0%，95% 区间为 55.6%–76.4%。模型 75.1% 优于均值，单凭这一对数字不能断言差异显著。
- **可核查范围。** 部分动态页面或托管站会超时或限流。ClockBench 已从原论文和官网补查，IOI 2025 的 NVIDIA 结果已核对原博客及论文。部分 Qwen 与 dots 模型卡通过 ModelScope 补查。部分旧记录沿用当时引用。链接格式、版本、数据和双语一致性检查不能保证外部资料一直可访问。
- **时间含义。** 题目年份、运行日期、模型发布日、论文版本日和检索日回答不同问题。赛后回测可能接触过已公开的题目。离线包和本报告反映各自构建时的数据，后续榜单刷新可产生不同的条数和代表成绩。
