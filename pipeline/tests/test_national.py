import datetime as dt
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import fetch_national as n  # noqa: E402


class JsonStat(unittest.TestCase):
    def test_cells_decoded_row_major(self):
        js = {"id": ["partner", "indicators"], "size": [2, 2],
              "dimension": {"partner": {"category": {"index": {"MY": 0, "TR": 1}}},
                            "indicators": {"category": {"index": ["KG", "EUR"]}}},
              "value": {"0": 10, "3": 40}}
        cells = list(n.parse_jsonstat(js))
        self.assertIn(({"partner": "MY", "indicators": "KG"}, 10), cells)
        self.assertIn(({"partner": "TR", "indicators": "EUR"}, 40), cells)
        self.assertEqual(len(cells), 2)


class Rows(unittest.TestCase):
    def test_cn8_lines_summed_to_hs6(self):
        acc = {}
        n.add(acc, "hmrc", "GBR", "TUR", "Turkey", "X", "39152000", "202609", 1000, 50, "GBP")
        n.add(acc, "hmrc", "GBR", "TUR", "Turkey", "X", "39152010", "202609", 500, 25, "GBP")
        rows = n.rows_from(acc)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["cmd"], "391520")
        self.assertEqual(rows[0]["kg"], 1500)

    def test_exports_and_imports_kept_apart(self):
        acc = {}
        n.add(acc, "census", "USA", "MYS", "MALAYSIA", "X", "3915900000", "202609", 1, 1, "USD")
        n.add(acc, "census", "USA", "MYS", "MALAYSIA", "M", "3915900000", "202609", 1, 1, "USD")
        self.assertEqual(sorted(r["flow"] for r in n.rows_from(acc)), ["M", "X"])

    def test_codes(self):
        self.assertEqual(n.iso3_from_iso2("EL"), "GRC")
        self.assertEqual(n.iso3_from_name("Korea, South"), "KOR")
        self.assertEqual(n.iso3_from_name("TURKEY"), "TUR")

    def test_months_back(self):
        self.assertEqual(n.months_back(2, dt.date(2027, 1, 20)), ["2026-12", "2026-11"])


if __name__ == "__main__":
    unittest.main()


class KoreaCustoms(unittest.TestCase):
    ITEMS = [
        {"priodTitle": "총계", "expTtwg": "  29,700,138", "expUsdAmt": " 4,875", "impTtwg": " 26,031,575", "impUsdAmt": " 5,726"},
        {"priodTitle": "2026.09", "hsSgn": "470710", "cntyCd": "TW", "expTtwg": "   7,572,820", "expUsdAmt": "   917",
         "impTtwg": "      0", "impUsdAmt": "   0"},
        {"priodTitle": "2026.09", "hsSgn": "391590", "cntyCd": "HK", "expTtwg": "0", "expUsdAmt": "0",
         "impTtwg": "0", "impUsdAmt": "0"},
        {"priodTitle": "2026.09", "hsSgn": "391590", "cntyCd": "ZZ", "expTtwg": "1,000", "expUsdAmt": "1",
         "impTtwg": "0", "impUsdAmt": "0"},
    ]

    def test_total_and_empty_rows_dropped(self):
        rows = n.kcs_rows(self.ITEMS, "202609")
        self.assertEqual(sorted((r["partnerName"], r["flow"]) for r in rows), [("TW", "X"), ("ZZ", "X")])

    def test_units(self):
        tw = next(r for r in n.kcs_rows(self.ITEMS, "202609") if r["partnerName"] == "TW")
        self.assertEqual((tw["kg"], tw["value"], tw["currency"]), (7572820, 917000, "USD"))
        self.assertEqual((tw["reporterISO"], tw["partnerISO"], tw["cmd"], tw["source"]), ("KOR", "TWN", "470710", "kcs"))

    def test_other_months_ignored(self):
        self.assertEqual(n.kcs_rows(self.ITEMS, "202610"), [])


class HongKongCensus(unittest.TestCase):
    def item(self, sv, unit, figure, partner="CN", name="CHINESE MAINLAND", flow="M", period="202610"):
        return {"period": period, "code": "391590", "sv": sv, "unitEN": unit, "figure": figure,
                "flow": flow, "partner": partner, "partnerName": name}

    def test_value_and_weight_join_one_row(self):
        rows = n.hkcsd_rows([self.item("VCm", "HK$ '000", "5,603"), self.item("QCm", "KILOGRAM", "950212")], "202610")
        self.assertEqual(len(rows), 1)
        r = rows[0]
        self.assertEqual((r["kg"], r["value"], r["currency"]), (950212, 5603000, "HKD"))
        self.assertEqual((r["reporterISO"], r["partnerISO"], r["flow"], r["source"]), ("HKG", "CHN", "M", "hkcsd"))

    def test_quantity_not_in_kg_dropped(self):
        rows = n.hkcsd_rows([self.item("VCm", "HK$ '000", "10"), self.item("QCm", "NUMBER", "40")], "202610")
        self.assertEqual((rows[0]["kg"], rows[0]["value"]), (0, 10000))

    def test_other_months_ignored(self):
        self.assertEqual(n.hkcsd_rows([self.item("VCm", "HK$ '000", "10", period="202609")], "202610"), [])


