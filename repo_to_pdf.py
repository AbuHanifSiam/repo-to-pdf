#!/usr/bin/env python3
"""
repo-to-pdf
===========
Convert any markdown-based GitHub course/docs repository into a
beautifully formatted, fully navigable PDF — complete with a cover
page, clickable table of contents, and accurate page numbers.

Usage
-----
    python repo_to_pdf.py <github-url> [options]

Examples
--------
    python repo_to_pdf.py https://github.com/btholt/complete-intro-to-product-management
    python repo_to_pdf.py https://github.com/user/my-docs --title "My Docs" --output notes.pdf
    python repo_to_pdf.py https://github.com/user/repo --author "Jane Doe" --keep-temp
"""

import argparse
import base64
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

# ─── Dependency check ─────────────────────────────────────────────────────────
try:
    import markdown
except ImportError:
    print("[ERROR] Missing Python dependency. Run: pip install markdown")
    sys.exit(1)


# ─── CLI ──────────────────────────────────────────────────────────────────────

def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(
        prog="repo_to_pdf",
        description="Convert a markdown-based GitHub repo into a navigable PDF.",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
examples:
  python repo_to_pdf.py https://github.com/btholt/complete-intro-to-product-management
  python repo_to_pdf.py https://github.com/user/docs --output my-notes.pdf
  python repo_to_pdf.py https://github.com/user/repo --title "Custom Title" --author "Me"
        """,
    )
    p.add_argument("url",
                   help="GitHub repository URL (HTTPS or SSH)")
    p.add_argument("--output", "-o", default=None,
                   help="Output PDF file path (default: <repo-name>.pdf)")
    p.add_argument("--title", "-t", default=None,
                   help="Override document title")
    p.add_argument("--subtitle", "-s", default=None,
                   help="Document subtitle")
    p.add_argument("--author", "-a", default=None,
                   help="Override author name")
    p.add_argument("--branch", "-b", default=None,
                   help="Git branch to clone (default: repo default branch)")
    p.add_argument("--keep-temp", action="store_true",
                   help="Keep the cloned repo after PDF is generated")
    p.add_argument("--no-cover", action="store_true",
                   help="Skip the cover page")
    return p.parse_args()


# ─── Git ──────────────────────────────────────────────────────────────────────

def clone_repo(url: str, dest: Path, branch: str | None = None) -> None:
    """Shallow-clone a GitHub repository to dest."""
    cmd = ["git", "clone", "--depth=1"]
    if branch:
        cmd += ["--branch", branch]
    cmd += [url, str(dest)]

    print(f"[*] Cloning {url} ...")
    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode != 0:
        print(f"[ERROR] git clone failed:\n{result.stderr.strip()}", file=sys.stderr)
        sys.exit(1)
    print(f"[OK] Cloned -> {dest}")


# ─── Metadata detection ───────────────────────────────────────────────────────

def detect_metadata(
    repo: Path,
    cli_title: str | None,
    cli_author: str | None,
    cli_subtitle: str | None,
) -> dict:
    """
    Auto-detect title / author / subtitle from common metadata files.
    CLI arguments always win over detected values.
    Priority: course.json > package.json > README.md > repo folder name
    """
    title       = cli_title
    author      = cli_author
    subtitle    = cli_subtitle
    description = ""

    # ── course.json (Frontend Masters / holt.courses style) ──
    course_json = repo / "course.json"
    if course_json.exists():
        try:
            data = json.loads(course_json.read_text(encoding="utf-8"))
            title       = title    or data.get("title")
            subtitle    = subtitle or data.get("subtitle")
            description = data.get("description", "")
            auth = data.get("author", {})
            if isinstance(auth, dict):
                parts  = [auth.get("name"), auth.get("company")]
                author = author or " · ".join(p for p in parts if p)
            elif isinstance(auth, str):
                author = author or auth
        except Exception:
            pass

    # ── package.json ──
    pkg_json = repo / "package.json"
    if pkg_json.exists():
        try:
            data = json.loads(pkg_json.read_text(encoding="utf-8"))
            if not title:
                title = (
                    data.get("description")
                    or data.get("name", "").replace("-", " ").replace("_", " ").title()
                )
            if not author and isinstance(data.get("author"), str):
                author = data["author"]
        except Exception:
            pass

    # ── README.md — grab the first # heading ──
    readme = repo / "README.md"
    if readme.exists() and not title:
        try:
            for line in readme.read_text(encoding="utf-8", errors="replace").splitlines():
                m = re.match(r"^#\s+(.+)", line.strip())
                if m:
                    title = m.group(1).strip()
                    break
        except Exception:
            pass

    # ── Fallbacks ──
    if not title:
        title = repo.name.replace("-", " ").replace("_", " ").title()
    if not author:
        author = ""

    return {
        "title":       title,
        "author":      author,
        "subtitle":    subtitle or "",
        "description": description,
    }


# ─── File discovery ───────────────────────────────────────────────────────────

# Directories that should never be scanned
_SKIP_DIRS = frozenset({
    ".git", ".github", ".next", ".nuxt", ".vitepress",
    "node_modules", "vendor", "out", "dist", "build",
    "__pycache__", ".cache", "coverage",
})

# Top-level files that are boilerplate, not course content
_SKIP_ROOT_FILES = frozenset({
    "readme.md", "contributing.md", "license.md",
    "changelog.md", "code_of_conduct.md", "security.md",
})


def _should_skip(path: Path) -> bool:
    return any(part in _SKIP_DIRS for part in path.parts)


def discover_sections(repo: Path) -> list[dict]:
    """
    Returns an ordered list of sections:
        [{"title": str, "anchor": str, "files": [Path, ...]}, ...]

    Strategy (in priority order)
    -----------------------------
    1. Find directories at ANY depth that contain .md files directly AND have a
       numeric prefix (01-intro, 02-basics, ...).  Use those as chapters.
       This handles repos like:  repo/lessons/01-welcome/A-intro.md
    2. If no numbered dirs found, group by first-level subdirectory.
    3. If no subdirectories at all, treat all .md files as a flat "Contents" section.
    """
    _NUMBERED = re.compile(r"^\d+")

    all_md = sorted(
        [f for f in repo.rglob("*.md") if not _should_skip(f)],
        key=lambda p: str(p).lower(),
    )

    # -- Group files by their IMMEDIATE parent directory ----------------------
    by_parent: dict[Path, list[Path]] = {}
    for f in all_md:
        by_parent.setdefault(f.parent, []).append(f)

    # -- Strategy 1: numbered directories anywhere in the tree ----------------
    numbered_parents = [
        d for d in by_parent
        if _NUMBERED.match(d.name) and d != repo
    ]

    if numbered_parents:
        sections = []
        for d in sorted(numbered_parents, key=lambda p: str(p).lower()):
            files  = sorted(by_parent[d])
            clean  = re.sub(r"^\d+[-_.\s]+", "", d.name)
            title  = clean.replace("-", " ").replace("_", " ").title() or d.name
            anchor = "sec-" + re.sub(r"[^a-z0-9]+", "-", d.name.lower()).strip("-")
            sections.append({"title": title, "anchor": anchor, "files": files})
        return sections

    # -- Strategy 2: group by first-level subdirectory ------------------------
    subdirs: dict[str, list[Path]] = {}
    root_md: list[Path] = []

    for f in all_md:
        rel   = f.relative_to(repo)
        parts = rel.parts
        if len(parts) == 1:
            if f.name.lower() not in _SKIP_ROOT_FILES:
                root_md.append(f)
        else:
            subdirs.setdefault(parts[0], []).append(f)

    if subdirs:
        sections = []
        for dir_name in sorted(subdirs.keys()):
            files     = sorted(subdirs[dir_name], key=lambda p: str(p).lower())
            clean     = re.sub(r"^\d+[-_.\s]+", "", dir_name)
            sec_title = clean.replace("-", " ").replace("_", " ").title() or dir_name
            anchor    = "sec-" + re.sub(r"[^a-z0-9]+", "-", dir_name.lower()).strip("-")
            sections.append({"title": sec_title, "anchor": anchor, "files": files})
        if root_md:
            sections.insert(0, {"title": "Introduction", "anchor": "sec-intro", "files": root_md})
        return sections
    else:
        # Flat repo
        files = root_md or all_md
        return [{"title": "Contents", "anchor": "sec-contents", "files": files}]


# ─── Image embedding ──────────────────────────────────────────────────────────

_MIME = {
    ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
    ".gif": "image/gif", ".svg": "image/svg+xml", ".webp": "image/webp",
}


def _to_data_uri(path: Path) -> str | None:
    mime = _MIME.get(path.suffix.lower())
    if not mime or not path.is_file():
        return None
    return f"data:{mime};base64,{base64.b64encode(path.read_bytes()).decode()}"


def _resolve_img(src: str, md_file: Path, repo: Path) -> str:
    """Resolve an image src to a base64 data URI, trying several locations."""
    src = src.strip()
    if src.startswith(("data:", "http://", "https://")):
        return src

    # 1. Relative to the markdown file
    uri = _to_data_uri((md_file.parent / src).resolve())
    if uri:
        return uri

    # 2. Relative to repo root (strip leading slash)
    uri = _to_data_uri((repo / src.lstrip("/")).resolve())
    if uri:
        return uri

    # 3. Search common image directories by filename alone
    name = Path(src).name
    for img_dir in [
        repo / "public" / "images", repo / "public",
        repo / "images", repo / "assets", repo / "img", repo / "static",
    ]:
        uri = _to_data_uri(img_dir / name)
        if uri:
            return uri

    return src  # fallback: keep original src (may be broken in PDF)


def _embed_images(html: str, md_file: Path, repo: Path) -> str:
    def replacer(m):
        before, src, after = m.group(1), m.group(2), m.group(3)
        return f'{before}src="{_resolve_img(src, md_file, repo)}"{after}'
    return re.sub(r'(<img\s[^>]*?)src="([^"]*)"([^>]*>)', replacer, html)


# ─── Text helpers ─────────────────────────────────────────────────────────────

def strip_frontmatter(text: str) -> str:
    """Remove YAML / TOML frontmatter fences (--- ... ---)."""
    return re.sub(r"^---\s*\n.*?\n---\s*\n", "", text, flags=re.DOTALL).strip()


def file_to_title(filename: str) -> str:
    """
    'A-what-does-a-pm-do.md'  →  'What Does a PM Do'
    '03-getting-started.md'   →  'Getting Started'
    """
    stem  = Path(filename).stem
    slug  = re.sub(r"^[A-Za-z\d][-_]", "", stem)   # strip single-char prefix
    slug  = re.sub(r"^\d+[-_]", "", slug)            # strip numeric prefix
    words = slug.replace("-", " ").replace("_", " ").split()
    LOWER = {"a","an","the","and","but","or","for","nor","on","at","to","by","in","of","up","as"}
    out   = []
    for i, w in enumerate(words):
        if re.fullmatch(r"[A-Z]{2,5}", w):   # PM, API, CSS …
            out.append(w)
        elif i == 0 or w.lower() not in LOWER:
            out.append(w.capitalize())
        else:
            out.append(w.lower())
    return " ".join(out) if out else stem.replace("-", " ").title()


# ─── CSS ──────────────────────────────────────────────────────────────────────

_CSS = """
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&family=Fira+Code:wght@400;500&display=swap');

@page { size: A4; margin: 20mm 18mm 22mm 18mm; }
@page :first { margin: 0; }

* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  font-size: 10.5pt; line-height: 1.75; color: #1e293b; background: white;
}
.page-break { page-break-before: always; break-before: page; }

