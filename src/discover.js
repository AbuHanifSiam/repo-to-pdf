'use strict';

const fs   = require('fs');
const path = require('path');

// Directories that should never be scanned
const SKIP_DIRS = new Set([
  '.git', '.github', '.next', '.nuxt', '.vitepress',
  'node_modules', 'vendor', 'out', 'dist', 'build',
  '__pycache__', '.cache', 'coverage',
]);

// Top-level files that are boilerplate, not content
const SKIP_ROOT_FILES = new Set([
  'readme.md', 'contributing.md', 'license.md',
  'changelog.md', 'code_of_conduct.md', 'security.md',
]);

const NUMBERED = /^\d/;

function walkMarkdown(dir, out = []) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walkMarkdown(full, out);
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
      out.push(full);
    }
  }
  return out;
}

const byLowerPath = (a, b) => a.toLowerCase().localeCompare(b.toLowerCase());

function sectionTitle(dirName) {
  const clean = dirName.replace(/^\d+[-_.\s]+/, '');
  return clean.replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) || dirName;
}

function anchorFor(dirName) {
  return 'sec-' + dirName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/**
 * Returns an ordered list of sections: [{ title, anchor, files: [absPath, ...] }]
 *
 * Strategy, in priority order:
 *  1. Directories at any depth with a numeric prefix that directly contain .md
 *     files become chapters (handles repo/lessons/01-welcome/A-intro.md).
 *  2. Otherwise group by first-level subdirectory.
 *  3. Otherwise treat all .md files as one flat "Contents" section.
 */
function discoverSections(repo) {
  const allMd = walkMarkdown(repo).sort(byLowerPath);

  // Group by immediate parent directory
  const byParent = new Map();
  for (const f of allMd) {
    const parent = path.dirname(f);
    if (!byParent.has(parent)) byParent.set(parent, []);
    byParent.get(parent).push(f);
  }

  // Strategy 1: numbered directories anywhere in the tree
  const numbered = [...byParent.keys()]
    .filter(d => d !== repo && NUMBERED.test(path.basename(d)))
    .sort(byLowerPath);

  if (numbered.length) {
    return numbered.map(d => ({
      title:  sectionTitle(path.basename(d)),
      anchor: anchorFor(path.basename(d)),
      files:  byParent.get(d).slice().sort(byLowerPath),
    }));
  }

  // Strategy 2: group by first-level subdirectory
  const subdirs = new Map();
  const rootMd  = [];

  for (const f of allMd) {
    const parts = path.relative(repo, f).split(path.sep);
    if (parts.length === 1) {
      if (!SKIP_ROOT_FILES.has(path.basename(f).toLowerCase())) rootMd.push(f);
    } else {
      if (!subdirs.has(parts[0])) subdirs.set(parts[0], []);
      subdirs.get(parts[0]).push(f);
    }
  }

  if (subdirs.size) {
    const sections = [...subdirs.keys()].sort().map(name => ({
      title:  sectionTitle(name),
      anchor: anchorFor(name),
      files:  subdirs.get(name).slice().sort(byLowerPath),
    }));
    if (rootMd.length) {
      sections.unshift({ title: 'Introduction', anchor: 'sec-intro', files: rootMd });
    }
    return sections;
  }

  // Strategy 3: flat repo
  return [{
    title:  'Contents',
    anchor: 'sec-contents',
    files:  rootMd.length ? rootMd : allMd,
  }];
}

module.exports = { discoverSections };
