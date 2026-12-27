"""The public data API (pipeline/build_api.py) and llms.txt."""
import csv
import json
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT / "pipeline"))
import build_api  # noqa: E402
import sitefiles  # noqa: E402

META = ROOT / "site" / "api" / "v1"
LLMS = ROOT / "site" / "llms.txt"


def rows(path):
    with open(path, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def num(s):
    return float(s) if s != "" else None


class ApiBuild(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp())
        build_api.main(out=cls.tmp, groups=["plastic", "metals"], years=[2023])
        cls.routes = rows(cls.tmp / "routes" / "plastic" / "2023.csv")

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp)
        build_api.OUT = META

    def test_columns(self):
        self.assertEqual(list(self.routes[0]), build_api.ROUTE_COLS)
        self.assertEqual(list(rows(self.tmp / "country-totals" / "plastic.csv")[0]), build_api.CT_COLS)
        self.assertEqual(list(rows(self.tmp / "totals.csv")[0]), build_api.TOTAL_COLS)

    def test_resolved_lies_between_the_two_reports(self):
        for r in self.routes:
            x, m, res = num(r["exporter_report_t"]), num(r["importer_report_t"]), num(r["resolved_t"])
            if x and m:
                self.assertLessEqual(min(x, m) - 0.01, res)
                self.assertLessEqual(res, max(x, m) + 0.01)
                if min(x, m) >= 1:
                    self.assertLess(res, x + m - 0.5, "resolved must never add the two reports")
            elif x is not None or m is not None:
                self.assertAlmostEqual(res, max(v for v in (x, m) if v is not None), places=2)

    def test_route_reports_match_the_site_data(self):
        data = sitefiles.read(ROOT / "site" / "data" / "plastic_2023.json")
        for v, col in ((0, "exporter_report_t"), (1, "importer_report_t")):
            site = sum(r[3] for r in data["routes"] if r[0] == v)
            api = sum(num(r[col]) or 0 for r in self.routes if r["stream"] == "scrap")
            self.assertAlmostEqual(site, api, delta=1)

    def test_every_stream_is_listed(self):
        listed = {r["stream"] for r in rows(META / "streams.csv")}
        for g in ["plastic", "metals"]:
            data = sitefiles.read(ROOT / "site" / "data" / ("plastic_2023.json" if g == "plastic" else g + "_2023.json"))
            self.assertLessEqual(set(build_api.own_streams(g, data)), listed)

    def test_hong_kong_with_china_in_country_totals(self):
        ct = rows(self.tmp / "country-totals" / "plastic.csv")
        self.assertNotIn("HKG", {r["iso3"] for r in ct})
        self.assertIn("HKG", {r["exporter_iso3"] for r in self.routes} | {r["importer_iso3"] for r in self.routes})

    def test_imputed_kept_apart(self):
        imp = rows(self.tmp / "imputed" / "plastic" / "2023.csv")
        self.assertTrue(imp)
        self.assertLessEqual({r["filled_view"] for r in imp}, {"exporter_report", "importer_report"})

    def test_compact_files_for_the_connector(self):
        ix = json.loads((self.tmp / "compact" / "index.json").read_text(encoding="utf-8"))
        self.assertEqual(ix["countries"]["IND"][2][ix["years"].index(2023)], "M")   # India, lower-middle income
        self.assertEqual(ix["countries"]["USA"][2][ix["years"].index(2023)], "H")
        r = json.loads((self.tmp / "compact" / "routes" / "plastic" / "2023.json").read_text(encoding="utf-8"))
        # its routes count Hong Kong with mainland China, so they add up to the world totals
        self.assertNotIn("HKG", r["iso3"])
        site = sum(num(x["resolved_t"]) for x in rows(self.tmp / "totals.csv") if x["group"] == "plastic")
        self.assertAlmostEqual(sum(row[3] for row in r["rows"]), site, delta=len(r["rows"]) * 0.05 + 1)

    def test_group_pages_list_every_file_by_its_full_address(self):
        # some AI assistants open only addresses they have read, so patterns such as {group}/{year} are not enough
        t = (self.tmp / "groups" / "plastic.txt").read_text(encoding="utf-8")
        for f in ("country-totals/plastic.csv", "routes/plastic/2023.csv", "imputed/plastic/2023.csv"):
            self.assertIn(build_api.BASE + f, t)
        for a in re.findall(re.escape(build_api.BASE) + r"(\S+)", t):
            self.assertTrue((self.tmp / a).exists(), a)
        tot = next(r for r in rows(self.tmp / "totals.csv") if r["stream"] == "scrap")
        self.assertIn("2023,reported,%d," % round(num(tot["resolved_t"])), t)

    def test_dictionary_labels(self):
        d = rows(self.tmp / "dictionary.csv")
        self.assertEqual(list(d[0]), ["column", "label", "files", "meaning", "unit"])
        for r in d:
            self.assertTrue(r["label"])
            self.assertEqual(len(re.split(r" / |, ", r["column"])), len(r["label"].split(" / ")), r["column"])
        lab = {r["column"]: r["label"] for r in d}
        self.assertEqual(lab["resolved_t"], "Resolved (tonnes)")
        self.assertEqual(lab["share_pct"], "Share (%)")

    def test_index_lists_files(self):
        idx = json.loads((self.tmp / "index.json").read_text(encoding="utf-8"))
        self.assertIn("routes/plastic/2023.csv", idx["sizes"])
        self.assertEqual(idx["licence"].split(",")[0], "CC BY 4.0")


