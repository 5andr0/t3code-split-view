"""Run in the upstream checkout, before dependency installation."""
import json
from pathlib import Path
import shutil
import subprocess

overlay = Path(__file__).resolve().parents[1]
web = Path("apps/web")
src = web / "src"
subprocess.run(["git", "apply", "--3way", str(overlay / "integration.patch")], check=True)

for module in (overlay / "src").rglob("*.ts*"):
    target = src / module.relative_to(overlay / "src")
    if target.exists():
        raise ValueError(f"Upstream already owns {target}")
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(module, target)

for locale, strings in json.loads((overlay / "messages.json").read_text(encoding="utf-8")).items():
    target = src / "i18n/translations" / locale
    existing = json.loads(target.read_text(encoding="utf-8"))
    # Identical messages can appear upstream later. Prefer upstream translations.
    target.write_text(json.dumps({**strings, **existing}, ensure_ascii=False), encoding="utf-8")

def replace(target, old, new):
    contents = target.read_text(encoding="utf-8")
    if old not in contents:
        raise ValueError(f"Check branding in {target}")
    target.write_text(contents.replace(old, new), encoding="utf-8")

for icon in (overlay / "icons").iterdir():
    shutil.copyfile(icon, web / "public" / icon.name)
replace(web / "index.html", "T3 Code", "Split View")
replace(web / "public/manifest.webmanifest", "T3 Code", "Split View")
replace(src / "branding.ts", 'injectedDesktopAppBranding?.baseName ?? "T3 Code"', '"Split View"')
sidebar = src / "components/sidebar/SidebarChrome.tsx"
replace(sidebar, 'aria-label="T3"', 'aria-hidden')
replace(sidebar, 'gt`T3 Code home`', 'gt`Home`')
replace(sidebar, '{"Code"}', '{"Split View"}')
shutil.copyfile(overlay / "ci/Mark.tsx", src / "components/T3Wordmark.tsx")
