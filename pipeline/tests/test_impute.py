import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "pipeline"))
import build_trends as bt  # noqa: E402
import model_part_year as mp  # noqa: E402
from impute import LINE, PARTNER, TREND, impute  # noqa: E402

U = {"1", "2", "3", "4"}


class Impute(unittest.TestCase):
    def test_partner_fill_scaled_by_own_ratio_and_views_kept_apart(self):
        # Year 0: country 1 exports 100 to 2; importer 2 records 80 from 1 (ratio 1.25).
        # Year 1: country 1 files nothing; importer 2 records 40 from it.
        y0 = [[0, 1, 2, 100, 1000, 0], [1, 1, 2, 80, 900, 0]]
        y1 = [[1, 1, 2, 40, 450, 0]]
        imp = impute([2020, 2021], [y0, y1], [U, U])
        self.assertEqual(imp[0], [])
        self.assertEqual(len(imp[1]), 1)
        v, ex, rc, t, usd, how = imp[1][0]
        self.assertEqual((v, ex, rc, how), (0, 1, 2, PARTNER))
        self.assertAlmostEqual(t, 50)
        self.assertAlmostEqual(usd, 500)
        # The importers' view is reported and gets nothing added.
        self.assertFalse([r for r in imp[1] if r[0] == 1])

    def test_ratio_clipped(self):
        y0 = [[0, 1, 2, 1000, 1000, 0], [1, 1, 2, 10, 1000, 0]]
        y1 = [[1, 1, 2, 10, 1000, 0]]
        self.assertAlmostEqual(impute([1, 2], [y0, y1], [U, U])[1][0][3], 20)

    def test_short_gap_filled_on_straight_line(self):
        y0 = [[0, 1, 3, 100, 100, 0]]
        y2 = [[0, 1, 3, 300, 300, 0]]
        imp = impute([1, 2, 3], [y0, [], y2], [U, U, U])
        r = [x for x in imp[1] if x[0] == 0]
        self.assertEqual(r, [[0, 1, 3, 200, 200, LINE]])

    def test_trend_is_the_fallback(self):
        # Country 1 last reported a year ago; reporters that filed both years fell by half.
        y0 = [[0, 1, 3, 100, 100, 0], [0, 2, 4, 1000, 1000, 0]]
        y1 = [[0, 2, 4, 500, 500, 0]]
        imp = impute([1, 2], [y0, y1], [U, U])
        r = [x for x in imp[1] if x[0] == 0 and x[1] == 1]
        self.assertEqual(r, [[0, 1, 3, 50, 50, TREND]])

    def test_economy_that_filed_without_the_stream_is_not_carried_forward(self):
        # As above, but country 1 filed a return in year 2 with none of this stream.
        y0 = [[0, 1, 3, 100, 100, 0], [0, 2, 4, 1000, 1000, 0]]
        y1 = [[0, 2, 4, 500, 500, 0]]
        filed = [({"1", "2"}, set()), ({"1", "2"}, set())]
        self.assertEqual([r for r in impute([1, 2], [y0, y1], [U, U], filed)[1] if r[1] == 1], [])
        # What a partner recorded with it still counts.
        y1 = [[1, 1, 3, 40, 40, 0]]
        r = [x for x in impute([1, 2], [y0, y1], [U, U], filed)[1] if x[0] == 0]
        self.assertEqual(r, [[0, 1, 3, 40, 40, PARTNER]])

    def test_token_report_does_not_keep_out_partners_reports(self):
        # Country 1 reports 5 t to country 2 (0.5%); countries 3 and 4 record 700 and 300 from it.
        y = [[0, 1, 2, 5, 50, 0], [1, 1, 2, 8, 80, 0], [1, 1, 3, 700, 7000, 0], [1, 1, 4, 300, 3000, 0]]
        filed = [({"1"}, {"2", "3", "4"})]
        r = [x for x in impute([1], [y], [U], filed)[0] if x[0] == 0]
        # Its own report of the route to country 2 stays, and the token is no source for the scaling.
        self.assertEqual(r, [[0, 1, 3, 700, 7000, PARTNER], [0, 1, 4, 300, 3000, PARTNER]])

    def test_report_of_one_percent_or_more_is_kept_as_the_whole_return(self):
        y = [[0, 1, 2, 10, 50, 0], [1, 1, 3, 1000, 7000, 0]]
        self.assertEqual([x for x in impute([1], [y], [U], [({"1"}, {"3"})])[0] if x[0] == 0], [])

    def test_token_year_is_no_source_and_is_not_carried_over(self):
        # Year 0 is a token (4 t of 1,000 t, reported at half its partner's 8 t); year 1 has no report.
        y0 = [[0, 1, 2, 4, 40, 0], [1, 1, 2, 8, 80, 0], [1, 1, 3, 992, 9920, 0]]
        y1 = [[1, 1, 3, 100, 1000, 0]]
        r = [x for x in impute([1, 2], [y0, y1], [U, U])[1] if x[0] == 0]
        self.assertEqual(r, [[0, 1, 3, 100, 1000, PARTNER]])

    def test_report_with_a_value_but_no_weight_is_not_a_token(self):
        y = [[0, 1, 2, 0, 5000, 0], [1, 1, 3, 1000, 7000, 0]]
        self.assertEqual([x for x in impute([1], [y], [U])[0] if x[0] == 0], [])
        y[0][4] = 5
        self.assertEqual(len([x for x in impute([1], [y], [U])[0] if x[0] == 0]), 1)

    def test_modelled_year_is_no_source_for_a_reported_one(self):
        y1 = [[0, 1, 3, 900, 900, 0]]
        self.assertEqual(impute([2025, 2026], [[], y1], [U, U], None, {2026})[0], [])
        self.assertEqual(len(impute([2025, 2026], [y1, []], [U, U], None, {2026})[1]), 1)

    def test_no_imputed_routes_while_a_code_was_out_of_use(self):
        # Sawdust: ten reporters a year, one while HS 2012 put it in another code. Ships: a small year
        # with the usual number of reporters stays.
        full = [[0, k, 99, 100, 1, 0] for k in range(10)]
        per = [(full, {}), ([[0, 1, 99, 5, 1, 0]], {}), (full, {})]
        self.assertEqual([len(x) for x in bt.in_use(per, [[1], [1], [1]])], [1, 0, 1])
        per[1] = ([[0, k, 99, 1, 1, 0] for k in range(10)], {})
        self.assertEqual([len(x) for x in bt.in_use(per, [[1], [1], [1]])], [1, 1, 1])

    def test_outside_universe_not_filled(self):
        y0 = [[1, 9, 2, 40, 450, 0]]
        self.assertEqual(impute([1], [y0], [U])[0], [])

    def test_default_year_skips_incomplete_latest(self):
        comp = {"years": [1, 2, 3, 4], "none": [40, 41, 40, 70],
                "total_t": {"0": [100] * 4, "1": [100] * 4},
                "partner_only_t": {"0": [1, 1, 1, 1], "1": [1, 1, 1, 12]}}
        self.assertEqual(bt.default_year(comp), 3)

    def test_site_imputed_files_match_completeness(self):
        c = json.load(open(ROOT / "site" / "data" / "completeness.json"))
        m = json.load(open(ROOT / "site" / "data" / "manifest.json"))
        self.assertIn(m["default"], m["years"])
        y = c["years"][-2]
        d = json.load(open(ROOT / "site" / "data" / f"imputed_{y}.json"))
        self.assertAlmostEqual(sum(r[3] for r in d["plastic"] if r[0] == 0), c["imputed_t"]["0"][-2], delta=1)


