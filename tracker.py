"""Build a source-linked timeline of AI benchmark results."""
import argparse
import csv
import gzip
import hashlib
import io
import json
import re
import sys
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timezone, timedelta
from decimal import Decimal
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

import arc_prize

ROOT = Path(__file__).resolve().parent
SIMPLEBENCH_SITE = "https://simple-bench.com/"
SIMPLEBENCH = "https://epoch.ai/data/external_benchmarks/simplebench.csv"
SQUAD = "https://rajpurkar.github.io/SQuAD-explorer/"
CLOCKBENCH = "https://clockbench.ai/"
FRONTIER_OPEN = "https://epoch.ai/frontiermath/open-problems"
FRONTIER_BASELINE = "frontiermath-open-ai-solved"
BASELINE_KINDS = {"human_mean", "gold_cutoff", "human_reference", "task_maximum", "raw_metric"}
THRESHOLDS = {"human_mean", "gold_cutoff"}
CONTEXTS = {
    "cross": "跨地区与多语言", "international": "国际竞赛",
    "east-asia": "东亚", "southeast-asia": "东南亚", "south-asia": "南亚",
    "central-asia": "中亚", "mena": "西亚与北非", "africa": "非洲",
    "europe": "欧洲", "latin-america": "拉丁美洲", "north-america": "北美",
    "oceania": "大洋洲",
}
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
DATE_KINDS = {"year": "年份", "month": "月份", "published": "发布", "leaderboard": "榜单", "retrieved": "检索", "available": "公开可查", "model_release": "模型日期", "solution_date": "档案解题日期", "evaluated": "评测运行日期", "paper_version": "论文版本"}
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
    if kind not in THRESHOLDS:
        return "reference_only"
    better = score > target if direction == "higher" else score < target
    if kind == "human_mean" and better:
        return "above_human_mean"
    if kind == "gold_cutoff" and (better or score == target):
        return "gold_standard"
    return "threshold_not_met"


def build_results(baselines, observations, contexts=None):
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
        if baseline["kind"] == "task_maximum" and (target <= 0 or baseline["direction"] != "higher"):
            raise ValueError(f"Expected a positive, higher-is-better maximum: {key}")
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
        if entry["baseline"] not in baselines:
            raise ValueError(f"Unknown baseline for {key}: {entry['baseline']}")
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
        if baseline["kind"] == "task_maximum" and not 0 <= score <= target:
            raise ValueError(f"Score outside task range: {key}")
        margin = None
        if baseline["kind"] in THRESHOLDS:
            delta = score - target if baseline["direction"] == "higher" else target - score
            margin = format(delta, "f")
        ratio = None
        if target is not None and baseline["direction"] == "higher" and score >= 0 and target > 0:
            ratio = f"{100 * score / target:.2f}"
        results.append({
            # Every filtered browser export takes its headers from its first row.
            **{field: entry[field] for field in RECORD_FIELDS},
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
            "margin": margin,
            "context": (contexts or {}).get(baseline.get("project")),
        })
    return sorted(results, key=lambda row: (row["date"], row["id"]), reverse=True)


def project_groups(results):
    """Partition projects by evidence. Multiple submissions cannot inflate counts."""
    groups = defaultdict(set)
    for row in results:
        groups[row["project"]].add(row["status"])
    return {
        key: ("passed" if statuses & {"above_human_mean", "gold_standard"}
              else "pending" if "threshold_not_met" in statuses else "context")
        for key, statuses in groups.items()
    }


