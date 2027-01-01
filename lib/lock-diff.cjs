'use strict';
const fs = require('node:fs');
const {detect} = require('../docs/guard.js');

const maxLockBytes = 8 * 1024 * 1024;
const maxPackages = 50000;
const maxFindings = 200;
const identityFields = ['name', 'version', 'resolved', 'integrity'];

function parseLock(bytes, side) {
  if (bytes === null) return {version: null, packages: Object.create(null)};
  try {
    if (bytes.byteLength > maxLockBytes) throw Error();
    const {lockfileVersion, packages} = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(bytes));
    if (![2, 3].includes(lockfileVersion) || !packages ||
        typeof packages !== 'object' || Array.isArray(packages)) throw Error();
    const paths = Object.keys(packages);
    if (paths.length > maxPackages || !Object.hasOwn(packages, '')) throw Error();
    for (const path of paths) {
      const entry = packages[path];
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw Error();
      if (Object.hasOwn(entry, 'hasInstallScript') && typeof entry.hasInstallScript !== 'boolean') throw Error();
      if (entry.hasInstallScript && identityFields.some(key => Object.hasOwn(entry, key) && typeof entry[key] !== 'string')) throw Error();
    }
    return {version: lockfileVersion, packages};
  } catch {
    throw Error('Cannot read ' + side + ' lockfile. Expected npm lockfile v2 or v3 with up to 50,000 entries and 8 MiB.');
  }
}

// Keep private URLs, credentials, and untrusted Markdown out of terminal and CI reports.
function displayPath(path) {
  return /^[a-z0-9._@/-]{1,240}$/i.test(path) && !detect(path) ? path : '[hidden path]';
}

function displayVersion(version) {
  return typeof version === 'string' &&
    /^\d+\.\d+\.\d+(?:[-+][a-z0-9.+-]+)?$/i.test(version) &&
    version.length <= 80 && !detect(version) ? version : null;
}

function sourceHost(resolved) {
  if (typeof resolved !== 'string' || resolved.length > 4096) return null;
  const url = URL.parse(resolved);
  if (!url || !/^(?:https?|git|ssh|git\+(?:https?|ssh)):$/.test(url.protocol)) return null;
  return url.hostname.toLowerCase().replace(/\.$/, '') || null;
}

function displayHost(host) {
  return host.length <= 253 && /^[a-z0-9.-]+$|^\[[a-f0-9:.]+\]$/.test(host) && !detect(host)
    ? host : '[hidden host]';
}

function stableVersion(version) {
  if (typeof version !== 'string' || version.length > 80 ||
      !/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/.test(version)) return null;
  return version.split('.').map(part => BigInt(part));
}

function versionChange(before, after) {
  const prior = stableVersion(before);
  const next = stableVersion(after);
  if (!prior || !next) return 'other';
  const index = prior.findIndex((part, i) => part !== next[i]);
  return index >= 0 && next[index] > prior[index] ? ['major', 'minor', 'patch'][index] : 'other';
}

function recordReviewChange(section, entry) {
  section.total++;
  if (section.entries.length < maxFindings) section.entries.push(entry);
}

function reviewEntry(review, path, prior, next) {
  if (typeof prior.version === 'string' && typeof next.version === 'string' && prior.version !== next.version) {
    review.versions[versionChange(prior.version, next.version)]++;
  }
  if (prior.resolved !== next.resolved) {
    const before = sourceHost(prior.resolved);
    const after = sourceHost(next.resolved);
    if (before && after && before !== after) {
      recordReviewChange(review.sources, {path: displayPath(path), before: displayHost(before), after: displayHost(after)});
    }
  }
  if (prior.name === next.name && typeof next.version === 'string' && next.version &&
      prior.version === next.version && typeof prior.integrity === 'string' && prior.integrity &&
      typeof next.integrity === 'string' && next.integrity && prior.integrity !== next.integrity) {
    recordReviewChange(review.integrity, {path: displayPath(path), version: displayVersion(next.version)});
  }
}

function compareLocks(before, after, {detailed = false} = {}) {
  const previous = parseLock(before, 'baseline');
  const current = parseLock(after, 'proposed');
  const findings = [];
  const newHooks = [];
  const review = detailed ? {
    lockfileVersion: {before: previous.version, after: current.version},
    addedPackages: 0,
    versions: {major: 0, minor: 0, patch: 0, other: 0},
    sources: {total: 0, entries: []},
    integrity: {total: 0, entries: []}
  } : null;
  let total = 0;
  for (const path of Object.keys(current.packages).sort()) {
    if (!path) continue; // The root package is not a dependency.
    const next = current.packages[path];
    const prior = Object.hasOwn(previous.packages, path) ? previous.packages[path] : null;
    if (review && prior) reviewEntry(review, path, prior, next);
    if (review && !prior && /(?:^|\/)node_modules\/[^/]/.test(path)) review.addedPackages++;
    if (next.hasInstallScript !== true) continue;
    const sameIdentity = prior && identityFields.every(key => prior[key] === next[key]);
    if (sameIdentity && prior.hasInstallScript === true) continue;
    total++;
    const newlyFlagged = detailed && prior?.hasInstallScript !== true;
    const group = newlyFlagged ? newHooks : findings;
    if (group.length < maxFindings) {
      group.push({
        path: displayPath(path),
        version: displayVersion(next.version),
        reason: !prior ? 'added' : newlyFlagged || sameIdentity ? 'hook added' : 'changed'
      });
    }
  }
  const ordered = detailed ? newHooks.concat(findings).slice(0, maxFindings) : findings;
  return {total, findings: ordered, omitted: total - ordered.length, ...(review && {review})};
}

function readLockfile(file) {
  if (file === '-') return null;
  try {
    if (!fs.lstatSync(file).isFile()) throw Error();
    const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0) | (fs.constants.O_NONBLOCK || 0));
    try {
      const stat = fs.fstatSync(fd);
      if (!stat.isFile() || stat.size > maxLockBytes) throw Error();
      const bytes = Buffer.alloc(stat.size + 1);
      let offset = 0;
      while (offset < bytes.length) {
        const read = fs.readSync(fd, bytes, offset, bytes.length - offset, null);
        if (!read) break;
        offset += read;
      }
      if (offset !== stat.size || fs.fstatSync(fd).mtimeMs !== stat.mtimeMs) throw Error();
      return bytes.subarray(0, offset);
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    throw Error('Cannot read a lockfile. Use two regular files of up to 8 MiB or "-" for an absent file.');
  }
}

module.exports = {compareLocks, readLockfile, maxLockBytes};
