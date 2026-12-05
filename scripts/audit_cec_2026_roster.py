"""Recompute same-election roster audit, without reading or modifying forecasts."""
import json
import unicodedata
from datetime import datetime
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def load(name): return json.loads((ROOT/'data'/name).read_text(encoding='utf-8'))
def norm(s): return unicodedata.normalize('NFC',s).strip().replace('台','臺')
def stamp(s): return datetime.fromisoformat(s.replace('Z','+00:00'))
def names(rows):
    d={}
    for r in rows:
        k=norm(r['name'])
        if not k or k in d: raise ValueError('Duplicate or blank candidate name')
        d[k]=r
    return d
def main():
    a=load('forecast-history.json')['snapshots']
    o=load('cec-2026-observed.json')['counties']
    r=load('registration-roster-2026.json')['races']
    report=load('cec-2026-roster-audit.json')
    cutoff=stamp('2026-11-17T19:00:00+08:00')
    eligible=sorted((s for s in a if stamp(s['generated_at'])<=cutoff and s.get('fingerprint') and len(s['counties'])==22 and len({c['race_id'] for c in s['counties']})==22),key=lambda s:stamp(s['generated_at']),reverse=True)
    # Report pins an original snapshot; later archive append must not silently change it.
    latest=next(s for s in eligible if s['fingerprint']==report['snapshot']['fingerprint'])
    assert latest['generated_at']==report['snapshot']['generated_at']
    registered={norm(c['county']):c for c in r}
    frozen={norm(c['name']):c for c in latest['counties']}
    assert len(registered)==len(frozen)==len(o)==22
    count=matched_counties=0
    for c in o:
        k=norm(c['name']); reg=registered[k]; snap=frozen[k]
        a1,b1,c1=names(c['candidates']),names(reg['candidates']),names(snap['candidates'])
        if set(a1)==set(b1)==set(c1) and reg['race_id']==snap['race_id'] and all(b1[n]['candidate_id']==c1[n]['candidate_id'] for n in a1):
            matched_counties+=1; count+=len(a1)
        item=next(x for x in report['counties'] if norm(x['county'])==k)
        for m in item['members']:
            n=norm(m['official_name'])
            assert n in a1 and m['candidate_id']==c1[n]['candidate_id']
    assert count==report['summary']['matched_candidates']
    assert matched_counties==report['summary']['matched_counties']
    baseline={c['race_id']:{x['candidate_id']:norm(x['name']) for x in c['candidates']} for c in latest['counties']}
    saved={s['fingerprint']:s for s in eligible}
    for item in report['snapshot_checks']:
        s=saved[item['fingerprint']]
        bad=[c['name'] for c in s['counties'] if baseline.get(c['race_id'])!={x['candidate_id']:norm(x['name']) for x in c['candidates']} or len({x['candidate_id'] for x in c['candidates']})!=len(c['candidates'])]
        assert bad==item['mismatches']
    print('Roster audit:',count,'candidate identities;',matched_counties,'counties;',len(report['snapshot_checks']),'historical snapshots checked')
if __name__=='__main__': main()
