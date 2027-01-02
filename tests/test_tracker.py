import gzip
import io
import unittest
from decimal import Decimal
from unittest.mock import patch

import arc_prize

import tracker


SIMPLE = """id,Unique display name,Model version,Score (AVG@5),Source
rec1,Example 1,example-1,0.8370000000000001,SimpleBench Leaderboard
rec2,Example 2,example-2,0.849,https://lmcouncil.ai/benchmarks
"""
SIMPLE_SITE = "SimpleBench, a non-specialized human baseline is 83.7%."
CLOCKS = """
<div>Clocks</div><div>180</div><div>Questions</div><div>720</div>
<table><tr><th>Rank</th><th>Model</th><th>Accuracy</th><th>Lab</th></tr>
<tr><td>1</td><td><a>Model A</a></td><td>96.1%</td><td>Lab A</td></tr>
<tr><td></td><td>Top Human Performance</td><td>95%</td><td></td></tr>
<tr><td></td><td>Average Human Performance</td><td>90.7%</td><td></td></tr>
<tr><td>2</td><td>GTP-4o</td><td>6.7%</td><td>OpenAI</td></tr></table>
"""
SQUAD = """
<h2>Leaderboard</h2><table><tr><td>86.831</td></tr></table>
<h2>SQuAD1.1 Leaderboard</h2><table>
  <tr><th>Rank</th><th>Model</th><th>EM</th><th>F1</th></tr>
  <tr class="human-row"><td></td><td>Human Performance</td><td>82.304</td><td>91.221</td></tr>
  <tr><td>1 <span class="date">Jul 24, 2021</span></td>
    <td><a href="https://example.org/bundles/0xabc">Example 3</a><p>Institution</p></td>
    <td>90.622</td><td>95.719</td></tr>
</table>
"""


