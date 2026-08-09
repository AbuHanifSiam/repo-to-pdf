'use strict';

const fs   = require('fs');
const os   = require('os');
const path = require('path');

const { cloneRepo, repoNameFromUrl } = require('./git');
const { detectMetadata }             = require('./metadata');
const { discoverSections }           = require('./discover');
const { buildHtml }                  = require('./html');
const { renderPdf }                  = require('./render');
const { CSS }                        = require('./styles');

/**
 * Convert an already-cloned local directory into a PDF.
 *
 * @param {string} dir                 Path to the repository on disk.
 * @param {object} [options]
 * @param {string} [options.output]    Output PDF path (default `<dirname>.pdf`).
 * @param {string} [options.title]     Override the detected title.
 * @param {string} [options.subtitle]  Subtitle for the cover page.
 * @param {string} [options.author]    Override the detected author.
 * @param {boolean}[options.cover]     Include the cover page (default true).
 * @param {string} [options.css]       Replace the built-in stylesheet.
 * @param {string} [options.htmlOut]   Also write the intermediate HTML here.
 * @param {function}[options.log]      Progress callback (default: no output).
 * @returns {Promise<{output: string, sections: object[], meta: object}>}
 */
async function convertDirectory(dir, options = {}) {
  const {
    output, title, subtitle, author,
    cover = true, css = CSS, htmlOut,
    log = () => {}, verbose = false,
  } = options;

  const repo = path.resolve(dir);
  if (!fs.existsSync(repo)) throw new Error(`Directory not found: ${repo}`);

  const meta = detectMetadata(repo, { title, author, subtitle });
  log(`[*] Title:  ${meta.title}`);
  if (meta.author) log(`[*] Author: ${meta.author}`);

  const sections = discoverSections(repo);
  const total = sections.reduce((n, s) => n + s.files.length, 0);
  if (total === 0) throw new Error('No markdown files found in this repository.');

  log(`[*] Found ${sections.length} section(s) with ${total} markdown file(s)`);
  for (const s of sections) log(`    * ${s.title.padEnd(30)}  (${s.files.length} file(s))`);

  log('[*] Building styled HTML document...');
  const html = buildHtml({ meta, sections, repo, cover, css });

  const tmpDir   = fs.mkdtempSync(path.join(os.tmpdir(), 'repo-to-pdf-html-'));
  const htmlPath = htmlOut ? path.resolve(htmlOut) : path.join(tmpDir, `${path.basename(repo)}.html`);
  fs.mkdirSync(path.dirname(htmlPath), { recursive: true });
  fs.writeFileSync(htmlPath, html, 'utf8');
  log(`[OK] HTML -> ${htmlPath}`);

  const outPath = path.resolve(output || `${path.basename(repo)}.pdf`);

  try {
    log('[*] Rendering PDF via Puppeteer (this may take a moment)...');
    await renderPdf(htmlPath, outPath, { log, verbose });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  return { output: outPath, sections, meta };
}

/**
 * Clone a GitHub repository and convert it into a PDF.
 * Accepts every option of `convertDirectory`, plus:
 *
 * @param {string}  url
 * @param {string}  [options.branch]    Branch to clone.
 * @param {boolean} [options.keepTemp]  Keep the clone on disk afterwards.
 */
async function convertRepo(url, options = {}) {
  const { branch = null, keepTemp = false, log = () => {} } = options;

  const repoName = repoNameFromUrl(url);
  const tmpDir   = fs.mkdtempSync(path.join(os.tmpdir(), 'repo-to-pdf-'));
  const repoDir  = path.join(tmpDir, repoName);

  try {
    await cloneRepo(url, repoDir, { branch, log });
    return await convertDirectory(repoDir, {
      ...options,
      output: options.output || `${repoName}.pdf`,
    });
  } finally {
    if (keepTemp) log(`[*] Temp files kept at: ${tmpDir}`);
    else fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

module.exports = {
  convertRepo,
  convertDirectory,
  // Building blocks, for callers who want to assemble their own pipeline
  cloneRepo,
  repoNameFromUrl,
  detectMetadata,
  discoverSections,
  buildHtml,
  renderPdf,
  CSS,
};
