"""Page text lives in site/content/*.json, edited through the admin editor (.pages.yml, Pages CMS).
Every slot a page fills must exist in its content file, every citation must name a story source,
and the editor's fields must match the files."""
import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SITE = ROOT / "site"
CONTENT = SITE / "content"
PAGES = {"index.html": "home", "plastics.html": "plastics", "tyres.html": "tyres", "about.html": "about"}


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
            slots = re.findall(r'data-(?:t|text|md)="([^"]+)"', html)
            self.assertTrue(slots, page)
            for key in slots:
                with self.subTest(page=page, key=key):
                    v = pick(C, key)
                    self.assertIsInstance(v, str)
                    self.assertTrue(v.strip())
            pos = html.find('src="text.js')
            self.assertGreater(pos, 0, page)
            self.assertLess(pos, html.find('src="stories.js' if name != "about" else 'src="about.js'), page)

    def test_citations_name_a_story_source(self):
        S = load("sources")["sources"]
        keys = [s["key"] for s in S]
        self.assertEqual(len(keys), len(set(keys)), "duplicate source codes")
        for s in S:
            self.assertRegex(s["key"], r"^\w+$")
            self.assertTrue(s["reference"].strip(), s["key"])
        used = set()
        for name in ("home", "plastics", "tyres"):
            for txt in strings(load(name)):
                used |= set(re.findall(r"\[\[(\w+)", txt))
        # commentary written in stories.js, such as [[china2017]]
        used |= set(re.findall(r"\[\[([A-Za-z]\w*)\]\]", (SITE / "stories.js").read_text(encoding="utf-8")))
        self.assertEqual(used - set(keys), set())

    def test_about_sources_and_anchors(self):
        A = load("about")
        for s in A["sources"]:
            self.assertTrue(s["reference"].strip())
        anchors = {s["anchor"] for s in A["sources"] if s.get("anchor")}
        anchors |= set(re.findall(r"\{#([\w-]+)\}", A["method"]))
        # anchors other pages link to
        for a in ("src-comtrade", "src-wb-income", "embedded-plastic"):
            self.assertIn(a, anchors)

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


if __name__ == "__main__":
    unittest.main()
