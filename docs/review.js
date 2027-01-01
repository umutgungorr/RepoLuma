'use strict';
const LumaReview = (() => {
  const guard = typeof module === 'undefined' ? LumaGuard : require('./guard.js');
  const sha = /^[a-f0-9]{40}$/;
  const maxFile = 192 * 1024;
  function parse(value) {
    const s = value.trim();
    if (s.length > 240 || guard.detect(s)) return null;
    const m = /^(?:https:\/\/github\.com\/)?([a-z0-9][a-z0-9-]{0,38})\/([a-z0-9_.-]{1,100})\/?$/i.exec(s);
    if (!m) return null;
    const name = m[2].replace(/\.git$/i,'');
    if (!name || name === '.' || name === '..') return null;
    return m[1]+'/'+name;
  }
  function rank(path) {
    const file = path.split('/').pop().toLowerCase();
    const groups = [
      /^(?:package|package-lock|npm-shrinkwrap)\.json$/, /^(install|postinstall|preinstall|setup|bootstrap)(\.(sh|ps1|cmd|bat|js|mjs|cjs|py|ts))?$/,
      /^readme(\.(md|rst|txt))?$/, /^(dockerfile|makefile|pyproject\.toml|build\.rs|manifest\.json)$/,
      /^(index|main|app|start|server|cli)\.(ts|py|js|cjs|mjs|go|rs)$/, /\.(sh|ps1|cmd|bat)$/, /\.(js|cjs|mjs|ts|py|go|rs)$/
    ];
    const i = groups.findIndex(re => re.test(file));
    return i < 0 ? Infinity : i + (path.includes('/') ? 5 : 0);
  }
  const installHooks = ['preinstall','install','postinstall'];
  const projectHooks = [...installHooks,'prepublish','preprepare','prepare','postprepare'];
  const sourceHooks = [...installHooks,'prepare'];
  function manifestHooks(path, pkg, lockEntry) {
    if (!/(^|\/)node_modules\//i.test(path)) return projectHooks;
    const resolved = lockEntry?.resolved ?? pkg?._resolved;
    const fromGit = /^(?:git[+:]|ssh:|git@|github:|gitlab:|bitbucket:|gist:|[\w.-]+\/[\w.-]+(?:#|$))|^https?:\/\/.+\.git(?:#|$)/i;
    const fromDirectory = /^(?:file:|\.\.?[\\/]|[a-z]:[\\/]|[\\/])/i;
    if (lockEntry?.link === true || (typeof resolved === 'string' &&
      (fromGit.test(resolved) || (fromDirectory.test(resolved) && !/\.(?:tgz|tar\.gz)$/i.test(resolved))))) return sourceHooks;
    return installHooks;
  }
  function inspect(path, text, lockEntry) {
    const findings = [];
    const add = (rule, line, level=1) => findings.push({rule,path,line,level});
    const lines = text.split(/\r?\n/);
    const first = re => lines.findIndex(line => re.test(line)) + 1;
    const read = first(/\b(?:process\.env|os\.(?:getenv|environ)|os\.Getenv|std::env::var|dotenv(?:\.config|['"])|Get-ChildItem\s+env:)|\$env:|(?:readFile(?:Sync)?|open)\s*\(.{0,60}\.env\b/i);
    const net = first(/\b(?:fetch\s*\(|axios[.(]|requests\.(?:get|post|put)|https?\.(?:get|request|post)|curl\b|wget\b|Invoke-(?:WebRequest|RestMethod)|WebClient\b)/i);
    if (read && net) add('network',read,2);
    else if (read) add('env',read);
    const pipe = first(/\b(?:curl|wget|irm|iwr|Invoke-WebRequest|Invoke-RestMethod)\s.{0,500}\|\s*(?:sudo\s+)?(?:sh|bash|zsh|pwsh|iex|Invoke-Expression)\b/i);
    if (pipe) add('pipe',pipe,2);
    const admin = first(/\bsudo\s+|\bstart-process\b.{0,180}-verb\s+runas\b|(?:^|\s)--privileged\b|\/var\/run\/docker\.sock/i);
    if (admin) add('privilege',admin);
    const dynamic = first(/\b(?:eval|exec|Function)\s*\(\s*(?:atob|Buffer\.from|base64\.b64decode)\s*\(/);
    if (dynamic) add('dynamic',dynamic,2);
    if (/(^|\/)package\.json$/i.test(path)) {
      const pkg = JSON.parse(text);
      const hooks = pkg?.scripts;
      for (const group of ['dependencies','devDependencies','optionalDependencies']) {
        const external=Object.values(pkg?.[group] || {}).some(v=>typeof v==='string' &&
          /^(?:https?:|git[+:]|github:|gitlab:|file:|bitbucket:|[\w.-]+\/[\w.-]+)/i.test(v));
        if (external) {add('external',first(new RegExp('"'+group+'"\\s*:')));break;}
      }
      for (const key of manifestHooks(path,pkg,lockEntry)) {
        if (typeof hooks?.[key] === 'string' && hooks[key].trim()) {
          add('hook',first(new RegExp('"'+key+'"\\s*:')));
          break;
        }
      }
    }
    if (/(^|\/)(?:package-lock|npm-shrinkwrap)\.json$/i.test(path)) {
      const lock=JSON.parse(text);
      if (Object.values(lock?.packages||{}).some(entry=>entry?.hasInstallScript===true))
        add('lockHook',first(/"hasInstallScript"\s*:\s*true/));
    }
    return findings;
  }
  async function read(response, cap) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8',{fatal:true});
    let size=0, text='';
    try {
      while (true) {
        const {done,value} = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size>cap) throw Error('size');
        text += decoder.decode(value,{stream:true});
      }
      return text+decoder.decode();
    } finally { await reader.cancel().catch(()=>{}); }
  }
  async function scan(value, request=fetch, signal) {
    const repo = parse(value);
    if (!repo) throw Error('invalid');
    async function get(route, raw=false) {
      const timeout = AbortSignal.timeout(14000);
      const res = await request('https://api.github.com/repos/'+repo+'/'+route,{
        headers:{Accept:raw?'application/vnd.github.raw+json':'application/vnd.github+json'},
        credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',
        signal:signal ? AbortSignal.any([timeout,signal]) : timeout
      });
      if (!res.ok) throw Error(({403:'limit',429:'limit',404:'missing',409:'empty'})[res.status] || 'networkError');
      const body = await read(res,raw?maxFile:9*1024*1024);
      return raw ? body : JSON.parse(body);
    }
    const [commit] = await get('commits?per_page=1');
    const treeId = commit?.commit?.tree?.sha;
    if (!sha.test(commit?.sha) || !sha.test(treeId)) throw Error('empty');
    const tree = await get('git/trees/'+treeId+'?recursive=1');
    if (tree.sha !== treeId || !Array.isArray(tree.tree)) throw Error('networkError');
    const files = tree.tree.filter(f => f.type === 'blob');
    const findings=[], checked=[], candidates=[];
    let skipped=0, sensitive=0, binaries=0, limited=false;
    const safePath = path => !/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069\\]/.test(path)
      && path.length <= 340 && !path.split('/').some(p => !p || p === '.' || p === '..') && !guard.detect(path);
    for (const f of files) {
      if (!safePath(f.path)) { skipped++; continue; }
      if (guard.sensitiveFile(f.path)) {
        if (++sensitive<=3) findings.push({rule:'file',path:f.path,level:2});
        continue;
      }
      if (/\.(?:exe|msi|dll|dmg|apk|scr)$/i.test(f.path)) {
        if (++binaries<=2) findings.push({rule:'binary',path:f.path,level:1});
        continue;
      }
      const priority = rank(f.path);
      if (!Number.isFinite(priority)) continue;
      if (!['100644','100755'].includes(f.mode) || !sha.test(f.sha) || !(f.size>=0 && f.size<=maxFile)) {skipped++;continue;}
      candidates.push({priority,...f});
    }
    candidates.sort((a,b)=>a.priority-b.priority || a.path.length-b.path.length);
    const queue = candidates.slice(0,8);
    skipped += candidates.length - queue.length;
    for (const [i,file] of queue.entries()) {
      try {
        const text = await get('git/blobs/'+file.sha,true);
        if (text.includes('\0') || text.startsWith('version https://git-lfs.github.com/spec/')) throw Error('binary');
        findings.push(...inspect(file.path,text));
        checked.push(file.path);
      } catch (err) {
        if (signal?.aborted) throw err;
        if (err.message==='limit') { limited=true;skipped+=queue.length-i;break; }
        skipped++;
      }
    }
    findings.sort((a,b)=>b.level-a.level);
    return {repo,commit:commit.sha,total:files.length,checked,findings,skipped,limited,
      partial:tree.truncated!==false || skipped>0 || sensitive>3 || binaries>2};
  }
  // Local checks use only explicitly selected files. No URLs or contents in the report.
  async function local(files,signal) {
    const checked=[],findings=[];
    let skipped=0,bytes=0;
    for (const file of files) {
      if (signal?.aborted) throw Error('cancel');
      const path=(file.webkitRelativePath || file.name).split('/').slice(1).join('/') || file.name;
      if (/(^|\/)(?:\.git|node_modules|\.venv|vendor|dist|build|__pycache__)(?:\/|$)/i.test(path)
        || /\.(?:jpg|png|gif|webp|woff2?|mp[34]|zip|pdf|ico|jar|gz)$/i.test(path)) {skipped++;continue;}
      if (checked.length>=500 || file.size>2097152 || bytes+file.size>20971520) {skipped++;continue;}
      bytes+=file.size;
      const name=guard.detect(path) || /[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(path) ? '[…]' : path;
      if (/\.(?:exe|msi|dll|dmg|apk|scr|node|so|dylib)$/i.test(path)) {
        findings.push({rule:'binary',path:name,level:1});skipped++;continue;
      }
      if (guard.sensitiveFile(path)) findings.push({rule:'localFile',path:name,level:1});
      try {
        const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
        if (text.includes('\0')) throw Error('binary');
        if (guard.detect(text)) findings.push({rule:'secret',path:name,level:2});
        findings.push(...inspect(name,text));
        checked.push(name);
      } catch {skipped++;}
    }
    findings.sort((a,b)=>b.level-a.level);
    return {local:true,total:files.length,checked,findings:findings.slice(0,60),partial:skipped>0||findings.length>60,skipped};
  }
  function demo() {
    const samples = [
      ['setup.js','// Local, non-executable fixture\nconst key = process.env.APP_KEY;\n// fetch(...)'],
      ['package.json',JSON.stringify({scripts:{postinstall:'node setup.js'}},null,2)],
      ['README.md','# Demo']
    ];
    return {repo:'demo/weather-kit',demo:true,total:6,checked:samples.map(s=>s[0]),findings:samples.flatMap(s=>inspect(...s))};
  }
  function link(report,path,line) {
    if (report.demo || report.local) return null;
    return 'https://github.com/'+report.repo+'/blob/'+report.commit+'/'+path.split('/').map(encodeURIComponent).join('/')+(line?'#L'+line:'');
  }
  return {parse,scan,local,inspect,demo,link};
})();
if (typeof module !== 'undefined') module.exports = LumaReview;
