"""Classify existing 2026 forecast snapshots without changing the archive."""
import hashlib
import json
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from model.election_lifecycle import snapshot_category

config = json.loads((ROOT / 'config.json').read_text(encoding='utf-8'))
path = ROOT / 'data/forecast-history.json'
raw = path.read_bytes()
history = json.loads(raw)
rows = [{'fingerprint': s['fingerprint'], 'generated_at': s['generated_at'],
         'classification': snapshot_category(s, config)} for s in history['snapshots']]
counts = dict(sorted(Counter(row['classification'] for row in rows).items()))
print(json.dumps({'schema_version': 1, 'election_id': config['election_id'],
                  'source_file': 'data/forecast-history.json',
                  'source_sha256_worktree_bytes': hashlib.sha256(raw).hexdigest(),
                  'method': 'timestamp against project publication cutoff and election completion; does not edit source',
                  'counts': counts, 'snapshots': rows}, ensure_ascii=False, indent=2))
