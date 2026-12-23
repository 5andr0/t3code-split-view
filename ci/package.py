"""Build the portable desktop folder and deterministic in-app update archives."""
import hashlib
import json
from pathlib import Path
import re
import sys
import zipfile

root, output = map(Path, sys.argv[1:3])
version, run = sys.argv[3:5]
build = f"{version}-{run}"
prefix = f"split-builds/{build}/"
output.mkdir(parents=True, exist_ok=True)
files = {p.relative_to(root).as_posix(): p for p in sorted(root.rglob("*"))
         if p.is_file() and not p.relative_to(root).as_posix().startswith((".vite/", ".well-known/"))}
files["LICENSE"] = Path(__file__).resolve().parents[1] / "LICENSE"
for name in files:
    if not re.fullmatch(r"[a-zA-Z0-9._/-]+", name) or ("/" in name and not name.startswith("assets/")):
        raise ValueError(name)
for name in ("index.html", "epub-preview.html"):
    html = files[name].read_text(encoding="utf-8")
    refs = re.findall(r'(?:src|href)="/([^"]+)"', html)
    if not any(path.endswith(".js") for path in refs):
        raise ValueError(f"Missing entry point in {name}")
    for path in refs:
        if not path.startswith(prefix) or path[len(prefix):] not in files:
            raise ValueError(f"Invalid asset {path}")

manifest = dict(version=version, build=build)
def write(archive, name, file):
    archive.writestr(zipfile.ZipInfo(name), file.read_bytes(), compress_type=zipfile.ZIP_DEFLATED)

# Keep large, rarely changing binary resources byte-identical across nightlies for Git deduplication.
with zipfile.ZipFile(output / "Split-View.zip", "w") as portable:
    for group in ("app", "media"):
        path = output / f"{group}.zip"
        with zipfile.ZipFile(path, "w") as archive:
            for name, file in files.items():
                media = file.suffix.lower() not in {".js", ".css", ".html", ".json", ".webmanifest"}
                if media != (group == "media"):
                    continue
                write(archive, name, file)
                write(portable, prefix + name, file)
                if name in {"index.html", "epub-preview.html"}:
                    write(portable, name, file)
        if path.stat().st_size >= 100 * 1024**2:
            raise ValueError(f"{path} exceeds GitHub's file size limit")
        manifest[group] = hashlib.sha256(path.read_bytes()).hexdigest()
(output / "manifest.json").write_text(json.dumps(manifest) + "\n", encoding="utf-8")
print(build, len(files), "files verified")
