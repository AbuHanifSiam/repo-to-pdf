'use strict';

/**
 * Dependency-free smoke test. Covers the pure logic (discovery, metadata,
 * titles, HTML assembly) plus an optional end-to-end PDF render.
 * Run the render too with:  RUN_PDF=1 npm test
 */

const assert = require('assert');
const fs     = require('fs');
const os     = require('os');
const path   = require('path');

const { detectMetadata }   = require('../src/metadata');
const { discoverSections } = require('../src/discover');
const { buildHtml, fileToTitle, stripFrontmatter } = require('../src/html');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  ok  ${name}`);
  } catch (err) {
    console.error(`  FAIL  ${name}\n        ${err.message}`);
    process.exitCode = 1;
  }
}

// ── Fixture repo ──────────────────────────────────────────────────────────────
const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'repo-to-pdf-test-'));

function write(rel, content) {
  const file = path.join(repo, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content, 'utf8');
}

write('course.json', JSON.stringify({
  title: 'Test Course',
  subtitle: 'A fixture',
  author: { name: 'Jane Doe', company: 'Acme' },
}));
write('README.md', '# Ignore Me\n');
write('lessons/01-intro/A-welcome.md', '---\nlayout: x\n---\n# Welcome\n\nHello **world**.\n');
write('lessons/01-intro/B-setup.md', '## Setup\n\n| a | b |\n|---|---|\n| 1 | 2 |\n');
write('lessons/02-basics/A-what-does-a-pm-do.md', '```js\nconst x = 1;\n```\n');

// ── Tests ─────────────────────────────────────────────────────────────────────
console.log('repo-to-pdf smoke test\n');

test('detectMetadata reads course.json', () => {
  const meta = detectMetadata(repo);
  assert.strictEqual(meta.title, 'Test Course');
  assert.strictEqual(meta.subtitle, 'A fixture');
  assert.match(meta.author, /Jane Doe/);
  assert.match(meta.author, /Acme/);
});

test('detectMetadata honours overrides', () => {
  const meta = detectMetadata(repo, { title: 'Override', author: 'Me' });
  assert.strictEqual(meta.title, 'Override');
  assert.strictEqual(meta.author, 'Me');
});

test('discoverSections finds numbered chapters', () => {
  const sections = discoverSections(repo);
  assert.strictEqual(sections.length, 2);
  assert.strictEqual(sections[0].title, 'Intro');
  assert.strictEqual(sections[0].anchor, 'sec-01-intro');
  assert.strictEqual(sections[0].files.length, 2);
  assert.strictEqual(sections[1].title, 'Basics');
});

test('fileToTitle strips prefixes and keeps acronyms', () => {
  assert.strictEqual(fileToTitle('A-what-does-a-pm-do.md'), 'What Does a Pm Do');
  assert.strictEqual(fileToTitle('03-getting-started.md'), 'Getting Started');
  assert.strictEqual(fileToTitle('API-reference.md'), 'API Reference');
});

test('stripFrontmatter removes the fence', () => {
  assert.strictEqual(stripFrontmatter('---\na: 1\n---\n# Hi\n'), '# Hi');
  assert.strictEqual(stripFrontmatter('# Hi'), '# Hi');
});

test('buildHtml produces matching anchors and TOC targets', () => {
  const meta = detectMetadata(repo);
  const sections = discoverSections(repo);
  const html = buildHtml({ meta, sections, repo });

  const anchors = [...html.matchAll(/data-anchor="([^"]+)"/g)].map(m => m[1]);
  const targets = [...html.matchAll(/data-target="([^"]+)"/g)].map(m => m[1]);
  assert.deepStrictEqual(new Set(anchors), new Set(targets));

  assert.ok(html.includes('class="cover-page"'), 'cover page rendered');
  assert.ok(html.includes('<table>'), 'GFM tables rendered');
  assert.ok(html.includes('Table of Contents'));
  assert.ok(!html.includes('layout: x'), 'frontmatter stripped');
});

test('buildHtml with cover:false starts at the TOC', () => {
  const html = buildHtml({
    meta: detectMetadata(repo),
    sections: discoverSections(repo),
    repo,
    cover: false,
  });
  assert.ok(!html.includes('class="cover-page"'));
  assert.ok(html.indexOf('toc-page') < html.indexOf('chapter-divider'));
});

// ── Optional end-to-end render ────────────────────────────────────────────────
async function pdfTest() {
  if (!process.env.RUN_PDF) {
    console.log('\n  (skipping PDF render — set RUN_PDF=1 to include it)');
    return;
  }
  const { convertDirectory } = require('../src/index');
  const out = path.join(repo, 'out.pdf');
  await convertDirectory(repo, { output: out });
  assert.ok(fs.statSync(out).size > 1000, 'PDF is non-trivial in size');
  passed++;
  console.log('  ok  convertDirectory renders a PDF');
}

pdfTest()
  .catch(err => {
    console.error(`  FAIL  PDF render\n        ${err.message}`);
    process.exitCode = 1;
  })
  .finally(() => {
    fs.rmSync(repo, { recursive: true, force: true });
    console.log(`\n${passed} passing`);
  });
