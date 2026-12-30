#!/usr/bin/env node
'use strict';
const {scan}=require('./lib/scan.cjs');
const {compareLocks,readLockfile}=require('./lib/lock-diff.cjs');
const {createInterface}=require('node:readline/promises');
const tr=process.argv.includes('--tr') || Intl.DateTimeFormat().resolvedOptions().locale.startsWith('tr');
const t=(turkish,english)=>tr?turkish:english;
const messages={
  network:t('Ortam erişimi ve ağ çağrısı aynı dosyada. Gönderilen veriyi ve hedefi incele. Bu tek başına sızıntı kanıtı değil.','Environment and network patterns occur together. Review destination and payload. This alone does not prove a leak.'),
  env:t('Ortam değişkeni okunabilir. Gereksiz anahtarları bu sürece verme.','Environment access. Keep unrelated keys out of this process.'),
  pipe:t('İndirilen içerik doğrudan çalıştırılabilir. Kaynağı incelemeden komutu kullanma.','A download may execute immediately. Verify the script first.'),
  dynamic:t('Çözülen içerik kod olarak çalıştırılabilir. Önce içeriği incele.','Decoded content may execute. Inspect it before running.'),
  privilege:t('Yüksek yetki istenebilir. Yönetici veya Docker erişimi gereksinimini incele.','Check whether this needs administrator or Docker access.'),
  hook:t('npm kurulumunda betik çalışabilir. scripts bölümünü ve çağrılan dosyaları incele.','An npm install hook may run. Inspect scripts and the files they call.'),
  lockHook:t('Kilit dosyası en az bir kurulum betiği gösteriyor. İşaretli paketleri kurmadan önce incele.','At least one install script in the lockfile. Review flagged packages before installing.'),
  external:t('Paket Git, dosya veya URL üzerinden gelebilir. Kaynağı ve sürümü doğrula.','Dependency from Git, file or URL. Verify the source and version.'),
  sensitive:t('Hassas dosya adı. Projeyi paylaşmadan önce içeriğini kontrol et.','Potentially sensitive filename. Review before sharing.'),
  secret:t('Olası anahtar veya parola. Paylaşma. Açığa çıktıysa iptal edip yenile.','Possible secret. Do not share it. Revoke and replace exposed keys.'),
  binary:t('Derlenmiş dosya. İçerik doğrulanamadı. Kaynağını doğrulamadan açma.','Prebuilt binary. Contents unverified. Verify the origin before opening.'),
  invalid:t('Paket bildirimi ayrıştırılamadı. JSON biçimini kontrol et.','Invalid package metadata. Check JSON formatting.'),
  archive:t('Arşiv tam taranamadı. Biçim, boyut veya içerik desteklenmiyor.','Archive incomplete. Check format, size and contents.'),
  link:t('Bağlantı veya özel dosya atlandı. Hedefini ayrıca denetle.','Link or special file skipped. Review the target separately.'),
  encoding:t('UTF-8 metni okunamadı. Dosya biçimini doğrula.','Cannot read as UTF-8 text. Verify the file format.'),
  limit:t('Tarama sınırı aşıldı. Daha küçük bir klasör seç.','Scan limit reached. Select a smaller directory.'),
  size:t('Dosya sınırı aşıldı. Metin 2 MiB, ZIP 16 MiB ile sınırlı.','File too large. Limit is 2 MiB for text and 16 MiB for ZIP.'),
  empty:t('Taranabilir dosya yok. Seçilen yolu kontrol et.','No scannable files. Check the selected path.'),
  unreadable:t('Dosya okunamadı veya değişti. Yolu kontrol edip tekrar tara.','Unreadable or changed file. Check the path and scan again.')
};
function show(report,json,changed) {
  if(json) return console.log(JSON.stringify({...report,findings:report.findings.map(f=>({...f,message:messages[f.rule]}))}));
  if(changed?.length) console.log(t('Yeni veya değişen','New or updated'),changed.slice(0,5).join(', '));
  const status=report.code===2?t('EKSİK TARAMA','INCOMPLETE'):report.code===1?t('İNCELE','REVIEW'):t('Kural eşleşmedi','No matching signals');
  console.log('RepoLuma | '+status+' | '+report.checked+t(' dosya, ',' files, ')+report.findings.length+t(' bulgu, ',' findings, ')+report.ignored+t(' kapsam dışı',' excluded'));
  for(const f of report.findings.slice(0,60)){
    const loc=f.path+(f.line?':'+f.line:'')+(f.dependency?' ('+f.dependency+')':'');
    console.log('  ['+f.rule+'] '+loc+'\n    '+messages[f.rule]);
  }
  if(report.findings.length>60) console.log(t('İlk 60 kayıt gösterildi. Tümü için --json kullan.','First 60 shown. Use --json for all findings.'));
  console.log(t('Statik kontrol güvenlik garantisi vermez.','A static check cannot guarantee safety.'));
}
async function main() {
  const args=process.argv.slice(2).filter(a=>!['--tr','--json'].includes(a));
  const json=process.argv.includes('--json');
  let [command,target]=args;
  if(command==='lock-diff' && args.length===3){
    try {
      const report=compareLocks(readLockfile(target),readLockfile(args[2]));
      if(json) console.log(JSON.stringify(report));
      else {
        const reasons={added:'eklendi',changed:'değişti','hook added':'betik eklendi'};
        console.log('RepoLuma | '+report.total+t(' incelenecek bağımlılık',' dependencies to review'));
        for(const item of report.findings){
          console.log('  '+item.path+(item.version?' @ '+item.version:'')+' | '+(tr?reasons[item.reason]:item.reason));
        }
        if(report.omitted) console.log(report.omitted+t(' ek bulgu gösterilmedi.',' additional findings omitted.'));
      }
      process.exitCode=report.total?1:0;
    } catch(error) {
      const message=t('Kilit dosyası okunamadı. npm kilit dosyası v2 veya v3 ve en fazla 8 MiB gerekir.',error.message);
      if(json) console.log(JSON.stringify({error:message}));
      else console.error(message);
      process.exitCode=2;
    }
    return;
  }
  if(['watch','scan'].includes(command) && !target && process.stdin.isTTY && !json) {
    const prompt=createInterface({input:process.stdin,output:process.stdout});
    target=(await prompt.question(t('Dosya veya klasörün yolu: ','File or folder path: '))).trim().replace(/^"(.*)"$/,'$1');
    prompt.close();
  }
  if(!['scan','watch'].includes(command) || !target || args.length>2 || (command==='watch'&&json)) {
    console.log('node cli.cjs scan <path> [--tr] [--json]\nnode cli.cjs watch <path> [--tr]\nnode cli.cjs lock-diff <before> <after> [--tr] [--json]');
    process.exitCode=command==='--help'?0:2;
    return;
  }
  if(command==='scan'){
    const {report}=scan(target);
    show(report,json);
    process.exitCode=report.code;
    return;
  }
  console.log(t('İzleme açık. Bu pencereyi açık tut. Durdurmak için Ctrl+C. Kurulumu engellemez.','Watching until Ctrl+C. Does not block installation.'));
  let previous,last;
  function tick(){
    const {report,cache,changed}=scan(target,previous);
    const summary=JSON.stringify(report);
    if(last!==summary || changed.length) {
      if(previous && changed.length) {
        const names=new Set(changed);
        const recent=f=>names.has(f.path.split('!/')[0]);
        report.findings.sort((a,b)=>Number(recent(b))-Number(recent(a)));
      }
      show(report,false,previous?changed:null);
    }
    previous=cache;last=summary;
    setTimeout(tick,3000);
  }
  tick();
}
main().catch(()=>{console.error(t('Denetim tamamlanamadı.','Review incomplete.'));process.exitCode=2;});
