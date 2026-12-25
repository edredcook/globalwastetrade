import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "pipeline"))
import build_site_data as b  # noqa: E402


def row(rep, flow, par, kg, usd, p2=0, customs="C00", mot=0, mos="0", est=False):
    return {"reporterCode": rep, "flowCode": flow, "partnerCode": par, "partner2Code": p2,
            "customsCode": customs, "motCode": mot, "mosCode": mos, "netWgt": kg,
            "isNetWgtEstimated": est, "primaryValue": usd, "qty": None, "qtyUnitAbbr": "kg"}


class Selection(unittest.TestCase):
    def test_world_total_preferred_over_detail(self):
        rows = [row(826, "X", 458, 1000, 50), row(826, "X", 458, 400, 20, p2=156),
                row(826, "X", 458, 500, 25, p2=702)]
        sel = b.select(rows)
        v = sel[(826, "X", 458)]
        self.assertAlmostEqual(v["t"], 1.0)
        self.assertEqual(v["basis"], "partner2 World")

    def test_detail_summed_when_no_world_total(self):
        rows = [row(826, "X", 458, 400, 20, p2=156), row(826, "X", 458, 500, 25, p2=702)]
        v = b.select(rows)[(826, "X", 458)]
        self.assertAlmostEqual(v["t"], 0.9)
        self.assertEqual(v["usd"], 45)
        self.assertEqual(v["basis"], "partner2 detail summed")

    def test_breakdown_rows_ignored(self):
        rows = [row(826, "X", 458, 1000, 50), row(826, "X", 458, 999, 49, mot=2100),
                row(826, "X", 458, 999, 49, customs="C01")]
        self.assertAlmostEqual(b.select(rows)[(826, "X", 458)]["t"], 1.0)

    def test_world_partner_self_trade_and_reexports_left_out(self):
        rows = [row(826, "X", 0, 9e6, 1), row(826, "X", 826, 5, 1), row(826, "RX", 458, 5, 1)]
        self.assertEqual(b.select(rows), {})

    def test_views_never_added_and_oriented(self):
        rows = [row(826, "X", 792, 2000, 10), row(792, "M", 826, 3000, 12, est=True)]
        routes = b.routes_from(b.select(rows))
        self.assertIn([0, 826, 792, 2.0, 10, 0], routes)
        self.assertIn([1, 826, 792, 3.0, 12, 1], routes)
        self.assertEqual(len(routes), 2)

    def test_padded_codes_count_as_totals(self):
        self.assertAlmostEqual(b.select([row(156, "M", 840, 3000, 9, mos="0 ")])[(156, "M", 840)]["t"], 3.0)

    def test_income_group_follows_world_bank_year(self):
        hist = {"years": [1987, 2025], "groups": {"CHN": {"2009": "LMC", "2010": "UMC"}, "VEN": {"2019": "UMC"}}}
        c = {"156": ["CHN", "China", "UMC", "156"], "862": ["VEN", "Venezuela", "HIC", "862"],
             "490": ["S19", "Taiwan", "HIC", "158"]}
        b.apply_income(c, hist, 2009)
        self.assertEqual(c["156"][2], "LMC")
        self.assertEqual(c["862"][2], "NS")
        self.assertEqual(c["490"][2], "HIC")
        self.assertEqual(c["156"][3], "156")

    def test_qty_used_when_net_weight_missing(self):
        r = row(826, "X", 458, None, 10)
        r["qty"] = 2500
        self.assertAlmostEqual(b.select([r])[(826, "X", 458)]["t"], 2.5)


class Mixed(unittest.TestCase):
    def test_codes_summed_and_views_kept_apart(self):
        rows = []
        for code, kg in (("854931", 1000), ("854939", 3000)):
            r = row(826, "X", 458, kg, 10)
            r["cmdCode"] = code
            rows.append(r)
        r = row(458, "M", 826, 5000, 30)
        r["cmdCode"] = "854931"
        rows.append(r)
        out, _ = b.mixed_streams(rows)
        self.assertIn([0, 826, 458, 4.0, 20, 0], out["weee"])
        self.assertIn([1, 826, 458, 5.0, 30, 0], out["weee"])
        self.assertEqual(out["paper"], [])


def sel(t, usd, est=False):
    return {"t": t, "usd": usd, "est": est, "basis": "partner2 World"}