class ThaiCommerce(unittest.TestCase):
    ITEMS = [
        {"year": "2025", "month": "5", "country_code": "US", "country_name_en": "U.S.A.",
         "quantity": "8561958.0000", "value_usd": "8416562.4971"},
        {"year": "2025", "month": "5", "country_code": "DE", "country_name_en": "GERMANY",
         "quantity": ".0000", "value_usd": ".0000"},
    ]

    def test_rows(self):
        acc = {}
        n.moc_rows(acc, self.ITEMS, "X", "391590", "202505", True)
        rows = n.rows_from(acc)
        self.assertEqual(len(rows), 1)   # partners with nothing in the month are skipped
        r = rows[0]
        self.assertEqual((r["reporterISO"], r["partnerISO"], r["flow"], r["cmd"], r["source"]),
                         ("THA", "USA", "X", "391590", "moc"))
        self.assertEqual((r["kg"], r["value"], r["currency"]), (8561958, 8416562.5, "USD"))

    def test_counts_not_in_kg_give_value_only(self):
        acc = {}
        n.moc_rows(acc, self.ITEMS, "M", "401220", "202505", False)
        self.assertEqual(n.rows_from(acc)[0]["kg"], 0)

    def test_other_months_ignored(self):
        acc = {}
        n.moc_rows(acc, self.ITEMS, "X", "391590", "202506", True)
        self.assertEqual(acc, {})


class SouthAfricanRevenue(unittest.TestCase):
    ITEMS = [
        {"TradeType": "Exports", "CountryOfOrigin": "ZA", "CountryOfDestination": "MZ",
         "CountryOfDestinationName": "Mozambique", "Tariff": "39151010", "StatisticalUnit": "KG",
         "YearMonth": "202605", "StatisticalQuantity": "39772.8", "CustomsValue": "239581"},
        {"TradeType": "Exports", "CountryOfOrigin": "ZA", "CountryOfDestination": "MZ",
         "CountryOfDestinationName": "Mozambique", "Tariff": "39151090", "StatisticalUnit": "KG",
         "YearMonth": "202605", "StatisticalQuantity": "100", "CustomsValue": "419"},
        {"TradeType": "Exports", "CountryOfOrigin": "ZA", "CountryOfDestination": "BW",
         "CountryOfDestinationName": "Botswana", "Tariff": "40122000", "StatisticalUnit": "U",
         "YearMonth": "202605", "StatisticalQuantity": "50", "CustomsValue": "9000"},
        {"TradeType": "Exports", "CountryOfOrigin": "ZA", "CountryOfDestination": "MZ",
         "CountryOfDestinationName": "Mozambique", "Tariff": "39011000", "StatisticalUnit": "KG",
         "YearMonth": "202605", "StatisticalQuantity": "500", "CustomsValue": "9000"},
    ]

    def test_rows(self):
        acc = {}
        n.sars_rows(acc, self.ITEMS, "X", "202605")
        rows = {(r["partnerISO"], r["cmd"]): r for r in n.rows_from(acc)}
        self.assertEqual(set(rows), {("MOZ", "391510"), ("BWA", "401220")})   # 3901 is not a waste code
        r = rows[("MOZ", "391510")]
        self.assertEqual((r["reporterISO"], r["flow"], r["source"], r["currency"]), ("ZAF", "X", "sars", "ZAR"))
        self.assertEqual((r["kg"], r["value"]), (39872.8, 240000))
        self.assertEqual(rows[("BWA", "401220")]["kg"], 0)   # counted in units, not kilograms

    def test_imports_by_origin(self):
        acc = {}
        item = dict(self.ITEMS[0], TradeType="Imports", CountryOfOrigin="CN", CountryOfOriginName="China")
        n.sars_rows(acc, [item], "M", "202605")
        self.assertEqual(n.rows_from(acc)[0]["partnerISO"], "CHN")

    def test_xlsx_rows(self):
        import io
        import zipfile
        ns = 'xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main"'
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as z:
            z.writestr("xl/sharedStrings.xml", f'<x:sst {ns}><x:si><x:t>Tariff</x:t></x:si>'
                       f'<x:si><x:t>CustomsValue</x:t></x:si><x:si><x:t>39151010</x:t></x:si></x:sst>')
            z.writestr("xl/worksheets/sheet.xml", f'<x:worksheet {ns}><x:sheetData>'
                       '<x:row r="1"><x:c r="A1" t="s"><x:v>0</x:v></x:c><x:c r="B1" t="s"><x:v>1</x:v></x:c></x:row>'
                       '<x:row r="2"><x:c r="A2" t="s"><x:v>2</x:v></x:c><x:c r="B2"><x:v>419</x:v></x:c></x:row>'
                       '</x:sheetData></x:worksheet>')
        self.assertEqual(n.xlsx_rows(buf.getvalue()), [{"Tariff": "39151010", "CustomsValue": "419"}])


