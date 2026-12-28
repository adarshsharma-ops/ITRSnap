"""Prepare a private, clean payload for a native installer on this machine."""
import hashlib
import os
from pathlib import Path
import platform
import subprocess
import sys
import tarfile
import tempfile
import zipfile

import package

# Official archives from https://nodejs.org/dist/v24.24.0/SHASUMS256.txt.
# Review the release and update every digest together when upgrading Node.
VERSION = "24.24.0"
ARCHIVES = {
    "darwin-arm64": "a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14",
    "darwin-x64": "584e8ea7a28ae61bd74d550c23883026b6febf7c0def35588a0ff62128875272",
    "win-x64": "97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc",
}


def runtime(target, scratch):
    windows = target == "win-x64"
    folder = f"node-v{VERSION}-{target}"
    name = folder + (".zip" if windows else ".tar.gz")
    archive = scratch / name
    subprocess.run([
        "curl.exe" if windows else "curl", "--fail", "--silent", "--show-error",
        "--proto", "=https", "--location", "--proto-redir", "=https", "--retry", "3", "--max-time", "180",
        "--output", str(archive), f"https://nodejs.org/dist/v{VERSION}/{name}",
    ], check=True)
    if hashlib.sha256(archive.read_bytes()).hexdigest() != ARCHIVES[target]:
        raise SystemExit("Node archive failed integrity verification.")
    # Read exactly two members. Never extract the npm tree or any links.
    if windows:
        with zipfile.ZipFile(archive) as source:
            return source.read(folder + "/node.exe"), source.read(folder + "/LICENSE")
    with tarfile.open(archive, "r:gz") as source:
        def read(member):
            item = source.getmember(folder + "/" + member)
            if not item.isfile():
                raise SystemExit("Expected a regular file.")
            return source.extractfile(item).read()
        return read("bin/node"), read("LICENSE")


def main():
    system = {"darwin": "darwin", "win32": "win"}.get(sys.platform)
    machine = platform.machine().lower()
    arch = {"amd64": "x64", "x86_64": "x64", "arm64": "arm64"}.get(machine)
    target = f"{system}-{arch}"
    if target not in ARCHIVES:
        raise SystemExit("Use a supported native macOS or Windows build runner.")
    data = package.contents()
    del data["ITRSnap.cmd"]
    dest = package.ROOT / "dist"
    dest.mkdir(exist_ok=True)
    if dest.is_symlink() or dest.resolve() != dest:
        raise SystemExit("Unexpected distribution folder.")
    stage = dest / "stage"
    if stage.exists() or stage.is_symlink():
        raise SystemExit("Use a clean checkout or move dist/stage aside before rebuilding.")
    with tempfile.TemporaryDirectory(dir=dest) as scratch:
        folder = Path(scratch) / "payload"
        name = "node.exe" if system == "win" else "node"
        data[name], data["NODE-LICENSE.txt"] = runtime(target, Path(scratch))
        for rel, payload in data.items():
            out = folder / rel
            out.parent.mkdir(parents=True, exist_ok=True)
            out.write_bytes(payload)
        binary = folder / name
        binary.chmod(0o755)
        env = {k: v for k, v in os.environ.items() if not k.upper().startswith("NODE_")}
        identity = subprocess.check_output(
            [str(binary), "-p", "process.version+' '+process.arch"],
            cwd=folder, env=env, text=True,
        ).strip()
        if identity != f"v{VERSION} {arch}":
            raise SystemExit("Runtime version or architecture mismatch.")
        subprocess.run([str(binary), "-e", "require('./portal/start.cjs')"],
                       cwd=folder, env=env, check=True)
        folder.rename(stage)
        print(f"Staged {len(data)} verified files for {target} with Node {identity}.")


if __name__ == "__main__":
    main()