class Cleaning(unittest.TestCase):
    def base(self):
        # Twenty ordinary routes at 500 US$/t in each direction set the medians.
        s = {}
        for i in range(20):
            s[(100 + i, "X", 900)] = sel(10, 5000)
            s[(100 + i, "M", 901)] = sel(10, 5000)
        return s

    def test_missing_weight_uses_partner_then_median(self):
        s = self.base()
        s[(1, "X", 2)] = sel(0, 10000)
        s[(2, "M", 1)] = sel(30, 15000)
        s[(3, "X", 4)] = sel(0, 10000)
        changes, med = b.clean(s)
        self.assertEqual(s[(1, "X", 2)]["t"], 30)
        self.assertAlmostEqual(s[(3, "X", 4)]["t"], 20)
        self.assertEqual(s[(3, "X", 4)]["est"], 2)
        self.assertEqual(sorted(c["rule"] for c in changes), ["A", "A"])

    def test_out_of_range_takes_partner_weight_only_if_partner_in_range(self):
        s = self.base()
        s[(1, "X", 2)] = sel(10000, 50000)   # 5 US$/t
        s[(2, "M", 1)] = sel(100, 52000)     # in range
        s[(3, "X", 4)] = sel(10000, 50000)   # 5 US$/t, no partner report
        changes, _ = b.clean(s)
        self.assertEqual(s[(1, "X", 2)]["t"], 100)
        self.assertEqual(s[(1, "X", 2)]["usd"], 50000)
        self.assertEqual(s[(3, "X", 4)]["t"], 10000)
        self.assertEqual({c["key"]: c["rule"] for c in changes}, {(1, "X", 2): "B", (3, "X", 4): "C"})

    def test_gross_error_reestimated_from_value(self):
        s = self.base()
        s[(5, "M", 6)] = sel(2_000_000, 2_000_000)   # 1 US$/t, no partner report
        changes, _ = b.clean(s)
        self.assertAlmostEqual(s[(5, "M", 6)]["t"], 4000)
        self.assertEqual(s[(5, "M", 6)]["est"], 2)
        self.assertEqual([c["rule"] for c in changes], ["D"])

    def test_listed_comtrade_estimates_replaced(self):
        s = self.base()
        s[(156, "M", 2)] = dict(sel(120, 48000), est=True)   # Comtrade estimate, in range
        s[(2, "X", 156)] = sel(100, 50000)
        s[(156, "M", 3)] = dict(sel(50, 20000), est=True)    # no partner report
        s[(156, "M", 4)] = sel(30, 15000)                    # reported, left alone
        s[(344, "X", 5)] = dict(sel(10, 3000), est=True)
        changes, _ = b.clean(s, replace_est={(156, "M"): "partner", (344, "X"): 300.0})
        self.assertEqual(s[(156, "M", 2)]["t"], 100)
        self.assertAlmostEqual(s[(156, "M", 3)]["t"], 40)
        self.assertEqual(s[(156, "M", 4)]["t"], 30)
        self.assertAlmostEqual(s[(344, "X", 5)]["t"], 10)
        self.assertEqual(s[(156, "M", 2)]["est"], 2)
        self.assertEqual(sorted(c["rule"] for c in changes), ["E", "E", "E"])

    def test_reviewed_record_reestimated_from_value(self):
        s = self.base()
        s[(699, "M", 899)] = sel(100000, 2_000_000)   # 20 US$/t, reviewed as a mistake
        s[(887, "X", 704)] = sel(100000, 2_000_000)   # same price, not reviewed
        changes, _ = b.clean(s, decisions={(699, "M", 899): "weight_from_value"})
        self.assertAlmostEqual(s[(699, "M", 899)]["t"], 4000)
        self.assertEqual(s[(699, "M", 899)]["est"], 2)
        self.assertEqual(s[(887, "X", 704)]["t"], 100000)
        self.assertEqual({c["key"]: c["rule"] for c in changes}, {(699, "M", 899): "F", (887, "X", 704): "C"})

    def test_reviewed_record_left_as_reported(self):
        s = self.base()
        s[(842, "X", 156)] = sel(500, 25_000_000)     # 50,000 US$/t: rule D without the review
        s[(242, "X", 490)] = sel(0, 5_000_000)        # no weight: rule A without the review
        s[(699, "X", 156)] = sel(500, 25_000_000)     # same price, not reviewed
        changes, _ = b.clean(s, decisions={(842, "X", 156): "as_reported", (242, "X", 490): "as_reported"})
        self.assertEqual((s[(842, "X", 156)]["t"], s[(242, "X", 490)]["t"]), (500, 0))
        self.assertEqual([c["key"] for c in changes], [(699, "X", 156)])

    def test_reviewed_record_takes_the_partners_reported_weight(self):
        s = self.base()
        s[(842, "X", 156)] = sel(100_000, 40_000_000)  # in range, so no rule would touch it
        s[(156, "M", 842)] = sel(435, 36_000_000)
        b.clean(s, decisions={(842, "X", 156): "partner_weight", (156, "M", 842): "as_reported"})
        self.assertEqual((s[(842, "X", 156)]["t"], s[(842, "X", 156)]["est"]), (435, 2))
        self.assertEqual(s[(156, "M", 842)]["t"], 435)

    def test_record_decisions_listed_for_their_year(self):
        d = b.record_decisions(2009)
        self.assertEqual(d.get((699, "M", 899)), "weight_from_value")
        self.assertNotIn((699, "M", 899), b.record_decisions(2010))
        ref = json.loads((b.REF / "record_decisions.json").read_text(encoding="utf-8"))
        for g in ref["groups"]:
            self.assertIn(g["action"], ("weight_from_value", "keep", "as_reported", "partner_weight"))
            self.assertTrue(g["agreed"] and g["reason"], g["id"])

    def test_in_range_records_untouched(self):
        s = self.base()
        before = {k: dict(v) for k, v in s.items()}
        changes, _ = b.clean(s)
        self.assertEqual(changes, [])
        self.assertEqual(s, before)


