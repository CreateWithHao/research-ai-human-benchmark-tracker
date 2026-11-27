"""Search public research indexes for human-versus-AI comparison candidates."""
import argparse
import json
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from time import sleep
from urllib.error import HTTPError
from urllib.parse import quote, urlencode
from xml.etree import ElementTree

from tracker import ROOT, download, json_text, markdown_cell, require_sources

CROSSREF = "https://api.crossref.org/works"
ARXIV = "https://export.arxiv.org/api/query"
DEEPMIND = "https://deepmind.google/blog/rss.xml"
ATOM = "{http://www.w3.org/2005/Atom}"
SNAPSHOT = ROOT / "data" / "candidates.json"
QUERIES = (
    "benchmark artificial intelligence human performance comparison",
    "large language model human expert benchmark accuracy",
    "Olympiad gold medal large language model competition",
    "artificial intelligence human creativity divergent thinking comparison",
    "autonomous robot human performance comparison benchmark",
    "大模型 人类平均 对照 测评 基准",
)
AI_WORDS = re.compile(r"artificial intelligence|\bAI\b|large language model|\bLLM|GPT|robot|大模型|人工智能|机器人", re.I)
HUMAN_WORDS = re.compile(r"human|physician|clinician|expert|olympiad|medal|competition|人类|专家|金牌|竞赛", re.I)
COMPARE_WORDS = re.compile(r"benchmark|compar|evaluat|accuracy|versus|outperform|surpass|olympiad|gold medal|对照|测评|超越|基准|金牌", re.I)


def crossref_download(url):
    for attempt, delay in enumerate((2, 4, 8, None), 1):
        try:
            return download(url)
        except HTTPError as error:
            if error.code not in {429, 503} or delay is None:
                raise
            advisory = error.headers.get("Retry-After", "") if error.headers else ""
            if advisory.isdigit():
                delay = max(delay, int(advisory))
            elif advisory:
                try:
                    deadline = parsedate_to_datetime(advisory)
                    delay = max(delay, (deadline - datetime.now(timezone.utc)).total_seconds())
                except (TypeError, ValueError):
                    pass
            if delay > 30:
                raise
            print(f"Crossref HTTP {error.code}, retry {attempt} in {delay:g}s.", file=sys.stderr)
            sleep(delay)


def crossref_candidates(start, today):
    for index, query in enumerate(QUERIES):
        if index:
            sleep(1.1)
        params = {
            "query.bibliographic": query,
            "filter": f"from-pub-date:{start},until-pub-date:{today}",
            "select": "DOI,title,published",
            "rows": 8,
        }
        payload = json.loads(crossref_download(f"{CROSSREF}?{urlencode(params)}"))
        for item in payload["message"]["items"]:
            title = next(iter(item.get("title", [])), "")
            if not all(pattern.search(title) for pattern in (AI_WORDS, HUMAN_WORDS, COMPARE_WORDS)):
                continue
            parts = item["published"]["date-parts"][0]
            published = "-".join(f"{part:02}" for part in parts)
            url = "https://doi.org/" + quote(item["DOI"], safe="/")
            yield published, "Crossref", title, url


def arxiv_candidates(start, today):
    query = (
        '(all:"human baseline" OR all:"human performance" OR all:"gold medal" OR all:olympiad)'
        f" AND submittedDate:[{start:%Y%m%d}0000 TO {today:%Y%m%d}2359]"
    )
    params = {"search_query": query, "sortBy": "relevance", "max_results": 30}
    feed = ElementTree.fromstring(download(f"{ARXIV}?{urlencode(params)}"))
    if feed.tag != ATOM + "feed":
        raise ValueError("arXiv returned an unexpected feed")
    for entry in feed.findall(ATOM + "entry"):
        title = " ".join(entry.findtext(ATOM + "title", "").split())
        url = entry.findtext(ATOM + "id", "").replace("http://", "https://", 1)
        published = entry.findtext(ATOM + "published", "")[:10]
        abstract = entry.findtext(ATOM + "summary", "")
        if (url.startswith("https://arxiv.org/abs/") and AI_WORDS.search(title)
                and HUMAN_WORDS.search(abstract) and COMPARE_WORDS.search(title + " " + abstract)):
            yield published, "arXiv", title, url


def deepmind_candidates(start, today):
    rss = ElementTree.fromstring(download(DEEPMIND))
    if rss.find("channel") is None:
        raise ValueError("Unexpected Google DeepMind RSS")
    for item in rss.findall("channel/item"):
        title = item.findtext("title", "")
        if not HUMAN_WORDS.search(title) or not COMPARE_WORDS.search(title):
            continue
        published = parsedate_to_datetime(item.findtext("pubDate", "")).date()
        url = item.findtext("link", "")
        if start <= published <= today and url.startswith("https://deepmind.google/"):
            yield published.isoformat(), "Google DeepMind", title, url


def discover(start, today, previous):
    sources = {
        "Crossref": crossref_candidates,
        "arXiv": arxiv_candidates,
        "Google DeepMind": deepmind_candidates,
    }
    found = []
    unavailable = []
    with ThreadPoolExecutor(max_workers=len(sources)) as pool:
        jobs = {
            name: pool.submit(lambda fetch=fetch: list(fetch(start, today)))
            for name, fetch in sources.items()
        }
        for name, job in jobs.items():
            try:
                rows = job.result()
            except (OSError, ValueError, KeyError, ElementTree.ParseError) as error:
                unavailable.append(name)
                print(f"{name} search unavailable: {error}", file=sys.stderr)
                found.extend(tuple(row) for row in previous if row[1] == name)
            else:
                print(f"{name}: {len(rows)} candidates")
                found.extend(rows)
    if len(unavailable) == len(sources):
        raise RuntimeError("All candidate sources failed; existing snapshots were retained")
    unique = {row[3]: row for row in found}
    return sorted(unique.values(), reverse=True), unavailable


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--days", default=45, type=int, choices=range(1, 366), metavar="1–365")
    args = parser.parse_args()
    today = datetime.now(timezone(timedelta(hours=8))).date()
    previous = json.loads(SNAPSHOT.read_text(encoding="utf-8"))
    candidates, unavailable = discover(today - timedelta(days=args.days), today, previous)
    lines = [
        "# 新测评候选", "",
        "从近期论文索引和实验室公告检索。核对原文中的模型分数、人类样本定义或赛事门槛后，再加入结果。",
        "",
    ]
    if unavailable:
        lines.extend(["本轮暂不可访问，沿用上次成功数据：" + "、".join(unavailable) + "。", ""])
    lines += [
        "| 发布日期 | 索引 | 候选来源 |",
        "| --- | --- | --- |",
    ]
    for published, index, title, url in candidates:
        require_sources([url])
        safe_title = markdown_cell(title).replace("[", "&#91;").replace("]", "&#93;")
        lines.append(f"| {published} | {index} | [{safe_title}]({url}) |")
    for path, content in ((SNAPSHOT, json_text(candidates)), (ROOT / "candidates.md", "\n".join(lines) + "\n")):
        temp = path.with_suffix(path.suffix + ".tmp")
        temp.write_text(content, encoding="utf-8")
        temp.replace(path)
    print(f"{len(candidates)} candidates")


if __name__ == "__main__":
    main()
