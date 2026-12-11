#!/usr/bin/env python3
"""Bundle each page into one self-contained HTML file (CSS, JS and images inlined)
so it can be previewed without hosting. Discord sign-in, the volunteer button and
the lead application need the hosted site, so they are inert in these files.
Usage: python3 tools/build-preview.py [out-dir]"""
import base64, mimetypes, pathlib, re, sys

root = pathlib.Path(__file__).resolve().parent.parent
site = root / "public"
out_dir = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else root / "preview")
out_dir.mkdir(parents=True, exist_ok=True)

# Source page -> (preview file name, the site path that links to it)
PAGES = {
    "index.html": ("owasp-mcallen-preview.html", "/"),
    "projects/index.html": ("owasp-mcallen-projects-preview.html", "/projects/"),
    "leads/apply/index.html": ("owasp-mcallen-lead-application-preview.html", "/leads/apply/"),
}

def data_uri(path):
    mime = mimetypes.guess_type(path.name)[0] or ("image/svg+xml" if path.suffix == ".svg" else "application/octet-stream")
    if path.suffix == ".webp": mime = "image/webp"
    return f"data:{mime};base64,{base64.b64encode(path.read_bytes()).decode()}"

css = (site / "css/styles.css").read_text()
css = re.sub(r'url\("\.\./([^"]+)"\)', lambda m: f'url("{data_uri(site / m.group(1))}")', css)

def link_previews(html):
    # Longest paths first, so "/" doesn't swallow "/projects/".
    for _, (dest, path) in sorted(PAGES.items(), key=lambda p: -len(p[1][1])):
        html = re.sub(rf'href="{re.escape(path)}(#[^"]*)?"', lambda m: f'href="{dest}{m.group(1) or ""}"', html)
    return html

for src, (dest, _) in PAGES.items():
    html = (site / src).read_text()
    html = re.sub(r'<link rel="stylesheet" href="/?css/styles\.css" />', lambda m: f"<style>\n{css}\n</style>", html)
    html = re.sub(r'<script src="/?js/([a-z-]+\.js)"></script>', lambda m: f"<script>\n{(site / 'js' / m.group(1)).read_text()}\n</script>", html)
    html = re.sub(r'(src|href)="/?(assets/[^"]+)"', lambda m: f'{m.group(1)}="{data_uri(site / m.group(2))}"', html)
    html = link_previews(html)
    html = html.replace("<title>", '<meta name="robots" content="noindex" />\n  <title>[PREVIEW] ', 1)
    out = out_dir / dest
    out.write_text(html)
    print(f"wrote {out} ({out.stat().st_size // 1024} KB)")
