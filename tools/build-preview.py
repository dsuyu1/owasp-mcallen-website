#!/usr/bin/env python3
"""Bundle the site into one self-contained HTML file (CSS, JS and images inlined)
so it can be previewed without hosting. Usage: python3 tools/build-preview.py [out.html]"""
import base64, mimetypes, pathlib, re, sys

root = pathlib.Path(__file__).resolve().parent.parent
out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else root / "preview" / "owasp-mcallen-preview.html")
out.parent.mkdir(parents=True, exist_ok=True)

def data_uri(path):
    mime = mimetypes.guess_type(path.name)[0] or ("image/svg+xml" if path.suffix == ".svg" else "application/octet-stream")
    if path.suffix == ".webp": mime = "image/webp"
    return f"data:{mime};base64,{base64.b64encode(path.read_bytes()).decode()}"

html = (root / "index.html").read_text()
css = (root / "css/styles.css").read_text()
css = re.sub(r'url\("\.\./([^"]+)"\)', lambda m: f'url("{data_uri(root / m.group(1))}")', css)
js = (root / "js/main.js").read_text()

html = html.replace('<link rel="stylesheet" href="css/styles.css" />', f"<style>\n{css}\n</style>")
html = html.replace('<script src="js/main.js"></script>', f"<script>\n{js}\n</script>")
html = re.sub(r'(src|href)="(assets/[^"]+)"', lambda m: f'{m.group(1)}="{data_uri(root / m.group(2))}"', html)
html = html.replace("<title>", '<meta name="robots" content="noindex" />\n  <title>[PREVIEW] ', 1)
out.write_text(html)
print(f"wrote {out} ({out.stat().st_size // 1024} KB)")
