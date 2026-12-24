"""Explorer: Select a country is a drop-down list, and a picked country's notes name only the codes it traded (Ed, 13 Dec 2026)."""
import pathlib
import unittest

PAGE = pathlib.Path(__file__).resolve().parents[2] / "site" / "explorer.html"


class CountryPickerTest(unittest.TestCase):
    def setUp(self):
        self.html = PAGE.read_text(encoding="utf-8")

    def test_select_a_country_is_a_drop_down_list(self):
        box = self.html[self.html.index('id="find"') - 20:][:400]
        self.assertIn('role="combobox"', box)
        self.assertIn('aria-controls="findsug"', box)
        self.assertIn('id="findsug" role="listbox"', self.html)
        self.assertNotIn("<datalist", self.html)
        # no country is picked on 'change', which an iPad only sends when the box loses focus
        self.assertNotIn('$("#find").addEventListener("change"', self.html)

    def test_both_lists_share_one_matcher(self):
        self.assertIn("function cMatch(q,skip)", self.html)
        self.assertIn("const find=q=>cMatch(q,new Set(draft.members))", self.html)

    def test_picked_country_names_only_its_codes(self):
        self.assertIn("function codesIn(rs)", self.html)
        # the strip under the map leaves the codes to 'HS codes included'; saved pictures still write them in full
        self.assertNotIn("${mapCodeS()}", self.html)
        self.assertIn("Source: ${verOf(mapCodeS())}", self.html)
        self.assertIn("verOf(mapCodeS())", self.html)
        self.assertIn("<dl>${mapCodes().slice().sort((a,b)=>a[0].localeCompare(b[0],\"en\")).map(", self.html)
        self.assertIn("materials:dlMaterials(o.code)", self.html)
        # Get the data: each row names its own codes; the notes name only the picked country's
        self.assertIn("put(r,item(k,false)", self.html)
        self.assertIn("code:S.sel?codeStr(codesIn(R.filter(r=>iso(r.ex)===iso(S.sel)||iso(r.rc)===iso(S.sel))))||CODE:CODE,", self.html)

    def test_moving_the_map_by_touch_picks_nothing(self):
        self.assertIn("if(!c||stray(e))return;", self.html)


if __name__ == "__main__":
    unittest.main()
