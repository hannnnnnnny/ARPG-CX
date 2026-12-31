"""Package a private offline chapter using a verified WebView2 NuGet archive."""
import argparse
import io
import os
from pathlib import Path
import shlex
import subprocess
import sys
import tempfile
import zipfile

from private_windows import ROOT, check_pe, git, require, sha, verify

SDK = 'ef128016dd1e51c59178c827ed5b8aa3322c57afa8675d930f8109505542ad74'
EXE = 'Draemvorn.exe'


def build(sdk, revision):
    data = sdk.read_bytes()
    require(sha(data) == SDK, 'Expected Microsoft.Web.WebView2 1.0.2903.40')
    zig = shlex.split(os.environ.get('ZIG', 'zig'))
    require(subprocess.check_output([*zig, 'version'], text=True).strip() == '0.14.1',
            'Use Zig 0.14.1')
    subprocess.run([sys.executable, 'platform/mobile/build.py'], cwd=ROOT, check=True)
    with tempfile.TemporaryDirectory() as tmp, zipfile.ZipFile(io.BytesIO(data)) as package:
        work = Path(tmp)
        native = 'build/native/'
        (work / 'WebView2.h').write_bytes(package.read(native + 'include/WebView2.h'))
        # Zig's MinGW headers lack this single Windows SDK value type.
        (work / 'EventToken.h').write_text(
            'typedef struct EventRegistrationToken { INT64 value; } EventRegistrationToken;\n')
        lib = work / 'WebView2Loader.dll.lib'
        lib.write_bytes(package.read(native + 'x64/' + lib.name))
        subprocess.run([*zig, 'cc', '-target', 'x86_64-windows-gnu', '-mcpu=baseline',
                        f'-DPREVIEW_REVISION=L"{revision}"',
                        '-Os', '-s', '-std=c11', '-Wall', '-Wextra', '-Werror', '-isystem', work,
                        'platform/windows/chapter.c', lib, '-luser32', '-lgdi32', '-lole32',
                        '-lshell32', '-luuid', '-Wl,--subsystem,windows', '-o', work / EXE],
                       cwd=ROOT, check=True)
        binary = (work / EXE).read_bytes()
        check_pe(binary)
        require(('Preview ' + revision).encode('utf-16le') in binary,
                'Missing preview revision in window title')
        return {EXE: binary, 'WebView2Loader.dll': package.read(native + 'x64/WebView2Loader.dll'),
                'WebView2-LICENSE.txt': package.read('LICENSE.txt'),
                'chapter/index.html': (ROOT / 'build/mobile/index.html').read_bytes(),
                'LICENSE.txt': (ROOT / 'LICENSE').read_bytes()}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('sdk', type=Path)
    args = parser.parse_args()
    commit = git('rev-parse', 'HEAD')
    require(not git('status', '--porcelain'), 'Use a clean checkout')
    folder = 'Draemvorn-Chapter1-' + commit[:12]
    out = ROOT / 'build/private' / folder
    out.mkdir(parents=True, exist_ok=True)
    files = build(args.sdk, commit[:12])
    files['PLAY.txt'] = ('Draemvorn | ' + commit + '\r\n' +
                         (ROOT / 'platform/windows/PLAY.txt').read_text(encoding='utf-8')).encode('utf-8-sig')
    require(git('rev-parse', 'HEAD') == commit and not git('status', '--porcelain'),
            'Checkout changed during build')
    archive = out / (folder + '.zip')
    with zipfile.ZipFile(archive, 'w') as bundle:
        for name, data in sorted(files.items()):
            entry = zipfile.ZipInfo(folder + '/' + name)
            entry.external_attr = 0o100644 << 16
            bundle.writestr(entry, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    data = archive.read_bytes()
    verify(data, sha(data), folder, files)
    print(sha(files[EXE]), EXE)
    print(archive)


if __name__ == '__main__':
    main()
