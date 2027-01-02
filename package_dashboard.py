"""Create one self-contained dashboard from the same files used by Pages."""
import argparse
import base64
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA_FILES = ("results.json", "data/catalog.json", "data/catalog-en.json",
              "data/evidence-en.json", "data/comparisons.json", "data/methods.json")
OUTPUT = ROOT / "dist" / "ai-human-benchmarks.html"
DOCUMENTS = ("RESEARCH.md", "README.md", "candidates.md")


def embedded_data(data):
    # Keep user-supplied text in data, even if a source contains an HTML end tag.
    return json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("<", r"\u003c")


def standalone():
    page = (ROOT / "index.html").read_text(encoding="utf-8")
    style = (ROOT / "dashboard.css").read_text(encoding="utf-8")
    page = page.replace('<link rel="stylesheet" href="dashboard.css">', f"<style>{style}</style>")
    script_tag = r'  <script src="([\w.-]+\.js)" defer></script>\n'
    scripts = re.findall(script_tag, page)
    if not scripts or scripts[-1] != "dashboard.js":
        raise ValueError("Dashboard script list changed")
    page = re.sub(script_tag, "", page)
    for name in DOCUMENTS:
        # Native downloads also work from a file: URL with networking disabled.
        remote = f'href="https://github.com/CreateWithHao/research-ai-human-benchmark-tracker/blob/main/{name}"'
        if page.count(remote) != 1:
            raise ValueError(f"Missing or ambiguous document link: {name}")
        encoded = base64.b64encode((ROOT / name).read_bytes()).decode("ascii")
        page = page.replace(remote, f'download="{name}" href="data:text/markdown;charset=utf-8;base64,{encoded}"')
    data = {"./" + name: json.loads((ROOT / name).read_text(encoding="utf-8")) for name in DATA_FILES}
    # Inline scripts run after the markup. The theme bootstrap stays in the head.
    blocks = [f"<script>window.benchmarkData={embedded_data(data)}</script>"]
    for name in scripts:
        code = (ROOT / name).read_text(encoding="utf-8")
        if "</script" in code.lower():
            raise ValueError(f"Unsafe inline script: {name}")
        blocks.append(f"<script>\n{code}\n</script>")
    return page.replace("</body>", "\n".join(blocks) + "\n</body>")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Check an existing bundle without writing")
    args = parser.parse_args()
    content = standalone().encode("utf-8")
    if args.check:
        if not OUTPUT.exists() or OUTPUT.read_bytes() != content:
            parser.error("Offline bundle is stale. Run python3 package_dashboard.py")
    else:
        OUTPUT.parent.mkdir(exist_ok=True)
        temp = OUTPUT.with_suffix(".html.tmp")
        temp.write_bytes(content)
        temp.replace(OUTPUT)
    print(OUTPUT)