class SingaporeStatistics(unittest.TestCase):
    VALUE = [
        {"hs2Products": "39 - PLASTICS & ARTICLES THEREOF", "hs4Products": "", "hs6Products": "", "hs8Products": "",
         "market": "WORLD", "tradeType": "EXPORTS", "period": "2026 Mar", "value": "835053"},
        {"hs8Products": "39151090 - OTHER WASTE PARINGS & SCRAP OF ETHYLENE POLYMERS (TNE)",
         "market": "MALAYSIA", "tradeType": "EXPORTS", "period": "2026 Mar", "value": "90"},
        {"hs8Products": "39151090 - OTHER WASTE PARINGS & SCRAP OF ETHYLENE POLYMERS (TNE)",
         "market": "MALAYSIA", "tradeType": "DOMESTIC EXPORTS", "period": "2026 Mar", "value": "90"},
        {"hs8Products": "39151090 - OTHER WASTE PARINGS & SCRAP OF ETHYLENE POLYMERS (TNE)",
         "market": "ASEAN", "tradeType": "EXPORTS", "period": "2026 Mar", "value": "90"},
        {"hs8Products": "39159010 - WASTE PARINGS & SCRAPS OF OTHER PLASTICS OF POLY(ETHYLENE TEREPHTHALATE) (TNE)",
         "market": "MAINLAND CHINA", "tradeType": "IMPORTS", "period": "2026 Mar", "value": "6"},
    ]
    QTY = [
        {"hs8Products": "39151090 - OTHER WASTE PARINGS & SCRAP OF ETHYLENE POLYMERS (TNE)",
         "market": "MALAYSIA", "tradeType": "EXPORTS", "period": "2026 Mar", "quantity": "186"},
        {"hs8Products": "40122000 - USED PNEUMATIC TYRES OF RUBBER (NMB)",
         "market": "MALAYSIA", "tradeType": "EXPORTS", "period": "2026 Mar", "quantity": "500"},
    ]

    def test_rows(self):
        acc = {}
        n.singstat_rows(acc, self.VALUE, "value", "3915", "202603")
        n.singstat_rows(acc, self.QTY, "quantity", "3915", "202603")
        rows = {(r["partnerISO"], r["flow"]): r for r in n.rows_from(acc)}
        # groups of markets, domestic exports (part of EXPORTS) and chapter subtotals are left out
        self.assertEqual(set(rows), {("MYS", "X"), ("CHN", "M")})
        r = rows[("MYS", "X")]
        self.assertEqual((r["reporterISO"], r["cmd"], r["source"], r["currency"]), ("SGP", "391510", "singstat", "SGD"))
        self.assertEqual((r["kg"], r["value"]), (186000, 90000))
        self.assertEqual(rows[("CHN", "M")]["cmd"], "391590")

    def test_counts_not_in_weight_skipped(self):
        acc = {}
        n.singstat_rows(acc, self.QTY, "quantity", "401220", "202603")
        self.assertEqual(acc, {})


class PhilippineStatistics(unittest.TestCase):
    COUNTRY = {"892": "Vietnam", "856": "Uk Of Great Britain And N. Ireland"}
    HS6 = {"1435": "391590"}

    def test_value_and_weight_tables_join(self):
        acc = {}
        n.psa_rows(acc, [{"key": ["1435", "892", "0", "6"], "values": ["2435"]},
                         {"key": ["1435", "856", "0", "6"], "values": [".."]}], "X", "value", self.HS6, self.COUNTRY, "202507")
        n.psa_rows(acc, [{"key": ["1435", "892", "0", "6"], "values": ["3103.5"]}], "X", "kg", self.HS6, self.COUNTRY, "202507")
        rows = n.rows_from(acc)
        self.assertEqual(len(rows), 1)
        r = rows[0]
        self.assertEqual((r["reporterISO"], r["partnerISO"], r["cmd"], r["source"]), ("PHL", "VNM", "391590", "psa"))
        self.assertEqual((r["kg"], r["value"], r["currency"]), (3103.5, 2435, "USD"))

    def test_psa_names(self):
        self.assertEqual(n.PSA_ISO["Uk Of Great Britain And N. Ireland"], "GBR")
        self.assertEqual(n.PSA_ISO["Korea, Republic Of"], "KOR")


class TurkStat(unittest.TestCase):
    def test_partner_names_map_to_iso3(self):
        for name, iso in (("Almanya", "DEU"), ("Birleşik Krallık", "GBR"), ("ABD", "USA"),
                          ("Hollanda", "NLD"), ("BAE", "ARE"), ("Güney Kore", "KOR")):
            self.assertEqual(n.TUIK_ISO.get(name), iso)

    def test_free_zones_and_confidential_have_no_iso3(self):
        self.assertIsNone(n.TUIK_ISO.get("Gizli Ülke"))
        self.assertIsNone(n.TUIK_ISO.get("Mersin Serbest Bölgesi"))

    def test_flows(self):
        self.assertEqual(n.TUIK_FLOW, {"İhracat": "X", "İthalat": "M"})
