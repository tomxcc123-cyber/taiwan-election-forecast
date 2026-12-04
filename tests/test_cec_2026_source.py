import json
import tempfile
import unittest
from pathlib import Path
from zipfile import ZipFile
from scripts.inspect_cec_2026_archive import inspect
from scripts.reconcile_cec_2026_profiles import reconcile

ROOT=Path(__file__).resolve().parents[1]
class TestOfficialSource(unittest.TestCase):
    def test_inventory(self):
        with tempfile.TemporaryDirectory() as t:
            p=Path(t)/"test.zip"
            with ZipFile(p,"w") as z: z.writestr("table.csv","a,b\n1,2\n")
            r=inspect(p)
            self.assertEqual(r["member_count"],1)
            self.assertEqual(r["status"],"inventory_only_no_verified_results")
            with ZipFile(p,"w") as z: z.writestr("../bad.csv","a,b")
            with self.assertRaises(ValueError): inspect(p)
    def test_reconcile(self):
        d=json.loads((ROOT/"data/cec-2026-observed.json").read_text(encoding="utf-8"))
        c=next(c for c in d["counties"] if c["name"]=="新北市")
        row={"county":c["name"],**{k:str(c[k]) for k in ("electorate","valid_votes","invalid_votes","ballots_cast")},"source_url":c["profile_source"],"source_locator":"page 1","source_sha256":"a"*64}
        r=reconcile(d,[row])
        self.assertEqual(r["matched_count"],1)
        self.assertEqual(r["status"],"blocked")
        self.assertEqual(len(r["missing"]),21)
        r=reconcile(d,[dict(row,invalid_votes="0")])
        self.assertEqual(r["matched_count"],0)
        self.assertTrue(r["errors"])
        self.assertTrue(reconcile(d,[row,row])["errors"])
if __name__=="__main__": unittest.main()
