# AI 发展水平追踪 · AI Human Benchmark Tracker

持续收集 AI 在公开测评中超过特定人类样本均值、达到国际赛事金牌线的成绩。每条记录给出模型、版本、日期、评测条件、原始分数和来源。

[打开交互结果页](https://createwithhao.github.io/ai-human-benchmark-tracker/) · [查看结果表](results.md) · [新测评候选](candidates.md) · [下载 CSV](results.csv) · [读取 JSON](results.json) · [查看更新运行记录](https://github.com/CreateWithHao/ai-human-benchmark-tracker/actions)

## 判定方法

沿用《AI发展水平测评》网页 2026 年 11 月审计的方法。固定题集、计分方式和参照，在各自的评测条件下比较。保留出分日期或榜单日期，只有检索快照时标明首次收录；缺失年份留空。

| 判定 | 比较规则 |
| --- | --- |
| 超过人类样本均值 | 同一测评与指标下，模型成绩严格优于明确的人类样本均值。样本定义和局限随记录保留。 |
| 达到金牌线 | 模型成绩达到或优于同一届、同一试卷和指标的官方金牌门槛。人工形式化、工具、时限、评分与参赛身份随记录保留。 |
| 背景观测 | 单人结果、专家估计、未证实为样本均值的归一化锚点及任务满分。 |
| 未跨越门槛 | 有明确门槛且尚未达到，完整结果可在 CSV 和 JSON 中查看。 |

对数值越高越好的非负指标，JSON 和 CSV 同时保留 `ratio_pct = 100 × AI成绩 ÷ 参照值`。该值用于读懂同一项测评的分母。各测评和各届竞赛的原始条件不同，跨项比较时请查看原始指标。模型方披露的结果以证据标签和原始材料注明。公开榜单的收录日期不推断模型第一次取得分数的日期。

## 更新

需要 Python 3.9 或更新版本，只使用标准库。GitHub Actions 每天北京时间约 09:23 检查，也可在 Actions 中手动触发。

```sh
python3 tracker.py update   # 读取实时来源并生成 Markdown、CSV、JSON
python3 discover.py         # 搜索近 45 天的研究和赛事线索
python3 tracker.py build    # 用已收录的数据离线重建
python3 tracker.py check    # 检查数据和输出是否一致
python3 -m unittest discover -s tests -v
```

- **SimpleBench 选择题 AVG@5** 从 Epoch AI 的公开存档读取。分母为 [SimpleBench 公布的九人样本均值](https://simple-bench.com/)，成绩来自榜单存档，行 ID 用于追溯。日期采用首次收录日。缺少可识别模型名称的行记录在运行日志中。
- **SQuAD 1.1 EM** 从 [Stanford 官方历史榜单](https://rajpurkar.github.io/SQuAD-explorer/) 读取，保留为背景。程序校验 1.1 隐藏测试集的指标与人类参照。
- **IMO、IOI 和其他来源** 由维护者核对原始成绩和同版参照后加入。首批结合原网页、原始论文与本次跨领域检索，覆盖语言推理、数学、创造力、医学模拟和竞赛。赛事逐届增加门槛记录。
- **新测评搜索** 每天检索 Crossref、arXiv 和 Google DeepMind 公告，使用中英文关键词寻找公开可复核的线索。单一索引触发限流或暂时不可用时，保留该来源上一份成功快照，继续更新可访问的来源。维护者核验后可纳入已发布结果。

榜单更新按来源行 ID 合并。已有记录保留首次收录日，上游撤档时保留历史记录，修订可在 Git 历史查看。来源拉取、结构或数据校验失败时，更新任务退出并保留上一份已发布结果。

## 添加记录

1. 在 [data/baselines.json](data/baselines.json) 加入明确的版本、指标、分值方向、参照值、定义和参照来源。不同届赛事分别建立条目。
2. 在 [data/observations.json](data/observations.json) 加入唯一 ID、参照条目、模型、原始分数、日期及类型、评测条件、证据类型与成绩出处。分数使用十进制字符串。可沿用现有条目的字段。
3. 运行 `python3 tracker.py build`，把数据和生成结果放在同一个提交中。提交说明注明成绩与参照的来源。

本地预览可在项目根目录运行 `python3 -m http.server 8000`，然后打开 `http://localhost:8000`。

项目代码采用 MIT 许可证。外部来源及原始数据的许可由相应发布方规定。
