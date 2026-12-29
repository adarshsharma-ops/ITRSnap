#!/usr/bin/env python3
"""Assemble the portable release from explicit paths. No downloads or globbing.

    node build.js
    python3 tools/package.py --check
    python3 tools/package.py

For offline runtime QA, --check --test-portal runs the synthetic tests against
only the listed files in a temporary directory. No ZIP is written during checks.
"""
import argparse
import hashlib
import json
from pathlib import Path
import stat
import subprocess
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parent.parent
OUTPUT = ROOT / "ITRSnap-Portable.zip"
DEP = "portal/node_modules/playwright-core/"
# Playwright's CommonJS Chromium channel uses the native browser already
# installed on the machine. No browser installers, cache, CLI or browser profile.
RUNTIME = [
    "LICENSE", "NOTICE", "ThirdPartyNotices.txt", "package.json", "index.js",
    "browsers.json", "lib/bootstrap.js", "lib/coreBundle.js",
    "lib/utilsBundle.js", "lib/utilsBundle.js.LICENSE",
    "lib/server/chromium/appIcon.png",
]
BROWSER_HELPER = ["browser-helper/" + name for name in (
    "manifest.json", "controls.js", "route.js", "bridge.js", "worker.js", "panel.js", "panel.css", "panel.html"
)]
FILES = [
    "ITRSnap.html", "LICENSE", "README.md", "RESEARCH.md", "ITRSnap.cmd",
    "PRIVACY.md", "CODE_SIGNING.md", "SECURITY.md",
    "vendor/NOTICES.txt", "portal/start.cjs", "portal/package.json",
    "portal/package-lock.json", "portal/reports.cjs", "portal/tax-reports.cjs",
    "portal/inbox.cjs", "portal/handoff.cjs", "portal/stores.cjs", "portal/filed.cjs", "portal/exchange.cjs", "portal/period.cjs", "portal/groww.cjs", "portal/shareworks.cjs",
] + BROWSER_HELPER + [DEP + name for name in RUNTIME]


def contents():
    data = {}
    for name in FILES:
        path = ROOT / name
        if path.resolve() != path or not path.is_file():
            raise SystemExit("Missing or redirected distribution file: " + name)
        data[name] = path.read_bytes()
    version = json.loads(data[DEP + "package.json"])["version"]
    requirement = json.loads(data["portal/package.json"])["dependencies"]["playwright-core"]
    if version != "1.66.1" or requirement != version:
        raise SystemExit("Playwright changed. Check the runtime manifest before packaging.")
    if b"TaxFiles" not in data["ITRSnap.html"]:
        raise SystemExit("Run node build.js after including the offline file readers.")
    return data


def test_portal(data):
    with tempfile.TemporaryDirectory(prefix="itrsnap-release-") as folder:
        stage = Path(folder) / "ITRSnap"
        for name, payload in data.items():
            target = stage / name
            target.parent.mkdir(exist_ok=True, parents=True)
            target.write_bytes(payload)
        (stage / "tests").mkdir()
        for name in ("portal", "denied", "filed", "exchange", "tax-reports", "groww", "shareworks"):
            test = Path("tests") / (name + ".cjs")
            (stage / test).write_bytes((ROOT / test).read_bytes())
            subprocess.run(["node", str(test)], cwd=stage, check=True)


def with_mac_app(data):
    prefix = "ITRSnap.app/Contents/"
    names = ["Info.plist", "MacOS/ITRSnap", "Resources/AppIcon.icns", "_CodeSignature/CodeResources"]
    paths = {"Resources/Workspace/" + name: payload for name,payload in data.items() if not name.endswith(".cmd")}
    result = data.copy()
    for name in [*names,*paths]:
        path = ROOT / (prefix + name)
        if path.resolve() != path or not path.is_file():
            raise SystemExit("Run python3 tools/mac_app.py before packaging.")
        payload = path.read_bytes()
        if name in paths and payload != paths[name]:
            raise SystemExit("Rebuild the Mac application to include the current " + name)
        result[prefix + name] = payload
    return result


def package(data):
    # Stage to a unique file, verify every byte, then publish the local ZIP.
    with tempfile.NamedTemporaryFile(dir=ROOT, suffix=".tmp", delete=False) as scratch:
        tmp = Path(scratch.name)
    try:
        with zipfile.ZipFile(tmp, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
            for name, payload in data.items():
                entry = zipfile.ZipInfo("ITRSnap/" + name)
                entry.create_system = 3
                mode = 0o755 if "/Contents/MacOS/" in name else 0o644
                entry.external_attr = (stat.S_IFREG | mode) << 16
                archive.writestr(entry, payload, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
        with zipfile.ZipFile(tmp) as archive:
            if archive.namelist() != ["ITRSnap/" + name for name in data]:
                raise RuntimeError("Unexpected file in release")
            for name, payload in data.items():
                if archive.read("ITRSnap/" + name) != payload:
                    raise RuntimeError("Invalid archive member: " + name)
        tmp.replace(OUTPUT)
    finally:
        if tmp.exists():
            tmp.unlink()
    print(OUTPUT.name)
    print("SHA-256", hashlib.sha256(OUTPUT.read_bytes()).hexdigest())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Check the file list without building a ZIP.")
    parser.add_argument("--test-portal", action="store_true", help="Test the release with mocked pages only.")
    args = parser.parse_args()
    files = contents()
    print("Validated", len(files), "named release files.")
    if args.test_portal:
        test_portal(files)
    if not args.check:
        package(with_mac_app(files))
