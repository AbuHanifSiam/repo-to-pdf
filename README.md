# 📄 repo-to-pdf

> Convert any markdown-based GitHub course or docs repository into a beautifully formatted, fully navigable PDF — complete with a cover page, clickable table of contents, and accurate page numbers.

[![npm](https://img.shields.io/npm/v/repo-pdf-notes?logo=npm)](https://www.npmjs.com/package/repo-pdf-notes)
[![npm downloads](https://img.shields.io/npm/dm/repo-pdf-notes)](https://www.npmjs.com/package/repo-pdf-notes)
![Node.js](https://img.shields.io/badge/Node.js-18%2B-green?logo=node.js)
![License](https://img.shields.io/badge/License-MIT-yellow)

---

## 🚀 Quick Start

No install, no clone — one command:

```bash
npx repo-pdf-notes https://github.com/btholt/complete-intro-to-product-management
```

A PDF appears in your current directory. ✅

Install it globally if you use it often:

```bash
npm install -g repo-pdf-notes
repo-pdf-notes https://github.com/user/docs
```

The only requirements are **Node.js 18+** and **git**. Chromium is downloaded automatically by Puppeteer on first install (~200 MB).

---

## ✨ Features

- 🔗 **One command** — paste a GitHub URL, or point it at a local folder
- 📑 **Auto-detects structure** — numbered dirs (`01-intro/`, `02-basics/`) or flat repos
- 🏷️ **Smart metadata** — reads title & author from `course.json`, `package.json`, or `README.md`
- 🖼️ **Embedded images** — baked in as base64, so the PDF works offline
- 📋 **Clickable TOC** — every entry jumps to its section
- 🔢 **Real page numbers** — measured in the browser, injected before rendering
- 🎨 **Premium design** — dark gradient cover, Inter font, chapter dividers, code highlighting
- 🧩 **Usable as a library** — import it and drive the pipeline yourself

---

## 📖 CLI Usage

```
repo-pdf-notes <github-url|local-path> [options]
```

| Option | Description |
|--------|-------------|
| `-o, --output <file>` | Output PDF path (default: `<repo-name>.pdf`) |
| `-t, --title <text>` | Override the document title |
| `-s, --subtitle <text>` | Subtitle for the cover page |
| `-a, --author <text>` | Override the author name |
| `-b, --branch <name>` | Branch to clone (remote URLs only) |
| `--html <file>` | Also write the intermediate HTML here |
| `--keep-temp` | Keep the cloned repo after conversion |
| `--no-cover` | Skip the cover page |
| `--quiet` | Suppress progress output |
| `--verbose` | Print the anchor → page-number mapping |
| `-h, --help` | Show help |
| `-v, --version` | Show the version |

### Examples

```bash
# Basic — auto-detects title & author
npx repo-pdf-notes https://github.com/btholt/complete-intro-to-product-management

# Custom output filename
npx repo-pdf-notes https://github.com/user/my-docs --output my-notes.pdf

# Override title and author
npx repo-pdf-notes https://github.com/user/repo \
  --title "Advanced React Patterns" \
  --author "Kent C. Dodds"

# A specific branch, keeping the clone for inspection
npx repo-pdf-notes https://github.com/user/repo --branch main --keep-temp

# A local folder, no cover page
npx repo-pdf-notes ./docs --no-cover --output handbook.pdf

# Debug a layout problem by keeping the HTML
npx repo-pdf-notes ./docs --html debug.html
```

---

## 🧩 Programmatic API

```js
const { convertRepo, convertDirectory } = require('repo-pdf-notes');

// Clone and convert
const { output, meta, sections } = await convertRepo(
  'https://github.com/user/docs',
  { output: 'notes.pdf', title: 'My Notes', log: console.log }
);

// Or convert a folder you already have
await convertDirectory('./docs', { output: 'handbook.pdf', cover: false });
```

Both accept:

| Option | Type | Default | Meaning |
|--------|------|---------|---------|
| `output` | `string` | `<name>.pdf` | Destination PDF path |
| `title` / `subtitle` / `author` | `string` | detected | Metadata overrides |
| `cover` | `boolean` | `true` | Include the cover page |
| `css` | `string` | built-in | Replace the entire stylesheet |
| `htmlOut` | `string` | – | Also write the intermediate HTML |
| `log` | `function` | no-op | Progress callback |
| `verbose` | `boolean` | `false` | Log the anchor → page mapping |
| `branch` | `string` | – | `convertRepo` only — branch to clone |
| `keepTemp` | `boolean` | `false` | `convertRepo` only — keep the clone |

The building blocks are exported too, if you want to assemble your own pipeline:

```js
const {
  cloneRepo, detectMetadata, discoverSections, buildHtml, renderPdf, CSS,
} = require('repo-pdf-notes');

const meta     = detectMetadata('./docs');
const sections = discoverSections('./docs');
const html     = buildHtml({ meta, sections, repo: './docs', css: CSS + '\nbody{font-size:11pt}' });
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
└── conclusion.md
```

### Mixed
All `.md` files are found recursively; boilerplate (`README`, `CONTRIBUTING`, `LICENSE`, `CHANGELOG`) is skipped and the rest is grouped by top-level directory.

---

## 📁 Project Structure

```
repo-to-pdf/
├── bin/repo-to-pdf.js   # CLI entry point
├── src/
│   ├── index.js         # Public API — convertRepo / convertDirectory
│   ├── git.js           # Shallow clone helpers
│   ├── metadata.js      # Title / author / subtitle detection
│   ├── discover.js      # Markdown discovery + section grouping
│   ├── html.js          # Markdown → styled HTML, image embedding
│   ├── render.js        # HTML → PDF via Puppeteer, page-number injection
│   └── styles.js        # The print stylesheet
├── test/smoke.test.js   # Dependency-free tests
└── repo_to_pdf.py       # Legacy Python CLI (see below)
```

---

## 🛠️ Development

```bash
git clone https://github.com/AbuHanifSiam/repo-to-pdf.git
cd repo-to-pdf
npm install
npm test              # logic tests only (fast)
RUN_PDF=1 npm test    # also renders a real PDF
node bin/repo-to-pdf.js ./some-docs-folder  # or: repo-pdf-notes ./some-docs-folder (after npm link)
```

---

## 🐍 Legacy Python CLI

Version 1 was a Python script. It still works and is kept in the repo, but the
npm package is the supported path — it needs no Python and no `pip install`.

```bash
pip install -r requirements.txt && npm install
python repo_to_pdf.py https://github.com/user/repo
```

---

## 🤔 Why This Exists

I take notes best with a pen on physical paper or a tablet with a stylus. Many online courses are delivered as video + webpage — formats I can't annotate.

This tool converts any markdown course repo into a fully navigable PDF that I can open on my tablet and write all over. If you learn the same way, this is for you.

---

## 🐛 Troubleshooting

**`git clone` fails**
Check the URL is correct and publicly accessible. For private repos, make sure your SSH key or token is configured.

**Chromium download fails or is blocked**
Point Puppeteer at a Chrome you already have:
```bash
export PUPPETEER_EXECUTABLE_PATH="/path/to/chrome"
```

**PDF is blank or missing content**
Run with `--html debug.html` and open the HTML in a browser. Some repos use non-standard image paths that may not resolve.

**Page numbers are off by 1–2**
A known approximation — the calculation uses `offsetTop / A4_height`. Open an issue with the repo URL and we can improve the heuristic.

---

## 📄 License

MIT — free to use, modify, and share.
