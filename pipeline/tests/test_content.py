"""Page text lives in site/content/*.json, edited through the admin editor (.pages.yml, Pages CMS).
Every slot a page fills must exist in its content file, every citation must name a story source,
and the editor's fields must match the files."""
import json
import re
import shutil
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SITE = ROOT / "site"
CONTENT = SITE / "content"
PAGES = {"index.html": "landing", "overview.html": "home", "plastics.html": "plastics", "tyres.html": "tyres", "ewaste.html": "ewaste",
         "textiles.html": "textiles", "slag.html": "slag", "methods.html": "methods", "about.html": "about", "ai.html": "ai"}


def load(name):
    return json.loads((CONTENT / f"{name}.json").read_text(encoding="utf-8"))


def pick(obj, key):
    for part in key.split("."):
        obj = obj.get(part) if isinstance(obj, dict) else None
    return obj


def strings(obj):
    if isinstance(obj, str):
        yield obj
    elif isinstance(obj, dict):
        for v in obj.values():
            yield from strings(v)
    elif isinstance(obj, list):
        for v in obj:
            yield from strings(v)


class Content(unittest.TestCase):
    def test_every_slot_on_each_page_has_text(self):
        for page, name in PAGES.items():
            html = (SITE / page).read_text(encoding="utf-8")
            C = load(name)
            # a slot marked data-opt (text Ed may add later) must exist but may be empty
            slots = re.findall(r'data-(?:t|text|md)="([^"]+)"((?:\s+data-opt)?)', html)
            self.assertTrue(slots, page)
            for key, opt in slots:
                with self.subTest(page=page, key=key):
                    v = pick(C, key)
                    self.assertIsInstance(v, str)
                    if not opt:
                        self.assertTrue(v.strip())
            pos = html.find('src="text.js')
            self.assertGreater(pos, 0, page)
            self.assertLess(pos, html.find({"about": 'src="about.js', "methods": 'src="methods.js', "landing": 'src="landing.js', "ai": 'src="ai.js'}.get(name, 'src="stories.js')), page)

    def test_citations_name_a_story_source(self):
        S = load("sources")["sources"]
        keys = [s["key"] for s in S]
        self.assertEqual(len(keys), len(set(keys)), "duplicate source codes")
        for s in S:
            self.assertRegex(s["key"], r"^\w+$")
            self.assertTrue(s["reference"].strip(), s["key"])
        used = set()
        for name in ("home", "plastics", "tyres", "ewaste", "textiles", "slag"):
            for txt in strings(load(name)):
                used |= set(re.findall(r"\[\[(\w+)", txt))
        # commentary written in stories.js, such as [[china2017]]
        used |= set(re.findall(r"\[\[([A-Za-z]\w*)\]\]", (SITE / "stories.js").read_text(encoding="utf-8")))
        self.assertEqual(used - set(keys), set())

    def harvard(self, texts):
        """Run site/text.js's harvard() over texts with node, as the pages do."""
        node = shutil.which("node")
        if not node:
            self.skipTest("node not installed")
        js = ("global.window={};require(process.argv[1]);const fs=require('fs');"
              "const I=JSON.parse(fs.readFileSync(0,'utf8'));const H=window.GWTText.harvard(I.sources);"
              "process.stdout.write(JSON.stringify({out:I.texts.map(t=>H(t)),cite:H.sources.map(e=>[e.key,e.cite])}))")
        inp = json.dumps({"sources": load("sources")["sources"], "texts": texts})
        r = subprocess.run([node, "-e", js, str(SITE / "text.js")], input=inp, capture_output=True,
                           text=True, encoding="utf-8", check=True)
        return json.loads(r.stdout)

    def test_author_year_citations(self):
        cases = {
            "recycled (Baldé et al., 2022).": "recycled[[balde2022]].",
            "recycled (Balde et al. 2022, p. 12; UNEP, 1989).": "recycled[[balde2022|p. 12]][[basel]].",
            "Brooks et al. (2018) found": "Brooks et al.[[brooks]] found",
            "as Velis and Cook (2021: p. 3) showed": "as Velis and Cook[[velis2021|p. 3]] showed",
            "(Bishop, Styles and Lens, 2020)": "[[bishop]]",
            "(Cook et al., 2026)": "[[waw3]]",
            "(TurkStat, 2026)": "[[turkstat]]",
            "(Secretariat of the Basel Convention, 2019)": "[[baselP]]",
            # left as typed: two sources share the author and year, no such source, or not a citation
            "(Cook, 2026)": "(Cook, 2026)",
            "(Smith, 2019)": "(Smith, 2019)",
            "The Basel Convention (1989) sought": "The Basel Convention (1989) sought",
            "(HS 4707 in 2019)": "(HS 4707 in 2019)",
            "a [[gem|p. 10.]] b": "a [[gem|p. 10.]] b",
        }
        got = self.harvard(list(cases))["out"]
        self.assertEqual(dict(zip(cases, got)), cases)

    def test_author_year_citations_in_page_text_match_a_source(self):
        texts = [t for name in ("home", "plastics", "tyres", "ewaste", "textiles", "slag") for t in strings(load(name))]
        res = self.harvard(texts)
        # anything still shaped like "(Name, 2022)" after matching names no source, or more than one
        left = [m for t in res["out"] for m in re.findall(r"\((?:[^()]*;\s*)?[A-Z][^()\d;]*,\s*(?:19|20)\d\d\b[^()]*\)", t)]
        hint = "; ".join(f"({c}) = {k}" for k, c in res["cite"])
        self.assertEqual(left, [], f"No single source matches these. Cite as: {hint}")

    def test_methods_sources_and_anchors(self):
        A = load("methods")
        for s in A["sources"]:
            self.assertTrue(s["reference"].strip())
        anchors = {s["anchor"] for s in A["sources"] if s.get("anchor")}
        anchors |= set(re.findall(r"\{#([\w-]+)\}", A["method"] + A.get("definitions", "")))
        # anchors other pages link to
        for a in ("src-comtrade", "src-wb-income", "embedded-materials", "resolved"):
            self.assertIn(a, anchors)

    def test_old_about_links_forward_to_methods(self):
        # Ed (2026-12-24): definitions, methods and sources moved from About to Methods; saved links to them still work
        rx = re.search(r'if\(/(.+?)/\.test\(h\)\)location\.replace\("methods\.html#"\+h\)', (SITE / "about.html").read_text(encoding="utf-8")).group(1)
        M, html = load("methods"), (SITE / "methods.html").read_text(encoding="utf-8")
        moved = set(re.findall(r'<section [^>]*id="([\w-]+)"', html)) | {s["anchor"] for s in M["sources"] if s.get("anchor")}
        moved |= set(re.findall(r"\{#([\w-]+)\}", M["method"] + M["definitions"])) | {"embedded-plastic", "embedded-method"}
        for a in moved:
            self.assertRegex(a, rx)
        for a in re.findall(r'<section [^>]*id="([\w-]+)"', (SITE / "about.html").read_text(encoding="utf-8")):
            self.assertNotRegex(a, rx)
        # and no page links to a moved section at its old address
        for p in [*SITE.rglob("*.html"), *SITE.glob("*.js"), *CONTENT.glob("*.json")]:
            for a in re.findall(r"about\.html#([\w-]+)", p.read_text(encoding="utf-8")):
                self.assertNotRegex(a, rx, p.name)

    def test_resolved_has_its_pop_out(self):
        # every page that marks 'resolved' (data-def) or shows story text loads glossary.js, which explains
        # the term and links to methods.html#resolved; no Resolved control keeps an old title tooltip
        for page in [p.name for p in SITE.glob("*.html")]:
            html = (SITE / page).read_text(encoding="utf-8")
            with self.subTest(page=page):
                self.assertNotRegex(html, r'title="Resolved:')
                if "data-def=" in html or 'src="stories.js' in html:
                    self.assertIn('src="glossary.js', html)
        self.assertIn("methods.html#resolved", (SITE / "glossary.js").read_text(encoding="utf-8"))

    def test_embedded_plastic_is_one_term(self):
        # Ed (2026-12-11): plastic inside other materials' shipments is 'embedded plastic' everywhere,
        # with the shared pop-out (glossary.js, data-def="emb") linking to its definition on Methods
        old = r"carry plastic|carrying plastic|hidden or embedded|Found in other shipments|plastic in other materials|plastic fraction|plastic contamination|Other and embedded"
        files = [p for p in SITE.glob("*.html")] + [p for p in SITE.glob("*.js")] + [p for p in (SITE / "content").glob("*.json")]
        files += [SITE / "llms.txt", SITE / "api" / "v1" / "shares.csv"]
        for p in files:
            with self.subTest(file=p.name):
                self.assertNotRegex(p.read_text(encoding="utf-8"), re.compile(old, re.I))
        g = (SITE / "glossary.js").read_text(encoding="utf-8")
        self.assertIn("methods.html#embedded-materials", g)
        self.assertIn("{#embedded-materials}", load("methods").get("definitions", ""))
        # Ed (2026-12-12): one Embedded materials entry; old links to the two embedded plastic sections land on it
        self.assertNotIn("{#embedded-method}", load("methods")["method"])
        methods_js = (SITE / "methods.js").read_text(encoding="utf-8")
        for old in ("embedded-plastic", "embedded-method"):
            self.assertIn(f'"{old}":"embedded-materials"', methods_js)

    def test_landing_words_are_filled_from_the_data(self):
        # every {word} in the Home text is one landing.js fills, from data it finds in stories_landing.json
        js = (SITE / "landing.js").read_text(encoding="utf-8")
        known = set(re.findall(r"(\w+):", re.search(r"return \{first:(.*?)\};", js, re.S).group(0)))
        used = {w for t in strings(load("landing")) for w in re.findall(r"\{(\w+)\}", t)}
        self.assertEqual(used - known, set())
        L = json.loads((SITE / "data" / "stories_landing.json").read_text(encoding="utf-8"))["landing"]
        for k in ("first", "last", "year", "streams", "groups", "codes", "total", "plastic", "national",
                  "months", "imputed", "imputed_by", "scored", "validation", "records", "routes"):
            self.assertIn(k, L)
        self.assertTrue(L["routes"])
        # the Home counts countries for every national source the modelling can name
        import sys
        sys.path.insert(0, str(ROOT / "pipeline"))
        import build_stories, model_part_year
        self.assertEqual(set(model_part_year.SOURCE_NAMES.values()), set(build_stories.NATIONAL))

    def test_home_year_blocks_show_the_imputed_part_of_each_year(self):
        # Ed (2026-12-24): the blocks follow the data, not a fixed half or whole hatched block for the latest years
        man = json.loads((SITE / "data" / "manifest.json").read_text(encoding="utf-8"))
        L = json.loads((SITE / "data" / "stories_landing.json").read_text(encoding="utf-8"))["landing"]
        pct = dict(zip(range(L["first"], L["last"] + 1), L["imputed_pct"]))
        self.assertEqual(len(L["imputed_pct"]), L["nyears"])
        part = set(man.get("modelled", [])) | set(man.get("part_modelled", []))
        for y, p in pct.items():
            self.assertTrue(0 <= p < 100, y)
            if y not in part:
                self.assertEqual(p, 0, y)
        for y in man.get("modelled", []):
            self.assertGreater(pct[y], 0, y)

    def test_home_method_buttons_match_the_explorer(self):
        # the Resolve by buttons on Home are the methods the Explorer offers, each with a total, and the count says how many
        js = (SITE / "landing.js").read_text(encoding="utf-8")
        buttons = re.findall(r'\["(\w+)",', re.search(r"const METHODS=(\[.*?\]\]);", js).group(1))
        sel = re.search(r'<select id="resmethod".*?</select>', (SITE / "explorer.html").read_text(encoding="utf-8"), re.S).group(0)
        L = json.loads((SITE / "data" / "stories_landing.json").read_text(encoding="utf-8"))["landing"]
        self.assertEqual(set(buttons), set(re.findall(r'value="(\w+)"', sel)))
        self.assertEqual(set(buttons), set(L["resolved_by"]))
        self.assertEqual(L["resolve_methods"], len(buttons))
        self.assertAlmostEqual(L["resolved_by"]["rel"], L["total"]["2"][0], delta=7)  # the total adds 13 rounded materials

    def test_editor_fields_match_the_files(self):
        try:
            import yaml
        except ImportError:
            self.skipTest("PyYAML not installed")
        cfg = yaml.safe_load((ROOT / ".pages.yml").read_text(encoding="utf-8"))
        names = set()
        for entry in cfg["content"]:
            self.assertEqual(entry["type"], "file")
            path = ROOT / entry["path"]
            self.assertTrue(path.exists(), entry["path"])
            names.add(path.name)
            data = json.loads(path.read_text(encoding="utf-8"))

            def check(fields, obj, where):
                self.assertEqual({f["name"] for f in fields}, set(obj), where)
                for f in fields:
                    v = obj[f["name"]]
                    if f["type"] == "object":
                        for i, item in enumerate(v if f.get("list") else [v]):
                            check(f["fields"], item, f"{where}.{f['name']}[{i}]")
                    else:
                        self.assertIsInstance(v, str, f"{where}.{f['name']}")
            check(entry["fields"], data, entry["path"])
        self.assertEqual(names, {p.name for p in CONTENT.glob("*.json")})

    def test_text_editor_field_list_is_current(self):
        """site/admin/fields.json (read by /admin/text.html) is built from .pages.yml and the pages."""
        try:
            import yaml  # noqa: F401
        except ImportError:
            self.skipTest("PyYAML not installed")
        import sys
        sys.path.insert(0, str(ROOT / "pipeline"))
        import build_admin_fields
        self.assertEqual((SITE / "admin" / "fields.json").read_text(encoding="utf-8"), build_admin_fields.text(),
                         "run python pipeline/build_admin_fields.py")


if __name__ == "__main__":
    unittest.main()
