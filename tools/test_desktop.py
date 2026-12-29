"""Offline acceptance tests against the installed or extracted desktop files.

Prepare the disposable test browser with
    node portal/node_modules/playwright-core/cli.js install chromium
or set ITRSNAP_TEST_BROWSER to an existing Chrome for Testing executable.
These settings affect only test runners, never the installed app.
"""
import hashlib
import io
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import zipfile

import extension_store
import package

# Pin the precise candidate submitted to Google. Review before replacing it.
SUBMITTED = "8feb94c055b31b92360cc8cfaaed1c24daed5954573775b0e68087735f5c53ea"


def test_installed(workspace, node):
    for rel, expected in package.contents().items():
        if rel == "ITRSnap.cmd":
            continue
        path = workspace / rel
        if path.is_symlink() or not path.is_file() or path.read_bytes() != expected:
            raise SystemExit("Desktop file differs from the build: " + rel)
    name, data = extension_store.build()
    if hashlib.sha256(data).hexdigest() != SUBMITTED:
        raise SystemExit("Browser package differs from the submitted ZIP.")
    print("Verified installed workspace and submitted", name, flush=True)
    with tempfile.TemporaryDirectory(prefix="itrsnap-store-") as temp:
        folder = Path(temp) / "submitted"
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            archive.extractall(folder)
        env = {k: v for k, v in os.environ.items() if not k.upper().startswith("NODE_")}
        env.update(ITRSNAP_TEST_DESKTOP=str(workspace), ITRSNAP_TEST_EXTENSION=str(folder))
        # Only the first run uses the untouched store manifest. Download
        # scenarios grant fixture permissions in a separate disposable copy.
        for case in ("--auto-decline", "--auto", "--auto-reports", "--auto-stop", "--auto-deny"):
            subprocess.run([str(node), str(package.ROOT / "tests/browser-queue.cjs"), case],
                           cwd=package.ROOT, env=env, check=True, timeout=110)


if __name__ == "__main__":
    root = Path(sys.argv[1]).resolve(strict=True)
    test_installed(root, root / "node.exe")