class KnownValues(unittest.TestCase):
    """Plastic scrap (HS 3915) in 2024 as an independent test read it from the live site on 2026-12-24 (Ed, 2026-12-25).
    Monthly updates revise the data, so the values may move by up to 10%; every way in must agree exactly."""
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp())
        cls.llms = build_api.LLMS
        build_api.LLMS = cls.tmp / "llms.txt"
        shutil.copy(LLMS, build_api.LLMS)
        build_api.main(out=cls.tmp, groups=["plastic"], years=[2024], llms=True)
        cls.text = build_api.LLMS.read_text(encoding="utf-8")
        cls.uk = [r for r in rows(cls.tmp / "routes" / "plastic" / "2024.csv") if r["stream"] == "scrap" and r["exporter_iso3"] == "GBR"]
        cls.world = next(r for r in rows(cls.tmp / "totals.csv") if r["stream"] == "scrap")

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp)
        build_api.OUT, build_api.LLMS = META, cls.llms

    def test_values(self):
        tur = next(r for r in self.uk if r["importer_iso3"] == "TUR")
        got = [num(self.world["resolved_t"]), sum(num(r["resolved_t"]) for r in self.uk),
               num(tur["resolved_t"]), num(tur["exporter_report_t"]), num(tur["importer_report_t"])]
        for v, want in zip(got, [7476588, 589811, 146406, 150715, 141317]):
            self.assertAlmostEqual(v, want, delta=want * 0.1)

    def test_the_catalogue_is_short_enough_to_be_read_whole(self):
        # Some AI assistants cut a page at about 40,000 characters. Every group and year, with room for one more year.
        index = json.loads((self.tmp / "index.json").read_text(encoding="utf-8"))
        man = json.loads((ROOT / "site" / "data" / "manifest.json").read_text(encoding="utf-8"))
        index["sizes"] = {"%s/%s/%d.csv" % (k, g, y): {"rows": 12345, "bytes": 1234567}
                          for k in ("routes", "imputed") for g in build_api.GROUPS for y in build_api.group_years(man, g) + [2099]}
        self.assertLess(len(build_api.catalogue(index)), 40000)

    def test_the_catalogue_gives_the_size_of_every_file(self):
        sizes = json.loads((self.tmp / "index.json").read_text(encoding="utf-8"))["sizes"]
        for p in self.tmp.rglob("*.csv"):
            k = p.relative_to(self.tmp).as_posix()
            self.assertEqual(sizes[k], {"rows": len(rows(p)), "bytes": p.stat().st_size}, k)

    def test_country_pages(self):
        page = (self.tmp / "countries" / "GBR" / "plastic.txt").read_text(encoding="utf-8")
        sec = page.split("## scrap:")[1].split("\n## ")[0]
        year = next(l for l in sec.split("\n") if l.startswith("2024,")).split(",")
        self.assertAlmostEqual(num(year[2]), sum(num(r["resolved_t"]) for r in self.uk), delta=1)
        tur = next(r for r in self.uk if r["importer_iso3"] == "TUR")
        self.assertIn(",Turkey,TUR,%d,%d,%d" % tuple(round(num(tur[c])) for c in ("resolved_t", "exporter_report_t", "importer_report_t")), sec)
        # the listed partners and 'All other partners' add up to the year's total
        part = sec.split("Exported to 2024")[1].split("\n\n")[0].split("\n")[2:]
        for col, want in ((3, year[2]), (4, year[3]), (5, year[4])):
            self.assertAlmostEqual(sum(num(l.split(",")[col]) or 0 for l in part), num(want), delta=len(part))
        # imports: 'own' is this economy's report as importer
        imp = [r for r in rows(self.tmp / "routes" / "plastic" / "2024.csv") if r["stream"] == "scrap" and r["importer_iso3"] == "GBR"]
        self.assertAlmostEqual(num(year[6]), sum(num(r["importer_report_t"]) or 0 for r in imp), delta=1)
        lst = (self.tmp / "countries.txt").read_text(encoding="utf-8")
        for a in re.findall(r"https://globalwastetrade\.org/api/v1/(countries/\S+)", lst):
            t = (self.tmp / a).read_text(encoding="utf-8")
            for b in re.findall(r"https://globalwastetrade\.org/api/v1/(countries/\S+)", t):
                self.assertLess((self.tmp / b).stat().st_size, 38000, b)
        self.assertNotIn("countries/HKG", lst)

    def test_llms_release_section_gives_the_same_values(self):
        sec = self.text.split("## This release")[1].split("\n## ")[0]
        built = json.loads((self.tmp / "index.json").read_text(encoding="utf-8"))["built"]
        for want in (built, "2024 reported", format(round(num(self.world["resolved_t"])), ","),
                     format(round(sum(num(r["resolved_t"]) for r in self.uk)), ",")):
            self.assertIn(want, sec)
        for g in build_api.GROUPS:
            self.assertIn(build_api.BASE + "groups/%s.txt" % g, sec)
        # the rest of the page is untouched
        page = LLMS.read_text(encoding="utf-8")
        self.assertEqual(self.text.split("## This release")[0], page.split("## This release")[0])
        self.assertEqual(self.text[self.text.index("\n## Groups and streams"):], page[page.index("\n## Groups and streams"):])

    def test_written_on_deploy(self):
        self.assertIn("build_api.py --llms", (ROOT / "render.yaml").read_text(encoding="utf-8"))


