'use strict';

/**
 * The print stylesheet for the generated document.
 * Kept in its own module so it can be overridden programmatically:
 *   buildHtml({ ..., css: myCss })
 */
const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&family=Fira+Code:wght@400;500&display=swap');

@page { size: A4; margin: 20mm 18mm 22mm 18mm; }
@page :first { margin: 0; }

* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  font-size: 10.5pt; line-height: 1.75; color: #1e293b; background: white;
}
.page-break { page-break-before: always; break-before: page; }

/* Cover */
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

/* TOC */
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

/* Chapter divider */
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

/* Lesson article */
.lesson { padding: 20px 0 30px; border-bottom: 1px solid #e2e8f0; }
.lesson-title {
  font-size: 17pt; font-weight: 800; color: #0f172a;
  margin-bottom: 18px; padding-bottom: 8px; border-bottom: 2px solid #0ea5e9;
}
.lesson-body { color: #334155; }

/* Typography */
h1,h2,h3,h4,h5 { font-weight: 700; color: #0f172a; margin-top: 22px; margin-bottom: 10px; line-height: 1.3; }
h1 { font-size: 15pt; }
h2 { font-size: 13pt; color: #1e3a8a; }
h3 { font-size: 11.5pt; }
h4 { font-size: 10.5pt; }
p  { margin-bottom: 12px; }
a  { color: #0369a1; text-decoration: none; }
strong { font-weight: 700; color: #1e293b; }

/* Blockquote */
blockquote {
  border-left: 4px solid #0ea5e9; background: #f0f9ff;
  margin: 16px 0; padding: 12px 18px;
  border-radius: 0 8px 8px 0; color: #1e40af; font-style: italic;
}
blockquote p { margin: 0; }

/* Lists */
ul,ol { margin: 10px 0 14px 24px; color: #334155; }
li    { margin-bottom: 5px; line-height: 1.6; }

/* Code */
code {
  font-family: 'Fira Code','Cascadia Code','Consolas',monospace;
  font-size: 9pt; background: #f1f5f9; border: 1px solid #e2e8f0;
  padding: 2px 6px; border-radius: 4px; color: #be185d;
}
pre { background: #1e293b; border-radius: 10px; padding: 16px 18px; margin: 14px 0; }
pre code { background: none; border: none; padding: 0; color: #e2e8f0; font-size: 8.5pt; line-height: 1.6; }

/* Tables */
table { width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 9.5pt; }
th    { background: #0f172a; color: white; padding: 9px 14px; text-align: left; font-weight: 600; }
td    { padding: 8px 14px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
tr:nth-child(even) td { background: #f8fafc; }

/* Images */
img { max-width: 85%; height: auto; display: block; margin: 18px auto; border-radius: 8px; box-shadow: 0 4px 16px rgba(0,0,0,.12); }

/* HR */
hr { border: none; border-top: 2px solid #e2e8f0; margin: 24px 0; }
`;

module.exports = { CSS };
