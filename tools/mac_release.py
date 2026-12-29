"""Package the explicit desktop stage in a native Mac installer.

Run on a native macOS runner of each architecture. The runtime and notices
are staged beforehand. No generated apps, local profiles or working files
are taken from the source directory.
"""
import argparse
import hashlib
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
VERSION = '0.5.9'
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
    info = dict(plist, CFBundleShortVersionString=VERSION, CFBundleVersion='10',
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


def payload_hashes(root):
    result = {}
    for entry in root.rglob('*'):
        if entry.is_symlink():
            raise SystemExit('Unexpected link in the application.')
        if entry.is_file():
            result[entry.relative_to(root).as_posix()] = hashlib.sha256(entry.read_bytes()).hexdigest()
    return result


def package_app(root, arch, work, test):
    app = root / 'ITRSnap.app'
    expected = payload_hashes(app)
    component = work / 'components.plist'
    run('pkgbuild', '--analyze', '--root', root, component)
    parts = plistlib.loads(component.read_bytes())
    if len(parts) != 1 or parts[0]['RootRelativeBundlePath'] != 'ITRSnap.app':
        raise SystemExit('Unexpected application layout.')
    # Keep installation scoped to the copy in /Applications. Never relocate
    # an older copy the user might have kept elsewhere.
    parts[0].update(BundleIsRelocatable=False, BundleOverwriteAction='upgrade')
    component.write_bytes(plistlib.dumps(parts))
    pkg = work / ('ITRSnap-macOS-' + TARGETS[arch] + '.pkg')
    run('pkgbuild', '--root', root, '--identifier', identifier, '--version', VERSION,
        '--install-location', '/Applications', '--component-plist', component,
        '--ownership', 'recommended', pkg)
    expanded = work / 'audit'
    run('pkgutil', '--expand-full', pkg, expanded)
    restored = expanded / 'Payload' / 'ITRSnap.app'
    if (list(restored.parent.iterdir()) != [restored] or (expanded / 'Scripts').exists()
            or expected != payload_hashes(restored)
            or 'install-location="/Applications"' not in (expanded / 'PackageInfo').read_text()):
        raise SystemExit('Installer contents did not match the verified app.')
    for item in [pkg, *expanded.rglob('*')]:
        if item.is_file():
            data = item.read_bytes()
            if any(os.fsencode(p) in data for p in (Path.home(), ROOT, work)):
                raise SystemExit('Unexpected local build path in installer.')
    run('codesign', '--verify', '--deep', '--strict', restored)
    print('Verified', len(expected), 'files in', pkg.name)
    if test:
        env = dict(os.environ, PATH='/usr/bin:/bin')
        run(restored / 'Contents/MacOS/ITRSnap', '--self-test', env=env, timeout=150)
        print('PASS expanded Mac installer with embedded runtime')
        from test_desktop import test_installed
        test_installed(restored / 'Contents/Resources/Workspace', restored / 'Contents/MacOS/node')
    pkg.replace(DIST / pkg.name)
    print(pkg.name)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--test', action='store_true', help='Launch the extracted app offline.')
    args = parser.parse_args()
    arch = platform.machine()
    if sys.platform != 'darwin' or arch not in TARGETS:
        raise SystemExit('Run on a Mac with Xcode Command Line Tools.')
    if not STAGE.is_dir() or STAGE.resolve() != STAGE:
        raise SystemExit('Prepare dist/stage first.')
    with tempfile.TemporaryDirectory(dir=DIST, prefix='.mac-build-') as folder:
        work = Path(folder)
        root = work / 'root'
        root.mkdir()
        build_app(root, arch)
        package_app(root, arch, work, args.test)


if __name__ == '__main__':
    main()
