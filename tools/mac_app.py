"""Build a locally signed, universal Finder application, using only public release files."""
from pathlib import Path
from tempfile import TemporaryDirectory
import plistlib
import subprocess
import sys
import package

root = package.ROOT
bundle = root / 'ITRSnap.app'
identifier = "org.itrsnap.desktop"
plist = dict(CFBundleIdentifier=identifier, CFBundleInfoDictionaryVersion="6.0",
             CFBundleName="ITRSnap", CFBundleDisplayName="ITRSnap",
             CFBundlePackageType="APPL", CFBundleExecutable="ITRSnap",
             CFBundleShortVersionString="0.5.9", CFBundleVersion="10",
             CFBundleIconFile="AppIcon.icns", LSMinimumSystemVersion="13.0",
             NSHighResolutionCapable=True, LSUIElement=True)

def run(*args):
    subprocess.run([str(a) for a in args],check=True)

def main():
    if sys.platform != 'darwin':
        raise SystemExit('Build this launcher on macOS.')
    release = package.contents()
    with TemporaryDirectory(dir=root,prefix=".app-build-") as temp:
        stage = Path(temp) / bundle.name
        contents = stage / 'Contents'
        binary = contents / 'MacOS' / 'ITRSnap'
        binary.parent.mkdir(parents=True)
        (contents / 'Info.plist').write_bytes(plistlib.dumps(plist))
        resources = contents / 'Resources'
        for name, data in release.items():
            if name.endswith('.cmd'):
                continue
            out = resources / 'Workspace' / name
            out.parent.mkdir(parents=True,exist_ok=True)
            out.write_bytes(data)
        run('swift',root/'tools/AppIcon.swift',resources/'AppIcon.icns')
        targets = ['arm64','x86_64']
        for arch in targets:
            run('swiftc','-O','-target',arch+'-apple-macosx13.0',
                root/'tools/Launcher.swift','-o',Path(temp)/arch)
        run('lipo','-create',*[Path(temp)/arch for arch in targets],'-output',binary)
        run('codesign','--force','--sign','-','--identifier',identifier,stage)
        run('codesign','--verify','--strict','--deep',stage)
        if bundle.exists():
            if bundle.is_symlink() or plistlib.loads((bundle/'Contents/Info.plist').read_bytes()).get('CFBundleIdentifier') != identifier:
                raise SystemExit('The destination is not the expected ITRSnap build.')
            bundle.rename(Path(temp)/'previous.app')
        stage.rename(bundle)
        print(bundle.name)

if __name__ == '__main__':
    main()