class SiteData(unittest.TestCase):
    def test_published_files_have_expected_shape(self):
        man = json.load(open(ROOT / "site" / "data" / "manifest.json"))
        self.assertIn(man["latest"], man["years"])
        for y in man["years"]:
            d = json.load(open(ROOT / "site" / "data" / f"plastic_{y}.json"))
            self.assertEqual(d["meta"]["year"], y)
            self.assertGreater(len(d["routes"]), 300)
            for r in d["routes"][:50]:
                self.assertEqual(len(r), 6)
                self.assertIn(r[0], (0, 1))
                self.assertIn(str(r[1]), d["countries"])
                self.assertIn(str(r[2]), d["countries"])
            for k in ("un", "unsub", "wb", "oecd"):
                self.assertIn(k, d["schemes"])

    def test_trend_files_keep_views_apart(self):
        man = json.load(open(ROOT / "site" / "data" / "manifest.json"))
        for f in (ROOT / "site" / "data").glob("trends*.json"):
            t = json.load(open(f))
            self.assertEqual(t["years"], man["years"])
            for v in ("0", "1"):
                flows = t["income_flows"][v]
                self.assertEqual(len(flows), len(t["years"]))
                for i, m in enumerate(flows):
                    self.assertAlmostEqual(sum(map(sum, m)), t["world"][v]["t"][i], delta=len(t["groups"]) ** 2)

    def test_flow_files_match_trend_totals(self):
        data = ROOT / "site" / "data"
        for f in data.glob("flows*.json"):
            fl = json.load(open(f))
            tr = json.load(open(data / f.name.replace("flows", "trends")))
            self.assertEqual(fl["years"], tr["years"])
            self.assertEqual(len(fl["codes"]), len(fl["names"]))
            self.assertTrue(all(len(s) == len(fl["years"]) for s in fl["inc"]))
            for k, regs in fl["regions"].items():
                self.assertEqual(len(regs), len(fl["codes"]))
            for v in ("0", "1"):
                for i, a in enumerate(fl["flows"][v]):
                    self.assertEqual(len(a) % 4, 0)
                    n = len(a) // 4
                    self.assertAlmostEqual(sum(a[2::4]), tr["world"][v]["t"][i], delta=n * 0.5 + 1)

    def test_completeness_counts_add_up(self):
        c = json.load(open(ROOT / "site" / "data" / "completeness.json"))
        for i, y in enumerate(c["years"]):
            if c["universe"][i] is None:
                continue
            self.assertEqual(c["both"][i] + c["x_only"][i] + c["m_only"][i] + c["none"][i], c["universe"][i])
            for v in ("0", "1"):
                self.assertLessEqual(c["partner_only_t"][v][i], c["total_t"]["1" if v == "0" else "0"][i])
                # how each year was built: annual + months filed + modelled rest of year = all tonnes from
                # reports; imputed by method adds up
                b = c["built_t"][v]
                self.assertAlmostEqual(b["annual"][i] + b["monthly"][i] + b["scaled"][i], c["total_t"][v][i], delta=3)
                self.assertAlmostEqual(b["partner"][i] + b["line"][i] + b["trend"][i], c["imputed_t"][v][i], delta=3)
        self.assertEqual(len(c["sources"]), len(c["years"]))
        for s in c["sources"]:
            self.assertTrue(set(s["national"]) <= set(c["source_names"]))
        d = json.load(open(ROOT / "site" / "data" / f"plastic_{c['years'][-1]}.json"))
        self.assertTrue(set(d["reporting"]["X"]) <= set(d["reporting"]["universe"]))

    def test_coverage_by_hs_code(self):
        """One coverage file per stream's HS codes, listed in completeness_hs.json, counts adding up."""
        idx = json.load(open(ROOT / "site" / "data" / "completeness_hs.json"))["keys"]
        self.assertIn("fe", idx)
        self.assertNotIn("hardrubber", idx)
        for k in idx:
            c = json.load(open(ROOT / "site" / "data" / f"completeness_hs_{k}.json"))
            self.assertTrue((ROOT / "site" / "data" / f"completeness_hs_{k}.csv").exists(), k)
            for i, u in enumerate(c["universe"]):
                if u is not None:
                    self.assertEqual(c["both"][i] + c["x_only"][i] + c["m_only"][i] + c["none"][i], u, k)


if __name__ == "__main__":
    unittest.main()
