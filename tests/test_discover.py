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

    def test_unavailable_source_retains_its_latest_snapshot(self):
        start, today = date(2026, 11, 1), date(2026, 11, 28)
        retained = ["2026-11-03", "Crossref", "Earlier paper", "https://doi.org/10.1234/retained"]
        stale_arxiv = ["2026-11-03", "arXiv", "Earlier preprint", "https://arxiv.org/abs/2611.00001"]
        new_arxiv = ("2026-11-27", "arXiv", "New preprint", "https://arxiv.org/abs/2611.00002")
        with patch("discover.crossref_candidates", side_effect=OSError("limited")), \
             patch("discover.arxiv_candidates", return_value=[new_arxiv]), \
             patch("discover.deepmind_candidates", return_value=[]):
            rows, unavailable = discover.discover(start, today, [retained, stale_arxiv])
        self.assertEqual(rows, [new_arxiv, tuple(retained)])
        self.assertEqual(unavailable, ["Crossref"])


if __name__ == "__main__":
    unittest.main()
