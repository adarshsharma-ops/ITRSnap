"""Package the explicit desktop stage in a native Mac disk image.

Run on a native macOS runner of each architecture. The runtime and notices
are staged beforehand. No generated apps, local profiles or working files
are taken from the source directory.
"""
import argparse
import os
from pathlib import Path
import platform
import plistlib
import re
import shutil
import subprocess
import sys
import tempfile

from mac_app import identifier, plist
from package import FILES, ROOT

DIST = ROOT / 'dist'
STAGE = DIST / 'stage'
VERSION = '0.5.1'
TARGETS = {'arm64': 'arm64', 'x86_64': 'x64'}


def run(*args, **options):
    return subprocess.run([str(a) for a in args], cwd=ROOT, check=True, **options)


def read_output(*args):
    return run(*args, stdout=subprocess.PIPE, text=True).stdout


def runtime_version(node, arch):
    if read_output('lipo', '-archs', node).strip() != arch:
        raise SystemExit('Node binary does not match this Mac.')
    meta = read_output('xcrun', 'vtool', '-show-build', node)
    minimum = re.search(r'^\s*minos\s+([0-9.]+)\s*$', meta, re.M)
    if not minimum or 'MACOS' not in meta:
        raise SystemExit('Could not establish the required macOS version.')
    version = tuple(map(int, minimum[1].split('.')))
    return '.'.join(str(part) for part in max((13, 0), version))


def build_app(volume, arch):
    stage_files = [name for name in FILES if name != 'ITRSnap.cmd'] + ['NODE-LICENSE.txt']
    for name in stage_files + ['node']:
        source = STAGE / name
        if source.resolve() != source or not source.is_file() or not source.stat().st_size:
            raise SystemExit('Missing or redirected stage file: ' + name)
    app = volume / 'ITRSnap.app'
    contents = app / 'Contents'
    resources = contents / 'Resources'
    binary = contents / 'MacOS' / 'ITRSnap'
    binary.parent.mkdir(parents=True)
    node = binary.with_name('node')
    shutil.copyfile(STAGE / 'node', node)
    node.chmod(0o755)
    minimum = runtime_version(node, arch)
    info = dict(plist, CFBundleShortVersionString=VERSION, CFBundleVersion='8',
                LSMinimumSystemVersion=minimum)
    (contents / 'Info.plist').write_bytes(plistlib.dumps(info))
    for name in stage_files:
        out = resources / 'Workspace' / name
        out.parent.mkdir(exist_ok=True, parents=True)
        shutil.copyfile(STAGE / name, out)

    run('swift', 'tools/AppIcon.swift', resources / 'AppIcon.icns')
    run('swiftc', '-O', '-D', 'ITRSNAP_BUNDLED', '-module-name', 'ITRSnap',
        '-file-prefix-map', str(ROOT) + '=.', '-target', arch + '-apple-macosx' + minimum,
        'tools/Launcher.swift', '-o', binary)
    run('strip', '-S', binary)
    for name in (binary, resources / 'AppIcon.icns'):
        data = name.read_bytes()
        if any(os.fsencode(p) in data for p in [Path.home(), ROOT, volume.parent]):
            raise SystemExit('Local path in ' + name.name)
    # Keep the official runtime signature if present. Unsigned Intel builds
    # need an ad hoc signature so the outer app seals its nested executable.
    if subprocess.run(['codesign', '-d', node], stderr=subprocess.DEVNULL).returncode:
        run('codesign', '--sign', '-', '--identifier', identifier + '.node', node)
    run('codesign', '--verify', '--strict', node)
    run('codesign', '--force', '--sign', '-', '--identifier', identifier, app)
    run('codesign', '--verify', '--strict', '--deep', app)
    print('Native app ready for', arch, 'on macOS', minimum, 'or newer')


def smoke_test(image, mount):
    mount.mkdir()
    run('hdiutil', 'attach', '-readonly', '-nobrowse', '-noautoopen',
        '-mountpoint', mount, image)
    try:
        app = mount / 'ITRSnap.app'
        run('codesign', '--verify', '--deep', '--strict', app)
        if os.readlink(mount / 'Applications') != '/Applications':
            raise SystemExit('Missing Applications link.')
        env = dict(os.environ, PATH='/usr/bin:/bin')
        run(app / 'Contents/MacOS/ITRSnap', '--self-test', env=env, timeout=100)
        print('PASS mounted Mac launcher with embedded runtime')
    finally:
        run('hdiutil', 'detach', mount)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--test', action='store_true', help='Open the mounted app in offline self-test mode.')
    args = parser.parse_args()
    arch = platform.machine()
    if sys.platform != 'darwin' or arch not in TARGETS:
        raise SystemExit('Run on a Mac with Xcode Command Line Tools.')
    if not STAGE.is_dir() or STAGE.resolve() != STAGE:
        raise SystemExit('Prepare dist/stage first.')
    output = DIST / ('ITRSnap-macOS-' + TARGETS[arch] + '.dmg')
    with tempfile.TemporaryDirectory(dir=DIST, prefix='.mac-build-') as folder:
        work = Path(folder)
        volume = work / 'volume'
        volume.mkdir()
        build_app(volume, arch)
        dmg = work / output.name
        (volume / 'Applications').symlink_to('/Applications')
        run('hdiutil', 'create', '-volname', 'ITRSnap', '-fs', 'HFS+', '-format', 'UDZO',
            '-srcfolder', volume, '-srcowners', 'off', '-nospotlight', dmg)
        run('hdiutil', 'verify', dmg)
        if args.test:
            smoke_test(dmg, work / 'mounted')
        dmg.replace(output)
    print(output.name)


if __name__ == '__main__':
    main()
