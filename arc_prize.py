"""Read explicitly configured results from ARC Prize's verified leaderboard."""
import json
import re
from datetime import date
from decimal import Decimal, ROUND_HALF_UP

URL = "https://arcprize.org/leaderboard"
TRACKS = {
    "v1_Semi_Private": ("arc1-semi-private", "ARC-AGI-1 · pass@2"),
    "v2_Semi_Private": ("arc2-semi-private-human", "ARC-AGI-2 · pass@2"),
    "v3_Semi_Private": ("arc3-rhae-standard", "ARC-AGI-3 · Standard"),
    "adapter": ("arc3-rhae-adapter", "ARC-AGI-3 · Provider Adapter"),
}
STANDARD = "ARC Prize 半私有榜单所选配置，推理强度见模型名。日期为模型发布日期，各配置的预算不同。"
PARTIAL = " 官方标注该配置覆盖不全，计分分母仍为完整题集。"
BUDGET = " 部分第三代成绩缺少动作预算执行完毕的验证。"
# The notes belong to a model configuration, not to each dataset individually.
EFFORT = re.compile(r"Evaluation conducted with '([a-z0-9-]+)' reasoning effort using the standard harness\.")


def leaderboard_data(page):
    """Read the selected configurations and their scores. Never execute site code."""
    chart = re.search(r'<script id="leaderboard-chart-data" type="application/json">(.*?)</script>', page, re.S)
    if not chart:
        raise ValueError("ARC Prize chart missing")
    summaries = json.loads(chart[1])["summaries"]
    chunks = re.findall(r'self\.__next_f\.push\((\[1,\s*"(?:[^"\\]|\\.)*"\])\)', page)
    stream = "".join(json.loads(chunk)[1] for chunk in chunks)
    marker = '"groups":['
    if stream.count(marker) != 1:
        raise ValueError("ARC Prize result groups missing or ambiguous")
    groups, _ = json.JSONDecoder(parse_float=Decimal).raw_decode(stream, stream.index(marker) + len(marker) - 1)
    if not isinstance(groups, list) or not isinstance(summaries, list):
        raise ValueError("Unexpected ARC Prize data structure")
    return summaries, groups


def rows(page, today):
    """Join by model ID *and* edition, since each column may select a different effort."""
    summaries, groups = leaderboard_data(page)
    configs = {}
    for group in groups:
        for row in group["rows"]:
            model = row["model"]
            notes = model.get("notes") or ""
            match = EFFORT.match(notes)
            if not match or model["providerId"] == "Human":
                continue
            if (row["modelId"] != model["id"] or row["name"] != group["name"]
                    or row["effort"].lower() != match[1] or model["modelReleaseDate"] != group["releaseDate"]):
                raise ValueError("ARC Prize configuration identifiers disagree")
            for track in TRACKS:
                evaluation = (row.get("providerAdapterEvaluation") if track == "adapter"
                              else row["evaluations"].get(track))
                if not evaluation or not evaluation.get("resultsUrl") or evaluation["display"] is not True:
                    continue
                key = (track, evaluation["modelId"])
                expected_id = model["id"] + ("-provider-adapter" if track == "adapter" else "")
                dataset = "v3_Semi_Private" if track == "adapter" else track
                if key in configs or key[1] != expected_id or evaluation["datasetId"] != dataset:
                    raise ValueError(f"Ambiguous ARC Prize result: {key}")
                configs[key] = (group["key"], row, evaluation)
    results = []
    selected = set()
    for summary in summaries:
        track, key = summary["benchmark"], summary["modelId"]
        if summary["rankingEligible"] is not True or (track, key) not in configs:
            continue
        group, row, evaluation = configs[track, key]
        if ((track, group) in selected or summary["groupKey"] != group or summary["name"] != row["name"]
                or summary["effort"] != row["effort"] or not re.fullmatch(r"[a-zA-Z0-9_.-]+", key)):
            raise ValueError("Ambiguous ARC Prize chart selection")
        selected.add((track, group))
        released = date.fromisoformat(row["model"]["modelReleaseDate"][:10]).isoformat()
        path = evaluation["resultsUrl"]
        score = evaluation["score"]
        if (not re.fullmatch(r"/results/[a-zA-Z0-9_-]+", path) or released > today
                or type(score) not in (Decimal, int) or not 0 <= score <= 1):
            raise ValueError(f"Invalid ARC Prize source, date or score: {key}")
        # Match the precision published in the official results table.
        percent = (Decimal(score) * 100).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)
        notes = row["model"]["notes"]
        protocol = STANDARD
        if "Partial dataset coverage" in notes:
            protocol += PARTIAL
        if track in ("v3_Semi_Private", "adapter") and "without verified action-budget" in notes:
            protocol += BUDGET
        baseline, label = TRACKS[track]
        results.append({
            "id": f"arc:{baseline}:{key}", "baseline": baseline,
            "model": f"{row['name']} ({row['effort']})", "score": str(percent),
            "date": released, "date_kind": "model_release", "track": label, "protocol": protocol,
            "evidence": "organizer", "sources": ["https://arcprize.org" + path, URL],
        })
    if {r["baseline"] for r in results} != {b for b, _ in TRACKS.values()}:
        raise ValueError("Incomplete ARC Prize leaderboard")
    return results
