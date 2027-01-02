"""Search public research indexes for human-versus-AI comparison candidates."""
import argparse
import json
import re
import sys
import unicodedata
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from time import sleep
from urllib.error import HTTPError
from urllib.parse import quote, unquote, urlencode, urlsplit
from xml.etree import ElementTree

from tracker import ROOT, download, json_text, markdown_cell, read_json, require_sources

CROSSREF = "https://api.crossref.org/works"
ARXIV = "https://export.arxiv.org/api/query"
DEEPMIND = "https://deepmind.google/blog/rss.xml"
EUROPE_PMC = "https://www.ebi.ac.uk/europepmc/webservices/rest/search"
ATOM = "{http://www.w3.org/2005/Atom}"
SNAPSHOT = ROOT / "data" / "candidates.json"
QUERIES = (
    "benchmark artificial intelligence human performance comparison",
    "large language model human expert benchmark accuracy",
    "Olympiad gold medal large language model competition",
    "artificial intelligence human creativity divergent thinking comparison",
    "autonomous robot human performance comparison benchmark",
    "multilingual low-resource language benchmark speech evaluation large language models",
    "evaluación comparativa inteligencia artificial rendimiento humano profesionales",
    "évaluation modèles de langage performance humaine experts",
    "avaliação modelos de linguagem desempenho humano comparação",
    "Sprachmodelle Vergleich menschliche Leistung Prüfung",
    "大規模言語モデル 人間 比較 評価",
    "대규모 언어 모델 인간 비교 평가",
    "تقييم نماذج اللغة مقارنة أداء البشر",
    "大模型 人类平均 对照 测评 基准",
)
AI_WORDS = re.compile(
    r"artificial intelligence|\bAI\b|language models?|\b[MV]?LLMs?\b|\bVLMs?\b|GPT|robot|"
    r"inteligencia artificial|intelligence artificielle|modèles? de langage|modelos? de lenguaje|"
    r"inteligência artificial|modelos? de linguagem|Sprachmodelle?|künstliche Intelligenz|"
    r"言語モデル|人工知能|언어\s*모델|인공지능|نماذج اللغة|الذكاء الاصطناعي|大模型|人工智能|机器人", re.I)
HUMAN_WORDS = re.compile(
    r"human|physician|clinician|student|participant|expert|olympiad|medal|competition|humain|"
    r"profesional|profissiona[li]|mensch|experten|人間|受験者|인간|전문가|"
    r"البشر|الخبراء|人类|专家|考生|金牌|竞赛", re.I)
COMPARE_WORDS = re.compile(
    r"benchmark|\bcompar(?!t)|evalu|évalu|accuracy|versus|outperform|surpass|olympiad|gold medal|"
    r"avalia|vergleich|prüfung|bewertung|評価|比較|평가|비교|تقييم|مقارنة|对照|测评|超越|基准|金牌|评测", re.I)
REGIONAL_WORDS = re.compile(
    r"multilingual|low.resource|under.resourced|cross.cultural|indigenous|sign language|"
    r"multiling[uü]|多语言|跨文化|方言|手语", re.I)


def relevant(title, abstract=""):
    text = title + " " + abstract
    return bool(not re.match(r"^(?:letter to the editor|protocol for |correction:|retraction:)", title, re.I)
                and AI_WORDS.search(text) and COMPARE_WORDS.search(title)
                and (HUMAN_WORDS.search(text) or REGIONAL_WORDS.search(text)))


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
            if not relevant(title):
                continue
            parts = item["published"]["date-parts"][0]
            published = "-".join(f"{part:02}" for part in parts)
            url = "https://doi.org/" + quote(item["DOI"], safe="/")
            yield published, "Crossref", title, url


def arxiv_candidates(start, today):
    query = (
        '(abs:"human baseline" OR abs:"human average" OR abs:"human participants" OR abs:"gold medal"'
        ' OR ti:olympiad OR (ti:benchmark AND (abs:multilingual OR abs:"low-resource"'
        ' OR abs:"cross-cultural" OR abs:"sign language")))'
        f" AND submittedDate:[{start:%Y%m%d}0000 TO {today:%Y%m%d}2359]"
    )
    params = {"search_query": query, "sortBy": "submittedDate", "sortOrder": "descending", "max_results": 80}
    feed = ElementTree.fromstring(download(f"{ARXIV}?{urlencode(params)}"))
    if feed.tag != ATOM + "feed":
        raise ValueError("arXiv returned an unexpected feed")
    for entry in feed.findall(ATOM + "entry"):
        title = " ".join(entry.findtext(ATOM + "title", "").split())
        url = entry.findtext(ATOM + "id", "").replace("http://", "https://", 1)
        published = entry.findtext(ATOM + "published", "")[:10]
        abstract = entry.findtext(ATOM + "summary", "")
        if (re.fullmatch(r"https://arxiv\.org/abs/\d{4}\.\d{4,5}v\d+", url)
                and str(start) <= published <= str(today) and relevant(title, abstract)):
            yield published, "arXiv", title, url


