import gzip
import io
import unittest
from decimal import Decimal
from unittest.mock import patch

import tracker


SIMPLE = """id,Unique display name,Model version,Score (AVG@5),Source
rec1,Example 1,example-1,0.8370000000000001,SimpleBench Leaderboard
rec2,Example 2,example-2,0.849,https://lmcouncil.ai/benchmarks
"""
SIMPLE_SITE = "SimpleBench, a non-specialized human baseline is 83.7%."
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
        feeds = {tracker.SIMPLEBENCH: SIMPLE, tracker.SIMPLEBENCH_SITE: SIMPLE_SITE, tracker.SQUAD: SQUAD,
                 tracker.FRONTIER_OPEN: "<span>Solved (AI)<!-- --> (5)</span><span>Solved (human + AI) (3)</span>"}
        with patch("tracker.download", side_effect=feeds.__getitem__):
            data = tracker.refresh(bases, [], "2026-11-28")
            again = tracker.refresh(bases, data, "2026-11-29")
        self.assertEqual(data, again)
        by_id = {row["id"]: row for row in tracker.build_results(bases, data)}
        self.assertEqual(by_id["simplebench:rec1"]["status"], "threshold_not_met")
        self.assertEqual(by_id["simplebench:rec2"]["status"], "above_human_mean")
        self.assertEqual(by_id["squad11:0xabc"]["status"], "reference_only")
        self.assertEqual(by_id["squad11:0xabc"]["date"], "2021-07-24")
        self.assertEqual(by_id["squad11:0xabc"]["score"], "90.622")
        self.assertEqual(by_id["frontiermath-open-20261128"]["score"], "5")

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
