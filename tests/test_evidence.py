"""Validation of the published data and intentionally adversarial fixtures."""
import base64
import csv
import io
import json
import unittest
from copy import deepcopy
from decimal import Decimal

import package_dashboard
import tracker


class EvidenceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.catalog = tracker.read_json("data/catalog.json")
        cls.english = tracker.read_json("data/catalog-en.json")
        cls.evidence = tracker.read_json("data/evidence-en.json")
        cls.bases = tracker.read_json("data/baselines.json")
        cls.comparisons = tracker.read_json("data/comparisons.json")
        cls.methods = tracker.read_json("data/methods.json")
        cls.raw = tracker.read_json("data/observations.json") + tracker.read_json("data/leaderboards.json")
        cls.contexts = {p["id"]: p.get("context") for p in cls.catalog}
        cls.results = tracker.build_results(cls.bases, cls.raw, cls.contexts)

    def scored(self, score, **updates):
        base = dict(self.bases["simplebench-mcq"], **updates)
        row = dict(self.raw[0], baseline="test", score=score)
        return tracker.build_results({"test": base}, [row])[0]

    def test_margin_is_decimal_and_respects_score_direction(self):
        mean = self.scored("83.7")
        self.assertEqual((mean["status"], mean["margin"]), ("threshold_not_met", "0.0"))
        gold = self.scored("83.70", kind="gold_cutoff")
        self.assertEqual((gold["status"], gold["margin"]), ("gold_standard", "0.00"))
        lower = self.scored("0.092", value="0.100", unit="error", direction="lower")
        self.assertEqual((lower["status"], lower["margin"]), ("above_human_mean", "0.008"))
        self.assertIsNone(lower["ratio_pct"])
        reference = self.scored("85", kind="human_reference")
        self.assertEqual(reference["status"], "reference_only")
        self.assertIsNone(reference["margin"])
        raw = self.scored("-1.5", kind="raw_metric", value=None, unit="points")
        self.assertIsNone(raw["ratio_pct"])
        self.assertIsNone(raw["margin"])

    def test_invalid_scores_and_ranges(self):
        for score in ("-0.001", "100.0001", "Inf", "", "NaN", "1e2", 90.7):
            with self.subTest(score=score), self.assertRaises(ValueError):
                self.scored(score)
        for value in ("-1", "100.01"):
            with self.assertRaisesRegex(ValueError, "Percentage"):
                self.scored("42", value=value)
        for score in ("-1", "11"):
            with self.assertRaisesRegex(ValueError, "task range"):
                self.scored(score, unit="points", kind="task_maximum", value="10")
        with self.assertRaisesRegex(ValueError, "positive"):
            self.scored("1", kind="task_maximum", value="0")
        with self.assertRaisesRegex(ValueError, "omit"):
            self.scored("0", kind="raw_metric")

    def test_dates_and_source_syntax(self):
        self.assertTrue(tracker.valid_date("2024-02-29", "paper_version"))
        for kind, date in (("year", "0000"), ("month", "2025-13"), ("published", "2025-02-29"),
                           ("paper_version", "2026-2-01"), ("unclear", "2026-02-01")):
            with self.subTest(date=date), self.assertRaises(ValueError):
                tracker.build_results(self.bases, [dict(self.raw[0], date_kind=kind, date=date)])
        for urls in ([], "https://example.org/", ["http://test.org"], ["https:///missing"],
                     ["https://example.org/a b"], ["https://test.org/](x)"]):
            with self.subTest(urls=urls), self.assertRaises(ValueError):
                tracker.require_sources(urls)

    def test_project_denominators_and_status_precedence(self):
        rows = [{"project": key, "status": status} for key, status in (
            ("A", "threshold_not_met"), ("A", "reference_only"), ("A", "gold_standard"),
            ("B", "threshold_not_met"), ("B", "reference_only"), ("C", "reference_only"))]
        expected = {"A": "passed", "B": "pending", "C": "context"}
        self.assertEqual(tracker.project_groups(rows * 7), expected)
        self.assertEqual(tracker.project_groups(rows[::-1]), expected)
        self.assertEqual(set(tracker.project_groups(self.results)), set(self.contexts))
        self.assertTrue(all(row["context"] == self.contexts[row["project"]] for row in self.results))

    def test_putnam_means_include_ties_and_zero_scores(self):
        with (tracker.ROOT / "data/putnam-ranks.csv").open(encoding="utf-8", newline="") as source:
            table = list(csv.DictReader(source))
        for year, size, total in (("2024", 3988, 32964), ("2025", 4329, 42959)):
            rows = [r for r in table if r["year"] == year]
            scores = [int(row["score"]) for row in rows]
            self.assertEqual(scores, sorted(set(scores), reverse=True))
            self.assertEqual(scores[-1], 0)
            ranks = [int(row["rank"]) for row in rows] + [size + 1]
            self.assertEqual(ranks[0], 1)
            frequencies = [end - start for start, end in zip(ranks, ranks[1:])]
            self.assertTrue(all(n > 0 for n in frequencies))
            self.assertEqual(frequencies, [int(r["participants_at_score"]) for r in rows])
            self.assertEqual(sum(n * s for n, s in zip(frequencies, scores)), total)
            baseline = self.bases[f"putnam-{year}-mean"]
            self.assertEqual(baseline["value"], f"{Decimal(total) / size:.3f}")
            self.assertIn(f"AnnouncementOfWinners{year}.pdf#page=6", baseline["sources"][0])

    def test_alternate_uses_pool_uses_original_condition_and_four_objects(self):
        row = next(r for r in self.results if r["id"] == "aut-four-items-2025")
        # Table 5, original approach, mean subjective rating, AI total and human.
        for field, items in [("score", ["2.09", "2.63", "3.14", "2.11"]),
                             ("reference_value", ["1.70", "2.16", "2.33", "1.59"])]:
            self.assertEqual(Decimal(row[field]), sum(map(Decimal, items)) / 4)
        self.assertEqual(row["sources"][0], row["reference_sources"][0])

    def test_only_contest_scoring_counts_toward_gold(self):
        by_id = {row["id"]: row for row in self.results}
        self.assertEqual(by_id["ioi-2024-o1-relaxed"]["status"], "reference_only")
        self.assertEqual(by_id["ioi-2024-o1-live"]["status"], "threshold_not_met")
        self.assertEqual(by_id["iol-2026-opus"]["status"], "gold_standard")
        self.assertEqual(by_id["iol-2026-auto-opus"]["status"], "reference_only")
        self.assertEqual(by_id["ioi-2025-nvidia"]["status"], "gold_standard")
        self.assertEqual(by_id["ioi-2025-nvidia-submitted-1000"]["status"], "threshold_not_met")
        oracle = by_id["ioi-2025-nvidia-oracle-1000"]
        self.assertEqual(oracle["score"], "442.21")
        self.assertEqual(oracle["status"], "reference_only")
        self.assertIsNone(oracle["margin"])

    def test_full_data_and_translation_integrity(self):
        tracker.check_catalog(self.catalog, self.english, self.bases, self.evidence, self.results)
        other = deepcopy(self.evidence)
        other["observations"][self.raw[0]["id"]] = {"score": "99"}
        with self.assertRaisesRegex(ValueError, "override"):
            tracker.check_catalog(self.catalog, self.english, self.bases, other, self.results)
        missing = deepcopy(self.english)
        del missing[self.catalog[0]["id"]]
        with self.assertRaisesRegex(ValueError, "translations"):
            tracker.check_catalog(self.catalog, missing, self.bases, self.evidence, self.results)
        broken = deepcopy(self.catalog)
        broken[0]["context"] = "not-a-context"
        with self.assertRaisesRegex(ValueError, "context"):
            tracker.check_catalog(broken, self.english, self.bases, self.evidence, self.results)
        bad = list(self.results)
        i = next(i for i, r in enumerate(bad) if r["date_kind"] == "paper_version")
        bad[i] = dict(bad[i], sources=["https://arxiv.org/abs/2301.12345"] + bad[i]["sources"])
        with self.assertRaisesRegex(ValueError, "version and page"):
            tracker.check_catalog(self.catalog, self.english, self.bases, self.evidence, bad)

    def test_no_cross_study_or_unmatched_pairs(self):
        tracker.check_views(self.comparisons, self.methods, self.results)
        example = self.comparisons[0]
        data = [r for r in self.results if r["baseline"] in example["baselines"]]
        for changes in ({"model": "Unmatched model"}, {"sources": ["https://example.org/other"]},
                        {"date": "2000-01-01"}, {"unit": "other"}, {"evidence": "provider"},
                        {"evidence": "organizer"}):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                tracker.check_views([example], self.methods, [dict(data[0], **changes)] + data[1:])
        with self.assertRaisesRegex(ValueError, "matched pair"):
            tracker.check_views([example], self.methods, data + data[:1])
        with self.assertRaises(ValueError):
            tracker.check_views([example], [dict(self.methods[0], sources=[["Bad", "javascript:x"]])], data)

    def test_comparison_source_limits_and_evidence_type(self):
        case = next(c for c in self.comparisons if c["id"] == "charxiv-tools")
        rows = [r for r in self.results if r["baseline"] in case["baselines"]]
        self.assertIn("68.5", [r["score"] for r in rows])
        tracker.check_views([case], self.methods, rows)
        for source in (None, "http://example.org/", "https://example.org/missing",
                       case["source"] + "#page=204"):
            with self.subTest(source=source), self.assertRaises(ValueError):
                tracker.check_views([dict(case, source=source)], self.methods, rows)
        for evidence in ("study", "organizer", "external_grading", "archived_leaderboard", "unknown"):
            with self.subTest(evidence=evidence), self.assertRaises(ValueError):
                tracker.check_views([dict(case, evidence=evidence)], self.methods, rows)
        with self.assertRaisesRegex(ValueError, "matched pair"):
            tracker.check_views([case], self.methods, [r for r in rows if r["id"] != "charxiv-opus46-updated-apr"])
        with self.assertRaisesRegex(ValueError, "default comparison column"):
            tracker.check_views([dict(case, defaultRight=case["baselines"][0])], self.methods, rows)

    def test_reports_and_csv_keep_scores_and_neutralize_formulas(self):
        self.assertTrue(all(list(row) == list(self.results[0]) for row in self.results))
        unordered = dict(reversed(list(self.raw[0].items())))
        built = tracker.build_results(self.bases, [unordered])[0]
        self.assertEqual(list(built)[:len(tracker.RECORD_FIELDS)], tracker.RECORD_FIELDS)
        items = [dict(self.results[0], model='  =SUM(1,2) "x"', margin="-1.23")]
        outputs = tracker.output_files(items)
        parsed = list(csv.DictReader(io.StringIO(outputs["results.csv"])))
        self.assertEqual(parsed[0]["model"], "'" + items[0]["model"])
        self.assertEqual(parsed[0]["margin"], "-1.23")
        self.assertEqual(json.loads(outputs["results.json"]), items)
        self.assertEqual(parsed[0]["sources"], " ".join(items[0]["sources"]))
        self.assertIn("未跨越门槛", outputs["results.md"])
        self.assertEqual(tracker.markdown_cell("<a>|b"), "&lt;a&gt;&#124;b")

    def test_offline_artifact_uses_the_same_data_and_escapes_html(self):
        obj = {"model": "</script><script>alert(1)</script> & 时钟"}
        encoded = package_dashboard.embedded_data(obj)
        self.assertNotIn("<", encoded)
        self.assertEqual(json.loads(encoded), obj)
        page = package_dashboard.standalone()
        self.assertNotIn('<script src=', page)
        self.assertNotIn('rel="stylesheet"', page)
        raw = page.split("window.benchmarkData=", 1)[1].split("</script>", 1)[0]
        data = json.loads(raw)
        self.assertEqual(data["./results.json"], self.results)
        for path in package_dashboard.DATA_FILES:
            self.assertEqual(data["./" + path], tracker.read_json(path))
        for name in package_dashboard.DOCUMENTS:
            prefix = f'download="{name}" href="data:text/markdown;charset=utf-8;base64,'
            self.assertEqual(page.count(prefix), 1)
            body = page.split(prefix, 1)[1].split('"', 1)[0]
            self.assertEqual(base64.b64decode(body, validate=True), (tracker.ROOT / name).read_bytes())
        self.assertEqual(page, package_dashboard.standalone())
