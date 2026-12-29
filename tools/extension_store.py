#!/usr/bin/env python3
"""Build the ITRSnap Chrome Web Store and Edge Add-ons upload candidate.

    python3 tools/extension_store.py --check
    python3 tools/extension_store.py

Only the reviewed browser helper, its license and generated icons are included.
The command never submits an extension or reads browser settings.
"""
import argparse
import hashlib
import io
import json
from pathlib import Path
import re
import stat
from struct import pack
import tempfile
import zipfile
import zlib

ROOT = Path(__file__).resolve().parent.parent
FILES = ("manifest.json", "bridge.js", "controls.js", "panel.css",
         "panel.html", "panel.js", "route.js", "worker.js")
SIZES = (16, 32, 48, 128)
HOSTS = {"https://" + site + "/*" for site in (
    "www.incometax.gov.in", "eportal.incometax.gov.in", "incometax.gov.in",
    "ais.insight.gov.in", "compliance.insight.gov.in"
)}


def shade(a, b, weight):
    return tuple((start * (256 - weight) + end * weight) // 256
                 for start, end in zip(a, b))


def compass(x, y, size):
    """One sample of the enamel dial, using the desktop compass colours."""
    # The dial is centred at the origin. Its rounded tile is 200 units wide.
    u, v = sorted((abs(x), abs(y)))
    if max(0, u - 55)**2 + max(0, v - 55)**2 > 45**2:
        return None
    light = (x + 2 * y + 300) * 256 // 600
    radius = x*x + y*y
    if radius > 79**2:
        return shade((13, 129, 105), (7, 54, 55), light)
    if radius > 75**2:
        return shade((226, 253, 226), (101, 175, 146), light)
    if size >= 32 and radius < 6**2:
        return (7, 77, 66)
    if radius < (13 if size < 48 else 10)**2:
        return (254, 255, 238)
    # Contrasting facets make the needle readable on a small toolbar.
    axis, side = x - y, x + y
    width = 38 if size < 48 else 30
    if abs(axis) * width + abs(side) * 84 < 84 * width:
        if axis > 0:
            return (255, 180, 49) if side < 0 else (215, 105, 33)
        return (16, 147, 122) if side < 0 else (7, 84, 73)
    if u <= (4 if size < 48 else 3) and 52 <= v <= 67:
        return (7, 88, 78)
    if size >= 48 and 61**2 < radius < 67**2 and min(abs(v - 2*u), v - u) <= 3:
        return (119, 166, 149)
    return shade((255, 255, 249), (245, 240, 214), light)


def icon(size):
    """Draw a four-times supersampled RGBA PNG using only standard modules."""
    width = 96 if size == 128 else size

    def coordinate(i):
        return (2 * i + 1 - size * 4) * 100 // (width * 4)

    coords = [tuple(map(coordinate, range(4*i, 4*i+4))) for i in range(size)]
    pixels = bytearray()
    for ys in coords:
        pixels.append(0)  # PNG scanline, no filter
        for xs in coords:
            samples = [compass(x, y, size) for y in ys for x in xs]
            visible = [s for s in samples if s]
            count = len(visible)
            if count:
                pixels.extend(sum(channel) // count for channel in zip(*visible))
                pixels.append((255 * count + 8) // 16)
            else:
                pixels.extend(bytes(4))

    def chunk(kind, data):
        return pack(">I", len(data)) + kind + data + pack(">I", zlib.crc32(kind + data))

    header = pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    # Stored blocks keep the output byte-for-byte stable across zlib versions.
    stream = bytearray(b"\x78\x01")
    for offset in range(0, len(pixels), 65535):
        block = pixels[offset:offset+65535]
        final = offset + len(block) == len(pixels)
        stream.extend(pack("<BHH", final, len(block), 65535 - len(block)))
        stream.extend(block)
    stream.extend(pack(">I", zlib.adler32(pixels)))
    if zlib.decompress(stream) != pixels:
        raise ValueError("PNG pixel verification failed")
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", stream) + chunk(b"IEND", b"")


def read_text(path):
    if path.resolve() != path or not path.is_file() or not 0 < path.stat().st_size <= 250000:
        raise ValueError("Unexpected extension input " + path.name)
    data = path.read_bytes()
    if "\0" in data.decode("utf-8"):
        raise ValueError("Unexpected binary input " + path.name)
    return data


def check_manifest(manifest):
    version = manifest.get("version", "")
    if (not isinstance(version, str) or
            not re.fullmatch(r"(?:0|[1-9][0-9]{0,4})(?:\.(?:0|[1-9][0-9]{0,4})){2}", version)
            or version == "0.0.0" or max(map(int, version.split("."))) > 65535):
        raise ValueError("Invalid extension release version")
    if (manifest.get("manifest_version") != 3
            or manifest.get("background") != {"service_worker": "worker.js"}
            or manifest.get("permissions") != ["activeTab", "scripting"]
            or manifest.get("optional_permissions") != ["downloads"]
            or set(manifest.get("optional_host_permissions", [])) != HOSTS
            or manifest.get("content_scripts") != [{
                "matches": ["http://127.0.0.1/itrsnap-handoff-v1"],
                "js": ["bridge.js"], "run_at": "document_idle",
                "all_frames": False, "world": "ISOLATED"
            }]
            or set(manifest) & {"host_permissions", "key", "update_url",
                               "externally_connectable", "web_accessible_resources"}):
        raise ValueError("Review changed extension permissions and distribution settings")
    return version


def build():
    files = {name: read_text(ROOT / "browser-helper" / name) for name in FILES}
    files["LICENSE"] = read_text(ROOT / "LICENSE")
    manifest = json.loads(files["manifest.json"])
    version = check_manifest(manifest)
    icons = {str(size): "icons/compass-" + str(size) + ".png" for size in SIZES}
    for size in SIZES:
        files[icons[str(size)]] = icon(size)
    manifest["icons"] = icons
    manifest["action"]["default_icon"] = icons
    files["manifest.json"] = (json.dumps(manifest, ensure_ascii=False, indent=2) + "\n").encode()

    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", compression=zipfile.ZIP_STORED) as archive:
        for name, payload in files.items():
            entry = zipfile.ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = (stat.S_IFREG | 0o644) << 16
            archive.writestr(entry, payload)
    with zipfile.ZipFile(buffer) as archive:
        if archive.namelist() != list(files) or archive.testzip() is not None:
            raise ValueError("Invalid extension ZIP")
        for name, expected in files.items():
            if archive.read(name) != expected:
                raise ValueError("Unexpected bytes for " + name)
    return "ITRSnap-extension-" + version + ".zip", buffer.getvalue()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Build and validate in memory only.")
    args = parser.parse_args()
    name, data = build()
    if not args.check:
        folder = ROOT / "dist"
        if folder.resolve() != folder:
            raise ValueError("Redirected distribution directory")
        folder.mkdir(exist_ok=True)
        with tempfile.NamedTemporaryFile(dir=folder, suffix=".tmp", delete=False) as stream:
            temp = Path(stream.name)
            stream.write(data)
        try:
            if temp.read_bytes() != data:
                raise ValueError("Failed to write the extension ZIP")
            temp.replace(folder / name)
        finally:
            temp.unlink(missing_ok=True)
    print("Validated in memory" if args.check else "Created", name)
    print("SHA-256", hashlib.sha256(data).hexdigest())


if __name__ == "__main__":
    main()
