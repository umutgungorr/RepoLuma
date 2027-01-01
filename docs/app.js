'use strict';
const $ = id => document.getElementById(id);
const extension = location.protocol === 'chrome-extension:';
document.body.classList.toggle('popup',extension);
let tr = navigator.language.startsWith('tr'), connected=false, running, report=LumaReview.demo(), error='';
const labels={
 local:['Klasörümü çevrimdışı tara','Check my folder offline'],
 folder:['Yerel klasör · Çevrimdışı','Local folder · Offline'],
 personal:['Proje ve anahtar kontrolü','Project and secret check'],
 external:['Harici bağımlılık kaynağı','External dependency source'],
 externalInfo:['Bir paket URL, Git veya yerel yoldan yüklenebilir. Kaynağını ve sabitlenen sürümü doğrula.','A package may come from a URL, Git or local path. Verify its origin and version.'],
 lockHook:['Bağımlılık kurulum betiği','Dependency install script'],
 lockHookInfo:['Kilit dosyasında kurulum betiği işaretlenmiş. İlgili paketin scripts bölümünü kurmadan önce incele.','The lockfile flags an install script. Review the package scripts before installation.'],
 secret:['Olası gizli değer','Possible secret'],
 secretInfo:['Paylaşmadan önce değeri kaldır. Daha önce paylaştıysan anahtarı iptal edip yenile.','Remove the value before sharing. If already shared, revoke and replace it.'],
 localFile:['Hassas dosya adı','Sensitive filename'],
 localFileInfo:['Bu dosyayı paylaşman gerekip gerekmediğini kontrol et. Gerekirse .gitignore listesine ekle.','Review whether to share this file. Add it to .gitignore if appropriate.'],
 localNote:['Dosyalar bu cihazda okunur. En fazla 500 UTF-8 metin dosyası, dosya başına 2 MiB, toplam 20 MiB. İlk 60 bulgu gösterilir.','Files stay on this device. Up to 500 UTF-8 text files, 2 MiB each, 20 MiB total. First 60 findings shown.'],
 tag:['GitHub ön kontrolü','GitHub preflight'],
 headline:['Kurmadan önce incele.','Check before you install.'],
 intro:['Bir GitHub projesinde hangi komutların çalışabileceğini ve API anahtarlarının nerede risk altında olabileceğini gör.','See what a GitHub project might run and where your API keys could be at risk.'],
 scope:['Açık depolar · Varsayılan dal · En fazla 8 dosya','Public repos · Default branch · Up to 8 files'],
 example:['Örnek rapor','Sample report'],
 lockfile:['Kilit dosyalarını karşılaştır','Compare lockfiles'],
 repo:['GitHub adresi veya sahip/depo','GitHub URL or owner/repo'],
 scan:['İncele','Review'], cancel:['Durdur','Cancel'], busy:['Dosyalar okunuyor…','Reading files…'],
 on:['Bu sekmede yapıştırma koruması açık','Paste guard is active on this tab'],
 off:['GitHub sekmesinde korumayı kontrol et','Check protection on a GitHub tab'],
 web:['API anahtarlarını paylaşmadan önce','Before you share an API key'],
 onInfo:['Olası anahtarları içeren metinler ve bazı hassas dosyalar yapıştırılırken engellenir.','Pastes containing likely secrets or sensitive filenames are blocked.'],
 offInfo:['GitHub veya Gist sayfasını yenile ve eklentiyi tekrar aç.','Reload GitHub or Gist and reopen the extension.'],
 webInfo:['GitHub’da yapıştırmayı engellemek için RepoLuma eklentisi gerekir. Burada sahte bir anahtarla kuralı deneyebilirsin.','Blocking pastes on GitHub requires the RepoLuma extension. Test the rule here with a fake key.'],
 test:['Kuralı dene','Test rule'],
 verified:['Örnek API_KEY değeri algılandı. Bu deneme yalnızca yerel kuralı sınar.','Sample API_KEY detected. This only checks the local rule.'],
 failed:['Örnek değer algılanmadı.','Sample value was missed.'],
 footer:['Proje kodu çalıştırılmaz. Yalnızca uzak depo incelemesi GitHub API’ye bağlanır. Bağımlılıklar, indirilen sürümler ve çalışma anındaki davranışlar doğrulanmaz. Sonuç güvenlik garantisi vermez.','No repository code runs. Only remote reviews contact the GitHub API. Dependencies, release assets and runtime behavior are not verified. Results cannot guarantee safety.'],
 sample:['Örnek rapor · Kurgusal proje','Sample report · Fictional project'],
 actual:['Varsayılan dal · İnceleme','Default branch · Review'],
 findings:['İncelenecek işaretler','Signals to review'],
 checked:['Okunan dosyalar','Files read'],
 total:['Listedeki dosya sayısı','Files listed'],
 partial:['Kapsam eksik. Dosya listesi veya bulgular sınırlanmış, bazı dosyalar atlanmış olabilir.','Partial coverage. The tree or findings may be capped, or some files were skipped.'],
 nofiles:['Desteklenen bir dosyanın içeriği okunamadı. Kurulum hakkında karar vermek için bilgi yetersiz.','No supported file contents could be read. Insufficient information to assess installation.'],
 none:['Okunan dosyalarda bu kurallara uyan bir işaret bulunmadı.','No matching signals in the reviewed files.'],
 copy:['Raporu kopyala','Copy report'], copied:['Kopyalandı','Copied'], copyFail:['Kopyalanamadı. Tarayıcı iznini kontrol et.','Copy failed. Check browser permission.'],
 invalid:['Yalnızca sahip/depo veya https://github.com/sahip/depo biçiminde açık depo adresi gir.','Use a public owner/repo or https://github.com/owner/repo address only.'],
 missing:['Depo bulunamadı veya herkese açık değil.','Repository not found or not public.'],
 limit:extension
   ? ['GitHub erişimi sınırladı. Örnek raporu açabilir veya daha sonra tekrar deneyebilirsin.','GitHub restricted access. Open the sample report or try again later.']
   : ['GitHub erişimi sınırladı. Örnek raporu açabilir veya “Klasörümü çevrimdışı tara” seçeneğini kullanabilirsin.','GitHub restricted access. Open the sample report or choose “Check my folder offline”.'],
 empty:['Okunabilecek bir commit bulunamadı.','No readable commit found.'],
 networkError:['GitHub yanıtı alınamadı. Bağlantıyı ve depo adresini kontrol et.','Could not read GitHub data. Check the connection and repository address.'],
 size:['Dosya listesi bu inceleme için çok büyük.','File tree too large for this review.'],
 network:['Ortam değişkeni ve ağ erişimi','Environment access and networking'],
 networkInfo:['Aynı dosyada iki işaret de var. İsteğin nereye gittiğini ve hangi verileri taşıdığını kontrol et. Bu bir sızıntı kanıtı değil.','Both patterns occur in this file. Review the destination and payload. This does not prove a leak.'],
 env:['Ortam değişkenlerine erişim','Environment access'],
 envInfo:['Gereksiz anahtarların bu sürece aktarılmadığını kontrol et.','Check that this process receives only the keys it needs.'],
 pipe:['İndirilen içerik doğrudan çalıştırılabilir','Downloaded content may run immediately'],
 pipeInfo:['Komutu çalıştırmadan önce uzak betiğin içeriğini ve kaynağını doğrula.','Verify the remote script and its source before running the command.'],
 privilege:['Geniş sistem yetkisi','Elevated access'],
 privilegeInfo:['Yönetici veya Docker erişiminin neden istendiğini incele.','Review why administrator or Docker access is needed.'],
 dynamic:['Kod çözülüp çalıştırılabilir','Decoded code may run'],
 dynamicInfo:['İçeriği anlamadan betiği çalıştırma.','Do not run the script until you understand its contents.'],
 hook:['Otomatik kurulum komutu','Automatic install script'],
 hookInfo:['npm kurulumu sırasında bir komut çalışabilir. scripts bölümünü ve çağırdığı dosyaları oku.','A command may run during npm installation. Read the scripts section and the files it calls.'],
 file:['Hassas olabilecek dosya adı','Potentially sensitive filename'],
 fileInfo:['Yalnızca dosya adına bakıldı. Gerçek anahtar varsa sahibi iptal edip yenilemeli.','Filename only. The owner should revoke and replace any exposed key.'],
 binary:['Hazır çalıştırılabilir dosya veya kitaplık','Prebuilt binary or library'],
 binaryInfo:['Yalnızca dosya adına bakıldı. Kaynağı doğrulanmadan açma.','Filename only. Verify its origin before opening.']
};
const t = key => labels[key][tr?0:1];
function el(tag,cls='',text='') {
  const node=document.createElement(tag);
  node.className=cls;
  node.textContent=text;
  return node;
}
function icon(name) {
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg'), use=document.createElementNS(ns,'use');
  svg.setAttribute('class','icon');
  svg.setAttribute('aria-hidden','true');
  use.setAttribute('href','#i-'+name);
  svg.append(use);
  return svg;
}
function source(path,line) {
  const href=LumaReview.link(report,path,line);
  const node=el(href?'a':'code','source',path+(line?' · L'+line:''));
  if (href) { node.href=href;node.target='_blank';node.rel='noopener noreferrer'; }
  return node;
}
function summary() {
  return t('checked')+' '+report.checked.length+' / '+report.total+(report.commit?' · '+report.commit.slice(0,8):'');
}
function notes() {
  return [report.limited && t('limit'),report.partial && t('partial'),!report.checked.length && t('nofiles'),
    report.checked.length && !report.findings.length && t('none')].filter(Boolean);
}
function asText() {
  return ['RepoLuma · '+t(report.demo?'sample':'actual'),report.repo,summary(),report.commit||'',
    ...notes(),...report.findings.map(f=>'- '+t(f.rule)+' — '+t(f.rule+'Info')+' '+(LumaReview.link(report,f.path,f.line)||f.path)),t('footer')].join('\n');
}
function render() {
  const root=$('results');
  root.replaceChildren();
  root.setAttribute('aria-label',t('findings'));
  $('action').textContent=t(running?'cancel':'scan');
  $('repo').readOnly=!!running;
  $('example').disabled=!!running;
  $('local').disabled=!!running;
  $('error').hidden=!error;
  $('error').textContent=error?t(error):'';
  if (running) {root.append(el('div','top',t('busy')));return;}
  if (!report) return;
  const top=el('div','top'), title=el('div');
  title.append(el('div','label',t(report.local?'folder':report.demo?'sample':'actual')),el('h2','',report.local?t('personal'):report.repo),el('div','meta',summary()));
  const copy=el('button','outline');
  copy.append(icon('copy'),t('copy'));
  copy.onclick=async()=>{
    try {await navigator.clipboard.writeText(asText());copy.textContent=t('copied');}
    catch {copy.textContent=t('copyFail');}
    setTimeout(()=>copy.replaceChildren(icon('copy'),t('copy')),2400);
  };
  top.append(title);
  if (!report.local) top.append(copy);
  root.append(top);
  if (report.local) root.append(el('div','heading',t('localNote')));
  for (const note of notes()) root.append(el('div','note',note));
  if (report.findings.length) {
    const heading=el('div','heading');
    heading.append(el('strong','',t('findings')),el('strong','',String(report.findings.length)));
    root.append(heading);
  }
  for (const f of report.findings) {
    const row=el('div','row'), badge=el('div','level'+(f.level===2?' high':''));
    badge.append(icon('alert'));
    const info=el('div');
    info.append(el('strong','',t(f.rule)),el('p','detail',t(f.rule+'Info')),source(f.path,f.line));
    row.append(badge,info);root.append(row);
  }
  if (report.checked.length) {
    const details=el('details'), label=el('summary','',t('checked')+' ('+report.checked.length+')'), files=el('div','files');
    label.append(icon('down'));
    for (const path of report.checked) files.append(source(path));
    details.append(label,files);root.append(details);
  }
}
function translate() {
  document.documentElement.lang=tr?'tr':'en';
  $('language').textContent=tr?'English':'Türkçe';
  $('repo').setAttribute('aria-label',t('repo'));
  $('repo').placeholder=tr?'github.com/sahip/depo':'github.com/owner/repo';
  for(const item of document.querySelectorAll('[data-t]')) item.textContent=t(item.dataset.t);
  const state=extension?(connected?'on':'off'):'web';
  $('protection').textContent=t(state);
  $('explain').textContent=t(state+'Info');
  $('testOutput').hidden=true;
  render();
}
$('language').onclick=()=>{tr=!tr;translate();};
$('local').onclick=()=>$('folder').click();
$('folder').onchange=async e=>{
  const files=Array.from(e.target.files);
  e.target.value='';
  if (!files.length || running) return;
  $('repo').value='';error='';report=null;
  running=new AbortController();
  $('live').textContent=t('busy');
  render();
  try {
    report=await LumaReview.local(files,running.signal);
    $('live').textContent=summary()+' · '+t('findings')+' '+report.findings.length;
  } catch { $('live').textContent=''; }
  finally {running=null;render();}
};
$('test').onclick=()=>{
  const output=$('testOutput');
  output.textContent=t(LumaGuard.detect('API_KEY='+'DEMO_VALUE_ONLY')==='assignment'?'verified':'failed');
  output.hidden=false;
};
$('example').onclick=()=>{error='';report=LumaReview.demo();$('repo').value='';render();};
$('repo').addEventListener('input',()=>{if(error || (report && !report.demo)){report=null;error='';render();}});
$('form').onsubmit=async e=>{
  e.preventDefault();
  if (running) {running.abort();return;}
  error='';report=null;
  const value=$('repo').value;
  if (!LumaReview.parse(value)) {
    if (LumaGuard.detect(value)) $('repo').value='';
    error='invalid';render();$('repo').focus();return;
  }
  running=new AbortController();
  $('live').textContent=t('busy');
  render();
  try {
    report=await LumaReview.scan(value,fetch,running.signal);
    $('live').textContent=summary()+' · '+t('findings')+' '+report.findings.length;
  } catch(err) {
    if (!running.signal.aborted) error=Object.hasOwn(labels,err.message)?err.message:'networkError';
    $('live').textContent='';
  } finally { running=null;render(); }
};
if (extension) {
  report=null;
  chrome.tabs.query({active:true,currentWindow:true}).then(([tab])=>chrome.tabs.sendMessage(tab.id,'luma:context'))
    .then(ctx=>{
      connected=!!ctx;
      if (ctx && !$('repo').value && !running && LumaReview.parse(ctx.repo)) $('repo').value=ctx.repo;
      translate();
    }).catch(()=>{});
}
translate();
