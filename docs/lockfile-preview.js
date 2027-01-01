'use strict';

const byId = id => document.getElementById(id);
const {compareLocks, maxLockBytes} = LumaLockDiff;
const form = byId('lockfile-form');
const beforeInput = byId('lockfile-before');
const afterInput = byId('lockfile-after');
const compareButton = byId('lockfile-compare');
const resultPanel = byId('lockfile-report');
const statusPanel = byId('lockfile-status');
const languageButton = byId('language');

const copy = {
  workflow: ['GitHub Action', 'GitHub Action'],
  title: ['Compare npm lockfiles', 'npm kilit dosyalarını karşılaştır'],
  intro: ['Choose a baseline and a proposed lockfile to preview the RepoLuma GitHub Actions summary.',
    'RepoLuma GitHub Actions özetini önizlemek için önceki ve güncellenmiş kilit dosyalarını seç.'],
  baseline: ['Baseline lockfile', 'Önceki kilit dosyası'],
  proposed: ['Proposed lockfile', 'Güncellenmiş kilit dosyası'],
  compare: ['Compare files', 'Dosyaları karşılaştır'],
  example: ['Use example files', 'Örnek dosyaları kullan'],
  help: ['npm lockfile versions 2 and 3, up to 8 MiB per file. Files stay on this device.',
    'npm kilit dosyası sürümleri 2 ve 3. Dosya başına sınır 8 MiB. Dosyalar cihazında kalır.'],
  reading: ['Comparing lockfiles…', 'Kilit dosyaları karşılaştırılıyor…'],
  tooLarge: ['Each lockfile must be 8 MiB or smaller.', 'Her kilit dosyası en fazla 8 MiB olabilir.'],
  invalid: ['Could not compare the files. Choose two valid npm lockfiles in version 2 or 3.',
    'Dosyalar karşılaştırılamadı. Sürümü 2 veya 3 olan iki geçerli npm kilit dosyası seç.'],
  ready: ['Lockfile comparison ready.', 'Kilit dosyası karşılaştırması hazır.'],
  sample: ['Example files', 'Örnek dosyalar'],
  local: ['Selected files', 'Seçilen dosyalar'],
  report: ['Lockfile review', 'Kilit dosyası incelemesi'],
  scripts: ['Install scripts', 'Kurulum betikleri'],
  noScripts: ['No added or changed entries marked with an install script.',
    'Eklenen veya değişen girdilerde kurulum betiği işareti bulunmadı.'],
  hosts: ['Download host changes', 'İndirme sunucusu değişiklikleri'],
  integrity: ['Integrity changes at the same version', 'Sürüm sabitken değişen bütünlük değerleri'],
  package: ['Package path', 'Paket yolu'],
  version: ['Version', 'Sürüm'],
  change: ['Change', 'Değişiklik'],
  previousHost: ['Previous host', 'Önceki sunucu'],
  proposedHost: ['Proposed host', 'Yeni sunucu'],
  added: ['Added', 'Eklenen'],
  changed: ['Changed', 'Değişti'],
  'hook added': ['Script flag added', 'Betik işareti eklendi'],
  packageChanges: ['Package changes', 'Paket değişiklikleri'],
  patch: ['Patch', 'Yama'],
  minor: ['Minor', 'Alt sürüm'],
  major: ['Major', 'Ana sürüm'],
  other: ['Other', 'Diğer'],
  lockfileVersion: ['Lockfile version', 'Kilit dosyası sürümü'],
  omitted: ['additional rows omitted', 'ek satır gösterilmedi']
};

const registry = 'https://registry.npmjs.org/';
const exampleBefore = {
  '': {},
  'node_modules/example-addon': {version: '1.0.0'},
  'node_modules/example-parser': {version: '2.4.0', resolved: registry + 'example-parser', integrity: 'sample-old'},
  'node_modules/example-validator': {version: '3.0.1'}
};
const exampleAfter = {
  '': {},
  'node_modules/example-addon': {version: '1.1.0', hasInstallScript: true},
  'node_modules/example-parser': {version: '2.4.0', resolved: 'https://packages.example.invalid/example-parser', integrity: 'sample-new'},
  'node_modules/example-validator': {version: '3.0.2'},
  'node_modules/example-helper': {version: '1.0.0'}
};

