#!/usr/bin/env node
'use strict';

const fs   = require('fs');
const path = require('path');
const { convertRepo, convertDirectory } = require('../src/index');

const pkg = require('../package.json');

const HELP = `
repo-pdf-notes ${pkg.version}
Convert a markdown-based GitHub repo into a navigable PDF.

Usage:
  repo-pdf-notes <github-url|local-path> [options]

Options:
  -o, --output <file>    Output PDF path            (default: <repo-name>.pdf)
  -t, --title <text>     Override the document title
  -s, --subtitle <text>  Subtitle for the cover page
  -a, --author <text>    Override the author name
  -b, --branch <name>    Branch to clone            (remote URLs only)
      --html <file>      Also write the intermediate HTML here
      --keep-temp        Keep the cloned repo after conversion
      --no-cover         Skip the cover page
      --quiet            Suppress progress output
      --verbose          Print the anchor -> page-number mapping
  -h, --help             Show this help
  -v, --version          Show the version

Examples:
  npx repo-pdf-notes https://github.com/btholt/complete-intro-to-product-management
  repo-pdf-notes https://github.com/user/docs --output my-notes.pdf
  repo-pdf-notes ./local-docs-folder --title "Internal Handbook" --no-cover
`;

const WITH_VALUE = new Map([
  ['--output', 'output'], ['-o', 'output'],
  ['--title', 'title'],   ['-t', 'title'],
  ['--subtitle', 'subtitle'], ['-s', 'subtitle'],
  ['--author', 'author'], ['-a', 'author'],
  ['--branch', 'branch'], ['-b', 'branch'],
  ['--html', 'htmlOut'],
]);

const FLAGS = new Map([
  ['--keep-temp', ['keepTemp', true]],
  ['--no-cover',  ['cover', false]],
  ['--quiet',     ['quiet', true]],
  ['--verbose',   ['verbose', true]],
]);

function parseArgs(argv) {
  const opts = { cover: true };
  let target = null;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];

    if (arg === '-h' || arg === '--help')    return { help: true };
    if (arg === '-v' || arg === '--version') return { version: true };

    if (FLAGS.has(arg)) {
      const [key, value] = FLAGS.get(arg);
      opts[key] = value;
      continue;
    }

    if (WITH_VALUE.has(arg)) {
      const value = argv[++i];
      if (value === undefined) throw new Error(`Missing value for ${arg}`);
      opts[WITH_VALUE.get(arg)] = value;
      continue;
    }

    if (arg.startsWith('-')) throw new Error(`Unknown option: ${arg}`);

    if (target !== null) throw new Error(`Unexpected extra argument: ${arg}`);
    target = arg;
  }

  return { target, opts };
}

function isLocalPath(target) {
  if (/^(https?:\/\/|git@|ssh:\/\/|git:\/\/)/i.test(target)) return false;
  return fs.existsSync(path.resolve(target));
}

async function main() {
  let parsed;
  try {
    parsed = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`[ERROR] ${err.message}`);
    console.error('Run `repo-to-pdf --help` for usage.');
    process.exit(1);
  }

  if (parsed.help)    { console.log(HELP.trim()); return; }
  if (parsed.version) { console.log(pkg.version); return; }

  const { target, opts } = parsed;
  if (!target) { console.log(HELP.trim()); process.exit(1); }

  opts.log = opts.quiet ? () => {} : msg => console.log(msg);

  const result = isLocalPath(target)
    ? await convertDirectory(target, opts)
    : await convertRepo(target, opts);

  if (!opts.quiet) {
    const sizeMB = (fs.statSync(result.output).size / (1024 * 1024)).toFixed(1);
    console.log(`\n[DONE] PDF saved -> ${result.output}`);
    console.log(`       Size: ${sizeMB} MB`);
  }
}

main().catch(err => {
  console.error(`[ERROR] ${err.message}`);
  process.exit(1);
});
