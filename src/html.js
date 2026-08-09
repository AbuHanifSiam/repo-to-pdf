'use strict';

const fs   = require('fs');
const path = require('path');
const { Marked } = require('marked');
const { CSS }    = require('./styles');

const MIME = {
  '.png': 'image/png',   '.jpg':  'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',   '.svg':  'image/svg+xml',
  '.webp': 'image/webp', '.avif': 'image/avif',
};

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function toDataUri(file) {
  const mime = MIME[path.extname(file).toLowerCase()];
  if (!mime) return null;
  try {
    if (!fs.statSync(file).isFile()) return null;
    return `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;
  } catch {
    return null;
  }
}

/** Resolve an image src to a base64 data URI, trying several locations. */
function resolveImg(src, mdFile, repo) {
  src = src.trim();
  if (/^(data:|https?:\/\/|\/\/)/i.test(src)) return src;

  const withoutQuery = src.split(/[?#]/)[0];
  const decoded = (() => { try { return decodeURIComponent(withoutQuery); } catch { return withoutQuery; } })();

  // 1. Relative to the markdown file
  let uri = toDataUri(path.resolve(path.dirname(mdFile), decoded));
  if (uri) return uri;

  // 2. Relative to repo root (strip leading slash)
  uri = toDataUri(path.resolve(repo, decoded.replace(/^\/+/, '')));
  if (uri) return uri;

  // 3. Search common image directories by filename alone
  const name = path.basename(decoded);
  for (const dir of ['public/images', 'public', 'images', 'assets', 'img', 'static']) {
    uri = toDataUri(path.join(repo, ...dir.split('/'), name));
    if (uri) return uri;
  }

  return src; // fallback: keep original (may be broken in the PDF)
}

function embedImages(html, mdFile, repo) {
  return html.replace(
    /(<img\s[^>]*?)src="([^"]*)"([^>]*>)/g,
    (_, before, src, after) => `${before}src="${resolveImg(src, mdFile, repo)}"${after}`
  );
}

/** Remove YAML / TOML frontmatter fences. */
function stripFrontmatter(text) {
  return text.replace(/^---\s*\r?\n[\s\S]*?\r?\n---\s*\r?\n/, '').trim();
}

const MINOR_WORDS = new Set([
  'a','an','the','and','but','or','for','nor','on','at','to','by','in','of','up','as',
]);

/**
 * 'A-what-does-a-pm-do.md' -> 'What Does a PM Do'
 * '03-getting-started.md'  -> 'Getting Started'
 */
function fileToTitle(filename) {
  const stem = path.basename(filename, path.extname(filename));
  const slug = stem
    .replace(/^[A-Za-z\d][-_]/, '')  // single-char prefix: A-, 1_
    .replace(/^\d+[-_]/, '');        // numeric prefix: 03-
  const words = slug.replace(/[-_]+/g, ' ').split(/\s+/).filter(Boolean);

  if (!words.length) return stem.replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

  return words.map((w, i) => {
    if (/^[A-Z]{2,5}$/.test(w)) return w;                     // PM, API, CSS
    if (i === 0 || !MINOR_WORDS.has(w.toLowerCase())) {
      return w.charAt(0).toUpperCase() + w.slice(1);
    }
    return w.toLowerCase();
  }).join(' ');
}

function coverBlock(meta, repoName) {
  const subtitle = meta.subtitle
    ? `<p class="cover-subtitle">${escapeHtml(meta.subtitle)}</p>` : '';
  const author = meta.author
    ? `<div class="cover-author"><p class="author-name">${escapeHtml(meta.author)}</p></div>` : '';
  return `
    <div class="cover-page">
      <div class="cover-inner">
        <div class="cover-badge">Course Notes</div>
        <h1 class="cover-title">${escapeHtml(meta.title)}</h1>
        ${subtitle}
        ${author}
        <p class="cover-repo">${escapeHtml(repoName)}</p>
      </div>
    </div>
    <div class="page-break"></div>`;
}

function tocEntry(cls, target, label) {
  return `<li class="${cls}" data-target="${target}">`
       + `<a href="#${target}" class="toc-link">`
       + `<span class="toc-title">${label}</span>`
       + `<span class="toc-dots"></span>`
       + `<span class="pg-num">\u2026</span>`
       + `</a></li>`;
}

/**
 * Build the full standalone HTML document.
 * Page numbers are placeholders ("…"); the renderer measures and injects them.
 */
function buildHtml({ meta, sections, repo, cover = true, css = CSS }) {
  const marked = new Marked({ gfm: true, breaks: false });
  const repoName = path.basename(repo);
  const bodyParts = [];
  const tocEntries = [];

  if (cover) bodyParts.push(coverBlock(meta, repoName));

  for (const sec of sections) {
    const chAnchor = sec.anchor;
    bodyParts.push(`
    <div class="chapter-divider page-break" id="${chAnchor}" data-anchor="${chAnchor}">
      <div class="chapter-inner">
        <span class="chapter-label">Section</span>
        <h2 class="chapter-title">${escapeHtml(sec.title)}</h2>
      </div>
    </div>`);

    tocEntries.push(tocEntry('toc-chapter', chAnchor, escapeHtml(sec.title)));

    sec.files.forEach((mdFile, i) => {
      const raw  = fs.readFileSync(mdFile, 'utf8');
      let body   = marked.parse(stripFrontmatter(raw));
      body       = embedImages(body, mdFile, repo);

      const name     = fileToTitle(mdFile);
      const lsAnchor = `${chAnchor}-l${i}`;

      tocEntries.push(tocEntry('toc-lesson', lsAnchor, `&#8594; ${escapeHtml(name)}`));

      bodyParts.push(`
      <article class="lesson" id="${lsAnchor}" data-anchor="${lsAnchor}">
        <h2 class="lesson-title">${escapeHtml(name)}</h2>
        <div class="lesson-body">${body}</div>
      </article>`);
    });
  }

  const tocBlock =
    '<div class="toc-page page-break">'
    + '<h2 class="toc-heading">Table of Contents</h2>'
    + '<ul class="toc-list">' + tocEntries.join('\n') + '</ul></div>';

  // TOC goes directly after the cover (or first, when there is no cover)
  const fullBody = bodyParts.length
    ? (cover ? bodyParts[0] + tocBlock + bodyParts.slice(1).join('\n')
             : tocBlock + bodyParts.join('\n'))
    : tocBlock;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${escapeHtml(meta.title)}</title>
  <style>${css}</style>
</head>
<body>
${fullBody}
</body>
</html>`;
}

module.exports = { buildHtml, fileToTitle, stripFrontmatter, escapeHtml };
