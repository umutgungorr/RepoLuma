'use strict';
const {execFileSync} = require('node:child_process');
const {appendFileSync} = require('node:fs');
const {compareLocks, maxLockBytes} = require('./lock-diff.cjs');
const {detect} = require('../docs/guard.js');

function git(cwd, args, maxBuffer = 65536) {
  return execFileSync('git', args, {cwd, maxBuffer, timeout: 15000, stdio:['ignore','pipe','pipe'], windowsHide:true});
}

function readAtCommit(cwd, commit, path) {
  // Accept a literal file path and a complete commit ID. Read blobs directly.
  if (!/^[a-f0-9]{40}$/.test(commit) || git(cwd, ['cat-file','-t',commit]).toString().trim() !== 'commit') {
    throw Error('Required commit is unavailable. Use actions/checkout with fetch-depth: 0.');
  }
  const entry = git(cwd, ['--literal-pathspecs','ls-tree','-z',commit,'--',path]).toString('utf8');
  if (!entry) return null;
  const metadata = entry.slice(0, entry.indexOf('\t'));
  const match = /^(?:100644|100755) blob ([a-f0-9]{40})$/.exec(metadata);
  if (!match) throw Error('Expected a regular lockfile in both Git revisions.');
  const size = Number(git(cwd, ['cat-file','-s',match[1]]).toString().trim());
  if (!Number.isSafeInteger(size) || size < 0 || size > maxLockBytes) throw Error('Lockfile exceeds 8 MiB.');
  return git(cwd, ['cat-file','blob',match[1]], maxLockBytes);
}

function summarize(report, path, beforePresent, afterPresent) {
  const lines = ['## RepoLuma npm lockfile review', '', 'Lockfile: ' + path, ''];
  if (!beforePresent && !afterPresent) {
    lines.push('The configured lockfile is absent in both revisions.');
  } else if (!afterPresent) {
    lines.push('The configured lockfile was removed.');
  } else if (report.total === 0) {
    lines.push('No added or changed entries marked with an install script.');
  } else {
    lines.push('Entries to review: ' + report.total, '', 'Package path | Version | Change', '--- | --- | ---');
    for (const item of report.findings) lines.push([item.path, item.version || '—', item.reason].join(' | '));
    if (report.omitted) lines.push('', report.omitted + ' more entries omitted from this summary.');
  }
  if (afterPresent) {
    const {sources, integrity, versions, lockfileVersion, addedPackages} = report.review;
    if (sources.total) {
      lines.push('', '### Download host changes', '', 'Package path | Previous host | Proposed host', '--- | --- | ---');
      for (const item of sources.entries) lines.push([item.path, item.before, item.after].join(' | '));
      if (sources.total > sources.entries.length) lines.push('', (sources.total - sources.entries.length) + ' more host changes omitted.');
    }
    if (integrity.total) {
      lines.push('', '### Integrity changes at the same version', '', 'Package path | Version', '--- | ---');
      for (const item of integrity.entries) lines.push([item.path, item.version || '—'].join(' | '));
      if (integrity.total > integrity.entries.length) lines.push('', (integrity.total - integrity.entries.length) + ' more integrity changes omitted.');
    }
    lines.push('', '### Package changes', '',
      'Added: ' + addedPackages + ' · Patch: ' + versions.patch + ' · Minor: ' + versions.minor +
      ' · Major: ' + versions.major + ' · Other: ' + versions.other);
    if (beforePresent && lockfileVersion.before !== lockfileVersion.after) {
      lines.push('', 'Lockfile version: ' + lockfileVersion.before + ' → ' + lockfileVersion.after);
    }
  }
  lines.push('', 'This check uses npm lockfile metadata. No project code or install scripts run.', '');
  return lines.join('\n');
}

function run(env) {
  const {GITHUB_WORKSPACE: cwd, GITHUB_STEP_SUMMARY: summary, GITHUB_OUTPUT: output,
    REPOLUMA_BASE: base, REPOLUMA_HEAD: head, REPOLUMA_LOCKFILE: path,
    REPOLUMA_FAIL_ON_FINDINGS: failOnFindings} = env;
  if (!cwd || !summary || !output || !base || !head) throw Error('Run the action after checking out a pull request.');
  if (!/^(?:[a-z0-9_@.-]+\/)*(?:package-lock|npm-shrinkwrap)\.json$/i.test(path || '') ||
      path.length > 240 || detect(path) || path.split('/').some(part => part === '.' || part === '..')) {
    throw Error('Expected a repository-relative npm lockfile path.');
  }
  if (!['true','false'].includes(failOnFindings)) throw Error('fail-on-findings must be true or false.');

  let before, after;
  try {
    before = readAtCommit(cwd, base, path);
    after = readAtCommit(cwd, head, path);
  } catch (error) {
    if (error.stderr !== undefined) throw Error('Could not read Git revisions or lockfile blobs. Check the repository and fetch depth.');
    throw error;
  }
  const report = compareLocks(before, after, {detailed: true});
  appendFileSync(summary, summarize(report, path, before !== null, after !== null));
  appendFileSync(output, 'findings=' + report.total + '\n');
  console.log('RepoLuma reviewed npm lockfile metadata and reported ' + report.total + ' finding(s).');
  return report.total && failOnFindings === 'true' ? 1 : 0;
}

if (require.main === module) {
  try {
    process.exitCode = run(process.env);
  } catch (error) {
    // Report descriptive scanner errors. Suppress raw Git output and path values on I/O errors.
    const message = error.code ? 'Could not write the GitHub Actions report.' : error.message;
    console.error('RepoLuma: ' + message);
    if (process.env.GITHUB_STEP_SUMMARY) {
      try { appendFileSync(process.env.GITHUB_STEP_SUMMARY, '## RepoLuma npm lockfile review\n\nCheck incomplete. ' + message + '\n'); }
      catch { /* stderr already has the outcome */ }
    }
    process.exitCode = 2;
  }
}

module.exports = {run};