def mrow(rep, flow, par, kg, usd, period):
    return {"reporterCode": rep, "flowCode": flow, "partnerCode": par, "partner2Code": 0, "customsCode": "C00",
            "motCode": "0", "mosCode": "0", "netWgt": kg, "isNetWgtEstimated": False, "primaryValue": usd,
            "qty": None, "qtyUnitAbbr": "kg", "period": period}


class PartYear(unittest.TestCase):
    def test_months_scaled_by_last_years_pattern(self):
        # Last year: Jan 10 t, full year 40 t -> scale 4. This year: Jan 12 t.
        prev_m = [mrow(1, "X", 2, 10000, 10, "202501")]
        prev_a = [mrow(1, "X", 2, 40000, 40, "2025")]
        cur = [mrow(1, "X", 2, 12000, 12, "202601")]
        rows, filed, scale = mp.model(cur, prev_m, prev_a)
        self.assertEqual(rows[0]["netWgt"], 48000)
        self.assertEqual(rows[0]["primaryValue"], 48)
        self.assertEqual(filed, {"1X": ["01"]})
        self.assertEqual(scale, {"1X": 4.0})

    def test_naive_scale_without_last_year(self):
        cur = [mrow(1, "M", 2, 1000, 5, "2026%02d" % m) for m in (1, 2, 3)]
        rows, _, _ = mp.model(cur, [], None)
        self.assertEqual(rows[0]["netWgt"], 12000)

    def test_national_months_fill_what_comtrade_lacks(self):
        import tempfile
        iso = {"FRA": (251, "France"), "TUR": (792, "Türkiye"), "DEU": (276, "Germany")}
        cur = [dict(mrow(276, "X", 792, 1000, 200, "202601"), cmdCode="3915")]
        nat = [  # Germany January overlaps Comtrade (sets the rate: 200 US$ for 100 EUR)
            {"source": "comext", "reporterISO": "DEU", "partnerISO": "TUR", "flow": "X", "cmd": "391590",
             "period": "202601", "kg": 1000, "value": 100, "currency": "EUR"},
            {"source": "comext", "reporterISO": "DEU", "partnerISO": "TUR", "flow": "X", "cmd": "391510",
             "period": "202602", "kg": 500, "value": 30, "currency": "EUR"},
            {"source": "comext", "reporterISO": "DEU", "partnerISO": "TUR", "flow": "X", "cmd": "391520",
             "period": "202602", "kg": 500, "value": 20, "currency": "EUR"},
            {"source": "comext", "reporterISO": "FRA", "partnerISO": "TUR", "flow": "X", "cmd": "391590",
             "period": "202601", "kg": 3000, "value": 50, "currency": "EUR"},
            {"source": "comext", "reporterISO": "FRA", "partnerISO": "XX", "flow": "X", "cmd": "391590",
             "period": "202601", "kg": 9, "value": 9, "currency": "EUR"},
        ]
        with tempfile.TemporaryDirectory() as d:
            for per in ("202601", "202602"):
                Path(d, f"comext_{per}.json").write_text(json.dumps([r for r in nat if r["period"] == per]))
            loaded = mp.load_national(2026, ["3915"], iso, Path(d))
        rows, used = mp.supplement(cur, loaded, iso)
        added = {(r["reporterCode"], r["period"]): r for r in rows if r.get("source")}
        self.assertEqual(set(added), {(276, "202602"), (251, "202601")})   # Germany's January kept from Comtrade
        self.assertEqual(added[(276, "202602")]["netWgt"], 1000)          # HS6 rows summed to HS 3915
        self.assertAlmostEqual(added[(276, "202602")]["primaryValue"], 100)  # 50 EUR at 2 US$ per EUR (nearest month)
        self.assertEqual(used["comext"]["reporter_flows"], 2)
        rows, filed, _ = mp.model(rows, [], None)
        self.assertEqual(filed, {"276X": ["01", "02"], "251X": ["01"]})

    def test_taiwan_matched_to_comtrade_other_asia(self):
        iso = {"KOR": (410, "Rep. of Korea"), "S19": (490, "Other Asia, nes")}
        nat = [{"source": "kcs", "reporterISO": "KOR", "partnerISO": "TWN", "partnerName": "TW", "flow": "X",
                "cmd": "470710", "period": "202609", "kg": 7572820, "value": 917000, "currency": "USD"}]
        with tempfile.TemporaryDirectory() as d:
            Path(d, "kcs_202609.json").write_text(json.dumps(nat))
            loaded = mp.load_national(2026, ["4707"], iso, Path(d))
        self.assertEqual(list(loaded), [("kcs", 410, "X", 490, "4707", "202609")])
        self.assertEqual(list(loaded.values())[0][3], "S19")

    def test_several_codes_modelled_apart(self):
        cur = [dict(mrow(1, "X", 2, 1000, 5, "202601"), cmdCode="4707"),
               dict(mrow(1, "X", 2, 2000, 5, "202601"), cmdCode="4004"),
               dict(mrow(1, "X", 2, 2000, 5, "202602"), cmdCode="4004")]
        rows, filed, scale = mp.model_codes(cur, [], None)
        # Code 4707 traded in January only, but the reporter filed February too: two months, not one
        self.assertEqual({r["cmdCode"]: r["netWgt"] for r in rows}, {"4707": 6000, "4004": 24000})
        self.assertEqual(filed, {"4004:1X": ["01", "02"], "4707:1X": ["01", "02"]})
        self.assertEqual(scale, {"4004:1X": 6.0, "4707:1X": 6.0})

    def test_months_filed_without_trade_count(self):
        # Fiji filed January to August and traded this code in July only: 12 / 8, not 12 / 1
        cur = [mrow(242, "X", 490, 1000, 5, "202607")]
        ms = {(242, "X"): {f"{m:02d}" for m in range(1, 9)}}
        rows, filed, scale = mp.model(cur, [], None, None, ms, {})
        self.assertEqual(scale, {"242X": 1.5})
        self.assertEqual(rows[0]["netWgt"], 1500)
        self.assertEqual(len(filed["242X"]), 8)

    def test_last_year_month_without_trade_is_zero(self):
        # Last year: filed all 12 months, traded in January (100 t) and December (300 t). This year
        # January and February are filed: the year is 400 / 100 times them.
        prev = [mrow(1, "X", 2, 100000, 5, "202501"), mrow(1, "X", 2, 300000, 5, "202512")]
        annual = [mrow(1, "X", 2, 400000, 10, "2025")]
        year = {(1, "X"): {f"{m:02d}" for m in range(1, 13)}}
        _, _, scale = mp.model([mrow(1, "X", 2, 50000, 5, "202601")], prev, annual, None,
                               {(1, "X"): {"01", "02"}}, year)
        self.assertEqual(scale, {"1X": 4.0})

    def test_months_filed_from_comtrade_and_national_lists(self):
        iso = {"DEU": (276, "Germany"), "TUR": (792, "Türkiye")}
        with tempfile.TemporaryDirectory() as d:
            Path(d, "comtrade_months_2026.json").write_text(json.dumps({"months": {"276": ["01", "02"]}}))
            Path(d, "national").mkdir()
            Path(d, "national", "comext_202603.json").write_text(json.dumps(
                [{"reporterISO": "DEU", "flow": "X", "cmd": "470710"}]))
            got = mp.months_filed([mrow(792, "M", 276, 1, 1, "202604")], 2026, iso, Path(d))
        self.assertEqual(dict(got), {(276, "X"): {"01", "02", "03"}, (276, "M"): {"01", "02"}, (792, "M"): {"04"}})

    def test_an_office_month_counts_only_for_codes_it_was_asked_for(self):
        iso = {"DEU": (276, "Germany")}
        with tempfile.TemporaryDirectory() as d:
            Path(d, "comtrade_months_2026.json").write_text(json.dumps({"months": {"276": ["01", "02"]}}))
            Path(d, "national").mkdir()
            for m, asked in (("03", "4707,2618"), ("04", "4707"), ("05", None)):
                Path(d, "national", f"comext_2026{m}.json").write_text(json.dumps(
                    [{"source": "comext", "reporterISO": "DEU", "flow": "X", "cmd": "470710"}]))
                if asked:
                    Path(d, "national", f"comext_2026{m}.codes").write_text(asked)
            get = lambda c: mp.months_filed([], 2026, iso, Path(d), code=c)[(276, "X")]
            self.assertEqual(get("470790"), {"01", "02", "03", "04"})   # asked for, no trade
            self.assertEqual(get("470710"), {"01", "02", "03", "04", "05"})
            self.assertEqual(get("4707"), {"01", "02", "03", "04", "05"})
            self.assertEqual(get("261800"), {"01", "02", "03"})         # not asked for in April

    def test_another_code_of_the_same_file_does_not_add_a_national_month(self):
        # supplement() puts the office's row for 7204.10 among the rows; 8104.20 was never downloaded from it
        rows = [dict(mrow(276, "X", 251, 10000, 5, "202608"), cmdCode="810420"),
                dict(mrow(276, "X", 251, 10000, 5, "202609"), cmdCode="720410", source="comext")]
        with tempfile.TemporaryDirectory() as d:
            get = lambda c: mp.months_filed(rows, 2026, {}, Path(d), code=c)[(276, "X")]
            self.assertEqual(get("810420"), {"08"})
            self.assertEqual(get("720410"), {"08", "09"})

    def test_months_can_be_given_by_code(self):
        cur = [dict(mrow(1, "X", 2, 10000, 5, "202601"), cmdCode=c) for c in ("261800", "470710")]
        _, _, scale = mp.model_codes(cur, [], None, None,
                                     lambda c: {(1, "X"): {"01", "02"} if c == "470710" else {"01"}}, lambda c: {})
        self.assertEqual(scale, {"261800:1X": 12.0, "470710:1X": 6.0})


if __name__ == "__main__":
    unittest.main()
