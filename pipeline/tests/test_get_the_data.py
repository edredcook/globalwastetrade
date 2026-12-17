"""Get the data tab (Ed, 17 Dec 2026): every column, only row choices, nothing repeated from the top bar."""
import re
import unittest
from pathlib import Path

SITE = Path(__file__).resolve().parents[2] / "site"


class GetTheDataTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html = (SITE / "explorer.html").read_text(encoding="utf-8")
        i = cls.html.index('<section class="block" id="getdata"')
        cls.tab = cls.html[i:cls.html.index("</section>", i)]

    def test_tab_has_only_row_choices_format_and_download(self):
        self.assertEqual(re.findall(r'class="seg" id="(\w+)"', self.tab), ["dlrows", "dldet", "dlfmt"])
        self.assertIn('id="dlgo"', self.tab)
        for gone in ("checkbox", "radio", "<select", "dlcols", "dlsum", "dlcopy", "dlwho", "dlimp", "dlmat"):
            self.assertNotIn(gone, self.tab)

    def test_reporter_types_are_columns_never_rows(self):
        for code in ("resolved_t", "exporter_report_t", "importer_report_t", "resolved_usd", "exporter_report_usd", "importer_report_usd"):
            self.assertIn('"%s"]' % code, self.html)
        self.assertNotIn('["view","Reporter type"', self.html)

    def test_years_range_sits_in_the_top_bar(self):
        self.assertIn('<span class="yrsel" id="dltobox" hidden>to<select id="dlto"', self.html)
        self.assertIn('$("#dltobox").hidden=t!=="data";', self.html)

    def test_hidden_year_copies_are_not_visits_or_remembered_views(self):
        self.assertIn('if(/[?&]dlw=1/.test(L.search))return;', self.html)
        self.assertIn("/[?&]dlw=1/.test(location.search))return;", (SITE / "usage.js").read_text(encoding="utf-8"))

    def test_short_file_name_for_many_materials(self):
        self.assertIn('GROUPS.length===GORD.length?"all materials"', self.html)


if __name__ == "__main__":
    unittest.main()
