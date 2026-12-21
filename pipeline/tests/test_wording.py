"""Words Ed has ruled out of everything a reader sees: page text, pop-outs, downloads notes,
the data files and the data API. 'tonnage' is not understood by many readers: use 'quantity',
or 'amount' for variety (Ed 2026-12-20)."""
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TEXT = {".html", ".js", ".json", ".css", ".txt", ".md", ".csv", ".xml", ".yml", ".yaml", ".svg"}
PLACES = [ROOT / "site", ROOT / "pipeline" / "reference", ROOT / "mcp", ROOT / ".pages.yml"]
BANNED = re.compile(r"tonnage", re.I)


def files():
    for p in PLACES:
        if p.is_file():
            yield p
        elif p.is_dir():
            for f in p.rglob("*"):
                if f.is_file() and f.suffix.lower() in TEXT and "vendor" not in f.parts and "node_modules" not in f.parts:
                    yield f


class Wording(unittest.TestCase):
    def test_no_tonnage(self):
        hits = []
        for f in files():
            for n, line in enumerate(f.read_text(encoding="utf-8", errors="ignore").splitlines(), 1):
                if BANNED.search(line):
                    hits.append(f"{f.relative_to(ROOT)}:{n}")
        self.assertEqual(hits, [], "use 'quantity' (or 'amount') instead of 'tonnage'")


if __name__ == "__main__":
    unittest.main()
