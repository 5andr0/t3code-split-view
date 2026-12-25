"""Run in the upstream checkout, before dependency installation."""
import json
from pathlib import Path
import re
import shutil
import subprocess

overlay = Path(__file__).resolve().parents[1]
web = Path("apps/web")
src = web / "src"
subprocess.run(["git", "apply", "--3way", str(overlay / "integration.patch")], check=True)

# Some Nightlies trigger TS2871 on a redundant null fallback in the upstream web client.
routes = Path("packages/client-runtime/src/connection/routes.ts")
if routes.is_file():
    original = routes.read_text(encoding="utf-8")
    fixed = original.replace(
        "(httpBaseUrl === null ? null : (parseUrl(httpBaseUrl)?.hostname ?? null)) ??",
        "(httpBaseUrl === null ? null : parseUrl(httpBaseUrl)?.hostname) ??",
    )
    if fixed != original:
        routes.write_text(fixed, encoding="utf-8", newline="\n")

contracts = Path("packages/contracts/package.json")
contract_exports = json.loads(contracts.read_text(encoding="utf-8"))["exports"]


def contract_import(match):
    # Older desktop tags only export the package root and a few subpaths.
    if "./" + match[1] in contract_exports or "." not in contract_exports:
        return match[0]
    return 'from "@t3tools/contracts"'


for module in (overlay / "src").rglob("*.ts*"):
    target = src / module.relative_to(overlay / "src")
    if target.exists():
        raise ValueError(f"Upstream already owns {target}")
    target.parent.mkdir(parents=True, exist_ok=True)
    source = module.read_text(encoding="utf-8")
    source = re.sub(r'from "@t3tools/contracts/([\w-]+)"', contract_import, source)
    target.write_text(source, encoding="utf-8", newline="\n")

for locale, strings in json.loads((overlay / "messages.json").read_text(encoding="utf-8")).items():
    target = src / "i18n/translations" / locale
    existing = json.loads(target.read_text(encoding="utf-8"))
    # Identical messages can appear upstream later. Prefer upstream translations.
    target.write_text(json.dumps({**strings, **existing}, ensure_ascii=False), encoding="utf-8")

def replace(target, old, new):
    contents = target.read_text(encoding="utf-8")
    if old not in contents:
        raise ValueError(f"Check branding in {target}")
    target.write_text(contents.replace(old, new), encoding="utf-8", newline="\n")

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
