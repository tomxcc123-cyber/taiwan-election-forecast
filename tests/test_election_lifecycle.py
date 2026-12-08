import json
import tempfile
import unittest
from datetime import datetime
from pathlib import Path

from model.election_lifecycle import lifecycle, snapshot_category
from scripts.archive_forecast import archive

ROOT = Path(__file__).resolve().parents[1]
CONFIG = json.loads((ROOT / 'config.json').read_text(encoding='utf-8'))


def at(value):
    return datetime.fromisoformat(value)


class LifecycleTests(unittest.TestCase):
    def test_boundaries_and_timezone_are_explicit(self):
        self.assertEqual(lifecycle(CONFIG, at('2026-11-17T18:59:59+08:00')), 'pre_election')
        self.assertEqual(lifecycle(CONFIG, at('2026-11-17T19:00:00+08:00')), 'publication_pause')
        self.assertEqual(lifecycle(CONFIG, at('2026-11-28T16:00:00+08:00')), 'completed')
        self.assertEqual(lifecycle({**CONFIG, 'publication_pause_end': '2026-11-28T12:00:00+08:00'},
                                   at('2026-11-28T13:00:00+08:00')), 'publication_pause')
        self.assertEqual(lifecycle({**CONFIG, 'lifecycle_override': 'archived'}, at('2026-12-08T00:00:00+08:00')), 'archived')
        self.assertEqual(lifecycle({**CONFIG, 'lifecycle_override': 'future_research'}, at('2026-12-08T00:00:00+08:00')), 'future_research')
        with self.assertRaises(ValueError):
            lifecycle(CONFIG, at('2026-12-08T00:00:00'))

    def test_existing_post_election_record_is_classified_without_mutation(self):
        snapshot = {'generated_at': '2026-12-01T00:00:00+08:00', 'fingerprint': 'unchanged'}
        before = snapshot.copy()
        self.assertEqual(snapshot_category(snapshot, CONFIG), 'post_election_generated')
        self.assertEqual(snapshot, before)

    def test_completed_election_leaves_archives_unchanged_even_if_artifact_exists(self):
        with tempfile.TemporaryDirectory() as folder:
            model, history = Path(folder)/'model.json', Path(folder)/'history.json'
            model.write_text('{"generated_at":"2026-12-01T00:00:00+08:00"}', encoding='utf8')
            original = b'{"schema_version":1,"snapshots":[]}\n'
            history.write_bytes(original)
            archive(model, history, now=at('2026-12-08T00:00:00+08:00'), config=CONFIG)
            self.assertEqual(history.read_bytes(), original)

    def test_no_backfill_of_post_cutoff_product_and_no_old_archive_truncation(self):
        with tempfile.TemporaryDirectory() as folder:
            model, history = Path(folder)/'model.json', Path(folder)/'history.json'
            saved = [{'fingerprint': str(i), 'generated_at': '2026-01-01T00:00:00+08:00'} for i in range(181)]
            history.write_text(json.dumps({'schema_version': 1, 'snapshots': saved}), encoding='utf8')
            product = {'generated_at': '2026-11-17T19:00:00+08:00', 'fingerprint': 'new',
                       'model_version': 'x', 'poll_audit': [],
                       'counties': [{'name': str(i), 'race_id': str(i), 'candidates': []} for i in range(22)]}
            model.write_text(json.dumps(product), encoding='utf8')
            with self.assertRaises(ValueError):
                archive(model, history, now=at('2026-11-17T18:00:00+08:00'), config=CONFIG)
            product['generated_at'] = '2026-11-17T18:00:00+08:00'
            model.write_text(json.dumps(product), encoding='utf8')
            archive(model, history, now=at('2026-11-17T18:00:00+08:00'), config=CONFIG)
            self.assertEqual(json.loads(history.read_text(encoding='utf8'))['snapshots'][:181], saved)
            self.assertEqual(len(json.loads(history.read_text(encoding='utf8'))['snapshots']), 182)


if __name__ == '__main__':
    unittest.main()
