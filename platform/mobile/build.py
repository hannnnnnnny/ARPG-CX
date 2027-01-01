"""Compile the disposable mobile chapter and practice room and inline the WASM and notices."""
from argparse import ArgumentParser
from base64 import b64encode
import os
from pathlib import Path
import shlex
import subprocess
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

parser = ArgumentParser(description=__doc__)
parser.add_argument("--zip", action="store_true", help="package the page with a stable timestamp")
args = parser.parse_args()

here = Path(__file__).resolve().parent
root = here.parents[1]
out = root / "build/mobile"
out.mkdir(parents=True, exist_ok=True)
wasm = out / "practice.wasm"
core = [
    p.relative_to(root) for p in sorted((root / "src").rglob("*.c")) if p.name != "runner.c"
]
subprocess.run([
    *shlex.split(os.environ.get("ZIG", "zig")), "cc", "-target", "wasm32-wasi",
    "-mexec-model=reactor", "-std=c99", "-Os", "-DGFX_HD", "-DPRACTICE_TOUCH",
    "-Isrc", "-Iplatform/mobile", "-Wl,--strip-all", "-Wl,-z,stack-size=1048576",
    "-Wl,--export-memory", "platform/mobile/main.c", "platform/mobile/touch.c", "platform/mobile/lantern.c",
    *core, "-o", wasm, "-lm",
], cwd=root, check=True)
licenses = [root / "LICENSE", *sorted(root.glob("assets/fonts*/**/*.txt"))]
notices = "\n".join(p.read_text(encoding="utf-8").replace("--", "- -") for p in licenses)
html = (here / "index.html").read_text(encoding="utf-8")
html = html.replace("STYLE_HERE", (here / "mobile.css").read_text(encoding="utf-8"))
for name in ("courier", "cover", "inn", "road", "wharf", "bridge", "tower"):
    data = b64encode((here / "art" / (name + ".webp")).read_bytes()).decode("ascii")
    html = html.replace(name.upper() + "_HERE", "data:image/webp;base64," + data)
html = html.replace("SOUND_HERE", (here / "sound.js").read_text(encoding="utf-8"))
html = html.replace("STRIDE_HERE", (here / "stride.js").read_text(encoding="utf-8"))
html = html.replace("ROOM_HERE", (here / "room.js").read_text(encoding="utf-8"))
html = html.replace("CHAPTER_HERE", (here / "chapter.js").read_text(encoding="utf-8"))
html = html.replace("CONTROLS_HERE", (here / "controls.js").read_text(encoding="utf-8"))
html = html.replace("GAME_HERE", (here / "game.js").read_text(encoding="utf-8"))
html = html.replace("EMBED_HERE", b64encode(wasm.read_bytes()).decode("ascii"))
html = html.replace("LICENSE_HERE", notices)
(out / "index.html").write_bytes(html.encode("utf-8"))
print(out / "index.html")

if args.zip:
    archive = out / "Draemvorn-mobile.zip"
    with ZipFile(archive, "w") as bundle:
        entry = ZipInfo("index.html")
        entry.external_attr = 0o100644 << 16
        bundle.writestr(entry, html.encode("utf-8"), compress_type=ZIP_DEFLATED, compresslevel=9)
    print(archive)
