#!/usr/bin/env node
/**
 * pdf_renderer.cjs — HTML → PDF via Puppeteer
 * ============================================
 * Called automatically by repo_to_pdf.py. You do not need to run this directly.
 *
 * What it does:
 *  1. Load the generated HTML file in headless Chromium
 *  2. Emulate print media so CSS @page rules apply to layout
 *  3. Measure offsetTop of every [data-anchor] element
 *  4. Calculate the PDF page number for each anchor
 *  5. Inject those numbers into the TOC (.pg-num spans)
 *  6. Export to A4 PDF — Puppeteer footer is the ONLY page number source
 *     (the HTML has no CSS counter, so numbers are never duplicated)
 *
 * Usage (direct):
 *   node pdf_renderer.cjs <html-file-path> <output-pdf-path>
 */

'use strict';

const puppeteer = require('puppeteer');
const path      = require('path');
const fs        = require('fs');

// A4 at 96 CSS px / inch  →  297 mm × (96 / 25.4) = 1122.52 px per page
const A4_HEIGHT_PX = 1122.52;

// ── Entry point ───────────────────────────────────────────────────────────────
async function main() {
  const [,, htmlArg, pdfArg] = process.argv;

  if (!htmlArg || !pdfArg) {
    console.error('Usage: node pdf_renderer.cjs <html-path> <pdf-path>');
    process.exit(1);
  }

  const htmlPath = path.resolve(htmlArg);
  const pdfPath  = path.resolve(pdfArg);

  if (!fs.existsSync(htmlPath)) {
    console.error(`[ERROR] HTML file not found: ${htmlPath}`);
    process.exit(1);
  }

  // ── Launch Chromium ───────────────────────────────────────────────────────
  console.log('[*] Launching headless Chromium...');
  const browser = await puppeteer.launch({
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
    ],
  });

  const page = await browser.newPage();

  // Set viewport to A4 width at 96 dpi so the layout matches PDF output
  await page.setViewport({ width: 794, height: 1122 });

  // ── Load HTML ─────────────────────────────────────────────────────────────
  const fileUrl = 'file:///' + htmlPath.replace(/\\/g, '/');
  console.log('[*] Loading HTML...');
  await page.goto(fileUrl, { waitUntil: 'networkidle0', timeout: 120_000 });

  // Switch to print media — makes CSS @page rules apply to layout calculations
  await page.emulateMediaType('print');
  // Give the browser time to reflow with print styles applied
  await new Promise(r => setTimeout(r, 1200));

  // ── Calculate page numbers ────────────────────────────────────────────────
  console.log('[*] Calculating page numbers for TOC...');

  const positions = await page.evaluate(() => {
    const out = {};
    document.querySelectorAll('[data-anchor]').forEach(el => {
      // offsetTop = absolute pixel distance from top of the document in layout space
      out[el.getAttribute('data-anchor')] = el.offsetTop;
    });
    return out;
  });

  // Map anchor-id → 1-indexed page number
  const pageNums = {};
  for (const [id, top] of Object.entries(positions)) {
    pageNums[id] = Math.max(1, Math.floor(top / A4_HEIGHT_PX) + 1);
  }

  // Print the mapping for transparency / debugging
  const idWidth = Math.max(...Object.keys(pageNums).map(k => k.length), 10);
  for (const [id, pg] of Object.entries(pageNums)) {
    console.log(`    ${id.padEnd(idWidth)}  →  page ${pg}`);
  }

  // ── Inject page numbers into TOC ──────────────────────────────────────────
  console.log('[*] Injecting page numbers into TOC...');
  await page.evaluate((nums) => {
    document.querySelectorAll('[data-target]').forEach(el => {
      const key  = el.getAttribute('data-target');
      const span = el.querySelector('.pg-num');
      if (span && nums[key] !== undefined) {
        span.textContent = nums[key];
      }
    });
  }, pageNums);

  // ── Render PDF ────────────────────────────────────────────────────────────
  console.log('[*] Rendering PDF...');
  await page.pdf({
    path:            pdfPath,
    format:          'A4',
    printBackground: true,
    // Margins match the CSS @page margins for layout consistency
    margin: { top: '20mm', right: '18mm', bottom: '22mm', left: '18mm' },

    // Puppeteer footer is the SOLE source of page numbers.
    // The HTML CSS has no @bottom-center counter, so there is no duplication.
    displayHeaderFooter: true,
    headerTemplate: '<div></div>',
    footerTemplate: `
      <div style="
        font-family: 'Inter', Arial, sans-serif;
        font-size: 9px;
        color: #94a3b8;
        width: 100%;
        text-align: center;
        padding-bottom: 4px;
      ">
        <span class="pageNumber"></span>
      </div>`,
  });

  await browser.close();

  const sizeMB = (fs.statSync(pdfPath).size / (1024 * 1024)).toFixed(1);
  console.log(`[OK] PDF written → ${pdfPath}  (${sizeMB} MB)`);
}

main().catch(err => {
  console.error('[ERROR]', err.message);
  process.exit(1);
});