let turkish = navigator.language.toLowerCase().startsWith('tr');
let revision = 0;
let report = null;
let example = false;
let status = '';
const label = key => copy[key][turkish ? 1 : 0];

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function tableSection(title, headers, rows, omitted) {
  const section = element('section', '', 'lockfile-section');
  section.append(element('h3', label(title)));
  const table = element('table');
  const heading = table.createTHead().insertRow();
  for (const header of headers) {
    const cell = element('th', label(header));
    cell.scope = 'col';
    heading.append(cell);
  }
  const body = table.createTBody();
  for (const values of rows) {
    const row = body.insertRow();
    for (const value of values) row.insertCell().textContent = value ?? '—';
  }
  section.append(table);
  if (omitted) section.append(element('p', omitted + ' ' + label('omitted'), 'lockfile-note'));
  return section;
}

function renderReport() {
  resultPanel.replaceChildren();
  resultPanel.hidden = !report;
  if (!report) return;

  const {sources, integrity, versions, addedPackages, lockfileVersion} = report.review;
  const header = element('div', '', 'lockfile-report-header');
  const title = element('h2', label('report'));
  title.id = 'lockfile-report-title';
  header.append(title, element('p', label(example ? 'sample' : 'local'), 'meta'));
  resultPanel.append(header);
  if (report.total) {
    resultPanel.append(tableSection('scripts', ['package', 'version', 'change'],
      report.findings.map(item => [item.path, item.version, label(item.reason)]), report.omitted));
  } else {
    resultPanel.append(element('p', label('noScripts'), 'lockfile-section'));
  }
  if (sources.total) {
    resultPanel.append(tableSection('hosts', ['package', 'previousHost', 'proposedHost'],
      sources.entries.map(item => [item.path, item.before, item.after]), sources.total - sources.entries.length));
  }
  if (integrity.total) {
    resultPanel.append(tableSection('integrity', ['package', 'version'],
      integrity.entries.map(item => [item.path, item.version]), integrity.total - integrity.entries.length));
  }
  const footer = element('section', '', 'lockfile-section');
  const stats = element('dl', '', 'lockfile-stats');
  for (const [key, value] of Object.entries({added: addedPackages, patch: versions.patch,
    minor: versions.minor, major: versions.major, other: versions.other})) {
    const stat = element('div');
    stat.append(element('dt', label(key)), element('dd', String(value)));
    stats.append(stat);
  }
  footer.append(element('h3', label('packageChanges')), stats);
  if (lockfileVersion.before !== lockfileVersion.after) {
    footer.append(element('p', label('lockfileVersion') + ' ' + lockfileVersion.before + ' → ' + lockfileVersion.after, 'lockfile-note'));
  }
  resultPanel.append(footer);
}

function render() {
  document.documentElement.lang = turkish ? 'tr' : 'en';
  document.title = label('title') + ' · RepoLuma';
  languageButton.lang = turkish ? 'en' : 'tr';
  languageButton.textContent = turkish ? 'English' : 'Türkçe';
  for (const node of document.querySelectorAll('[data-copy]')) node.textContent = label(node.dataset.copy);
  statusPanel.classList.toggle('sr', !status || status === 'ready');
  statusPanel.textContent = status ? label(status) : '';
  compareButton.disabled = status === 'reading';
  renderReport();
}

function loadExample(focus = false) {
  const encoder = new TextEncoder();
  const lock = (lockfileVersion, packages) => encoder.encode(JSON.stringify({lockfileVersion, packages}));
  revision++;
  example = true;
  report = compareLocks(lock(2, exampleBefore), lock(3, exampleAfter), {detailed: true});
  status = focus ? 'ready' : '';
  render();
  if (focus) resultPanel.focus();
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  const before = beforeInput.files[0];
  const after = afterInput.files[0];
  if (!before || !after) return;

  const currentRevision = ++revision;
  example = false;
  report = null;
  if (before.size > maxLockBytes || after.size > maxLockBytes) {
    status = 'tooLarge';
    render();
    return;
  }
  status = 'reading';
  render();
  try {
    const files = await Promise.all([before.arrayBuffer(), after.arrayBuffer()]);
    if (currentRevision !== revision) return;
    report = compareLocks(...files, {detailed: true});
    status = 'ready';
  } catch {
    if (currentRevision !== revision) return;
    status = 'invalid';
  }
  render();
  if (report) resultPanel.focus();
});

form.addEventListener('change', () => {
  revision++;
  report = null;
  status = '';
  render();
});
byId('lockfile-example').addEventListener('click', () => loadExample(true));
languageButton.addEventListener('click', () => {
  turkish = !turkish;
  render();
});
loadExample();
