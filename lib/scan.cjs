'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {inspect}=require('../docs/review.js');
const guard=require('../docs/guard.js');
const {visitZip}=require('./zip.cjs');

const MiB=1024*1024;
const clean=s=>guard.detect(s)?'[hidden]':s.replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,'?').slice(0,500);
const isZip=s=>/\.(?:zip|vsix|jar)$/i.test(s);
const lockfile=/^(?:\.?package-lock|npm-shrinkwrap)\.json$/i;
const priority=s=>/^npm-shrinkwrap\.json$/i.test(s)?0:
  /^(?:package|\.?package-lock)\.json$/i.test(s)?1:/^(?:node_modules|dist|build)$/i.test(s)?3:2;
const npmBinLink=/(^|\/)node_modules\/\.bin(?:\/[^/]+)?$/;
const binary=/\.(?:exe|msi|dll|dmg|apk|scr|node|so|dylib|com|elf|wasm)$/i;
const image=/\.(?:png|jpe?g|gif|webp|woff2?|ico|mp[34]|avif)$/i;
const archive=/\.(?:rar|tar|gz|tgz|bz2|xz|7z|whl|zst|iso)$/i;

function examine(name,bytes,lockEntry) {
  const output=[];
  const label=clean(name);
  const add=(rule,level,line=0)=>output.push({path:label,rule,level,line});
  if(guard.sensitiveFile(name)) add('sensitive',1);
  if(binary.test(name) || (bytes.length>=2 && bytes.readUInt16BE(0)===0x4d5a)) add('binary',2);
  else if(archive.test(name)||isZip(name)) add('archive',0);
  else {
    let text;
    try {text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}
    catch {add('encoding',0);return output;}
    if(text.includes('\0')) { add('encoding',0); return output; }
    if(guard.detect(text)) add('secret',2);
    try {
      const found=inspect(name,text,lockEntry);
      for(const item of found) output.push({...item,path:label});
      if (found.some(f=>f.rule==='lockHook')) {
        const packages=JSON.parse(text).packages;
        const entry=Object.entries(packages).find(([,v])=>v?.hasInstallScript===true);
        if(entry && entry[0]) output.find(f=>f.rule==='lockHook').dependency=clean(entry[0]);
      }
    } catch {add('invalid',0);}
  }
  return output;
}

// Check the opened descriptor too. A changed file is reported instead of trusted.
function boundedRead(file,stat) {
  const fd=fs.openSync(file,fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW||0) | (fs.constants.O_NONBLOCK||0));
  try {
    const verify=()=>{
      const s=fs.fstatSync(fd);
      if(!s.isFile() || s.ino!==stat.ino || s.dev!==stat.dev || s.size!==stat.size || s.mtimeMs!==stat.mtimeMs) throw Error();
    };
    verify();
    const bytes=Buffer.alloc(stat.size);
    let n=0;
    while(n<bytes.length) {
      const read=fs.readSync(fd,bytes,n,bytes.length-n,null);
      if(!read) throw Error();
      n+=read;
    }
    verify();
    return bytes;
  } finally {fs.closeSync(fd);}
}

function scan(target,previous=new Map()) {
  const root=path.resolve(target),cache=new Map(),findings=[],changed=[];
  const packageEntries=new Map();
  let checked=0,ignored=0,entries=0,used=0,limited=false;
  function problem(name,rule) {
    findings.push({path:clean(name),rule,level:0,line:0});
  }
  function walk(file,relative,depth) {
    if(++entries>12000 || depth>45) {limited=true;return;}
    const name=relative || path.basename(file);
    try {
      const stat=fs.lstatSync(file);
      if(stat.isSymbolicLink()) {
        if(npmBinLink.test(relative)) {ignored++;return;}
        return problem(name,'link');
      }
      if(stat.isDirectory()) {
        const list=[];
        const dir=fs.opendirSync(file);
        try {
          let entry;
          while((entry=dir.readSync())) {
            if(entry.name==='.git') continue;
            if(list.length>=12000) {limited=true;break;}
            list.push(entry.name);
          }
        } finally {dir.closeSync();}
        list.sort((a,b)=>priority(a)-priority(b)||a.localeCompare(b));
        for(const child of list) {
          if(entries>=12000) {limited=true;break;}
          walk(path.join(file,child),relative?relative+'/'+child:child,depth+1);
        }
        return;
      }
      if(!stat.isFile()) return problem(name,'link');
      if(image.test(name) || /\.(crdownload|part|download|tmp)$/i.test(name)) {ignored++;return;}
      const zip=isZip(name);
      if(stat.size>(zip?16:2)*MiB) {
        if(binary.test(name)) {
          findings.push({path:clean(name),rule:'binary',level:2,line:0});
          return;
        }
        return problem(name,'size');
      }
      if(used+stat.size>64*MiB || checked>=5000) {limited=true;return;}
      used+=stat.size;
      const stamp=[stat.ino,stat.size,stat.mtimeMs,stat.ctimeMs].join('/');
      const parent=path.posix.dirname(relative);
      const basename=path.basename(file);
      const entry=/^package\.json$/i.test(basename) ? packageEntries.get(parent) : undefined;
      let item=previous.get(file);
      if(!item || item.stamp!==stamp || item.entry!==entry) {
        const data=boundedRead(file,stat);
        item={stamp,entry,rows:[],count:0,expanded:0,ignored:0};
        if(zip) {
          try {
            visitZip(data,(inner,bytes)=>{
              if(image.test(inner)) {item.ignored++;return;}
              if(checked+item.count>=5000 || used+item.expanded+bytes.length>64*MiB) throw Error();
              item.expanded+=bytes.length;
              item.rows.push(...examine(name+'!/'+inner,bytes));
              item.count++;
            });
            if(!item.count) throw Error();
          } catch {item.rows.push({path:clean(name),rule:'archive',level:0,line:0});}
        } else {
          item.rows=examine(name,data,entry);item.count=1;
          if(lockfile.test(basename)) {
            try {
              const packages=JSON.parse(data.toString('utf8'))?.packages;
              if(packages && typeof packages==='object' && !Array.isArray(packages)) item.packages=packages;
            } catch {}
          }
        }
        changed.push(clean(name));
      }
      if(checked+item.count>5000 || used+item.expanded>64*MiB) {limited=true;return;}
      used+=item.expanded;
      checked+=item.count;
      ignored+=item.ignored;
      cache.set(file,item);
      if(item.packages) {
        // npm stores the hidden lockfile inside node_modules but its keys are project-relative.
        const prefix=/^\.package-lock\.json$/i.test(basename) ? path.posix.dirname(parent) : parent;
        for(const [location,metadata] of Object.entries(item.packages)) {
          if(!/(^|\/)node_modules\/(?:@[^/]+\/)?[^/]+$/.test(location)) continue;
          const key=prefix==='.' ? location : prefix+'/'+location;
          if(!packageEntries.has(key)) packageEntries.set(key,metadata);
        }
      }
      findings.push(...item.rows);
    } catch {problem(name,'unreadable');}
  }
  walk(root,'',0);
  if(limited) problem('.','limit');
  if(!checked && !findings.length && !ignored) problem('.','empty');
  findings.sort((a,b)=>b.level-a.level);
  const incomplete=findings.some(f=>!f.level);
  const code=incomplete?2:findings.length?1:0;
  return {cache,changed,report:{checked,ignored,incomplete,code,findings}};
}
module.exports={scan};
