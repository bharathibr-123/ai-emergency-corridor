"""Bundle frontend/ (index.html + css + js modules) into ONE offline HTML file.

    python scripts/build_standalone.py        ->  standalone/orchestrator-standalone.html

The standalone file runs by double-clicking it (no server, no internet). Backend
features (server-side token checks, database, monitor) need the FastAPI server.
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FE = ROOT / "frontend"
OUT = ROOT / "standalone" / "orchestrator-standalone.html"

html = (FE / "index.html").read_text(encoding="utf-8")
css = (FE / "css" / "styles.css").read_text(encoding="utf-8")
html = html.replace('<link rel="stylesheet" href="css/styles.css">', "<style>\n" + css + "</style>")
icon = (FE / "favicon.svg").read_text(encoding="utf-8").strip()
html = html.replace('<link rel="icon" href="favicon.svg">',
                    '<link rel="icon" href="data:image/svg+xml,' + icon.replace('"', "'").replace("#", "%23") + '">')
srcs = re.findall(r'<script src="(js/[^"]+)"></script>', html)
code = "\n".join((FE / s).read_text(encoding="utf-8").replace("'use strict';\n", "", 1) for s in srcs)
bundle = "<script>\n(()=>{\n'use strict';\n" + code + "\n})();\n</script>"
first = html.index(f'<script src="{srcs[0]}"></script>')
last_tag = f'<script src="{srcs[-1]}"></script>'
last = html.index(last_tag) + len(last_tag)
html = html[:first] + bundle + html[last:]
OUT.parent.mkdir(exist_ok=True)
OUT.write_text(html, encoding="utf-8")
print(f"wrote {OUT.relative_to(ROOT)} ({len(html)//1024} KB, {len(srcs)} modules)")
