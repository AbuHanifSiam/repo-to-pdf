'use strict';

const { spawn } = require('child_process');

/** Run a command, streaming nothing, resolving with { code, stdout, stderr }. */
function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', d => { stdout += d; });
    child.stderr.on('data', d => { stderr += d; });
    child.on('error', reject);
    child.on('close', code => resolve({ code, stdout, stderr }));
  });
}

/** Shallow-clone a repository into dest. Throws on failure. */
async function cloneRepo(url, dest, { branch = null, log = () => {} } = {}) {
  const args = ['clone', '--depth=1'];
  if (branch) args.push('--branch', branch);
  args.push(url, dest);

  log(`[*] Cloning ${url} ...`);

  let result;
  try {
    result = await run('git', args);
  } catch (err) {
    if (err.code === 'ENOENT') {
      throw new Error('git not found on PATH. Install it from https://git-scm.com');
    }
    throw err;
  }

  if (result.code !== 0) {
    throw new Error(`git clone failed:\n${result.stderr.trim()}`);
  }
  log(`[OK] Cloned -> ${dest}`);
}

/** 'https://github.com/user/my-repo.git' -> 'my-repo' */
function repoNameFromUrl(url) {
  const last = url.replace(/\/+$/, '').split('/').pop() || 'repo';
  return last.endsWith('.git') ? last.slice(0, -4) : last;
}

module.exports = { cloneRepo, repoNameFromUrl };