def check_catalog(catalog, catalog_en, baselines, evidence_en, results):
    ids = {item["id"] for item in catalog}
    if len(ids) != len(catalog) or not ids or set(catalog_en) != ids:
        raise ValueError("Expected unique catalog IDs and matching English translations")
    if any(b.get("project") not in ids for b in baselines.values()):
        raise ValueError("Catalog IDs must cover every baseline")
    if {row["project"] for row in results} != ids:
        raise ValueError("Every counted project must have a score")
    if set(evidence_en["baselines"]) != set(baselines):
        raise ValueError("Baseline translations do not match the baseline list")
    if set(evidence_en["observations"]) - {row["id"] for row in results}:
        raise ValueError("Observation translations contain unknown IDs")
    for group, allowed in (("baselines", {"benchmark", "edition", "metric", "reference", "unit"}),
                           ("observations", {"model", "track", "protocol"})):
        if any(set(values) - allowed for values in evidence_en[group].values()):
            raise ValueError(f"Translations cannot override data in {group}")
    if {row["baseline"] for row in results} != set(baselines):
        raise ValueError("A baseline is missing observations")
    for item in catalog:
        key = item["id"]
        if not re.fullmatch(r"[a-z0-9-]+", key) or not item["label"].strip():
            raise ValueError(f"Invalid project ID or label: {key}")
        if "context" in item and item["context"] not in CONTEXTS:
            raise ValueError(f"Unknown regional context: {key}")
        if set(catalog_en[key]) - {"name", "label", "category", "note"}:
            raise ValueError(f"Unexpected catalog translation field: {key}")
        if (bool(item.get("note")) != bool(catalog_en[key].get("note"))
                or any(re.search(r"[\u3400-\u9fff]", value) for value in catalog_en[key].values())):
            raise ValueError(f"Incomplete catalog translation: {key}")
        if item["sources"]:
            require_sources(item["sources"])
        for language in (item, catalog_en[key]):
            if not all(language.get(field, "").strip() for field in ("name", "category")):
                raise ValueError(f"Incomplete project: {key}")
    for row in results:
        if row["date_kind"] == "paper_version":
            if not re.fullmatch(r"https://arxiv\.org/pdf/\d{4}\.\d{4,5}v[1-9]\d*#page=[1-9]\d*", row["sources"][0]):
                raise ValueError(f"Expected version and page in the primary arXiv link: {row['id']}")
        translation = evidence_en["observations"].get(row["id"], {})
        english = {**row, **evidence_en["baselines"][row["baseline"]], **translation}
        if "protocol" not in translation:
            english["protocol"] = evidence_en["protocols"].get(row["protocol"], row["protocol"])
        if "track" not in translation:
            english["track"] = evidence_en["tracks"].get(row["track"], row["track"])
        if row["baseline"] == FRONTIER_BASELINE and row["date_kind"] == "retrieved":
            english["model"] = "Epoch AI"
        for field in ("benchmark", "edition", "metric", "unit", "reference", "protocol", "model", "track"):
            if not english[field].strip() or re.search(r"[\u3400-\u9fff]", english[field]):
                raise ValueError(f"Missing English {field} for {row['id']}")


def check_views(comparisons, methods, results):
    """Validate the sources and both languages before publishing any paired chart."""
    by_baseline = defaultdict(list)
    for row in results:
        by_baseline[row["baseline"]].append(row)

    def string_pair(pair):
        return (isinstance(pair, list) and len(pair) == 2
                and all(isinstance(s, str) and s.strip() for s in pair))

    for items in (comparisons, methods):
        if not items or len({item["id"] for item in items}) != len(items):
            raise ValueError("Expected nonempty views with unique IDs")
        for item in items:
            if (not re.fullmatch(r"[a-z0-9-]+", item["id"])
                    or not all(string_pair(item[k]) for k in ("title", "note"))):
                raise ValueError(f"Invalid bilingual view: {item['id']}")
    for item in methods:
        if not all(string_pair(source) for source in item["sources"]):
            raise ValueError(f"Invalid source label or link: {item['id']}")
        require_sources([url for _, url in item["sources"]])
    for item in comparisons:
        key = item["id"]
        columns = item["baselines"]
        if (len(columns) < 2 or len(set(columns)) != len(columns) or len(item["labels"]) != len(columns)
                or not all(string_pair(label) for label in item["labels"])):
            raise ValueError(f"Invalid comparison columns: {key}")
        if "defaultRight" in item and item["defaultRight"] not in columns[1:]:
            raise ValueError(f"Invalid default comparison column: {key}")
        evidence = item.get("evidence", "study")
        if evidence not in {"study", "organizer", "provider"}:
            raise ValueError(f"Invalid comparison evidence: {key}")
        source = item.get("source")
        if "source" in item:
            if not isinstance(source, str) or "#" in source:
                raise ValueError(f"Expected comparison source without a page anchor: {key}")
            require_sources([source])
        # A historical series can include the same model in several releases.
        # Select a whole report, then require complete, unambiguous columns.
        groups = [[row for row in by_baseline[col] if not source or row["sources"][0].split("#")[0] == source]
                  for col in columns]
        models = {row["model"] for row in groups[0]}
        for rows in groups:
            if not models or len(models) != len(rows) or models != {row["model"] for row in rows}:
                raise ValueError(f"Expected one matched pair per model: {key}")
        grouped = [row for rows in groups for row in rows]
        settings = {(row["project"], row["sources"][0].split("#")[0], row["date"], row["date_kind"],
                     row["unit"], row["direction"]) for row in grouped}
        if len(settings) != 1 or any(row["evidence"] != evidence or score_value(row["score"]) < 0
                                    for row in grouped):
            raise ValueError(f"Comparison mixes sources, dates or scales: {key}")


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
        # Some archival aliases collapse unspecified and explicitly budgeted runs.
        alias = (row.get("Display name") or "").strip()
        if (row["Model version"].strip().endswith("_unknown")
                and "unknown" in alias.lower() and "unknown" not in model.lower()):
            model = alias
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


