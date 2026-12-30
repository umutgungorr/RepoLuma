'use strict';
const fs = require('node:fs');
const {detect} = require('../docs/guard.js');

const maxLockBytes = 8 * 1024 * 1024;
const maxPackages = 50000;
const maxFindings = 200;
const identityFields = ['name', 'version', 'resolved', 'integrity'];

function parseLock(bytes, side) {
  if (bytes === null) return Object.create(null);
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
    return packages;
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

function compareLocks(before, after) {
  const previous = parseLock(before, 'baseline');
  const current = parseLock(after, 'proposed');
  const findings = [];
  let total = 0;
  for (const path of Object.keys(current).sort()) {
    if (!path) continue; // The root package is not a dependency.
    const next = current[path];
    if (next.hasInstallScript !== true) continue;
    const prior = Object.hasOwn(previous, path) ? previous[path] : null;
    const sameIdentity = prior && identityFields.every(key => prior[key] === next[key]);
    if (sameIdentity && prior.hasInstallScript === true) continue;
    total++;
    if (findings.length < maxFindings) {
      findings.push({
        path: displayPath(path),
        version: displayVersion(next.version),
        reason: !prior ? 'added' : sameIdentity ? 'hook added' : 'changed'
      });
    }
  }
  return {total, findings, omitted: total - findings.length};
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