/* ── Cover ── */
.cover-page {
  width: 100%; height: 100vh;
  background: linear-gradient(145deg, #0f172a 0%, #1e3a5f 50%, #0ea5e9 100%);
  display: flex; align-items: center; justify-content: center;
}
.cover-inner { text-align: center; color: white; padding: 60px 40px; }
.cover-badge {
  display: inline-block;
  background: rgba(14,165,233,.25); border: 1px solid rgba(14,165,233,.6);
  color: #7dd3fc; font-size: 8.5pt; font-weight: 600;
  letter-spacing: 2px; text-transform: uppercase;
  padding: 5px 18px; border-radius: 20px; margin-bottom: 30px;
}
.cover-title {
  font-size: 32pt; font-weight: 900; color: white;
  line-height: 1.15; margin-bottom: 14px; letter-spacing: -0.5px;
}
.cover-subtitle { font-size: 13pt; font-weight: 300; color: #bae6fd; margin-bottom: 46px; }
.cover-author { border-top: 1px solid rgba(255,255,255,.18); padding-top: 22px; margin-top: 22px; }
.author-name  { font-size: 13pt; font-weight: 700; color: white; }
.author-co    { font-size: 9.5pt; color: #94d3f7; margin-top: 4px; }
.cover-repo   { margin-top: 36px; font-size: 8pt; color: rgba(255,255,255,.32); letter-spacing: 1.5px; }

/* ── TOC ── */
.toc-page { padding: 24px 0 40px; }
.toc-heading {
  font-size: 22pt; font-weight: 800; color: #0f172a;
  border-bottom: 3px solid #0ea5e9; padding-bottom: 10px; margin-bottom: 28px;
}
.toc-list { list-style: none; padding: 0; }
.toc-chapter, .toc-lesson { list-style: none; }
.toc-chapter { margin-top: 14px; padding: 2px 0; }
.toc-lesson  { padding: 1px 0 1px 20px; }
.toc-link {
  display: flex; align-items: baseline; width: 100%;
  text-decoration: none; padding: 3px 4px; border-radius: 4px;
}
.toc-chapter .toc-link .toc-title { font-size: 12pt; font-weight: 700; color: #1e40af; white-space: nowrap; }
.toc-lesson  .toc-link .toc-title { font-size: 10pt; font-weight: 400; color: #475569; white-space: nowrap; }
.toc-dots { flex: 1; border-bottom: 1.5px dotted #94a3b8; margin: 0 8px 3px; min-width: 12px; }
.pg-num { min-width: 30px; text-align: right; white-space: nowrap; }
.toc-chapter .pg-num { font-size: 11pt; font-weight: 700; color: #0ea5e9; }
.toc-lesson  .pg-num { font-size: 9.5pt; font-weight: 500; color: #0ea5e9; }

/* ── Chapter divider ── */
.chapter-divider {
  background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%);
  color: white; padding: 80px 48px; min-height: 220px;
  display: flex; align-items: center;
}
.chapter-inner { max-width: 480px; }
.chapter-label {
  display: block; font-size: 8.5pt; font-weight: 600;
  letter-spacing: 3px; text-transform: uppercase; color: #7dd3fc; margin-bottom: 12px;
}
.chapter-title { font-size: 26pt; font-weight: 800; color: white; line-height: 1.2; }

/* ── Lesson article ── */
.lesson { padding: 20px 0 30px; border-bottom: 1px solid #e2e8f0; }
.lesson-title {
  font-size: 17pt; font-weight: 800; color: #0f172a;
  margin-bottom: 18px; padding-bottom: 8px; border-bottom: 2px solid #0ea5e9;
}
.lesson-body { color: #334155; }

/* ── Typography ── */
h1,h2,h3,h4,h5 { font-weight: 700; color: #0f172a; margin-top: 22px; margin-bottom: 10px; line-height: 1.3; }
h1 { font-size: 15pt; }
h2 { font-size: 13pt; color: #1e3a8a; }
h3 { font-size: 11.5pt; }
h4 { font-size: 10.5pt; }
p  { margin-bottom: 12px; }
a  { color: #0369a1; text-decoration: none; }
strong { font-weight: 700; color: #1e293b; }

/* ── Blockquote ── */
blockquote {
  border-left: 4px solid #0ea5e9; background: #f0f9ff;
  margin: 16px 0; padding: 12px 18px;
  border-radius: 0 8px 8px 0; color: #1e40af; font-style: italic;
}
blockquote p { margin: 0; }

/* ── Lists ── */
ul,ol { margin: 10px 0 14px 24px; color: #334155; }
li    { margin-bottom: 5px; line-height: 1.6; }

/* ── Code ── */
code {
  font-family: 'Fira Code','Cascadia Code','Consolas',monospace;
  font-size: 9pt; background: #f1f5f9; border: 1px solid #e2e8f0;
  padding: 2px 6px; border-radius: 4px; color: #be185d;
}
pre { background: #1e293b; border-radius: 10px; padding: 16px 18px; margin: 14px 0; }
pre code { background: none; border: none; padding: 0; color: #e2e8f0; font-size: 8.5pt; line-height: 1.6; }

/* ── Tables ── */
table { width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 9.5pt; }
th    { background: #0f172a; color: white; padding: 9px 14px; text-align: left; font-weight: 600; }
td    { padding: 8px 14px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
tr:nth-child(even) td { background: #f8fafc; }

/* ── Images ── */
img { max-width: 85%; height: auto; display: block; margin: 18px auto; border-radius: 8px; box-shadow: 0 4px 16px rgba(0,0,0,.12); }

/* ── HR ── */
hr { border: none; border-top: 2px solid #e2e8f0; margin: 24px 0; }
"""


# ─── HTML builder ─────────────────────────────────────────────────────────────

def build_html(meta: dict, sections: list[dict], repo: Path, no_cover: bool = False) -> str:
    md_conv     = markdown.Markdown(extensions=["tables", "fenced_code", "attr_list"])
    body_parts  = []
    toc_entries = []

    # ── Cover page ──
    if not no_cover:
        subtitle_html = f'<p class="cover-subtitle">{meta["subtitle"]}</p>' if meta["subtitle"] else ""
        author_html   = (
            f'<div class="cover-author"><p class="author-name">{meta["author"]}</p></div>'
            if meta["author"] else ""
        )
        body_parts.append(f"""
        <div class="cover-page">
          <div class="cover-inner">
            <div class="cover-badge">Course Notes</div>
            <h1 class="cover-title">{meta["title"]}</h1>
            {subtitle_html}
            {author_html}
            <p class="cover-repo">{repo.name}</p>
          </div>
        </div>
        <div class="page-break"></div>""")

    # ── Sections & lessons ──
    for sec in sections:
        ch_anchor = sec["anchor"]
        sec_title = sec["title"]

        body_parts.append(f"""
        <div class="chapter-divider page-break" id="{ch_anchor}" data-anchor="{ch_anchor}">
          <div class="chapter-inner">
            <span class="chapter-label">Section</span>
            <h2 class="chapter-title">{sec_title}</h2>
          </div>
        </div>""")

        toc_entries.append(
            f'<li class="toc-chapter" data-target="{ch_anchor}">'
            f'<a href="#{ch_anchor}" class="toc-link">'
            f'<span class="toc-title">{sec_title}</span>'
            f'<span class="toc-dots"></span>'
            f'<span class="pg-num">\u2026</span>'
            f'</a></li>'
        )

        for i, md_file in enumerate(sec["files"]):
            raw   = md_file.read_text(encoding="utf-8", errors="replace")
            clean = strip_frontmatter(raw)
            md_conv.reset()
            body  = md_conv.convert(clean)
            body  = _embed_images(body, md_file, repo)

            lname     = file_to_title(md_file.name)
            ls_anchor = f"{ch_anchor}-l{i}"

            toc_entries.append(
                f'<li class="toc-lesson" data-target="{ls_anchor}">'
                f'<a href="#{ls_anchor}" class="toc-link">'
                f'<span class="toc-title">&#8594; {lname}</span>'
                f'<span class="toc-dots"></span>'
                f'<span class="pg-num">\u2026</span>'
                f'</a></li>'
            )

            body_parts.append(f"""
            <article class="lesson" id="{ls_anchor}" data-anchor="{ls_anchor}">
              <h2 class="lesson-title">{lname}</h2>
              <div class="lesson-body">{body}</div>
            </article>""")

    # ── TOC block (inserted after cover) ──
    toc_block = (
        '<div class="toc-page page-break">'
        '<h2 class="toc-heading">Table of Contents</h2>'
        '<ul class="toc-list">'
        + "\n".join(toc_entries)
        + "</ul></div>"
    )

    full_body = body_parts[0] + toc_block + "\n".join(body_parts[1:]) if body_parts else toc_block

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>{meta["title"]}</title>
  <style>{_CSS}</style>
</head>
<body>
{full_body}
</body>
</html>"""


# ─── PDF generation ───────────────────────────────────────────────────────────

def generate_pdf(html_path: Path, pdf_path: Path, script_dir: Path) -> None:
    renderer = script_dir / "pdf_renderer.cjs"
    if not renderer.exists():
        print(f"[ERROR] pdf_renderer.cjs not found at {renderer}", file=sys.stderr)
        print("        Make sure both files are in the same directory.", file=sys.stderr)
        sys.exit(1)

    result = subprocess.run(
        ["node", str(renderer), str(html_path), str(pdf_path)],
        text=True,
    )
    if result.returncode != 0:
        print("[ERROR] PDF generation failed.", file=sys.stderr)
        sys.exit(1)


# ─── Main ─────────────────────────────────────────────────────────────────────

def main() -> None:
    args       = parse_args()
    script_dir = Path(__file__).parent.resolve()

    # Derive repo name from URL
    repo_name = args.url.rstrip("/").split("/")[-1]
    if repo_name.endswith(".git"):
        repo_name = repo_name[:-4]

    out_pdf = Path(args.output) if args.output else Path(f"{repo_name}.pdf")

    tmp_dir  = Path(tempfile.mkdtemp(prefix="repo_to_pdf_"))
    repo_dir = tmp_dir / repo_name

    try:
        # 1. Clone
        clone_repo(args.url, repo_dir, args.branch)

        # 2. Detect metadata
        meta = detect_metadata(repo_dir, args.title, args.author, args.subtitle)
        print(f"[*] Title:  {meta['title']}")
        if meta["author"]:
            print(f"[*] Author: {meta['author']}")

        # 3. Discover markdown files
        sections = discover_sections(repo_dir)
        total    = sum(len(s["files"]) for s in sections)
        print(f"[*] Found {len(sections)} section(s) with {total} markdown file(s)")

        if total == 0:
            print("[ERROR] No markdown files found in this repository.", file=sys.stderr)
            sys.exit(1)

        for sec in sections:
            print(f"    * {sec['title']:30s}  ({len(sec['files'])} file(s))")

        # 4. Build HTML
        print("[*] Building styled HTML document...")
        html      = build_html(meta, sections, repo_dir, no_cover=args.no_cover)
        html_path = tmp_dir / f"{repo_name}.html"
        html_path.write_text(html, encoding="utf-8")
        print(f"[OK] HTML -> {html_path}")

        # 5. Render PDF
        print("[*] Rendering PDF via Puppeteer (this may take a moment)...")
        generate_pdf(html_path, out_pdf.resolve(), script_dir)

        size_mb = out_pdf.stat().st_size / (1024 * 1024)
        print(f"\n[DONE] PDF saved -> {out_pdf.resolve()}")
        print(f"       Size: {size_mb:.1f} MB")

    finally:
        if args.keep_temp:
            print(f"[*] Temp files kept at: {tmp_dir}")
        else:
            shutil.rmtree(tmp_dir, ignore_errors=True)


if __name__ == "__main__":
    main()
