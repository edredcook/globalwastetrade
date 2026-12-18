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

    def test_changing_from_year_keeps_the_to_year(self):
        self.assertIn('if(TAB==="data"){const t=+$("#dlto").value;if(t>+y)u.searchParams.set("to",t)', self.html)

    def test_preview_shows_every_row_up_to_a_cap(self):
        self.assertIn("const PREVMAX=1000;", self.html)
        self.assertIn('<p class="dlshow" id="dlshow" hidden></p>', self.html)

    def test_download_button_names_years_and_rows(self):
        self.assertIn('textContent=`Download ${yl} · `+(rows!=null?`${f(rows)} rows`', self.html)
        self.assertIn('$("#dlall").textContent=all!=null?"All "+f(all):"All";', self.html)

    def test_preview_columns_sort_resize_and_move(self):
        self.assertIn("function dlSort(k)", self.html)
        self.assertIn('<span class="rz" aria-hidden="true"></span></th>', self.html)
        self.assertIn('t.addEventListener("pointerdown"', self.html)
        self.assertIn('sessionStorage.setItem("gwt-dlv"', self.html)
        # the file keeps its own column order and rows: only the preview is sorted
        self.assertIn("cols:DLCOLS(),rows});", self.html)
        self.assertIn("dlSorted(rows).slice(0,PREVMAX)", self.html)


if __name__ == "__main__":
    unittest.main()
