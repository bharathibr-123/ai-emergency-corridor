"""Record a demo video and GIF of the running app (simulator -> optimiser -> monitor) and report browser errors.

    python -m uvicorn app.main:app --port 8000          # in one terminal
    EMO_DEMO_PASSWORD=... python -m scripts.record_demo --user admin --out docs/img

Needs: pip install playwright && playwright install chromium, and ffmpeg on the PATH.
"""
import argparse
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://localhost:8000")
    ap.add_argument("--user", default="admin")
    ap.add_argument("--out", default="docs/img")
    ap.add_argument("--sim-seconds", type=int, default=28, help="how long to let the scripted demo run")
    a = ap.parse_args()
    pw = os.environ.get("EMO_DEMO_PASSWORD")
    if not pw or not shutil.which("ffmpeg"):
        sys.exit("set EMO_DEMO_PASSWORD and install ffmpeg")
    from playwright.sync_api import sync_playwright
    out, tmp, errors = Path(a.out), Path(tempfile.mkdtemp()), []
    out.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={"width": 1440, "height": 900}, record_video_dir=str(tmp),
                            record_video_size={"width": 1440, "height": 900})
        pg = ctx.new_page()
        pg.on("console", lambda m: errors.append(f"console {m.type}: {m.text}") if m.type in ("error", "warning") else None)
        pg.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        pg.goto(f"{a.base}/login.html")
        pg.wait_for_timeout(1200)
        pg.fill("#u", a.user)
        pg.fill("#p", pw)
        pg.wait_for_timeout(600)
        pg.click("button")
        pg.wait_for_url(f"{a.base}/")
        pg.wait_for_timeout(2500)
        pg.click("#bDemo")
        pg.wait_for_timeout(1500)
        pg.mouse.wheel(0, 230)                     # bring the map into view
        pg.wait_for_timeout(a.sim_seconds * 1000)
        pg.goto(f"{a.base}/optimizer.html")
        pg.wait_for_timeout(1500)
        pg.fill("#n", "12")
        pg.fill("#seed", "0")
        pg.click("#run")
        pg.wait_for_selector("#out:not([hidden])", timeout=120000)
        pg.wait_for_timeout(2500)
        pg.mouse.wheel(0, 600)
        pg.wait_for_timeout(3500)
        pg.goto(f"{a.base}/monitor.html")
        pg.wait_for_timeout(4000)
        ctx.close()
        b.close()
    webm = max(tmp.glob("*.webm"), key=lambda f: f.stat().st_mtime)
    mp4, gif = out / "demo.mp4", out / "demo.gif"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(webm), "-c:v", "libx264", "-pix_fmt", "yuv420p",
                    "-crf", "28", "-movflags", "+faststart", str(mp4)], check=True)
    vf = "fps=5,scale=760:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=64[p];[s1][p]paletteuse=dither=bayer:bayer_scale=4"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(webm), "-vf", vf, str(gif)], check=True)
    print(f"mp4 {mp4.stat().st_size/1e6:.1f} MB, gif {gif.stat().st_size/1e6:.1f} MB")
    print("browser errors/warnings:", errors or "none")


if __name__ == "__main__":
    main()
