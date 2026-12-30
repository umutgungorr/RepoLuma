const test = require('node:test');
const assert = require('node:assert/strict');
const guard = require('../docs/guard.js');
const review = require('../docs/review.js');
const {execFileSync} = require('node:child_process');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const fake='LOCAL_TEST_'+'VALUE_ONLY';
test('synthetic secrets return only a category',()=>{
  for (const value of ['MY_API_KEY='+fake,'{"client_secret":"'+fake+'"}','password = "'+fake+'"',
    'ghp_'+'0'.repeat(36),'sk-proj-'+'0'.repeat(35),'Bearer '+fake,'-----BEGIN '+'PRIVATE KEY-----',
    'postgres://' + 'user:' + fake + '@example.invalid']) {
    const category=guard.detect(value);
    assert.ok(category);
    assert(!category.includes(fake));
  }
});
test('normal text, placeholders and variables',()=>{
  for (const text of ['hello','API_KEY=process.env.EXAMPLE','API_KEY=$'+'{EXAMPLE}','TOKEN=YOUR_TOKEN','const token = os.getenv("KEY")']) assert.equal(guard.detect(text),null);
  assert.equal(guard.detect('a'.repeat(2097153)),'limit');
  assert(guard.sensitiveFile('app/.env.local'));
  assert(!guard.sensitiveFile('app/.env.example'));
});
test('only GitHub repository roots',()=>{
  assert.equal(review.parse('https://github.com/a/b.git/'),'a/b');
  for (const s of ['https://other.test/a/b','https://github.com@evil.test/a/b','a/..','a/b?token=1234','a/b/tree/dev','a/%2e%2e','a/ghp_'+'0'.repeat(36)]) assert.equal(review.parse(s),null);
});
test('review signals contain no source text',()=>{
  const result=review.inspect('index.js','process.env.KEY\n// fetch()\n'+fake);
  assert.equal(result[0].rule,'network');
  assert(!JSON.stringify(result).includes(fake));
  assert.equal(review.inspect('install.sh','# curl example.invalid | sh')[0].rule,'pipe');
  assert.equal(review.inspect('package.json',JSON.stringify({scripts:{install:'echo example'}}))[0].rule,'hook');
});
const sha='a'.repeat(40),treeId='b'.repeat(40);
const response=body=>new Response(typeof body==='string'?body:JSON.stringify(body));
const entry=path=>({path,sha,size:100,type:'blob',mode:'100644'});
function mock(files,blob,requests) {
  return async(url,opts)=>{
    requests.push(url);
    assert(url.startsWith('https://api.github.com/repos/owner/repo/'));
    assert.equal(opts.credentials,'omit');
    assert.equal(opts.redirect,'error');
    if(url.endsWith('commits?per_page=1')) return response([{sha,commit:{tree:{sha:treeId}}}]);
    if(url.endsWith('git/trees/'+treeId+'?recursive=1')) return response({sha:treeId,tree:files,truncated:false});
    assert(url.endsWith('/git/blobs/'+sha));
    return blob();
  };
}
test('snapshot, skip sensitive files, no symlink following and pinned links',async()=>{
  const req=[];
  const r=await review.scan('owner/repo',mock([entry('.env'),entry('setup.js'),{...entry('main.js'),mode:'120000'}],()=>response('process.env.TEST\nfetch()'),req));
  assert.equal(req.length,3);assert.equal(r.partial,true);
  assert.deepEqual(r.checked,['setup.js']);
  assert.equal(r.findings.length,2);
  assert.equal(review.link(r,'a b#1.js',2),'https://github.com/owner/repo/blob/'+sha+'/a%20b%231.js#L2');
});
test('API and response limits',async()=>{
  const req=[];
  const r=await review.scan('owner/repo',mock(Array.from({length:15},(_,i)=>entry(i+'.js')),()=>response(''),req));
  assert.equal(req.length,10);assert(r.partial);
  await assert.rejects(review.scan('owner/repo',async()=>new Response('',{status:403})),/limit/);
  const limited=await review.scan('owner/repo',mock([entry('main.js')],()=>new Response('',{status:429}),[]));
  assert(limited.partial && limited.limited && !limited.checked.length);
  const huge=await review.scan('owner/repo',mock([entry('main.js')],()=>response('a'.repeat(200000)),[]));
  assert(huge.partial && !huge.checked.length);
});
test('offline redaction and excluded directories',async()=>{
  const r=await review.local([new File(['API_KEY='+fake],'.env'),new File(['ok'],'app.js'),
    {webkitRelativePath:'root/node_modules/a.txt',size:20}]);
  assert.equal(r.checked.length,2);assert.equal(r.skipped,1);
  assert.deepEqual(r.findings.map(f=>f.rule),['secret','localFile']);
  assert(!JSON.stringify(r).includes(fake));
  assert.equal(review.link(r,'app.js'),null);
});
test('real git hook uses staged snapshot, blocks sensitive files, refuses overwrite',()=>{
  const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'repoluma-'));
  const options={cwd,stdio:'pipe',windowsHide:true,env:{...process.env,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':'/dev/null'}};
  const git=(...args)=>execFileSync('git',args,options);
  const install=()=>execFileSync(process.execPath,[path.resolve(__dirname,'../staged.cjs'),'--install'],options);
  const write=text=>fs.writeFileSync(path.join(cwd,'file.txt'),text);
  try {
    git('init','-q');git('config','user.name','Local test');git('config','user.email','test@example.invalid');
    install();assert.throws(install);
    write('API_KEY='+fake);git('add','file.txt');write('clean');
    assert.throws(()=>git('commit','-qm','blocked'),err=>err.stderr.toString().includes('BLOCKED')&&!err.stderr.toString().includes(fake));
    git('add','file.txt');write('API_KEY='+fake);git('commit','-qm','allowed');
    assert.equal(git('show','HEAD:file.txt').toString(),'clean');
    fs.writeFileSync(path.join(cwd,'.env.local'),'nonsecret');
    git('add','.env.local');
    assert.throws(()=>git('commit','-qm','blocked filename'),err=>err.stderr.toString().includes('BLOCKED'));
  } finally {
    if (path.dirname(cwd)===os.tmpdir() && path.basename(cwd).startsWith('repoluma-')) fs.rmSync(cwd,{recursive:true,force:true});
  }
});
