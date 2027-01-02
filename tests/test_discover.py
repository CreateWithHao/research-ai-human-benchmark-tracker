import json
import unittest
from datetime import date
from unittest.mock import patch
from urllib.error import HTTPError

import discover


class DiscoveryTests(unittest.TestCase):
    def test_crossref_respects_retry_after(self):
        limited = HTTPError(discover.CROSSREF, 429, "Too Many Requests", {"Retry-After": "3"}, None)
        with patch("discover.download", side_effect=[limited, "{}"]), patch("discover.sleep") as sleep:
            self.assertEqual(discover.crossref_download(discover.CROSSREF), "{}")
        sleep.assert_called_once_with(3)

    def test_international_titles_and_false_positives(self):
        for title in ("大模型跨文化评测", "人工智能与人类对照研究",
                      "Évaluation des modèles de langage et performance humaine",
                      "Evaluación comparativa de inteligencia artificial y profesionales",
                      "Avaliação de modelos de linguagem e desempenho humano",
                      "Sprachmodelle im Vergleich mit menschlicher Leistung",
                      "大規模言語モデルと人間の比較評価",
                      "대규모 언어 모델과 인간의 비교 평가",
                      "تقييم نماذج اللغة مقارنة أداء البشر",
                      "Low-resource speech benchmark for multilingual language models"):
            self.assertTrue(discover.relevant(title), title)
        self.assertFalse(discover.relevant("A compartmental model of AI-induced anxiety among students"))
        self.assertFalse(discover.relevant("Letter to the Editor: AI versus human experts"))

    def test_open_journal_candidates_match_period_and_article_identifier(self):
        item = {"title": "Evaluating language models versus clinicians",
                "pmcid": "PMC421234", "firstPublicationDate": "2026-11-19"}
        payload = {"resultList": {"result": [item, dict(item, pmcid="other"),
                                               dict(item, firstPublicationDate="2025-01-01")]}}
        with patch("discover.download", return_value=json.dumps(payload)) as fetch:
            rows = list(discover.europe_pmc_candidates(date(2026, 11, 1), date(2026, 11, 30)))
        self.assertIn("OPEN_ACCESS", fetch.call_args[0][0])
        self.assertEqual(rows, [("2026-11-19", "Europe PMC", item["title"],
                                 "https://pmc.ncbi.nlm.nih.gov/articles/PMC421234/")])

    def test_identity_across_indexes_and_versions(self):
        first = ("2026-01-02", "Crossref", "A study of AI versus human experts.", "https://doi.org/10.100/A")
        second = ("2026-01-01", "Europe PMC", "A study of AI versus HUMAN EXPERTS",
                  "https://pmc.ncbi.nlm.nih.gov/articles/PMC42/")
        self.assertEqual(discover.deduplicate([first, second]), [second])
        self.assertEqual(discover.source_key(first[-1]), discover.source_key("https://doi.org/10.100/a#p1"))
        self.assertNotEqual(discover.source_key("https://example.org/?id=1"), discover.source_key("https://example.org/?id=2"))
        observations = [{"sources": [second[-1] + "#T1", "https://arxiv.org/pdf/2610.01234v2#page=9"]}]
        old, current, new = [("2026-10-10", "arXiv", "Study", f"https://arxiv.org/abs/2610.01234v{v}")
                             for v in (1, 2, 3)]
        self.assertEqual(discover.unpublished([old, current, new, second], observations), [new])

    def test_latest_arxiv_revision_survives_title_deduplication(self):
        first = ("2026-01-01", "arXiv", "Comparing benchmarks for rare languages", "https://arxiv.org/abs/2601.12345v1")
        ninth = ("2026-01-01", "arXiv", "New title", "https://arxiv.org/abs/2601.12345v9")
        newest = (*first[:3], "https://arxiv.org/abs/2601.12345v10")
        doi = ("2026-01-01", "Crossref", "Another title", "https://doi.org/10.48550/arXiv.2601.12345")
        rows = discover.deduplicate([first, ninth, doi, newest])
        self.assertEqual(rows, [newest])
        self.assertEqual(discover.unpublished(rows, [{"sources": [ninth[-1]]}]), [newest])

    def test_all_sources_unavailable_leave_snapshot_untouched(self):
        with patch("discover.download", side_effect=OSError("offline")), self.assertRaises(RuntimeError):
            discover.discover(date(2026, 11, 1), date(2026, 11, 28), [])

    def test_unavailable_source_retains_its_latest_snapshot(self):
        start, today = date(2026, 11, 1), date(2026, 11, 28)
        retained = ["2026-11-03", "Crossref", "Earlier paper", "https://doi.org/10.1234/retained"]
        stale_arxiv = ["2026-11-03", "arXiv", "Earlier preprint", "https://arxiv.org/abs/2611.00001"]
        new_arxiv = ("2026-11-27", "arXiv", "New preprint", "https://arxiv.org/abs/2611.00002")
        with patch("discover.crossref_candidates", side_effect=OSError("limited")), \
             patch("discover.arxiv_candidates", return_value=[new_arxiv]), \
             patch("discover.deepmind_candidates", return_value=[]), \
             patch("discover.europe_pmc_candidates", return_value=[]):
            rows, unavailable = discover.discover(start, today, [retained, stale_arxiv])
        self.assertEqual(rows, [new_arxiv, tuple(retained)])
        self.assertEqual(unavailable, ["Crossref"])


if __name__ == "__main__":
    unittest.main()
