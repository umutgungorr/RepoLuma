'use strict';
// Run from a trusted working tree. Never execute files from that working tree.
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const guard = require('./docs/guard.js');
const cap = 2 * 1024 * 1024;
function git(...args) {
  return execFileSync('git',args,{stdio:['ignore','pipe','pipe'],maxBuffer:cap+1024,windowsHide:true});
}
function check() {
  // Raw diff carries the exact staged blob IDs, including partial staging and new files.
  const changes = git('diff','--cached','--raw','-z','--no-ext-diff','--no-renames','--no-abbrev','--diff-filter=ACMRT','--').toString().split('\0');
  let blocked=0,binary=0;
  for (let i=0;i<changes.length-1;i+=2) {
    const [,mode,,id] = changes[i].split(' ');
    if (mode==='160000') continue; // submodule commit
    if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(id)) throw Error();
    const name=changes[i+1];
    let kind=guard.sensitiveFile(name) ? 'file' : guard.detect(name);
    if (!kind && Number(git('cat-file','-s',id).toString())>cap) kind='limit';
    if (!kind) {
      const blob=git('cat-file','blob',id);
      const text = blob[0]===255 && blob[1]===254 ? blob.toString('utf16le') :
        blob[0]===254 && blob[1]===255 ? blob.swap16().toString('utf16le') : blob.toString();
      if (text.includes('\0')) binary++;
      kind=guard.detect(text.replaceAll('\0',''));
    }
    if (kind) {
      blocked++;
      console.error('RepoLuma | BLOCKED / DURDURULDU | '+kind+' | #'+(i/2+1)+' '+
        (guard.detect(name)?'[hidden]':JSON.stringify(name.replace(/[\u202a-\u202e\u2066-\u2069]/g,'?'))));
    }
  }
  if (binary) console.error('RepoLuma | Binary data, limited checks / İkili veride sınırlı kontrol: '+binary);
  if (blocked) {
    console.error('Review staged files. Remove secrets or files over 2 MiB. / Commit dosyalarını incele. Gizli değerleri veya 2 MiB üstü dosyaları kaldır.');
    process.exitCode=1;
  }
}
function install() {
  if (git('rev-parse','--is-inside-work-tree').toString().trim()!=='true') throw Error();
  try {
    git('config','--get','core.hooksPath');
    console.error('Custom hooksPath found. / Özel hooksPath var. Kurulum yapılmadı.');
    process.exitCode=1;
    return;
  } catch (e) { if (e.status!==1) throw e; }
  const dir=path.resolve(git('rev-parse','--git-common-dir').toString().trim(),'hooks');
  fs.mkdirSync(dir,{recursive:true});
  if (fs.lstatSync(dir).isSymbolicLink()) throw Error();
  const dst=path.join(dir,'repoluma-v1');
  const hook=path.join(dir,'pre-commit');
  if (fs.existsSync(hook) || fs.existsSync(dst)) {
    console.error('Existing hook or install. / Mevcut dosyaların üzerine yazılmadı.');
    process.exitCode=1;
    return;
  }
  fs.mkdirSync(dst);
  fs.mkdirSync(path.join(dst,'docs'));
  fs.copyFileSync(__filename,path.join(dst,'staged.cjs'),fs.constants.COPYFILE_EXCL);
  fs.copyFileSync(path.join(__dirname,'docs','guard.js'),path.join(dst,'docs','guard.js'),fs.constants.COPYFILE_EXCL);
  fs.writeFileSync(hook,'#!/bin/sh\n# RepoLuma v1\nexec node "$(dirname "$0")/repoluma-v1/staged.cjs"\n',{flag:'wx',mode:0o755});
  console.log('RepoLuma | Installed / Kuruldu:',hook);
}
try {
  if (process.argv.length===2) check();
  else if (process.argv.length===3 && process.argv[2]==='--install') install();
  else throw Error();
} catch {
  console.error('RepoLuma | Check or setup incomplete. / Kontrol veya kurulum tamamlanamadı. Git deposunu ve izinleri kontrol et.');
  process.exitCode=1;
}