class TrackerTests(unittest.TestCase):
    def test_thresholds_and_direction(self):
        target = Decimal("35")
        self.assertEqual(tracker.classify(target, target, "human_mean", "higher"), "threshold_not_met")
        self.assertEqual(tracker.classify(Decimal("35.001"), target, "human_mean", "higher"), "above_human_mean")
        self.assertEqual(tracker.classify(target, target, "gold_cutoff", "higher"), "gold_standard")
        self.assertEqual(tracker.classify(Decimal("34.999"), target, "gold_cutoff", "higher"), "threshold_not_met")
        self.assertEqual(tracker.classify(Decimal("34"), target, "human_mean", "lower"), "above_human_mean")
        for kind in ("human_reference", "task_maximum"):
            self.assertEqual(tracker.classify(Decimal("100"), target, kind, "higher"), "reference_only")

    def test_feed_parsing_and_date_merge(self):
        bases = tracker.read_json("data/baselines.json")
        feeds = {arc_prize.URL: "Unavailable in this fixture", tracker.SIMPLEBENCH: SIMPLE,
                 tracker.SIMPLEBENCH_SITE: SIMPLE_SITE, tracker.SQUAD: SQUAD, tracker.CLOCKBENCH: CLOCKS,
                 tracker.FRONTIER_OPEN: "<span>Solved (AI)<!-- --> (5)</span><span>Solved (human + AI) (3)</span>"}
        with patch("tracker.download", side_effect=feeds.__getitem__):
            data = tracker.refresh(bases, [], "2026-11-28")
            again = tracker.refresh(bases, data, "2026-11-29")
            feeds[tracker.CLOCKBENCH] = CLOCKS.replace("90.7%", "95.5%").replace("96.1%", "99%")
            self.assertEqual(data, tracker.refresh(bases, data, "2026-11-30"))
        self.assertEqual(data, again)
        by_id = {row["id"]: row for row in tracker.build_results(bases, data)}
        self.assertEqual(by_id["simplebench:rec1"]["status"], "threshold_not_met")
        self.assertEqual(by_id["simplebench:rec2"]["status"], "above_human_mean")
        self.assertEqual(by_id["squad11:0xabc"]["status"], "reference_only")
        self.assertEqual(by_id["squad11:0xabc"]["date"], "2021-07-24")
        self.assertEqual(by_id["squad11:0xabc"]["score"], "90.622")
        self.assertEqual(by_id["frontiermath-open-20261128"]["score"], "5")
        clocks = {r["model"]: r["status"] for r in by_id.values() if r["project"] == "clockbench"}
        self.assertEqual(clocks, {"Model A": "above_human_mean", "GPT-4o": "threshold_not_met"})

    def test_clockbench_first_sighting_is_independent_of_table_position_and_precision(self):
        rows = tracker.clockbench_rows(CLOCKS, "90.7", "2027-01-01", [])
        again = tracker.clockbench_rows(CLOCKS.replace("96.1%", "96.10%").replace(">1<", ">3<"),
                                        "90.7", "2027-01-02", rows)
        self.assertEqual(rows, again)
        changed = tracker.clockbench_rows(CLOCKS.replace("96.1%", "96.7%"), "90.7", "2027-01-03", rows)
        self.assertNotEqual(changed[0]["id"], rows[0]["id"])
        self.assertEqual(changed[0]["date"], "2027-01-03")
        self.assertEqual(changed[1], rows[1])
        for a, b in (("180", "190"), ("720", "740"), ("90.7%", "89.1%"), ("96.1%", "101%"),
                     ("Accuracy", "Score"), ("Average Human Performance", "Median Human Performance"),
                     ("GTP-4o", "Model A"), ("</table>", "")):
            with self.subTest(change=a), self.assertRaises(ValueError):
                tracker.clockbench_rows(CLOCKS.replace(a, b), "90.7", "2027-01-02", rows)

    def test_frontiermath_records_changes_without_counting_collaborations(self):
        first = tracker.frontier_open_snapshot("<span>Solved (AI) (5)</span>", "2026-11-28", [])
        changed = tracker.frontier_open_snapshot("<span>Solved (AI) (4)</span><span>Solved (human + AI) (9)</span>",
                                                "2026-11-29", [first])
        self.assertEqual((changed["score"], changed["date"]), ("4", "2026-11-29"))
        with self.assertRaisesRegex(ValueError, "missing or ambiguous"):
            tracker.frontier_open_snapshot("<span>Solved (human + AI) (9)</span>", "2026-11-29", [first])

    def test_changed_schema_or_baseline_rejected(self):
        with self.assertRaisesRegex(ValueError, "columns changed"):
            tracker.simplebench_rows(SIMPLE.replace("AVG@5", "pass@1"), "2026-11-28")
        with self.assertRaisesRegex(ValueError, "baseline changed"):
            tracker.squad_rows(SQUAD, "86.831")
        with self.assertRaisesRegex(ValueError, "baseline changed"):
            tracker.check_simplebench_baseline(SIMPLE_SITE, "83.6")

    def test_simplebench_model_dates_keep_their_provenance(self):
        header, first, second = SIMPLE.splitlines()
        feed = "\n".join([header + ",Version release date", first + ",2024-09-12", second + ",not known"])
        dated, snapshot = tracker.simplebench_rows(feed, "2026-11-28")
        self.assertEqual((dated["date"], dated["date_kind"]), ("2024-09-12", "model_release"))
        self.assertEqual((snapshot["date"], snapshot["date_kind"]), ("2026-11-28", "retrieved"))

    def test_simplebench_differentiates_unspecified_thinking_budget(self):
        feed = """id,Unique display name,Model version,Score (AVG@5),Source,Display name
a,Example (12k thinking),example_12K,0.44,SimpleBench Leaderboard,Example
b,Example (12k thinking),example_unknown,0.44,SimpleBench Leaderboard,Example (unknown thinking)
"""
        first, second = tracker.simplebench_rows(feed, "2026-12-31")
        self.assertEqual(first["model"], "Example (12k thinking)")
        self.assertEqual(second["model"], "Example (unknown thinking)")

    def test_gzipped_feed_decoded(self):
        with patch("tracker.urlopen", return_value=io.BytesIO(gzip.compress(b"<rss/>"))):
            self.assertEqual(tracker.download("https://example.org/feed"), "<rss/>")

    def test_raw_metric_and_month_precision(self):
        baselines = tracker.read_json("data/baselines.json")
        records = tracker.read_json("data/observations.json") + tracker.read_json("data/leaderboards.json")
        selected = [row for row in records if row["id"] in ("frontiermath-open-20261128", "audit-hlce-01")]
        result = {row["id"]: row for row in tracker.build_results(baselines, selected)}
        raw = result["frontiermath-open-20261128"]
        self.assertEqual(raw["status"], "reference_only")
        self.assertIsNone(raw["reference_value"])
        self.assertIsNone(raw["ratio_pct"])
        self.assertEqual(result["audit-hlce-01"]["date_kind"], "month")

    def test_duplicate_id_rejected(self):
        rows = tracker.simplebench_rows(SIMPLE, "2026-11-28")
        with self.assertRaisesRegex(ValueError, "duplicate observation ID"):
            tracker.build_results(tracker.read_json("data/baselines.json"), rows + [rows[0]])


if __name__ == "__main__":
    unittest.main()
