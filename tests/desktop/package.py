"""Negative controls for a freshly built private Windows ZIP, without starting it."""
import hashlib
import io
from pathlib import Path
import subprocess
import sys
import tempfile
import zipfile

root = Path(__file__).resolve().parents[2]
head = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=root, text=True)[:7]
folder = f"Draemvorn-{head}-Windows-x64"
archive = root / "build" / "private" / head / (folder + ".zip")
data = archive.read_bytes()


def verify(path, digest, error=None):
    cmd = [sys.executable, root / "tools/private_windows.py", "--verify", path, digest]
    result = subprocess.run(cmd, capture_output=True, text=True)
    if error is None:
        result.check_returncode()
        print(result.stdout.strip())
    elif not result.returncode or error not in result.stderr:
        raise AssertionError((path, result.returncode, result.stderr))
    else:
        print("PASS rejected", error)


verify(archive, hashlib.sha256(data).hexdigest())
verify(archive, "0" * 64, "Wrong ZIP SHA-256")
with tempfile.TemporaryDirectory() as temp:
    path = Path(temp) / "fixture.zip"
    with zipfile.ZipFile(io.BytesIO(data)) as original:
        for extra in ("AshenDepths1.sav", "settings.ini", "../outside", None):
            with zipfile.ZipFile(path, "w") as altered:
                for name in original.namelist():
                    payload = original.read(name)
                    if not extra and name.endswith(".exe"):
                        payload = b"invalid header"
                    altered.writestr(name, payload)
                if extra:
                    altered.writestr(folder + "/" + extra, b"fixture")
            verify(path, hashlib.sha256(path.read_bytes()).hexdigest(),
                   "Unexpected, missing" if extra else "Missing DOS header")