class ClockTable(HTMLParser):
    """Read the visible leaderboard, excluding the duplicated chart and embedded JS."""
    def __init__(self):
        super().__init__()
        self.labels = []
        self.tables = []
        self.in_table = False
        self.row = None
        self.cell = None

    def handle_starttag(self, tag, attrs):
        if tag == "table":
            self.in_table = True
            self.tables.append([])
        if not self.in_table:
            return
        if tag == "tr":
            self.row = []
        elif tag in {"td", "th"} and self.row is not None:
            self.cell = ""

    def handle_data(self, text):
        if self.cell is not None:
            self.cell += text
        elif not self.in_table and 0 < len(text.strip()) < 32:
            self.labels.append(text.strip())

    def handle_endtag(self, tag):
        if tag in {"td", "th"} and self.cell is not None:
            self.row.append(" ".join(self.cell.split()))
            self.cell = None
        elif tag == "tr" and self.row is not None:
            self.tables[-1].append(self.row)
            self.row = None
        elif tag == "table":
            self.in_table = False


def clockbench_rows(text, target, today, previous):
    table = ClockTable()
    table.feed(text)
    labels = list(zip(table.labels, table.labels[1:]))
    if ("Clocks", "180") not in labels or ("Questions", "720") not in labels:
        raise ValueError("ClockBench dataset changed")
    tables = [rows for rows in table.tables if rows and rows[0] == ["Rank", "Model", "Accuracy", "Lab"]]
    if len(tables) != 1 or table.in_table:
        raise ValueError("ClockBench leaderboard missing or ambiguous")
    history = {(r["model"], score_value(r["score"])): r for r in previous
               if r["baseline"] == "clockbench-human" and r["date_kind"] == "retrieved"}
    results, means, seen = [], [], set()
    for row in tables[0][1:]:
        if len(row) != 4 or not row[2].endswith("%"):
            raise ValueError("ClockBench leaderboard row changed")
        rank, name, raw, lab = row
        value = score_value(raw[:-1])
        if not 0 <= value <= 100:
            raise ValueError("ClockBench percentage out of range")
        if not rank and name in {"Average Human Performance", "Top Human Performance"}:
            if name == "Average Human Performance":
                means.append(value)
            continue
        if lab == "OpenAI" and name in {"GTP-4o", "GTP-5 Nano"}:
            name = name.replace("GTP-", "GPT-")
        if not name or not lab or not rank.isdigit() or name in seen:
            raise ValueError("Unknown or duplicate ClockBench model")
        seen.add(name)
        prior = history.get((name, value))
        if prior:
            results.append(prior)
            continue
        # No evaluation dates are published. Keep the first sighting of each distinct score.
        identity = f"{name}|{value.normalize()}"
        key = hashlib.sha256(identity.encode()).hexdigest()[:20]
        results.append(record(
            f"clockbench:{key}", "clockbench-human", name, raw[:-1], today, "retrieved",
            "官方总体榜", "官网总体榜的 180 面钟读时准确率。日期为首次检索到该分数的日期，未公布评测日。",
            "organizer", [CLOCKBENCH],
        ))
    if means != [score_value(target)] or not results:
        raise ValueError("ClockBench human baseline changed or leaderboard empty")
    return results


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
    # SimpleBench and SQuAD are required. Optional feeds keep their last valid data.
    with ThreadPoolExecutor(max_workers=6) as pool:
        simple = pool.submit(download, SIMPLEBENCH)
        baseline_page = pool.submit(download, SIMPLEBENCH_SITE)
        squad = pool.submit(download, SQUAD)
        frontier = pool.submit(download, FRONTIER_OPEN)
        arc = pool.submit(download, arc_prize.URL)
        clocks = pool.submit(download, CLOCKBENCH)
        check_simplebench_baseline(baseline_page.result(), baselines["simplebench-mcq"]["value"])
        incoming = simplebench_rows(simple.result(), today) + squad_rows(squad.result(), baselines["squad11-em"]["value"])
        try:
            snapshot = frontier_open_snapshot(frontier.result(), today, previous)
        except (OSError, ValueError) as exc:
            print(f"FrontierMath Open Problems snapshot unavailable; keeping previous counts: {exc}", file=sys.stderr)
        else:
            if snapshot:
                incoming.append(snapshot)
        try:
            verified = arc_prize.rows(arc.result(), today)
            build_results(baselines, verified)
        except (OSError, ValueError, TypeError, KeyError, IndexError, AttributeError) as exc:
            print(f"ARC Prize unavailable; keeping previous results: {exc}", file=sys.stderr)
        else:
            incoming.extend(verified)
        try:
            scores = clockbench_rows(clocks.result(), baselines["clockbench-human"]["value"], today, previous)
            build_results(baselines, scores)
        except (OSError, ValueError) as exc:
            print(f"ClockBench unavailable; keeping previous results: {exc}", file=sys.stderr)
        else:
            incoming.extend(scores)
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
    groups = project_groups(results)
    passed = sum(group == "passed" for group in groups.values())
    pending = sum(group == "pending" for group in groups.values())
    lines = [
        "# AI 与人类能力边界 · 追踪结果", "",
        f"共 {len(groups)} 个有成绩的项目、{len(results)} 条观测。按项目去重，"
        f"{passed} 项曾超过样本均值或达到金牌线，{pending} 项有门槛但暂无跨线记录，"
        f"{len(groups) - passed - pending} 项仅有背景参照、任务分或原始指标。", "",
        "同一模型可在多个版本或条件下出现。跨线按原始分数判定，日期类型见各行。",
        "金牌线表示分数达到该届门槛。评分、参赛身份及评测条件见证据栏。",
        "完整记录及逐条来源见 [CSV](results.csv) 或 [JSON](results.json)。背景观测与未过线观测按参照口径各取最优一条。", "",
    ]
    first = {}
    for row in reversed(results):
        if row["status"] in {"above_human_mean", "gold_standard"}:
            first.setdefault(row["baseline"], row)
    lines += [
        "## 跨线记录中标注日期最早的一条", "",
        "每个参照单列。模型发布日期、论文版本日和检索日均不能确定实际首次跨线时间。",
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
    for group in ("above_human_mean", "gold_standard", "threshold_not_met", "reference_only"):
        records = [row for row in results if row["status"] == group]
        if group == "threshold_not_met":
            records = [row for row in records if row["baseline"] not in first]
        if group in {"threshold_not_met", "reference_only"}:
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


def csv_cell(value):
    if isinstance(value, list):
        value = " ".join(value)
    if (isinstance(value, str) and re.match(r"\s*[=+@-]", value)
            and not re.fullmatch(r"-?\d+(?:\.\d+)?", value)):
        return "'" + value
    return value


def output_files(results):
    columns = list(results[0])
    buffer = io.StringIO(newline="")
    writer = csv.DictWriter(buffer, fieldnames=columns, lineterminator="\n")
    writer.writeheader()
    for row in results:
        writer.writerow({key: csv_cell(value) for key, value in row.items()})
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
    contexts = {item["id"]: item.get("context") for item in catalog}
    catalog_en = read_json("data/catalog-en.json")
    evidence_en = read_json("data/evidence-en.json")
    curated = read_json("data/observations.json")
    auto = read_json("data/leaderboards.json")
    results = build_results(baselines, curated + auto, contexts)
    check_catalog(catalog, catalog_en, baselines, evidence_en, results)
    if args.command == "update":
        today = datetime.now(timezone(timedelta(hours=8))).date().isoformat()
        auto = refresh(baselines, auto, today)
        results = build_results(baselines, curated + auto, contexts)
        check_catalog(catalog, catalog_en, baselines, evidence_en, results)
    check_views(read_json("data/comparisons.json"), read_json("data/methods.json"), results)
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
    groups = project_groups(results)
    print(json.dumps({"projects": len(groups), "baselines": len(baselines), "observations": len(results),
                      "project_groups": {g: list(groups.values()).count(g) for g in ("passed", "pending", "context")},
                      "observation_status": counts}, ensure_ascii=False))


if __name__ == "__main__":
    main()
