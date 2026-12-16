"""Reconcile a manually reviewed official county profile CSV to observed results.

Required CSV headers: county,electorate,valid_votes,invalid_votes,ballots_cast,
source_url,source_locator,source_sha256. Output is a staging report, never a
live database mutation. No inferred exact counts from rounded turnout rates.
"""
import argparse
import csv
import json
import re
from pathlib import Path
from urllib.parse import urlparse

FIELDS=("electorate","valid_votes","invalid_votes","ballots_cast")
def norm(v): return v.strip().replace("台","臺")
def integer(v):
    if not re.fullmatch(r"[0-9]+",v or ""): raise ValueError("Expected exact integer")
    return int(v)
def official(v):
    u=urlparse(v)
    return u.scheme=="https" and (u.hostname=="cec.gov.tw" or (u.hostname or "").endswith(".cec.gov.tw"))
def reconcile(observed, rows):
    by={norm(c["name"]):c for c in observed["counties"]}
    if len(by)!=22: raise ValueError("Expected 22 observed counties")
    accepted,errors,seen=[],[],set()
    for row in rows:
        name=norm(row.get("county",""))
        try:
            if name in seen: raise ValueError("Duplicate county")
            seen.add(name)
            c=by[name]
            v={k:integer(row.get(k)) for k in FIELDS}
            if not official(row.get("source_url","")) or not row.get("source_locator","").strip() or not re.fullmatch(r"[a-f0-9]{64}",row.get("source_sha256","")):
                raise ValueError("Missing official source locator or file SHA256")
            if v["electorate"]!=c["electorate"] or v["valid_votes"]!=c["valid_votes"] or v["valid_votes"]!=sum(x["votes"] for x in c["candidates"]):
                raise ValueError("Disagreement with independent existing counts")
            if v["valid_votes"]+v["invalid_votes"]!=v["ballots_cast"] or not 0<v["ballots_cast"]<=v["electorate"]:
                raise ValueError("Ballot conservation failed")
            for k in ("invalid_votes","ballots_cast"):
                if c.get(k) is not None and c[k]!=v[k]: raise ValueError("Disagreement with existing audited profile")
            accepted.append({"county":name,**v,"turnout_pct":100*v["ballots_cast"]/v["electorate"],"source_url":row["source_url"],"source_locator":row["source_locator"],"source_sha256":row["source_sha256"]})
        except (ValueError,KeyError,TypeError) as exc:
            errors.append({"county":name,"reason":str(exc)})
    missing=sorted(set(by)-{x["county"] for x in accepted})
    aggregate=observed["aggregate_checks"]["municipalities"]
    cities=set(map(norm,aggregate["counties"]))
    subset=[x for x in accepted if x["county"] in cities]
    if len(subset)==6:
        for k in ("valid_votes","invalid_votes","ballots_cast"):
            if sum(x[k] for x in subset)!=aggregate[k]:
                errors.append({"county":"六都","reason":"Aggregate mismatch: "+k})
    return {"schema_version":1,"status":"ready_for_manual_source_review" if not errors and not missing else "blocked","matched_count":len(accepted),"missing":missing,"errors":errors,"records":accepted,
            "note":"Source hash is a supplied provenance field; verify against the original file before promotion."}

if __name__=="__main__":
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--observed",type=Path,default=Path("data/cec-2026-observed.json"))
    ap.add_argument("--csv",type=Path,required=True)
    ap.add_argument("--output",type=Path,required=True)
    args=ap.parse_args()
    with args.csv.open(encoding="utf-8-sig",newline="") as f:
        r=reconcile(json.loads(args.observed.read_text(encoding="utf-8")),csv.DictReader(f))
    args.output.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_text(json.dumps(r,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(r["status"],r["matched_count"],"/22")
    if r["status"]=="blocked": raise SystemExit(2)
