"""Persist a compact, genuine build snapshot; no fabricated historical predictions."""
import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from model.evidence import compact_snapshot
from model.election_lifecycle import lifecycle, snapshot_category


def archive(model_path, archive_path, *, now=None, config=None):
    config = config or json.loads((ROOT/'config.json').read_text(encoding='utf-8'))
    if config.get('election_id') == '2026-local' and lifecycle(config, now or datetime.now(timezone.utc)) != 'pre_election':
        print('2026 forecast archive skipped: election is not in pre-election state.')
        return
    if not model_path.exists():
        print('No forecast artifact; snapshot skipped (publication pause).')
        return
    product = json.loads(model_path.read_text(encoding='utf-8'))
    if config.get('election_id') == '2026-local' and snapshot_category(product, config) != 'pre_election':
        raise ValueError('Refusing to archive a post-cutoff model as a pre-election prediction')
    snapshots = json.loads(archive_path.read_text(encoding='utf-8'))['snapshots'] if archive_path.exists() else []
    new = compact_snapshot(product)
    if len(new['counties']) != 22 or len({c['race_id'] for c in new['counties']}) != 22:
        raise ValueError('Incomplete or duplicated county snapshot')
    matching = [s for s in snapshots if s.get('fingerprint') == new['fingerprint']]
    if matching and any(s != new for s in matching):
        raise ValueError('Conflicting snapshot objects have the same fingerprint')
    if not matching:
        snapshots.append(new)
    archive_path.parent.mkdir(parents=True, exist_ok=True)
    archive_path.write_text(json.dumps({'schema_version': 1, 'snapshots': snapshots}, ensure_ascii=False,
                                     allow_nan=False, indent=2), encoding='utf-8')
    print(f'Archived {len(snapshots)} genuine forecast summaries')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--model', type=Path, default=ROOT/'dist/candidate-model.json')
    parser.add_argument('--archive', type=Path, default=ROOT/'data/forecast-history.json')
    args = parser.parse_args()
    archive(args.model, args.archive)
