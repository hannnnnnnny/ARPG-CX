"""Build a clean x64 playtest or verify its exact contents without running it."""
import argparse
import hashlib
import io
import os
from pathlib import Path
import shlex
import struct
import subprocess
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
EXE = "AshenDepthsDesktop.exe"


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT, text=True).strip()


def sha(data):
    return hashlib.sha256(data).hexdigest()


def require(condition, message):
    if not condition:
        raise SystemExit(message)


def files(commit):
    names = git("ls-files", "LICENSE", "assets/fonts*/*.txt").splitlines()
    result = {name: (ROOT / name).read_bytes() for name in names}
    result["PLAYTEST.txt"] = (
        f"Draemvorn private x64 playtest  {commit}\r\n"
        "Extract to a new writable folder. Keep campaign saves in their original folder.\r\n"
        "Start AshenDepthsDesktop.exe and select Manual Run (Enter or pad A).\r\n"
        "Move with WASD or stick. Hold 1 or pad X to attack. Shift or pad B rolls.\r\n"
        "Click PULL (2 / pad Y) to gather enemies, or RUSH (3 / LB) to close in.\r\n"
        "Both share one cooldown. Roll to cancel movement.\r\n"
        "After the first fight use Up/Down for the encounter, Left/Right for a rune.\r\n"
        "Enter or A confirms. Esc or B skips the rune. Both floor seals are optional.\r\n"
        "Move up for a shield against the golem or left for haste against flankers.\r\n"
        "Enter or A retries the current fight after defeat or the full run after victory.\r\n"
        "Switching windows in a fight pauses it. Release buttons before confirming resume.\r\n"
    ).encode("ascii")
    return result


def check_pe(data):
    require(data[:2] == b"MZ" and len(data) >= 64, "Missing DOS header")
    pe = struct.unpack_from("<I", data, 60)[0]
    require(pe + 94 <= len(data) and data[pe:pe+6] == b"PE\0\0\x64\x86",
            "Expected PE x86-64")
    require(struct.unpack_from("<H", data, pe + 24)[0] == 0x20b and
            struct.unpack_from("<H", data, pe + 92)[0] == 2, "Expected PE32+ Windows GUI")


def verify(data, digest, folder, expected):
    require(sha(data) == digest.lower(), "Wrong ZIP SHA-256")
    with tempfile.TemporaryDirectory() as tmp, zipfile.ZipFile(io.BytesIO(data)) as z:
        prefix = folder + "/"
        require(sorted(z.namelist()) == sorted(prefix + k for k in expected),
                "Unexpected, missing or duplicate members (no saves or settings allowed)")
        for name, reference in expected.items():
            target = Path(tmp) / folder / name
            member = z.getinfo(prefix + name)
            require(member.file_size < 32 * 1024 * 1024, "Unexpected file size")
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(z.read(member))
            actual = target.read_bytes()
            if reference is not None:
                require(actual == reference, "Wrong bytes for " + name)
            if name == EXE:
                check_pe(actual)
                print(sha(actual), EXE)
    print(digest, "ZIP verified in fresh directory")


def build(out, folder, expected):
    zig = shlex.split(os.environ.get("ZIG", "zig"))
    sources = git("ls-files", "src/*.c", "platform/desktop/*.c").splitlines()
    out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=out) as tmp:
        path = Path(tmp) / EXE
        subprocess.run([*zig, "cc", "-target", "x86_64-windows-gnu", "-mcpu=baseline",
                        "-DGFX_HD", "-std=c99", "-O2", "-s", "-o", path,
                        *sources, "platform/desktop/app.rc", "-lgdi32", "-luser32",
                        "-lwinmm", "-Wl,--subsystem,windows"],
                       cwd=ROOT, check=True)
        expected[EXE] = path.read_bytes()
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        for name, payload in sorted(expected.items()):
            info = zipfile.ZipInfo(folder + "/" + name)
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            z.writestr(info, payload, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    data = buf.getvalue()
    verify(data, sha(data), folder, expected)
    (out / EXE).write_bytes(expected[EXE])
    archive = out / (folder + ".zip")
    archive.write_bytes(data)
    print(archive)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--verify", nargs=2, metavar=("ZIP", "TRUSTED_SHA256"))
    args = parser.parse_args()
    require(not git("status", "--porcelain", "--", "src", "platform/desktop",
                    "assets", "LICENSE", "tools/private_windows.py"), "Commit build inputs first")
    commit = git("rev-parse", "HEAD")
    folder = f"Draemvorn-{commit[:7]}-Windows-x64"
    expected = files(commit)
    if args.verify:
        expected[EXE] = None
        verify(Path(args.verify[0]).read_bytes(), args.verify[1], folder, expected)
    else:
        build(ROOT / "build" / "private" / commit[:7], folder, expected)


if __name__ == "__main__":
    main()
