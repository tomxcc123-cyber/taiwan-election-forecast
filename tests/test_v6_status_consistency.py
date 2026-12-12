"""Ensure the V6 status does not contradict the stored roster audit."""
import json
import unittest
from pathlib import Path

DATA = Path(__file__).resolve().parents[1] / "data"


class V6StatusConsistencyTests(unittest.TestCase):
    def test_roster_status_requires_matching_audit_and_preserves_limit(self):
        status = json.loads((DATA / "cec-2026-source-status.json").read_text(encoding="utf-8"))
        audit = json.loads((DATA / status["roster_evidence"]).read_text(encoding="utf-8"))
        components = status["component_status"]
        summary = audit["summary"]
        self.assertEqual(components["internal_roster_reconciliation"], "completed")
        self.assertEqual(summary["matched_candidates"], summary["official_candidates"])
        self.assertEqual(summary["matched_counties"], summary["counties"])
        self.assertEqual(components["official_candidate_qualification_documents"], "not_individually_verified")
        self.assertEqual(audit["official_announcement_status"], "index_located_document_not_individually_verified")
        coverage = status["coverage"]
        self.assertEqual(coverage["verified_profiles"] + coverage["missing_profiles"], coverage["candidate_results"])
        self.assertEqual(components["independent_county_profiles"], "partial")


if __name__ == "__main__":
    unittest.main()