class Counts(unittest.TestCase):
    def test_home_and_api_count_the_same_streams(self):
        # Home and the Explorer split plastic scrap into its four polymer codes; the API keeps it as one stream
        L = json.loads((ROOT / "site" / "data" / "stories_landing.json").read_text(encoding="utf-8"))["landing"]
        api = rows(META / "streams.csv")
        self.assertEqual(L["groups"], len({r["group"] for r in api}))
        self.assertEqual(L["streams"], len(api) + 3)
        for g, n in L["streams_by"].items():
            want = sum(r["group_name"] == g for r in api) + (3 if g == "Plastics" else 0)
            self.assertEqual(n, want, g)


class Addresses(unittest.TestCase):
    """Every address given to people and AI tools is complete and leads to something the site serves."""
    PLACES = ["site/llms.txt", "site/robots.txt", "site/ai.html", "site/landing.js", "site/content/ai.json", "mcp/src/index.js", "README.md"]
    MADE = {"api/v1/index.json", "api/v1/totals.csv", "api/v1/countries.csv", "api/v1/dictionary.csv", "api/v1/streams.csv", "api/v1/shares.csv",
            "api/v1/countries.txt", "api/v1/countries/GBR/plastic.txt"}

    def test_each_address_exists(self):
        man = json.loads((ROOT / "site" / "data" / "manifest.json").read_text(encoding="utf-8"))
        made = set(self.MADE)
        for g in build_api.GROUPS:
            made |= {"api/v1/country-totals/%s.csv" % g, "api/v1/groups/%s.txt" % g}
            made |= {"api/v1/%s/%s/%d.csv" % (k, g, y) for k in ("routes", "imputed") for y in build_api.group_years(man, g)}
        for p in self.PLACES:
            text = (ROOT / p).read_text(encoding="utf-8")
            for a in re.findall(r"https://globalwastetrade\.org/([^\s\"'`)<>#?]*)", text):
                a = a.rstrip(".,;")
                with self.subTest(place=p, address=a):
                    if a == "api/v1/compact/" or a == "api/v1/":   # a base address, not one to open
                        self.assertIn(p, ("mcp/src/index.js", "site/llms.txt"))
                        continue
                    self.assertTrue(a == "" or a in made or (ROOT / "site" / a).is_file(), a)

    def test_the_api_root_answers(self):
        r = (ROOT / "render.yaml").read_text(encoding="utf-8")
        for src in ("/api/v1", "/api/v1/"):
            self.assertIn("source: %s\n        destination: /api/v1/index.json" % src, r)

    def test_copy_buttons_hold_complete_addresses(self):
        for a in re.findall(r'data-copy="([^"]*)"', (ROOT / "site" / "ai.html").read_text(encoding="utf-8")):
            self.assertRegex(a, r"^(#prompt|https://\S+[a-z])$")

    def test_a_route_is_not_said_to_have_two_reports_always(self):
        # In textiles 2023, 9,802 of 15,269 routes were reported by one side only
        for p in ("site/llms.txt", "mcp/src/index.js", "pipeline/build_api.py", "site/explorer.html"):
            self.assertNotRegex((ROOT / p).read_text(encoding="utf-8"), r"(?i)(every route|each trade) is reported twice|in no total", p)

    def test_the_prompt(self):
        A = json.loads((ROOT / "site" / "content" / "ai.json").read_text(encoding="utf-8"))
        self.assertEqual(re.findall(r"\{\w+\}", A["prompt"]), ["{terms}"])
        self.assertEqual(sorted(re.findall(r"\{\w+\}", A["view_prompt"])), ["{files}", "{link}", "{selection}", "{terms}"])
        P = A["prompt"].replace("{terms}", A["prompt_terms"])
        for bit in ("https://globalwastetrade.org/llms.txt", "https://globalwastetrade.org/api/v1/index.json", "count the trade twice", "Resolved", "part modelled",
                    "only one side reported", "does not mean zero", "Imputed", "Hong Kong", "(used goods)", "Cook, E. (2026)"):
            self.assertIn(bit, P)
        # the addresses that still work when llms.txt does not open, with every group key
        for bit in ("countries/GBR/plastic.txt", "groups/plastic.txt", "routes/plastic/2024.csv", "totals.csv"):
            self.assertIn(build_api.BASE + bit, P)
        keys = P.split("The material groups are ")[1].split(".")[0].replace(" and ", ", ").split(", ")
        self.assertEqual(keys, list(build_api.GROUPS))
        self.assertNotIn("figure", P)
        # it introduces the data and leaves the analysis to the reader (Ed, 2026-12-26)
        self.assertNotRegex(P, r"(?i)\b(rules?|you must|never|do not|round(ed|ing)?)\b")
        self.assertNotRegex(P, r"\]\(|\*\*")   # copied as plain text

    @unittest.skipUnless(shutil.which("node"), "needs Node")
    def test_the_data_explorers_prompt(self):
        """Copy AI prompt in the Data Explorer: the selection in words and only addresses that build_api.py writes."""
        base = {"place": None, "dir": "", "groups": [{"key": "plastic", "name": "Plastics"}], "of": 13, "names": {"plastic": "Plastics", "paper": "Paper and card"},
                "pages": ["plastic"], "content": False, "emb": {"on": [], "off": []}, "parts": {"out": [], "back": []}, "years": [2024], "modelled": [2026],
                "part": [2025], "measure": "t", "pmin": 500, "view": 2, "resolve": {"k": "rel", "n": "reliability-weighted mean"}, "imp": True, "incf": "all",
                "wr": "all", "scheme": "World Bank regions", "hk": "cn", "link": "https://globalwastetrade.org/explorer.html?mat=plastic"}
        uk = {"name": "United Kingdom", "iso": "GBR", "traded": ["plastic"]}
        cases = [dict(base, place=uk), base, dict(base, years=list(range(2008, 2027)), view=0), dict(base, view=2, resolve={"k": "imp", "n": "importer report preferred"}),
                 dict(base, place=dict(uk, name="Abroad", iso="X1 ")), dict(base, content=True, pages=["plastic", "paper"]),
                 dict(base, place={"name": "Two", "members": ["GBR", "FRA"], "names": ["United Kingdom", "France"]}),
                 dict(base, place=uk, view=3), dict(base, place=uk, view=3, imp=False), dict(base, place=uk, mapdir="in")]
        js = ("const V=require(%s),A=require(%s);console.log(JSON.stringify(%s.map(s=>V.text(A,s))))"
              % (json.dumps(str(ROOT / "site" / "aiview.js")), json.dumps(str(ROOT / "site" / "content" / "ai.json")), json.dumps(cases)))
        T = json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True, check=True).stdout)
        for t in T:
            self.assertNotRegex(t, r"\{\w+\}|undefined|null|NaN|\]\(|\*\*|figure")
            self.assertIn("https://globalwastetrade.org/llms.txt", t)
            self.assertIn("count the trade twice", t)
            for a in re.findall(r"/api/v1/(\S+?)[,)]?(?=\s)", t):
                self.assertRegex(a, r"^(index\.json|(totals|countries|shares)\.csv|countries\.txt|countries/[\w-]+(/[a-z]+)?\.txt|groups/[a-z]+\.txt|country-totals/[a-z]+\.csv|(routes|imputed)/([a-z]+/20\d\d|<group|plastic/2026)\S*)$")
        self.assertIn("countries/GBR/plastic.txt", T[0])
        self.assertIn("routes/plastic/2024.csv", T[0])
        self.assertIn("groups/plastic.txt", T[1])
        self.assertIn("2025 is part modelled and 2026 is modelled", T[2])
        self.assertIn("exporters' reports only", T[2])
        self.assertIn("imputed/", T[2])
        self.assertIn("take importer_report_t", T[3])
        self.assertIn("countries/X1/plastic.txt", T[4].replace("X1-", "X1"))
        self.assertIn("shares.csv", T[5])
        self.assertIn("countries/FRA/plastic.txt", T[6])
        # the three kinds of report side by side: filled in or not, and where the filled-in routes are
        self.assertIn("filled in for the exporters' and the importers' reports", T[7])
        self.assertIn("imputed/plastic/2024.csv", T[7])
        self.assertIn("Missing reports: not filled in", T[8])
        self.assertNotIn("imputed/", T[8])
        self.assertNotIn("imputed/", T[0])
        self.assertIn("Direction: United Kingdom's imports only", T[9])
        self.assertNotIn("Direction:", T[0])

    def test_the_data_explorer_has_the_prompt_button(self):
        h = (ROOT / "site" / "explorer.html").read_text(encoding="utf-8")
        self.assertIn('id="aiview" data-copy="#view"', h)
        self.assertIn("window.GWTAIPage={selection:AISEL,said:toast}", h)
        self.assertRegex(h, r'src="aiview\.js\?v=[0-9a-f]+"></script>\s*<script src="ai\.js')


