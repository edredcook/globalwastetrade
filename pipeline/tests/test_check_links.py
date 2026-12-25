import json
import tempfile
import unittest
from pathlib import Path

import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import check_links as c


class Addresses(unittest.TestCase):
    def test_addresses_are_taken_whole(self):
        with tempfile.TemporaryDirectory() as d:
            Path(d, "content").mkdir()
            Path(d, "content", "a.json").write_text(json.dumps({"text": [
                "See [x](https://example.org/a_(b).pdf), and (https://example.org/c). https://example.org/d#p2",
                "https://globalwastetrade.org/methods.html"]}))
            Path(d, "controls.js").write_text("const u='https://example.org/e?x=1';")
            got = c.addresses(Path(d))
        self.assertEqual(sorted(got), ["https://example.org/a_(b).pdf", "https://example.org/c",
                                       "https://example.org/d", "https://example.org/e?x=1"])

    def test_every_source_link_is_covered(self):
        names = {f for fs in c.addresses().values() for f in fs}
        self.assertLessEqual({"sources.json", "methods.json", "controls.js"}, names)


if __name__ == "__main__":
    unittest.main()
