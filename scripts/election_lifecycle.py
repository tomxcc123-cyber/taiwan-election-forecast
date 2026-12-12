"""Emit the status of the legacy election pipeline for GitHub Actions."""
import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from model.election_lifecycle import lifecycle

config = json.loads((ROOT / 'config.json').read_text(encoding='utf-8'))
state = lifecycle(config, datetime.now(timezone.utc))
allowed = state in ('pre_election', 'publication_pause')
print('2026 legacy pipeline lifecycle:', state, 'allowed:', allowed)
if os.environ.get('GITHUB_OUTPUT'):
    with open(os.environ['GITHUB_OUTPUT'], 'a', encoding='utf-8') as output:
        output.write(f'state={state}\nlegacy_update_allowed={str(allowed).lower()}\n')
