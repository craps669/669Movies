"""Rebuild the searchable title index from the public feeds used by StreamFlix."""
import hashlib
import json
import re
import subprocess
import tempfile
from pathlib import Path
from urllib.parse import urlencode

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://frembed.rest"
PAGE_SIZE = 1500

def read(url):
    return json.loads(subprocess.check_output([
        "curl", "--fail", "--silent", "--show-error", "--location", "--max-time", "75",
        "--retry", "1", url
    ]))

def title_index(endpoint, list_key, total_key):
    titles = {}
    page = 1
    while True:
        params = urlencode(dict(page=page, pageSize=PAGE_SIZE, orderBy="date_creation", orderDirection="desc"))
        data = read(f"{BASE}/api/public/{endpoint}?{params}")
        records = data[list_key]
        if not records:
            break
        for record in records:
            key = str(record.get("tmdb") or "")
            title = record.get("title_fr") or record.get("title")
            if not key.isdigit() or not title or key in titles:
                continue
            original = record.get("title") or ""
            poster = record.get("poster_fr") or record.get("poster") or ""
            if not re.fullmatch(r"/[A-Za-z0-9._-]+",poster):
                poster = ""
            language = str(record.get("version") or "").upper()
            if record.get("has_vf") in (True, 1, "1") and record.get("has_vostfr") in (True, 1, "1"):
                language = "VF_VOSTFR"
            titles[key] = [key, title, original if original.casefold()!=title.casefold() else "",
                           str(record.get("year") or "")[:4], language, poster]
        if page * data.get("pageSize", PAGE_SIZE) >= int(data[total_key]):
            break
        page += 1
    if not titles:
        raise ValueError(f"{endpoint} n’a renvoyé aucun titre")
    return list(titles.values())

def write_parts(directory, name, rows):
    filenames = []
    for i in range(0, len(rows), 1700):
        payload = json.dumps(rows[i:i+1700],ensure_ascii=False,separators=(",",":")).encode()
        digest = hashlib.sha256(payload).hexdigest()[:12]
        filename = f"catalogue-{name}-{digest}.json"
        (directory / filename).write_bytes(payload)
        filenames.append(filename)
    return filenames

def main():
    directory = ROOT / "data"
    directory.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=directory) as work:
        temporary = Path(work)
        manifest = {}
        for endpoint, key, total, name in [
            ("movies", "movies", "totalMovies", "films"),
            ("tv-show", "series", "totalSeries", "series")
        ]:
            rows = title_index(endpoint, key, total)
            manifest[name] = write_parts(temporary, name, rows)
            print(f"{name} : {len(rows)} titres", flush=True)
        for path in temporary.iterdir():
            path.replace(directory / path.name)
        index = directory / "index.json"
        new_index = temporary / "index.json"
        new_index.write_text(json.dumps(manifest),encoding="utf-8")
        new_index.replace(index)
        current = {name for parts in manifest.values() for name in parts}
        for path in directory.glob("catalogue-*.json"):
            if path.name not in current:
                path.unlink()

if __name__ == "__main__":
    main()
