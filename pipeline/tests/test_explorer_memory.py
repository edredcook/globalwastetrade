"""The Explorer keeps the reader's last view for 24 hours (Ed, 12 Dec 2026)."""
import pathlib
import re
import unittest

PAGE = pathlib.Path(__file__).resolve().parents[2] / "site" / "explorer.html"


class ExplorerMemoryTest(unittest.TestCase):
    def setUp(self):
        self.html = PAGE.read_text(encoding="utf-8")

    def test_restore_runs_before_every_other_script(self):
        scripts = [m for m in re.finditer(r"<script(?![^>]*application/ld\+json)[^>]*>", self.html)]
        self.assertIn('"gwt-xview"', self.html[scripts[0].end():scripts[0].end() + 2000])

    def test_kept_for_a_day_and_only_for_a_bare_address(self):
        self.assertIn("DAY=864e5", self.html)
        self.assertIn("!L.search&&!L.hash", self.html)

    def test_every_click_in_the_page_updates_the_address(self):
        self.assertIn('e.target.closest("main,', self.html)

    def test_reset_all_forgets_the_view(self):
        self.assertIn('id="resetall"', self.html)
        handler = self.html[self.html.index('$("#resetall").onclick'):][:400]
        self.assertIn("xview", handler)
        self.assertIn('?mat=all', handler)


if __name__ == "__main__":
    unittest.main()