class ApiMeta(unittest.TestCase):
    @unittest.skipUnless(shutil.which("node"), "needs Node")
    def test_streams_and_shares_match_the_site(self):
        st, sh = build_api.meta_rows()
        msg = "site/controls.js changed: run python pipeline/build_api.py --meta"
        self.assertEqual([list(r.values()) for r in rows(META / "streams.csv")], [[str(c) for c in r] for r in st], msg)
        self.assertEqual([list(r.values()) for r in rows(META / "shares.csv")], [[str(c) for c in r] for r in sh], msg)

    def test_every_share_names_a_source_or_assumption(self):
        for r in rows(META / "shares.csv"):
            self.assertRegex(r["source"], r"^(Source|Assumption)")


class LlmsTxt(unittest.TestCase):
    def setUp(self):
        self.text = LLMS.read_text(encoding="utf-8")

    def test_names_every_group_and_file(self):
        for g in build_api.GROUPS:
            self.assertIn(g, self.text)
        for f in ["index.json", "dictionary.csv", "totals.csv", "country-totals/", "routes/", "imputed/",
                  "streams.csv", "shares.csv", "countries.csv"]:
            self.assertIn("/api/v1/" + f, self.text)

    def test_house_style(self):
        for word in ["figure", "documented", "lower income", '"']:
            self.assertNotIn(word, self.text.lower() if word != '"' else self.text)
        self.assertIn("CC BY 4.0", self.text)
        self.assertIn("Cook, E. (2026)", self.text)


if __name__ == "__main__":
    unittest.main()
