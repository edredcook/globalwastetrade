"""Flows (Sankey): the reader's group as a level and a filter, and polymers as one stream (Ed, 12 Dec 2026)."""
import pathlib
import unittest

PAGE = pathlib.Path(__file__).resolve().parents[2] / "site" / "explorer.html"


class SankeyGroupsTest(unittest.TestCase):
    def setUp(self):
        self.html = PAGE.read_text(encoding="utf-8")

    def test_levels_offer_group_material_groups_and_joined_polymers(self):
        lv = self.html[self.html.index("const LVOPT="):][:700]
        for k in ('"ex:k"', '"rc:k"', '"mg"', '"sp"', '"s"'):
            self.assertIn(k, lv)
        self.assertIn('"s:"+(POLY[r.s]?"scrap":r.s)', self.html)
        self.assertIn('"m:"+streamGroup(r.s)', self.html)

    def test_group_levels_say_why_they_wait(self):
        self.assertIn("(make a group first)", self.html)

    def test_filter_works_for_a_group_or_region(self):
        self.assertIn("const FOC=()=>S.sel?", self.html)
        self.assertIn("if(S.sel)rs=rs.filter(r=>r.ex===S.sel||r.rc===S.sel)", self.html)

    def test_group_lives_in_the_address(self):
        self.assertIn('p.set("grp",GRP.name+"~"', self.html)
        self.assertIn('.get("grp")', self.html)
        self.assertIn('p.delete("bf")', self.html)

    def test_add_country_is_a_drop_down_list(self):
        self.assertIn('id="grpsug" role="listbox"', self.html)
        self.assertIn('role="combobox"', self.html)
        self.assertNotIn('id="grpadd" list="clist"', self.html)
        self.assertIn("grpPending();", self.html)


if __name__ == "__main__":
    unittest.main()