def europe_pmc_candidates(start, today):
    query = (
        '(TITLE:"large language model" OR TITLE:"large language models" OR TITLE:ChatGPT OR TITLE:"artificial intelligence")'
        ' AND (TITLE:human OR TITLE:experts OR TITLE:physicians OR TITLE:students OR TITLE:clinicians)'
        f' AND OPEN_ACCESS:Y AND FIRST_PDATE:[{start} TO {today}]'
    )
    params = {"query": query, "format": "json", "pageSize": 40, "resultType": "lite"}
    payload = json.loads(download(f"{EUROPE_PMC}?{urlencode(params)}"))
    for item in payload["resultList"]["result"]:
        title = " ".join(item.get("title", "").split())
        pmcid = item.get("pmcid", "")
        published = item.get("firstPublicationDate", "")
        if (re.fullmatch(r"PMC\d+", pmcid) and str(start) <= published <= str(today)
                and relevant(title)):
            yield published, "Europe PMC", title, f"https://pmc.ncbi.nlm.nih.gov/articles/{pmcid}/"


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
        "Europe PMC": europe_pmc_candidates,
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
                for published, source, title, url in rows:
                    if not title.strip() or not published or source != name:
                        raise ValueError("Incomplete candidate metadata")
                    require_sources([url])
            except (OSError, ValueError, TypeError, KeyError, IndexError, ElementTree.ParseError) as error:
                unavailable.append(name)
                print(f"{name} search unavailable: {error}", file=sys.stderr)
                found.extend(tuple(row) for row in previous if row[1] == name)
            else:
                print(f"{name}: {len(rows)} candidates")
                found.extend(rows)
    if len(unavailable) == len(sources):
        raise RuntimeError("All candidate sources failed; existing snapshots were retained")
    return deduplicate(found), unavailable


def source_key(url):
    address = urlsplit(url)
    host, path = address.hostname, address.path.rstrip("/")
    if host in {"doi.org", "dx.doi.org"}:
        path = unquote(path).casefold()
        if path.startswith("/10.48550/arxiv."):
            return "arxiv.org", "/" + path.split("arxiv.", 1)[1]
        return "doi.org", path
    if host in {"arxiv.org", "export.arxiv.org"}:
        return "arxiv.org", re.sub(r"^/(?:abs|pdf|html)/", "/", path).removesuffix(".pdf")
    if host == "pmc.ncbi.nlm.nih.gov":
        return host, path
    return host, path + ("?" + address.query if address.query else "")


def deduplicate(rows):
    """Keep the latest arXiv version even for short or changed titles, then prefer full text."""
    priorities = {"Europe PMC": 0, "arXiv": 1, "Crossref": 2}
    def priority(row):
        host, path = source_key(row[3])
        version = path.partition("v")[2] if host == "arxiv.org" else ""
        return priorities.get(row[1], 3), -int(version) if version.isdigit() else 0

    links, titles, kept = set(), set(), []
    for row in sorted(rows, key=priority):
        key = source_key(row[3])
        if key[0] == "arxiv.org":
            key = key[0], key[1].partition("v")[0]
        title = "".join(c for c in unicodedata.normalize("NFKC", row[2]).casefold() if c.isalnum())
        if key in links or (len(title) >= 20 and title in titles):
            continue
        links.add(key)
        titles.add(title)
        kept.append(row)
    return sorted(kept, reverse=True)


def unpublished(candidates, observations):
    covered = {source_key(url) for row in observations for url in row["sources"]}
    versions = {}
    for host, path in covered:
        if host == "arxiv.org":
            paper, _, version = path.partition("v")
            versions[paper] = max(versions.get(paper, 0), int(version) if version.isdigit() else 0)

    def new_source(url):
        host, path = source_key(url)
        if host != "arxiv.org":
            return (host, path) not in covered
        paper, _, version = path.partition("v")
        return paper not in versions or (version.isdigit() and int(version) > versions[paper])

    return [row for row in candidates if new_source(row[3])]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--days", default=45, type=int, choices=range(1, 366), metavar="1–365")
    args = parser.parse_args()
    today = datetime.now(timezone(timedelta(hours=8))).date()
    previous = json.loads(SNAPSHOT.read_text(encoding="utf-8"))
    candidates, unavailable = discover(today - timedelta(days=args.days), today, previous)
    sources = read_json("data/observations.json") + read_json("data/leaderboards.json")
    sources.extend(read_json("data/baselines.json").values())
    candidates = unpublished(candidates, sources)
    lines = [
        "# 新测评候选", "",
        "这些条目由索引检索产生，尚未核验，不计入测评或成绩。核对题集、原始分数、参照样本和评分条件后才能纳入。",
        "",
    ]
    if unavailable:
        lines.extend(["本轮无法访问" + "、".join(unavailable) + "，沿用其上次成功数据。", ""])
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
