'use strict';

const fs   = require('fs');
const path = require('path');

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function titleize(name) {
  return name
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase());
}

/**
 * Auto-detect title / author / subtitle from common metadata files.
 * Explicit overrides always win.
 * Priority: course.json > package.json > README.md > folder name
 */
function detectMetadata(repo, { title = null, author = null, subtitle = null } = {}) {
  let description = '';

  // course.json (Frontend Masters / holt.courses style)
  const course = readJson(path.join(repo, 'course.json'));
  if (course) {
    title    = title    || course.title    || null;
    subtitle = subtitle || course.subtitle || null;
    description = course.description || '';
    const a = course.author;
    if (!author && a) {
      if (typeof a === 'string') author = a;
      else if (typeof a === 'object') author = [a.name, a.company].filter(Boolean).join(' \u00b7 ') || null;
    }
  }

  // package.json
  const pkg = readJson(path.join(repo, 'package.json'));
  if (pkg) {
    if (!title) title = pkg.description || (pkg.name ? titleize(pkg.name) : null);
    if (!author && typeof pkg.author === 'string') author = pkg.author;
  }

  // README.md — first level-1 heading
  const readme = path.join(repo, 'README.md');
  if (!title && fs.existsSync(readme)) {
    try {
      for (const line of fs.readFileSync(readme, 'utf8').split(/\r?\n/)) {
        const m = /^#\s+(.+)/.exec(line.trim());
        if (m) { title = m[1].trim(); break; }
      }
    } catch { /* unreadable README is not fatal */ }
  }

  return {
    title:       title || titleize(path.basename(repo)),
    author:      author || '',
    subtitle:    subtitle || '',
    description,
  };
}

module.exports = { detectMetadata, titleize };
