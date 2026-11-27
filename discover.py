"""Search public research indexes for human-versus-AI comparison candidates."""
import argparse
import json
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from urllib.parse import quote, urlencode
from xml.etree import ElementTree

from tracker import ROOT, download, markdown_cell, require_sources

CROSSREF = "https://api.crossref.org/works"
ARXIV = "https://export.arxiv.org/api/query"
DEEPMIND = "https://deepmind.google/blog/rss.xml"
ATOM = "{http://www.w3.org/2005/Atom}"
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


def crossref_candidates(start, today):
    for query in QUERIES:
        params = {
            "query.bibliographic": query,
            "filter": f"from-pub-date:{start},until-pub-date:{today}",
            "select": "DOI,title,published",
            "rows": 8,
        }
        payload = json.loads(download(f"{CROSSREF}?{urlencode(params)}"))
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


def discover(start, today):
    sources = (crossref_candidates, arxiv_candidates, deepmind_candidates)
    with ThreadPoolExecutor(max_workers=len(sources)) as pool:
        jobs = []
        for fetch in sources:
            jobs.append(pool.submit(lambda source=fetch: list(source(start, today))))
        found = [row for job in jobs for row in job.result()]
    unique = {row[3]: row for row in found}
    return sorted(unique.values(), reverse=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--days", default=45, type=int, choices=range(1, 366), metavar="1–365")
    args = parser.parse_args()
    today = datetime.now(timezone(timedelta(hours=8))).date()
    candidates = discover(today - timedelta(days=args.days), today)
    lines = [
        "# 新测评候选", "",
        "从近期论文索引和实验室公告检索。核对原文中的模型分数、人类样本定义或赛事门槛后，再加入结果。",
        "",
        "| 发布日期 | 索引 | 候选来源 |",
        "| --- | --- | --- |",
    ]
    for published, index, title, url in candidates:
        require_sources([url])
        safe_title = markdown_cell(title).replace("[", "&#91;").replace("]", "&#93;")
        lines.append(f"| {published} | {index} | [{safe_title}]({url}) |")
    path = ROOT / "candidates.md"
    temp = path.with_suffix(".md.tmp")
    temp.write_text("\n".join(lines) + "\n", encoding="utf-8")
    temp.replace(path)
    print(f"{len(candidates)} candidates")


if __name__ == "__main__":
    main()
