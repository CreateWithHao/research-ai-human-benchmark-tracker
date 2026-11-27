"""Build a source-linked timeline of AI benchmark results."""
import argparse
import csv
import gzip
import hashlib
import io
import json
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timezone, timedelta
from decimal import Decimal
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent
SIMPLEBENCH_SITE = "https://simple-bench.com/"
SIMPLEBENCH = "https://epoch.ai/data/external_benchmarks/simplebench.csv"
SQUAD = "https://rajpurkar.github.io/SQuAD-explorer/"
FRONTIER_OPEN = "https://epoch.ai/frontiermath/open-problems"
FRONTIER_BASELINE = "frontiermath-open-ai-solved"
BASELINE_KINDS = {"human_mean", "gold_cutoff", "human_reference", "task_maximum", "raw_metric"}
EVIDENCE = {
    "organizer": "测评方公开",
    "external_grading": "发布方披露外部评分",
    "provider": "模型方报告",
    "study": "论文",
    "archived_leaderboard": "测评榜单存档",
}
STATUS = {
    "above_human_mean": "超过人类样本均值",
    "gold_standard": "达到金牌线",
    "threshold_not_met": "未跨越门槛",
    "reference_only": "背景观测",
}
DATE_KINDS = {"year": "年份", "month": "月份", "published": "发布", "leaderboard": "榜单", "retrieved": "检索", "available": "公开可查", "model_release": "模型日期", "solution_date": "档案解题日期", "evaluated": "评测运行日期"}
RECORD_FIELDS = ["id", "baseline", "model", "score", "date", "date_kind", "track", "protocol", "evidence", "sources"]
MONTHS = dict(zip("Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(), range(1, 13)))


def read_json(path):
    return json.loads((ROOT / path).read_text(encoding="utf-8"))


def json_text(data):
    return json.dumps(data, ensure_ascii=False, indent=2) + "\n"


def valid_date(value, kind):
    if kind == "year":
        return bool(re.fullmatch(r"[0-9]{4}", value)) and int(value) > 0
    if kind == "month":
        return date.fromisoformat(value + "-01").isoformat()[:7] == value
    return date.fromisoformat(value).isoformat() == value


def require_sources(sources):
    if not isinstance(sources, list) or not sources:
        raise ValueError("At least one source URL is required")
    for url in sources:
        parsed = urlsplit(url)
        if parsed.scheme != "https" or not parsed.hostname or re.search(r'[\s<>()|]', url):
            raise ValueError(f"Invalid HTTPS source URL: {url}")


def score_value(value):
    if not isinstance(value, str) or not re.fullmatch(r"-?[0-9]+(?:\.[0-9]+)?", value):
        raise ValueError(f"Invalid decimal score: {value!r}")
    return Decimal(value)


def classify(score, target, kind, direction):
    if kind not in {"human_mean", "gold_cutoff"}:
        return "reference_only"
    better = score > target if direction == "higher" else score < target
    if kind == "human_mean" and better:
        return "above_human_mean"
    if kind == "gold_cutoff" and (better or score == target):
        return "gold_standard"
    return "threshold_not_met"


def build_results(baselines, observations):
    if not isinstance(baselines, dict) or not isinstance(observations, list):
        raise ValueError("Expected a baseline object and an observation array")
    for key, baseline in baselines.items():
        if baseline["kind"] not in BASELINE_KINDS or baseline["direction"] not in {"higher", "lower"}:
            raise ValueError(f"Invalid baseline kind or direction: {key}")
        if any(not baseline[field].strip() for field in ("benchmark", "edition", "metric", "unit", "reference")):
            raise ValueError(f"Incomplete baseline: {key}")
        target = None if baseline["kind"] == "raw_metric" else score_value(baseline["value"])
        if target is None and baseline["value"] is not None:
            raise ValueError(f"Raw metric must omit the reference value: {key}")
        if baseline["unit"] == "%" and target is not None and not 0 <= target <= 100:
            raise ValueError(f"Percentage out of range: {key}")
        require_sources(baseline["sources"])
    results = []
    seen = set()
    for entry in observations:
        if set(entry) != set(RECORD_FIELDS):
            raise ValueError(f"Unexpected observation fields: {entry.get('id')}")
        key = entry["id"]
        if not re.fullmatch(r"[A-Za-z0-9_.:-]+", key) or key in seen:
            raise ValueError(f"Invalid or duplicate observation ID: {key}")
        seen.add(key)
        baseline = baselines[entry["baseline"]]
        if entry["date_kind"] not in DATE_KINDS or not valid_date(entry["date"], entry["date_kind"]):
            raise ValueError(f"Invalid observation date: {key}")
        if entry["evidence"] not in EVIDENCE or any(
            not entry[field].strip() for field in ("model", "track", "protocol")
        ):
            raise ValueError(f"Incomplete evidence or protocol: {key}")
        require_sources(entry["sources"])
        score = score_value(entry["score"])
        if baseline["unit"] == "%" and not 0 <= score <= 100:
            raise ValueError(f"Percentage out of range: {key}")
        target = None if baseline["kind"] == "raw_metric" else score_value(baseline["value"])
        ratio = None
        if target is not None and baseline["direction"] == "higher" and score >= 0 and target > 0:
            ratio = f"{100 * score / target:.2f}"
        results.append({
            **entry,
            "status": classify(score, target, baseline["kind"], baseline["direction"]),
            "benchmark": baseline["benchmark"],
            "project": baseline.get("project", baseline["benchmark"]),
            "edition": baseline["edition"],
            "metric": baseline["metric"],
            "unit": baseline["unit"],
            "reference_kind": baseline["kind"],
            "reference": baseline["reference"],
            "reference_value": baseline["value"],
            "reference_sources": baseline["sources"],
            "direction": baseline["direction"],
            "ratio_pct": ratio,
        })
    return sorted(results, key=lambda row: (row["date"], row["id"]), reverse=True)


def download(url):
    request = Request(url, headers={"User-Agent": "AI-Human-Benchmark-Tracker/1.0"})
    with urlopen(request, timeout=25) as response:
        data = response.read(4_000_001)
    if len(data) <= 4_000_000 and data.startswith(bytes((0x1f, 0x8b))):
        with gzip.GzipFile(fileobj=io.BytesIO(data)) as payload:
            data = payload.read(4_000_001)
    if len(data) > 4_000_000:
        raise ValueError(f"Source exceeds expected size: {url}")
    return data.decode("utf-8-sig")


def record(key, baseline, model, score, observed, date_kind, track, protocol, evidence, sources):
    return dict(zip(RECORD_FIELDS, (
        key, baseline, model, score, observed, date_kind, track, protocol, evidence, sources
    )))


def simplebench_rows(text, observed):
    rows = csv.DictReader(io.StringIO(text))
    fields = {"id", "Unique display name", "Model version", "Score (AVG@5)", "Source"}
    if not fields <= set(rows.fieldnames or []):
        raise ValueError("SimpleBench feed columns changed")
    results = []
    for row in rows:
        if row["Source"] not in {"SimpleBench Leaderboard", SIMPLEBENCH_SITE, "https://lmcouncil.ai/benchmarks"}:
            raise ValueError(f"Unrecognized SimpleBench source: {row['Source']}")
        model = row["Unique display name"].strip() or row["Model version"].strip()
        if not model:
            print(f"Skipping SimpleBench row with missing model identity: {row['id']}", file=sys.stderr)
            continue
        # Epoch exports binary floats. Preserve the published precision with decimal rounding.
        score = f"{100 * score_value(row['Score (AVG@5)']):.6f}".rstrip("0").rstrip(".")
        source = row["Source"] if row["Source"].startswith("https://") else SIMPLEBENCH_SITE
        model_date = (row.get("Version release date") or "").strip()
        try:
            dated = bool(model_date) and valid_date(model_date, "model_release") and model_date <= observed
        except ValueError:
            dated = False
        protocol = "模型五次平均。配置随榜单条目而异，unknown 表示存档未说明。"
        if dated:
            protocol += " 日期为 Epoch 记录的模型版本发布日期，评测发生时间未公开。"
        results.append(record(
            f"simplebench:{row['id']}", "simplebench-mcq", model, score,
            model_date if dated else observed, "model_release" if dated else "retrieved",
            "MCQ AVG@5", protocol,
            "archived_leaderboard", [source, SIMPLEBENCH],
        ))
    if not results:
        raise ValueError("Empty SimpleBench feed")
    return results


class SquadTable(HTMLParser):
    """Read only the table that follows the SQuAD 1.1 leaderboard heading."""

    def __init__(self):
        super().__init__()
        self.heading = None
        self.expected_table = False
        self.in_table = False
        self.in_name = False
        self.in_date = False
        self.rows = []
        self.row = None
        self.finished = False

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        classes = attrs.get("class", "").split()
        if tag == "h2" and not self.finished:
            self.heading = ""
        if tag == "table" and self.expected_table and not self.finished:
            self.in_table = True
        if not self.in_table:
            return
        if tag == "tr":
            self.row = {"cells": [], "model": "", "date": "", "link": "", "human": "human-row" in classes}
        if self.row is None:
            return
        if tag in {"th", "td"}:
            self.row["cells"].append("")
        if tag == "span" and "date" in classes:
            self.in_date = True
        if tag == "a" and len(self.row["cells"]) == 2 and not self.row["link"]:
            self.in_name = True
            self.row["link"] = attrs.get("href", "")

    def handle_data(self, data):
        if self.heading is not None:
            self.heading += data
        if self.row is not None and self.row["cells"]:
            self.row["cells"][-1] += data
            if self.in_name:
                self.row["model"] += data
            if self.in_date:
                self.row["date"] += data

    def handle_endtag(self, tag):
        if tag == "h2" and self.heading is not None:
            self.expected_table = self.heading.strip() == "SQuAD1.1 Leaderboard"
            self.heading = None
        if not self.in_table:
            return
        if tag == "a":
            self.in_name = False
        if tag == "span":
            self.in_date = False
        if tag == "tr":
            self.rows.append(self.row)
            self.row = None
        if tag == "table":
            self.in_table = False
            self.finished = True


def squad_rows(text, target):
    parser = SquadTable()
    parser.feed(text)
    rows = parser.rows
    if not parser.finished or not rows or [cell.strip() for cell in rows[0]["cells"]] != ["Rank", "Model", "EM", "F1"]:
        raise ValueError("SQuAD 1.1 leaderboard header changed")
    human = [row for row in rows[1:] if row["human"]]
    if len(human) != 1 or score_value(human[0]["cells"][2].strip()) != score_value(target):
        raise ValueError("SQuAD 1.1 human EM baseline changed; review before updating")
    results = []
    for row in rows[1:]:
        if row["human"]:
            continue
        if len(row["cells"]) != 4:
            raise ValueError("SQuAD 1.1 leaderboard row changed")
        month, day, year = row["date"].replace(",", "").split()
        observed = date(int(year), MONTHS[month], int(day)).isoformat()
        cell = row["cells"][1].strip()
        model = row["model"].strip() or cell
        locator = row["link"].rsplit("/", 1)[-1]
        if not re.fullmatch(r"0x[0-9A-Fa-f]+", locator):
            locator = hashlib.sha256(f"{cell}|{observed}".encode()).hexdigest()[:20]
        results.append(record(
            f"squad11:{locator}", "squad11-em", model, row["cells"][2].strip(),
            observed, "leaderboard", "SQuAD 1.1 test EM", "官方隐藏测试集 EM；单模型和集成配置见榜单。",
            "organizer", [SQUAD, row["link"]] if row["link"].startswith("https://") else [SQUAD],
        ))
    if not results:
        raise ValueError("Empty SQuAD 1.1 leaderboard")
    return results


def check_simplebench_baseline(text, target):
    match = re.search(r"non-specialized human baseline is\s+([0-9]+(?:\.[0-9]+)?)%", text, flags=re.I)
    if not match or score_value(match.group(1)) != score_value(target):
        raise ValueError("SimpleBench human MCQ baseline changed; review before updating")


def frontier_open_snapshot(text, today, previous):
    matches = set(re.findall(r"Solved\s*\(AI\)\s*\((\d+)\)", re.sub(r"<[^>]+>", " ", text)))
    if len(matches) != 1:
        raise ValueError("FrontierMath Open Problems AI-only count is missing or ambiguous")
    score = matches.pop()
    latest = max((row for row in previous if row["baseline"] == FRONTIER_BASELINE and row["date_kind"] == "retrieved"),
                 key=lambda row: row["date"], default=None)
    if latest and latest["score"] == score:
        return None
    return record(
        "frontiermath-open-" + today.replace("-", ""), FRONTIER_BASELINE, "Epoch AI 题库统计", score,
        today, "retrieved", "主页未筛选 · AI 已解", "动态目录当日公开标签的计数，随题库和归类规则更新。",
        "organizer", [FRONTIER_OPEN],
    )


def refresh(baselines, previous, today):
    # Validate sources before writing. A changed or unavailable feed fails the run.
    with ThreadPoolExecutor(max_workers=4) as pool:
        simple = pool.submit(download, SIMPLEBENCH)
        baseline_page = pool.submit(download, SIMPLEBENCH_SITE)
        squad = pool.submit(download, SQUAD)
        frontier = pool.submit(download, FRONTIER_OPEN)
        check_simplebench_baseline(baseline_page.result(), baselines["simplebench-mcq"]["value"])
        incoming = simplebench_rows(simple.result(), today) + squad_rows(squad.result(), baselines["squad11-em"]["value"])
        try:
            snapshot = frontier_open_snapshot(frontier.result(), today, previous)
        except (OSError, ValueError) as exc:
            print(f"FrontierMath Open Problems snapshot unavailable; keeping previous counts: {exc}", file=sys.stderr)
        else:
            if snapshot:
                incoming.append(snapshot)
    incoming_ids = set()
    indexed = {row["id"]: row for row in previous}
    for row in incoming:
        key = row["id"]
        if key in incoming_ids:
            raise ValueError(f"Duplicate observation in feeds: {key}")
        incoming_ids.add(key)
        old = indexed.get(key)
        if old and row["date_kind"] == "retrieved":
            row["date"] = old["date"]
        indexed[key] = row
    return sorted(indexed.values(), key=lambda row: row["id"])


def markdown_cell(text):
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("|", "&#124;").replace("\n", " ")


def markdown(results):
    lines = [
        "# AI 人类水平追踪结果", "",
        "同一模型可在多个版本或条件下出现。跨线按原始分数判定，日期类型见各行。",
        "金牌线表示分数达到该届门槛。评分、参赛身份及评测条件见证据栏。",
        "完整记录及逐条来源见 [CSV](results.csv) 或 [JSON](results.json)。背景观测按参照口径各展示最高分。", "",
    ]
    first = {}
    for row in reversed(results):
        if row["status"] in {"above_human_mean", "gold_standard"}:
            first.setdefault(row["baseline"], row)
    lines += [
        "## 已收录的最早跨线年份", "",
        "同一参照只列最早一条。首次收录日期标出的年份是证据入库时间。",
        "",
        "| 年份 | 测评 | 判定 | 模型 | AI / 参照 |",
        "| --- | --- | --- | --- | --- |",
    ]
    for row in first.values():
        columns = [
            f"{row['date'][:4]} · {DATE_KINDS[row['date_kind']]}",
            f"{row['benchmark']} · {row['edition']}", STATUS[row["status"]], row["model"],
            f"{row['score']} / {row['reference_value']} {row['unit']}",
        ]
        lines.append("| " + " | ".join(map(markdown_cell, columns)) + f" [成绩]({row['sources'][0]}) |")
    lines.append("")
    for group in ("above_human_mean", "gold_standard", "reference_only"):
        records = [row for row in results if row["status"] == group]
        if group == "reference_only":
            best = {}
            for row in records:
                prior = best.get(row["baseline"])
                score = score_value(row["score"])
                strength = score if row["direction"] == "higher" else -score
                if not prior or strength > prior[0]:
                    best[row["baseline"]] = (strength, row)
            records = [row for _, row in best.values()]
            records.sort(key=lambda row: row["date"], reverse=True)
        lines += [
            f"## {STATUS[group]}（{len(records)} 条）", "",
            "| 日期 | 测评与版本 | 模型 | AI / 参照 | 参照对象 | 评测条件与证据 |",
            "| --- | --- | --- | --- | --- | --- |",
        ]
        for row in records:
            urls = list(dict.fromkeys(row["sources"] + row["reference_sources"]))
            links = " ".join(f"[{index}]({url})" for index, url in enumerate(urls, 1))
            columns = [
                f"{row['date']} · {DATE_KINDS[row['date_kind']]}",
                f"{row['benchmark']} · {row['edition']} · {row['metric']}",
                row["model"],
                f"{row['score']} {row['unit']}" if row["reference_value"] is None else f"{row['score']} / {row['reference_value']} {row['unit']}",
                row["reference"],
                f"{EVIDENCE[row['evidence']]}。{row['protocol']}",
            ]
            lines.append("| " + " | ".join(map(markdown_cell, columns)) + " " + links + " |")
        lines.append("")
    return "\n".join(lines)


def output_files(results):
    columns = list(results[0])
    buffer = io.StringIO(newline="")
    writer = csv.DictWriter(buffer, fieldnames=columns, lineterminator="\n")
    writer.writeheader()
    for row in results:
        writer.writerow({
            **row,
            "sources": " ".join(row["sources"]),
            "reference_sources": " ".join(row["reference_sources"]),
        })
    return {
        "results.json": json_text(results),
        "results.csv": buffer.getvalue(),
        "results.md": markdown(results),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["build", "check", "update"])
    args = parser.parse_args()
    baselines = read_json("data/baselines.json")
    catalog = read_json("data/catalog.json")
    projects = {item["id"] for item in catalog}
    if len(projects) != len(catalog) or any(baseline.get("project") not in projects for baseline in baselines.values()):
        raise ValueError("Catalog IDs must be unique and cover every baseline")
    curated = read_json("data/observations.json")
    auto = read_json("data/leaderboards.json")
    results = build_results(baselines, curated + auto)
    if args.command == "update":
        today = datetime.now(timezone(timedelta(hours=8))).date().isoformat()
        auto = refresh(baselines, auto, today)
        results = build_results(baselines, curated + auto)
    files = output_files(results)
    if args.command == "update":
        files["data/leaderboards.json"] = json_text(auto)
    for name, content in files.items():
        path = ROOT / name
        if args.command == "check":
            if not path.exists() or path.read_text(encoding="utf-8") != content:
                raise ValueError(f"{name} is stale. Run python3 tracker.py build")
        else:
            temp = path.with_suffix(path.suffix + ".tmp")
            temp.write_text(content, encoding="utf-8")
            temp.replace(path)
    counts = {status: sum(row["status"] == status for row in results) for status in STATUS}
    print(json.dumps(counts, ensure_ascii=False))


if __name__ == "__main__":
    main()
