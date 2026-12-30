'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {execFileSync, spawnSync} = require('node:child_process');
const {compareLocks} = require('../lib/lock-diff.cjs');
const {run} = require('../lib/lock-action.cjs');

const lock = (entries, version = 3) => Buffer.from(JSON.stringify({
  lockfileVersion: version, packages: {'': {}, ...entries}
}));
const installed = (version = '1.0.0') => ({version, hasInstallScript:true});
const temporary = t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'repoluma-lock-diff-'));
  t.after(() => fs.rmSync(root, {recursive:true, force:true}));
  return root;
};

test('lockfile review reports only added, changed or newly marked dependencies', () => {
  const before = lock({
    'node_modules/disabled': {version:'1.0.0'},
    'node_modules/removed': installed(),
    'node_modules/same': installed(),
    'node_modules/updated': installed(),
    'node_modules/source': {...installed(), resolved:'https://old.example.invalid/pkg.tgz'}
  }, 2);
  const after = lock({
    '': installed(),
    'node_modules/@scope/new': installed(),
    'node_modules/disabled': installed(),
    'node_modules/same': {...installed(), dev:true},
    'node_modules/updated': installed('2.0.0'),
    'node_modules/source': {...installed(), resolved:'https://new.example.invalid/pkg.tgz'},
    'node_modules/same/node_modules/transitive': installed()
  });
  assert.deepEqual(compareLocks(before, after), {
    total: 5, omitted: 0,
    findings: [
      {path:'node_modules/@scope/new',version:'1.0.0',reason:'added'},
      {path:'node_modules/disabled',version:'1.0.0',reason:'hook added'},
      {path:'node_modules/same/node_modules/transitive',version:'1.0.0',reason:'added'},
      {path:'node_modules/source',version:'1.0.0',reason:'changed'},
      {path:'node_modules/updated',version:'2.0.0',reason:'changed'}
    ]
  });
});

test('optional install-script packages are reported only when newly added', () => {
  const before = lock({
    'node_modules/optional-status': {...installed(), optional:false}
  });
  const after = lock({
    'node_modules/optional-status': {...installed(), optional:true},
    'node_modules/optional-addon': {...installed(), optional:true}
  });

  assert.deepEqual(compareLocks(before, after), {
    total: 1, omitted: 0,
    findings: [
      {path:'node_modules/optional-addon',version:'1.0.0',reason:'added'}
    ]
  });
});

test('unsupported lockfiles fail and URL values never appear in reports', () => {
  for (const broken of [lock({},1),Buffer.from('{'),Buffer.from('{"lockfileVersion":3,"packages":{}}')]) {
    assert.throws(() => compareLocks(null,broken),/proposed lockfile/);
  }
  const hidden='https://private.example.invalid/asset';
  const report=compareLocks(null,lock({'node_modules/unsafe|format':{version:hidden,resolved:hidden,hasInstallScript:true}}));
  assert.deepEqual(report.findings,[{path:'[hidden path]',version:null,reason:'added'}]);
  assert(!JSON.stringify(report).includes(hidden));
});

test('lock-diff CLI handles added and removed lockfiles and rejects invalid input', t => {
  const cwd=temporary(t);
  fs.writeFileSync(path.join(cwd,'added.json'),lock({'node_modules/addon':installed()}));
  fs.writeFileSync(path.join(cwd,'broken.json'),'bad');
  const execute=(before,after)=>spawnSync(process.execPath,[path.resolve(__dirname,'../cli.cjs'),'lock-diff',before,after,'--json'],{cwd,encoding:'utf8'});
  const added=execute('-','added.json');
  assert.equal(added.status,1);
  assert.equal(JSON.parse(added.stdout).total,1);
  assert.equal(execute('added.json','-').status,0);
  assert.equal(execute('broken.json','added.json').status,2);
});

test('GitHub action reads committed blobs even if the working copy differs', t => {
  const cwd=temporary(t);
  const file=path.join(cwd,'package-lock.json');
  const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  git('init','-q','--template=');
  git('config','core.hooksPath',path.join(cwd,'unused-hooks'));
  git('config','commit.gpgsign','false');
  git('config','user.email','fixture@example.invalid');
  git('config','user.name','Fixture');
  fs.writeFileSync(file,lock({}));
  git('add','package-lock.json');
  git('commit','-qm','Base');
  const base=git('rev-parse','HEAD');
  fs.writeFileSync(file,lock({'node_modules/test-addon':installed()}));
  git('add','package-lock.json');
  git('commit','-qm','Head');
  const head=git('rev-parse','HEAD');
  fs.writeFileSync(file,'different working copy');
  const summary=path.join(cwd,'summary.md');
  const output=path.join(cwd,'output');
  const env={GITHUB_WORKSPACE:cwd,GITHUB_STEP_SUMMARY:summary,GITHUB_OUTPUT:output,REPOLUMA_BASE:base,
    REPOLUMA_HEAD:head,REPOLUMA_LOCKFILE:'package-lock.json',REPOLUMA_FAIL_ON_FINDINGS:'false'};
  assert.equal(run(env),0);
  assert.match(fs.readFileSync(summary,'utf8'),/node_modules\/test-addon \| 1\.0\.0 \| added/);
  assert.equal(fs.readFileSync(output,'utf8'),'findings=1\n');
  assert.equal(run({...env,REPOLUMA_FAIL_ON_FINDINGS:'true'}),1);
  assert.throws(()=>run({...env,REPOLUMA_BASE:'a'.repeat(40)}),/Git revisions/);
  assert.throws(()=>run({...env,REPOLUMA_LOCKFILE:'../package-lock.json'}),/repository-relative/);
});
