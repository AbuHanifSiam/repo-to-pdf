# 📄 repo-to-pdf

> Convert any markdown-based GitHub course or docs repository into a beautifully formatted, fully navigable PDF — complete with a cover page, clickable table of contents, and accurate page numbers.

![Python](https://img.shields.io/badge/Python-3.10%2B-blue?logo=python)
![Node.js](https://img.shields.io/badge/Node.js-16%2B-green?logo=node.js)
![License](https://img.shields.io/badge/License-MIT-yellow)

---

## ✨ Features

- 🔗 **One command** — just paste a GitHub URL
- 📑 **Auto-detects structure** — works with numbered dirs (`01-intro/`, `02-basics/`) or flat repos
- 🏷️ **Smart metadata** — reads title & author from `course.json`, `package.json`, or `README.md`
- 🖼️ **Embedded images** — all images baked in as base64 (works offline)
- 📋 **Clickable TOC** — every entry jumps to its section in the PDF
- 🔢 **Accurate page numbers** — calculated dynamically, injected before rendering
- 📖 **Single page number** — no duplicates, clean footer only
- 🎨 **Premium design** — dark gradient cover, Inter font, chapter dividers, code highlighting

---

## 📋 Requirements

| Tool | Version |
|------|---------|
| Python | 3.10 or higher |
| Node.js | 16 or higher |
| Git | Any recent version |

---

## 🚀 Quick Start

### 1. Clone this repo

```bash
git clone https://github.com/YOUR_USERNAME/repo-to-pdf.git
cd repo-to-pdf
```

### 2. Install dependencies

**Windows:**
```bat
install.bat
```

**macOS / Linux:**
```bash
chmod +x install.sh && ./install.sh
```

**Manual:**
```bash
pip install -r requirements.txt
npm install
```

### 3. Run it!

```bash
python repo_to_pdf.py https://github.com/btholt/complete-intro-to-product-management
```

That's it. A PDF will appear in the current directory. ✅

---

## 📖 Usage

```
python repo_to_pdf.py <github-url> [options]
```

### Arguments

| Argument | Description |
|----------|-------------|
| `url` | GitHub repository URL *(required)* |
| `--output`, `-o` | Output PDF path (default: `<repo-name>.pdf`) |
| `--title`, `-t` | Override the document title |
| `--subtitle`, `-s` | Add a subtitle below the title |
| `--author`, `-a` | Override the author name |
| `--branch`, `-b` | Clone a specific branch |
| `--keep-temp` | Keep the cloned repo after conversion |
| `--no-cover` | Skip the cover page |

### Examples

```bash
# Basic — uses repo name, auto-detects title & author
python repo_to_pdf.py https://github.com/btholt/complete-intro-to-product-management

# Custom output filename
python repo_to_pdf.py https://github.com/user/my-docs --output my-notes.pdf

# Override title and author
python repo_to_pdf.py https://github.com/user/repo \
  --title "Advanced React Patterns" \
  --author "Kent C. Dodds"

# Specific branch, keep cloned repo for inspection
python repo_to_pdf.py https://github.com/user/repo --branch main --keep-temp

# Skip cover page (content-only PDF)
python repo_to_pdf.py https://github.com/user/repo --no-cover
```

---

## 🗂️ How It Works

```
GitHub URL
    │
    ▼
git clone (shallow)
    │
    ▼
Auto-detect metadata ──► course.json / package.json / README.md
    │
    ▼
Discover sections ──────► Numbered dirs → chapters │ Flat files → single section
    │
    ▼
Build HTML document ────► Cover + TOC (placeholders) + Chapters + Lessons
    │
    ▼
Puppeteer (headless Chrome)
    ├── Emulate print media
    ├── Measure element positions → calculate page numbers
    ├── Inject page numbers into TOC
    └── Render A4 PDF with clickable links
    │
    ▼
  output.pdf ✅
```

---

## 🗃️ Supported Repo Structures

### Numbered chapters (most common for courses)
```
repo/
├── 01-introduction/
│   ├── A-welcome.md
│   └── B-setup.md
├── 02-basics/
│   ├── A-concepts.md
│   └── B-examples.md
└── course.json
```

### Flat markdown files
```
repo/
├── getting-started.md
├── core-concepts.md
├── advanced-topics.md
└── conclusion.md
```

### Mixed (any structure with .md files)
The tool recursively finds all `.md` files, skips boilerplate (`README`, `CONTRIBUTING`, `LICENSE`, `CHANGELOG`), and groups by top-level directory.

---

## 📁 Project Structure

```
repo-to-pdf/
├── repo_to_pdf.py      # Main CLI — clone, discover, build HTML
├── pdf_renderer.cjs    # Node.js — HTML → PDF via Puppeteer
├── requirements.txt    # Python deps (markdown)
├── package.json        # Node deps (puppeteer)
├── install.bat         # Windows setup
├── install.sh          # macOS/Linux setup
└── README.md
```

---

## 🤔 Why This Exists

I take notes best with a pen on physical paper or a tablet with a stylus. Many online courses are delivered as video + webpage — formats I can't annotate.

This tool converts any markdown course repo into a fully navigable PDF that I can open on my tablet and write all over. If you learn the same way, this is for you.

---

## 🐛 Troubleshooting

**`git clone` fails**
- Check that the repo URL is correct and publicly accessible
- For private repos, ensure your SSH key or token is configured

**`node` not found**
- Install Node.js from [nodejs.org](https://nodejs.org)

**PDF is blank or missing content**
- Run with `--keep-temp` and inspect the generated HTML file
- Some repos use non-standard image paths that may not resolve

**Page numbers are off by 1-2**
- This is a known approximation — the calculation uses `offsetTop / A4_height`
- Open an issue with the repo URL and we can improve the heuristic

---

## 📄 License

MIT — free to use, modify, and share.
