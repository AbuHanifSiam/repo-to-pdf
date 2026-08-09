'use strict';

const fs   = require('fs');
const path = require('path');
const os   = require('os');

// A4 at 96 CSS px/inch -> 297mm * (96 / 25.4) = 1122.52 px per page
const A4_HEIGHT_PX = 1122.52;

function pathToFileUrl(p) {
  const resolved = path.resolve(p).split(path.sep).join('/');
  return 'file://' + (resolved.startsWith('/') ? '' : '/') + encodeURI(resolved).replace(/#/g, '%23');
}

function loadPuppeteer() {
  try {
    return require('puppeteer');
  } catch {
    throw new Error(
      'puppeteer is not installed. Run `npm install` in the package directory, '
      + 'or set PUPPETEER_EXECUTABLE_PATH to an existing Chrome/Chromium binary.'
    );
  }
}

/**
 * Render an HTML file to PDF, measuring element positions first so the
 * table of contents can carry real page numbers.
 *
 * @param {string} htmlPath  Path to the source HTML.
 * @param {string} pdfPath   Destination PDF path.
 */
async function renderPdf(htmlPath, pdfPath, { log = () => {}, verbose = false } = {}) {
  const puppeteer = loadPuppeteer();

  htmlPath = path.resolve(htmlPath);
  pdfPath  = path.resolve(pdfPath);

  if (!fs.existsSync(htmlPath)) throw new Error(`HTML file not found: ${htmlPath}`);
  fs.mkdirSync(path.dirname(pdfPath), { recursive: true });

  log('[*] Launching headless Chromium...');
  const browser = await puppeteer.launch({
    headless: true,
    executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
  });

  try {
    const page = await browser.newPage();
    // A4 width at 96 dpi so on-screen layout matches PDF output
    await page.setViewport({ width: 794, height: 1122 });

    log('[*] Loading HTML...');
    await page.goto(pathToFileUrl(htmlPath), { waitUntil: 'networkidle0', timeout: 120000 });

    // Print media makes the @page rules apply to layout measurements
    await page.emulateMediaType('print');
    await new Promise(r => setTimeout(r, 1200)); // let the reflow settle

    log('[*] Calculating page numbers for TOC...');
    const positions = await page.evaluate(() => {
      const out = {};
      document.querySelectorAll('[data-anchor]').forEach(el => {
        out[el.getAttribute('data-anchor')] = el.offsetTop;
      });
      return out;
    });

    const pageNums = {};
    for (const [id, top] of Object.entries(positions)) {
      pageNums[id] = Math.max(1, Math.floor(top / A4_HEIGHT_PX) + 1);
    }

    if (verbose) {
      const width = Math.max(10, ...Object.keys(pageNums).map(k => k.length));
      for (const [id, pg] of Object.entries(pageNums)) {
        log(`    ${id.padEnd(width)}  ->  page ${pg}`);
      }
    }

    log('[*] Injecting page numbers into TOC...');
    await page.evaluate(nums => {
      document.querySelectorAll('[data-target]').forEach(el => {
        const span = el.querySelector('.pg-num');
        const key  = el.getAttribute('data-target');
        if (span && nums[key] !== undefined) span.textContent = nums[key];
      });
    }, pageNums);

    log('[*] Rendering PDF...');
    await page.pdf({
      path: pdfPath,
      format: 'A4',
      printBackground: true,
      margin: { top: '20mm', right: '18mm', bottom: '22mm', left: '18mm' },
      // The Puppeteer footer is the sole source of page numbers — the CSS has
      // no @bottom-center counter, so numbers are never duplicated.
      displayHeaderFooter: true,
      headerTemplate: '<div></div>',
      footerTemplate: `
        <div style="font-family:'Inter',Arial,sans-serif;font-size:9px;color:#94a3b8;width:100%;text-align:center;padding-bottom:4px;">
          <span class="pageNumber"></span>
        </div>`,
    });
  } finally {
    await browser.close();
  }

  return pdfPath;
}

/** Render an HTML string by writing it to a temp file first. */
async function renderHtmlString(html, pdfPath, opts = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repo-to-pdf-'));
  const htmlPath = path.join(dir, 'document.html');
  fs.writeFileSync(htmlPath, html, 'utf8');
  try {
    return await renderPdf(htmlPath, pdfPath, opts);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

module.exports = { renderPdf, renderHtmlString, A4_HEIGHT_PX };
