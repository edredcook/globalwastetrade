"""The Explorer stays on the open tab while it loads (Ed, 22 Dec 2026): a material, Allocate embedded material, Hong
Kong or the year open the page again, and it used to show the Map until the data were in."""
import pathlib
import re
import unittest

SITE = pathlib.Path(__file__).resolve().parents[2] / "site"


class ExplorerTabsTest(unittest.TestCase):
    def setUp(self):
        self.html = (SITE / "explorer.html").read_text(encoding="utf-8")
        self.ts = (SITE / "timeseries.js").read_text(encoding="utf-8")

    def test_the_waiting_tab_is_set_before_anything_is_drawn(self):
        self.assertLess(self.html.index("window.GWTWait={"), self.html.index("<body>"))
        for tab in ("profile", "single", "time", "data"):
            self.assertIn(f'html[data-wait="{tab}"] [data-panel="{tab}"]', self.html)
        self.assertIn('class="tabwait"', self.html)

    def test_every_time_series_address_is_known_to_the_waiting_tab(self):
        pairs = lambda text: {(k.strip('"'), v) for k, v in re.findall(r'("[\w-]+"|\w+):"([\w-]+)"', text)}
        early = pairs(re.search(r"H0=\{(.*?)\}", self.html, re.S).group(1))
        own = {(v, k) for k, v in pairs(re.search(r"const SUBHASH=\{(.*?)\}", self.ts).group(1))}
        self.assertEqual(early - {("reported", "coverage")}, own)

    def test_every_tab_address_is_known_to_the_waiting_tab(self):
        early = dict(re.findall(r'"?([\w-]+)"?:"(\w+)"', re.search(r"T0=\{(.*?)\}", self.html, re.S).group(1)))
        tabs = dict(re.findall(r'(\w+):"([\w-]+)"', re.search(r"const TABH=\{(.*?)\}", self.html).group(1)))
        for tab, hash_ in tabs.items():
            if tab not in ("map", "time"):
                self.assertEqual(early.get(hash_), tab, hash_)

    def test_the_country_profile_waits_for_its_own_drawing(self):
        self.assertIn('(TAB==="time"?TSUP:PFUP).then(end', self.html)

    def test_the_main_script_starts_on_the_tab_in_the_address(self):
        self.assertIn("let TAB=routeOf(location.hash)[0]", self.html)

    def test_the_map_is_drawn_only_when_it_is_open(self):
        for fn in ("drawMap(){", "side(){"):
            self.assertIn("function " + fn + 'if(TAB!=="map")return;', self.html)

    def test_buttons_set_for_show_go_back_before_the_link_is_replayed(self):
        # otherwise a link's choice (v=1...) looks like the default and is dropped from the view and the address
        self.assertLess(self.html.index("GWTWait.undo.splice(0)"), self.html.index("const VDEF=viewState()"))

    def test_a_failed_load_says_so_on_every_tab(self):
        self.assertIn('GWTWait.fail("The data could not load.")', self.html)

    def test_open_material_details_do_not_stop_the_page(self):
        # with More details remembered as open, mgSet(true) runs during start-up and reads HPLATE (Ed's freeze, 22 Dec 2026)
        self.assertLess(self.html.index("HPLATE=false"), self.html.index("const mgSet="))

    def test_the_loading_sign_cannot_stay_for_ever(self):
        self.assertIn("})().catch(e=>{console.error(e);if(window.GWTWait)GWTWait.fail()", self.html)  # the script stopped
        self.assertIn('say("Still loading…","slow")', self.html)  # nothing arrives
        for f in ("reload", "reset"):
            self.assertIn(f'onclick="GWTWait.{f}()"', self.html)

    def test_a_choice_kept_outside_the_address_still_reopens_the_page(self):
        # Hong Kong remembered as separate, switched back: the address stays the same, so only a reload opens it again
        self.assertIn("if(pathOf(u)===pathOf(location)){history.replaceState(null,\"\",u);location.reload()}", self.html)


if __name__ == "__main__":
    unittest.main()
