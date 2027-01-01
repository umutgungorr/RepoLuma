'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const vm = require('node:vm');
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

test('detailed review compares hosts, same-version integrity and stable version upgrades', () => {
  const before = lock({
    'node_modules/host-and-hash': {
      version:'1.0.0', resolved:'https://username:password@registry.npmjs.org/old', integrity:'old-hash'
    },
    'node_modules/same-host': {version:'1.0.0', resolved:'https://registry.npmjs.org/old'},
    'node_modules/patch': {version:'1.2.0', integrity:'old-hash'},
    'node_modules/minor': {version:'1.2.3'},
    'node_modules/major': {version:'1.2.3'},
    'node_modules/downgrade': {version:'2.0.0'},
    'node_modules/prerelease': {version:'1.0.0'}
  }, 2);
  const after = lock({
    'node_modules/host-and-hash': {
      version:'1.0.0', resolved:'https://packages.example.invalid/new?token=private-token', integrity:'new-hash'
    },
    'node_modules/same-host': {version:'1.0.0', resolved:'https://REGISTRY.NPMJS.ORG/new'},
    'node_modules/patch': {version:'1.2.1', integrity:'new-hash'},
    'node_modules/minor': {version:'1.3.0'},
    'node_modules/major': {version:'2.0.0'},
    'node_modules/downgrade': {version:'1.9.9'},
    'node_modules/prerelease': {version:'1.1.0-beta.1'},
    'packages/new-workspace': {version:'1.0.0'},
    'node_modules/new-workspace': {resolved:'packages/new-workspace', link:true},
    'packages/new-workspace/node_modules/new-library': {version:'1.0.0'}
  });
  const report = compareLocks(before, after, {detailed:true});
  assert.deepEqual(report, {
    total:0, findings:[], omitted:0,
    review:{
      lockfileVersion:{before:2, after:3},
      addedPackages:2,
      versions:{patch:1, minor:1, major:1, other:2},
      sources:{total:1, entries:[
        {path:'node_modules/host-and-hash', before:'registry.npmjs.org', after:'packages.example.invalid'}
      ]},
      integrity:{total:1, entries:[{path:'node_modules/host-and-hash', version:'1.0.0'}]}
    }
  });
  assert.doesNotMatch(JSON.stringify(report), /username|password|private-token|old-hash|new-hash/);
});

test('new install flags take precedence when the detailed summary reaches its row limit', () => {
  const existing = Object.fromEntries(Array.from({length:200}, (_, i) => ['node_modules/a' + i, installed()]));
  const before = lock({...existing, 'node_modules/z-new-hook':{version:'1.0.0'}});
  const after = lock({
    ...Object.fromEntries(Object.keys(existing).map(path => [path, installed('1.0.1')])),
    'node_modules/z-new-hook':installed('1.0.1')
  });
  const report = compareLocks(before, after, {detailed:true});
  assert.deepEqual(report.findings[0], {path:'node_modules/z-new-hook', version:'1.0.1', reason:'hook added'});
  assert.equal(report.total, 201);
  assert.equal(report.omitted, 1);
});

test('the browser and Node load the same lockfile comparison', () => {
  const browser = vm.createContext({TextDecoder, URL});
  for (const file of ['guard.js', 'lock-diff.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'docs', file), 'utf8'), browser);
  }
  const browserCompare = vm.runInContext('LumaLockDiff.compareLocks', browser);
  const before = lock({'node_modules/core':{version:'1.0.0'}}, 2);
  const after = lock({'node_modules/core':installed('1.1.0'), 'node_modules/addon':{version:'2.0.0'}});
  const flags = {detailed: true};
  assert.deepEqual(JSON.parse(JSON.stringify(browserCompare(before, after, flags))), compareLocks(before, after, flags));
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
  fs.writeFileSync(file,lock({
    'node_modules/existing': {version:'1.0.0', resolved:'https://registry.npmjs.org/package', integrity:'old-hash'}
  }, 2));
  git('add','package-lock.json');
  git('commit','-qm','Base');
  const base=git('rev-parse','HEAD');
  fs.writeFileSync(file,lock({
    'node_modules/test-addon':installed(),
    'node_modules/new-library':{version:'1.0.0'},
    'node_modules/existing': {version:'1.0.0', resolved:'https://packages.example.invalid/package', integrity:'new-hash'}
  }));
  git('add','package-lock.json');
  git('commit','-qm','Head');
  const head=git('rev-parse','HEAD');
  fs.writeFileSync(file,'different working copy');
  const summary=path.join(cwd,'summary.md');
  const output=path.join(cwd,'output');
  const env={GITHUB_WORKSPACE:cwd,GITHUB_STEP_SUMMARY:summary,GITHUB_OUTPUT:output,REPOLUMA_BASE:base,
    REPOLUMA_HEAD:head,REPOLUMA_LOCKFILE:'package-lock.json',REPOLUMA_FAIL_ON_FINDINGS:'false'};
  assert.equal(run(env),0);
  const markdown = fs.readFileSync(summary,'utf8');
  assert.match(markdown,/node_modules\/test-addon \| 1\.0\.0 \| added/);
  assert.match(markdown,/node_modules\/existing \| registry\.npmjs\.org \| packages\.example\.invalid/);
  assert.match(markdown,/### Integrity changes at the same version[\s\S]*node_modules\/existing \| 1\.0\.0/);
  assert.match(markdown,/Lockfile version: 2 → 3/);
  assert.match(markdown,/Added: 2 · Patch: 0 · Minor: 0 · Major: 0 · Other: 0/);
  assert.doesNotMatch(markdown, /https:\/\/|old-hash|new-hash/);
  assert.equal(fs.readFileSync(output,'utf8'),'findings=1\n');
  assert.equal(run({...env,REPOLUMA_FAIL_ON_FINDINGS:'true'}),1);
  assert.throws(()=>run({...env,REPOLUMA_BASE:'a'.repeat(40)}),/Git revisions/);
  assert.throws(()=>run({...env,REPOLUMA_LOCKFILE:'../package-lock.json'}),/repository-relative/);
});
