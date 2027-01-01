'use strict';
const fs = require('node:fs');
const {compareLocks, maxLockBytes} = require('../docs/lock-diff.js');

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
