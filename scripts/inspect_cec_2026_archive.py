"""Inventory the CEC election-night ZIP without extracting or executing members.

Only metadata and a small allowlisted table preview are recorded.
Unknown layouts are not promoted to audited results.
"""
import argparse
import csv
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
from zipfile import ZipFile

SOURCE = "https://vote.cec.gov.tw/2026-local/assets/all.zip"
MAX_ARCHIVE = 500_000_000
MAX_UNPACKED = 2_000_000_000
MAX_MEMBERS = 100_000

def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()

def inspect(path):
    if path.stat().st_size > MAX_ARCHIVE:
        raise ValueError("Archive too large")
    with ZipFile(path) as z:
        members = z.infolist()
        if len(members) > MAX_MEMBERS or sum(x.file_size for x in members) > MAX_UNPACKED:
            raise ValueError("Unpacked size limit")
        result = []
        seen = set()
        for m in members:
            name = m.filename
            if not m.flag_bits & 0x800:
                try: name = name.encode("cp437").decode("cp950")
                except UnicodeError: pass
            p = PurePosixPath(name.replace(chr(92), "/"))
            if p.is_absolute() or ".." in p.parts or ":" in p.parts[0] or str(p) in seen:
                raise ValueError("Unsafe or duplicate archive path")
            seen.add(str(p))
            if m.is_dir(): continue
            item = {"path":str(p), "bytes":m.file_size, "crc32":format(m.CRC,"08x")}
            if p.suffix.lower() in (".csv",".txt",".tsv") and m.file_size <= 20_000_000:
                with z.open(m) as f: sample = f.read(16384)
                for encoding in ("utf-8-sig","cp950"):
                    try:
                        decoded = sample.decode(encoding, errors="strict")
                        lines = decoded.splitlines()[:3]
                        item["encoding"] = encoding
                        item["first_rows"] = [line[:600] for line in lines]
                        break
                    except UnicodeError: continue
            result.append(item)
        return {"schema_version":1,"source_url":SOURCE,"archive_sha256":digest(path),
            "archive_bytes":path.stat().st_size,"member_count":len(result),
            "members":result,"status":"inventory_only_no_verified_results",
            "note":"No files extracted; no schema inferred or data promoted."}

if __name__ == "__main__":
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("archive",type=Path)
    ap.add_argument("--output",type=Path,required=True)
    args=ap.parse_args()
    result=inspect(args.archive)
    args.output.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print("Inventoried",result["member_count"],"files; SHA256",result["archive_sha256"])
