"""A small synthetic version of the verified leaderboard, with no live calls."""
import json
import unittest
from unittest.mock import patch

import arc_prize
import tracker


def fixture():
    stamp = "2026-12-01T00:00:00.000Z"
    group = {"name": "Example", "key": "example", "releaseDate": stamp, "rows": []}
    summaries = []
    for effort in ("High", "Low"):
        ident = "example-" + effort.lower()
        notes = f"Evaluation conducted with '{effort.lower()}' reasoning effort using the standard harness."
        if effort == "High":
            notes += " Partial dataset coverage: scores use full catalog denominators."
            notes += " Some v3 scores were recorded without verified action-budget completion evidence."
        row = {"modelId": ident, "name": "Example", "effort": effort, "evaluations": {},
               "model": {"id": ident, "providerId": "Example", "modelReleaseDate": stamp, "notes": notes}}
        for i, track in enumerate(arc_prize.TRACKS):
            adapter = track == "adapter"
            key = ident + ("-provider-adapter" if adapter else "")
            result = {"datasetId": "v3_Semi_Private" if adapter else track,
                      "modelId": key, "score": [0.98, 0.925, 0.6125, 1][i] if effort == "High" else 0.5,
                      "display": True, "resultsUrl": "/results/example"}
            if adapter:
                row["providerAdapterEvaluation"] = result
            else:
                row["evaluations"][track] = result
            if (effort == "Low") == (i == 0):
                summaries.append({"name": "Example", "groupKey": group["key"], "benchmark": track,
                                  "effort": effort, "modelId": key, "rankingEligible": True})
        group["rows"].append(row)
    return summaries, [group]


def page(summaries, groups):
    chart = json.dumps({"summaries": summaries})
    # The real stream may split the groups array between chunks.
    encoded = json.dumps({"groups": groups}, separators=(",", ":"))
    chunks = [json.dumps([1, s]) for s in (encoded[:37], encoded[37:])]
    return (f'<script id="leaderboard-chart-data" type="application/json">{chart}</script>' +
            ''.join(f'<script>self.__next_f.push({chunk})</script>' for chunk in chunks))


class ArcTests(unittest.TestCase):
    def test_selected_effort_and_column_identity(self):
        rows = arc_prize.rows(page(*fixture()), "2026-12-03")
        self.assertEqual(len(rows), 4)
        built = tracker.build_results(tracker.read_json("data/baselines.json"), rows)
        by_id = {r["baseline"]: r for r in built}
        v1 = by_id["arc1-semi-private"]
        self.assertEqual((v1["model"], v1["score"], v1["status"]), ("Example (Low)", "50.0", "reference_only"))
        v2 = by_id["arc2-semi-private-human"]
        self.assertEqual((v2["model"], v2["score"], v2["status"]), ("Example (High)", "92.5", "above_human_mean"))
        self.assertEqual(v2["date_kind"], "model_release")
        self.assertIn(arc_prize.PARTIAL, v2["protocol"])
        self.assertNotIn(arc_prize.BUDGET, v2["protocol"])
        self.assertEqual(by_id["arc3-rhae-standard"]["score"], "61.3")
        self.assertIn(arc_prize.BUDGET, by_id["arc3-rhae-standard"]["protocol"])
        self.assertEqual(by_id["arc3-rhae-adapter"]["score"], "100.0")
        self.assertEqual(by_id["arc3-rhae-adapter"]["status"], "reference_only")
        self.assertTrue(all(row["sources"][0] == "https://arcprize.org/results/example" for row in rows))

    def test_rejects_unverified_scores_and_wrong_sources(self):
        for field, value in (("display", False), ("score", True), ("score", 1.001),
                             ("resultsUrl", "//example.org/x"), ("datasetId", "v2_Private_Eval")):
            summaries, groups = fixture()
            groups[0]["rows"][0]["evaluations"]["v2_Semi_Private"][field] = value
            with self.subTest(field=field), self.assertRaises(ValueError):
                arc_prize.rows(page(summaries, groups), "2026-12-03")
        for change in ({"rankingEligible": False}, {"effort": "Other"}, {"groupKey": "wrong"}):
            summaries, groups = fixture()
            summaries[0].update(change)
            with self.subTest(change=change), self.assertRaises(ValueError):
                arc_prize.rows(page(summaries, groups), "2026-12-03")

    def test_source_layout_and_release_date_guard(self):
        for bad in ("<html/>", page([], []), page(*fixture()).replace('"groups', '"unexpected')):
            with self.assertRaises(ValueError):
                arc_prize.rows(bad, "2026-12-03")
        with self.assertRaises(ValueError):
            arc_prize.rows(page(*fixture()), "2026-11-30")

    def test_feed_is_idempotent_and_falls_back_to_last_snapshot(self):
        bases = tracker.read_json("data/baselines.json")
        with patch("tracker.download", return_value=page(*fixture())), \
             patch("tracker.simplebench_rows", return_value=[]), patch("tracker.squad_rows", return_value=[]), \
             patch("tracker.check_simplebench_baseline"), patch("tracker.frontier_open_snapshot", return_value=None):
            stored = tracker.refresh(bases, [], "2026-12-03")
            self.assertEqual(len(stored), 4)
            self.assertEqual(tracker.refresh(bases, stored, "2026-12-04"), stored)
            with patch("tracker.download", return_value="unavailable"):
                self.assertEqual(tracker.refresh(bases, stored, "2026-12-05"), stored)
