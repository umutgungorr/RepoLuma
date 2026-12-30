'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {spawn,spawnSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {crc32,deflateRawSync}=require('node:zlib');
const {scan}=require('../lib/scan.cjs');
const {local}=require('../docs/review.js');
const cli=path.resolve(__dirname,'../cli.cjs');
function fixture(t) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'luma-scan-'));
  t.after(()=>{
    if(path.dirname(dir)===os.tmpdir() && path.basename(dir).startsWith('luma-scan-')) fs.rmSync(dir,{recursive:true,force:true});
  });
  return dir;
}
function zip(name,text) {
  const bytes=Buffer.from(text), data=deflateRawSync(bytes), filename=Buffer.from(name);
  const local=Buffer.alloc(30), central=Buffer.alloc(46),end=Buffer.alloc(22);
  local.writeUInt32LE(0x04034b50);local.writeUInt16LE(20,4);local.writeUInt16LE(8,8);
  local.writeUInt32LE(crc32(bytes),14);local.writeUInt32LE(data.length,18);local.writeUInt32LE(bytes.length,22);
  local.writeUInt16LE(filename.length,26);
  central.writeUInt32LE(0x02014b50);local.copy(central,6,4);
  end.writeUInt32LE(0x06054b50);end.writeUInt16LE(1,8);end.writeUInt16LE(1,10);
  end.writeUInt32LE(46+filename.length,12);end.writeUInt32LE(30+filename.length+data.length,16);
  return Buffer.concat([local,filename,data,central,filename,end]);
}
test('ZIP inspection reports the inner path without extraction',t=>{
  const dir=fixture(t),file=path.join(dir,'download.zip');
  fs.writeFileSync(file,zip('package/package.json',JSON.stringify({scripts:{postinstall:'echo demo'}})));
  const {report}=scan(dir);
  assert.equal(report.code,1);
  assert.equal(report.findings[0].path,'download.zip!/package/package.json');
  assert.equal(report.findings[0].rule,'hook');
  assert.deepEqual(fs.readdirSync(dir),['download.zip']);
});
test('corrupt, large and unsafe archive entries produce incomplete status',t=>{
  const dir=fixture(t),file=path.join(dir,'bad.zip');
  const corrupt=zip('a.txt','hello');
  corrupt[35]^=1;
  for(const buf of [corrupt,Buffer.from('invalid'),zip('../outside','demo'),zip('big.txt','a'.repeat(2097153))]){
    fs.writeFileSync(file,buf);
    assert.equal(scan(file).report.code,2);
  }
});
test('manifests, lockfiles and installed packages are checked',async t=>{
  const dir=fixture(t);
  const pkg={dependencies:{other:'https://example.invalid/test.tgz'}};
  const lock={packages:{'node_modules/demo':{hasInstallScript:true}}};
  const script=JSON.stringify({scripts:{prepare:'echo example'}});
  fs.mkdirSync(path.join(dir,'node_modules/demo'),{recursive:true});
  fs.writeFileSync(path.join(dir,'package.json'),JSON.stringify(pkg));
  fs.writeFileSync(path.join(dir,'package-lock.json'),JSON.stringify(lock));
  fs.writeFileSync(path.join(dir,'node_modules/demo/package.json'),script);
  const {report}=scan(dir);
  assert.deepEqual(report.findings.map(f=>f.rule).sort(),['external','hook','lockHook']);
  assert.equal(report.findings.find(f=>f.rule==='lockHook').dependency,'node_modules/demo');
  const offline=await local([new File([script],'package.json')]);
  assert.equal(offline.findings[0].rule,'hook');
});
test('CLI status and privacy',t=>{
  const dir=fixture(t), file=path.join(dir,'a.txt');
  const run=()=>spawnSync(process.execPath,[cli,'scan',dir,'--json','--tr'],{encoding:'utf8',windowsHide:true});
  fs.writeFileSync(file,'basic file');
  assert.equal(run().status,0);
  const fake='X_TEST_'+'KEY_ONLY';
  fs.writeFileSync(file,'API_KEY='+fake);
  const result=run();
  assert.equal(result.status,1);assert(!result.stdout.includes(fake));
  assert.equal(JSON.parse(result.stdout).findings[0].rule,'secret');
  fs.writeFileSync(file,Buffer.alloc(2097153));
  assert.equal(run().status,2);
});
test('watch mode responds to an added file after the initial scan',{timeout:15000},async t=>{
  const dir=fixture(t);
  fs.writeFileSync(path.join(dir,'initial.txt'),'hello');
  const child=spawn(process.execPath,[cli,'watch',dir,'--tr'],{windowsHide:true,stdio:['ignore','pipe','pipe']});
  try {
    await new Promise((resolve,reject)=>{
      let output='',added=false;
      const deadline=setTimeout(()=>reject(Error('watch timeout')),11000);
      child.on('error',reject);
      child.stdout.on('data',data=>{
        output+=data.toString();
        if(!added && output.includes('Kural eşleşmedi')){
          added=true;
          fs.writeFileSync(path.join(dir,'package.json'),JSON.stringify({scripts:{postinstall:'echo demo'}}));
        }
        if(output.includes('[hook] package.json:1')) {clearTimeout(deadline);resolve();}
      });
    });
  } finally {
    if(child.exitCode===null) await new Promise(resolve=>{child.once('exit',resolve);child.kill();});
  }
});
