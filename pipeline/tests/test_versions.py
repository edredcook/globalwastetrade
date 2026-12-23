"""Data file hashes in the manifest, the split group files and the per-page story files."""
import json
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "pipeline"))
import build_versions  # noqa: E402
import sitefiles  # noqa: E402

DATA = ROOT / "site" / "data"


class Versions(unittest.TestCase):
    def test_manifest_hashes_match_the_files(self):
        """Browsers keep a hashed file for a year, so a stale hash would hide new data."""
        got = json.loads((DATA / "manifest.json").read_text(encoding="utf-8")).get("v", {})
        want = build_versions.versions()
        self.assertEqual(sorted(got), sorted(want), "Run python pipeline/build_versions.py")
        stale = [f for f in want if got[f] != want[f]]
        self.assertEqual(stale, [], "Run python pipeline/build_versions.py")

    def test_scripts_and_styles_carry_their_hash(self):
        """render.yaml keeps .js and .css for a year, so a page must ask for each by its current hash."""
        for page in build_versions.pages():
            html = page.read_text(encoding="utf-8")
            name = page.relative_to(ROOT / "site").as_posix()
            for ref, f in build_versions.assets(page, html):
                self.assertTrue(f.is_file(), f"{name}: {ref} does not exist")
            self.assertEqual(build_versions.stamp(page, html), html,
                             f"{name}: a script, style sheet or the dataset date changed. Run python pipeline/build_versions.py")

    def test_footer_shows_when_the_dataset_was_last_built(self):
        """'Dataset last updated' and the citation date follow the latest build date in site/data."""
        up = build_versions.updated()
        self.assertRegex(up, r"^\d{4}-\d\d-\d\d$")
        man = json.loads((DATA / "manifest.json").read_text(encoding="utf-8"))
        self.assertEqual(man.get("updated"), up, "Run python pipeline/build_versions.py")
        for page in build_versions.pages():
            html = page.read_text(encoding="utf-8")
            if '<footer class="gf"' in html:
                self.assertIn(f'data-updated="{up}"', html, page.name)
        self.assertIn("Dataset last updated", (ROOT / "site" / "footer.js").read_text(encoding="utf-8"))

    def test_render_keeps_scripts_and_styles_for_a_year(self):
        yaml = (ROOT / "render.yaml").read_text(encoding="utf-8")
        for ext in ("js", "css"):
            self.assertRegex(yaml, rf"path: /\*\.{ext}\n\s+name: Cache-Control\n\s+value: public, max-age=31536000, immutable")

    def test_pages_fetch_data_through_gwtdata(self):
        for p in (ROOT / "site").glob("*.js"):
            if p.name == "gwtdata.js":
                continue
            src = p.read_text(encoding="utf-8")
            self.assertNotRegex(src, r"fetch\(\s*[`\"']data/", f"{p.name}: fetch data files with GWTData.fetch")
        for p in (ROOT / "site").glob("*.html"):
            src = p.read_text(encoding="utf-8")
            self.assertNotRegex(src, r"\bfetch\(\s*[`\"']data/", f"{p.name}: fetch data files with GWTData.fetch")
            if "GWTData" in src or 'src="stories.js' in src or 'src="trends.js' in src or 'src="validation.js' in src:
                self.assertIn('src="gwtdata.js', src, p.name)


class GroupFiles(unittest.TestCase):
    def test_claims_split_round_trips(self):
        files = [f for f in DATA.glob("*_*.json")
                 if re.fullmatch(r"([a-z]+)_(\d{4})", f.stem)
                 and f.stem.split("_")[0] not in {"imputed", "polymers", "trends", "flows", "highcase"}]
        self.assertGreater(len(files), 100)
        for f in files:
            raw = json.loads(f.read_text(encoding="utf-8"))
            whole = sitefiles.read(f)
            g = sitefiles.group_of(f)
            for k in raw.get("hidden", {}):
                self.assertFalse(sitefiles.is_claim(g, k), f"{f.name}: {k} belongs in claims/")
            for k in raw.get("claims", []):
                self.assertIn(k, whole["hidden"], f.name)
                self.assertNotIn(k, raw["hidden"], f.name)
            main, claims = sitefiles.split(f, whole)
            self.assertEqual(main, raw, f.name)
            self.assertEqual((claims or {}).get("hidden", {}), {k: whole["hidden"][k] for k in raw.get("claims", [])})

    def test_no_orphan_claims(self):
        for c in (DATA / "claims").glob("*.json"):
            self.assertTrue((DATA / c.name).exists(), c.name)
            self.assertTrue(json.loads((DATA / c.name).read_text(encoding="utf-8")).get("claims"), c.name)


class StoryPages(unittest.TestCase):
    def test_each_page_has_what_it_draws(self):
        src = (ROOT / "site" / "stories.js").read_text(encoding="utf-8")
        used = set(re.findall(r"\bD\.([A-Za-z_]+)", src))
        for page in ("home", "plastics", "tyres"):
            d = json.loads((DATA / f"stories_{page}.json").read_text(encoding="utf-8"))
            self.assertIn("years", d)
            self.assertIn("built", d)
        import build_stories
        # routes and routesAll: only the old animated map (drawMap in stories.js), which no page shows.
        for k in used - {"routes", "routesAll"}:
            self.assertNotEqual(build_stories.ONLY.get(k, build_stories.PAGES), (),
                                f"stories.js draws D.{k}: list its pages in build_stories.ONLY")


if __name__ == "__main__":
    unittest.main()
