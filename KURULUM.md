# RepoLuma

RepoLuma, indirdiğin dosyaları ve ZIP arşivlerini içlerindeki kodu çalıştırmadan inceler. Kurulum sırasında devreye girebilecek komutları, olası API anahtarlarını ve hem ortam değişkenlerine erişen hem de ağ isteği yapan dosyaları gösterir.

[GitHub Marketplace](https://github.com/marketplace/actions/repoluma-npm-lockfile-review) · [Canlı demo](https://umutgungorr.github.io/RepoLuma/) · [Sürümü indir](https://github.com/umutgungorr/RepoLuma/releases/latest) · [English](README.md) · [MIT lisansı](LICENSE)

<a href="https://umutgungorr.github.io/RepoLuma/#results">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/report-tr-dark.png">
    <img src="assets/report-tr.png" width="760" alt="Kurgusal weather-kit projesinde package.json içindeki kurulum betiği ve setup.js içindeki ortam değişkeni ve ağ erişimi.">
  </picture>
</a>

Bu örnekte `postinstall` komutu `setup.js` dosyasını çağırıyor. Dosyada hem ortam değişkeni hem de ağ isteği geçtiği için ilk bakılacak yer, isteğin hangi verileri nereye gönderdiği.

## İlk tarama

Node.js 22.15 veya üstü kuruluysa güvendiğin bir klasörde terminal aç. Son argümana incelemek istediğin proje, dosya veya ZIP’in tam yolunu yaz.

```powershell
npx.cmd --yes --ignore-scripts https://github.com/umutgungorr/RepoLuma/releases/download/v0.3.0/repoluma-0.3.0.tgz scan "C:\Projeler\uygulamam" --tr
```

macOS ve Linux’ta `npx.cmd` yerine `npx` kullan. Komut, RepoLuma’nın belirtilen sürümünü GitHub’dan npm önbelleğine indirir. Hedef projeye bağımlılık eklemez.

Codex, Claude Code veya Gemini CLI kullanıyorsan aynı komutu asistana verebilirsin. Projeyi kurmadan önce çalıştırmasını ve bulguları dosya ile satır numarasına göre özetlemesini iste. Asistanın terminale ve taranacak yola erişmesi gerekir.

<details>
<summary>Kaynak koddan çalıştır veya çevrimdışı tara</summary>

Windows’ta sürüm sayfasından **Source code (zip)** arşivini indirip çıkar. **Tara.cmd** dosyasına çift tıkla ve incelemek istediğin dosyanın ya da klasörün tam yolunu gir.

Git kullanıyorsan aşağıdaki komutlarla RepoLuma’nın kendi test dosyasını tarayabilirsin.

```sh
git clone https://github.com/umutgungorr/RepoLuma.git
cd RepoLuma
node cli.cjs scan tests/guard.test.cjs --tr
```

İki uyarı göreceksin. Bu örnekte çıkış kodunun `1` olması bekleniyor.

```text
[network] guard.test.cjs:18
[pipe] guard.test.cjs:31
```

[31. satırı aç](tests/guard.test.cjs#L31). Uyarıya yol açan komut, test için yazılmış bir metin. RepoLuma yorumlarda ve örneklerde geçen ifadeleri de yakalayabilir. Bir uyarıyı değerlendirirken önce işaretlenen satırın gerçekten ne yaptığını oku.

</details>

## İndirdiğin bir projeyi incele

RepoLuma’yı inceleyeceğin projeden ayrı bir klasörde tut. Aşağıdaki komutları RepoLuma klasöründe çalıştır ve yolları kendi dosyalarına göre değiştir.

```powershell
node cli.cjs scan "C:\Gelen\proje.zip" --tr
node cli.cjs scan "C:\Projeler\uygulamam" --tr --json
node cli.cjs watch "C:\Gelen" --tr
```

Örneğin `[hook] proje.zip!/package/package.json:4` uyarısı, arşivdeki `package/package.json` dosyasının 4. satırını gösterir. Buradaki `postinstall` komutu `setup.js` dosyasını çağırıyorsa kuruluma geçmeden önce o dosyayı oku. Hangi ortam değişkenlerini kullandığına, ağ isteğinin nereye gittiğine ve ne gönderdiğine bak. Aynı dosyada iki işlemin de bulunması tek başına veri sızıntısını kanıtlamaz.

Komut satırı aracı ZIP içeriğini bellekte okur. Proje klasöründe `node_modules` altındaki dosyaları, harici paket kaynaklarını ve desteklenen her npm kilit dosyasında kurulum betiği işaretlenmiş ilk paketi de kontrol eder. Eksik paketleri indirmez.

### Bir klasörü izle

Windows’ta **Izle.cmd** dosyasını aç veya yukarıdaki `watch` komutunu kullan. İlk taramadan sonra pencereyi açık bırak. RepoLuma her tarama turundan üç saniye sonra değişiklikleri kontrol eder. Durdurmak için Ctrl+C’ye bas.

**İzleme kurulumu durdurmaz.** Bir paketi kullanmadan önce `scan` ile yeniden tara. Bilinmeyen bir projeye gerçek anahtarlarını verme.

### Derlemeyi durdur

**npm pull request’leri için** [hazır GitHub Actions iş akışını](examples/npm-lockfile-review.yml) projenin `.github/workflows/` klasörüne ekle. Kontrol iki kilit dosyası sürümünü karşılaştırır. Eklenen veya değişen ve kurulum betiği işaretli bağımlılıkları iş akışının özetinde gösterir. Bağımlılık kurulumu yapmaz. [Ayarlar ve sınırlar](examples/npm-lockfile-review.md)

Bir bulgu olduğunda veya tarama tamamlanamadığında derlemenin durması için kendi PowerShell betiğinde derleme komutundan önce şu kontrolü kullanabilirsin.

```powershell
node "C:\Araclar\RepoLuma\cli.cjs" scan ".\gelen" --tr
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
```

| Çıkış kodu | Anlamı |
| --- | --- |
| `0` | Taranan içerikte kurallara uyan bir ifade bulunmadı. Bu, projenin güvenli olduğunu kanıtlamaz. |
| `1` | İncelenmesi gereken bulgular var. |
| `2` | Tarama eksik kaldı veya girdi geçersiz. Dosya yolunu ve tarama sınırlarını kontrol et. |

## Tarayıcıda kullan

`docs/index.html` dosyasını Chrome veya Edge’de aç. **Klasörümü çevrimdışı tara** seçeneğiyle yerel dosyaları inceleyebilirsin. Tarayıcı seçim penceresinde “Yükle” yazsa bile bu işlemde dosyalar ağ üzerinden gönderilmez.

Herkese açık bir GitHub projesi için `sahip/depo` yazıp **İncele** düğmesine bas. Bu işlem depo adını ve Git nesnelerinin kimliklerini GitHub API’ye iletir. Oturum çerezi veya erişim anahtarı göndermez. Anonim istek kotası dolduğunda inceleme yarıda kalabilir.

### GitHub’a yapıştırırken kontrol et

1. Chrome’da `chrome://extensions` veya Edge’de `edge://extensions` sayfasını aç.
2. Geliştirici modunu etkinleştir. **Paketlenmemiş öğe yükle** seçeneğiyle `manifest.json` dosyasını içeren `docs` klasörünü seç.
3. GitHub veya Gist sekmesini yenile. Eklenti simgesinden korumanın etkin olduğunu kontrol et.
4. Denemek için boş bir yorum kutusuna `API_KEY=` yaz ve sonuna `DEMO_VALUE_ONLY` metnini yapıştır. Eklentinin yapıştırmayı durdurup uyarı göstermesi beklenir. Deneme yorumunu gönderme.

Eklenti yapıştırılan veya sürüklenen metni ve bazı form alanlarını denetler. Sürüklenen dosyalarda yalnızca ada bakar. Dosya seçiciyle yapılan yüklemeler, otomatik kaydedilen taslaklar ve bazı özel gönderim yöntemleri bu kontrolün dışında kalır. Kaldırmak için uzantılar sayfasından RepoLuma’yı sil ve ilgili sekmeleri yenile.

## Commit öncesinde anahtar kontrolü

Kendi Git projenin içinde, yolu RepoLuma’nın bulunduğu klasöre göre değiştirerek çalıştır.

```powershell
node "C:\Araclar\RepoLuma\staged.cjs"
```

Bu komut dosyaların commit’e eklediğin sürümünü denetler. Her commit öncesinde otomatik çalışması için aynı komutun sonuna `--install` ekle. Kurulum mevcut bir `pre-commit` dosyasının üzerine yazmaz. Özel bir `core.hooksPath` ayarı varsa durur.

Olası sırlar, hassas dosya adları, 2 MiB üzerindeki dosyalar ve okuma hataları commit’i durdurur. Geçmiş commit’ler ve alt modüllerin içeriği taranmaz. Kurulum aynı depoya bağlı çalışma ağaçlarını da etkiler.

Kaldırmak için kurulumun yazdırdığı klasörde yalnızca `# RepoLuma v1` satırını taşıyan `pre-commit` dosyasını ve kurulumun oluşturduğu `repoluma-v1` klasörünü kaldır.

<details>
<summary>Tarama sınırları ve gizlilik</summary>

| Yöntem | Kapsam |
| --- | --- |
| Komut satırı | 5.000 dosya, 12.000 dosya sistemi girdisi, 45 dizin derinliği, metin dosyası başına 2 MiB ve toplam 64 MiB |
| ZIP, JAR, VSIX | Arşiv başına 16 MiB, açıldığında 20 MiB ve 2.000 girdi. Şifreli ve iç içe arşivlerde tarama eksik kalabilir. |
| Tarayıcıdan klasör seçimi | En fazla 500 UTF-8 dosyası, dosya başına 2 MiB ve toplam 20 MiB. `node_modules` gibi klasörler atlanır. |
| GitHub incelemesi | Varsayılan daldaki son commit’in dosya listesi ve en fazla sekiz seçili dosya. Her biri en fazla 192 KiB. Diğer dallar ve indirilebilir sürümler kapsam dışıdır. |

Komut satırı aracı Git verilerini, bazı medya dosyalarını ve geçici indirmeleri atlar. Sembolik bağlantıları takip etmez. Terminalde ilk 60 bulgu görünür. Tümünü almak için tarama komutuna `--json` ekle.

Yerel taramalar dosyaları yüklemez. Raporlarda eşleşen anahtarın değeri yerine dosya yolu ve bulgu türü görünür. Dosya yolları özel bilgiler içerebilir. Raporu paylaşmadan önce kontrol et. Bir anahtar açığa çıktıysa sağlayıcının panelinden iptal edip yenisini oluştur.

</details>

## Katkıda bulun

Kaçırılan veya yanlış verilen bir uyarı için [örnek bildir](https://github.com/umutgungorr/RepoLuma/issues/new?template=detection.yml). Sorunu yeniden oluşturacak kadar kısa, kurgusal bir örnek kullan. Gerçek anahtar ve özel dosya paylaşma.

Testleri Git kurulu bir bilgisayarda RepoLuma klasöründen `npm test` ile çalıştırabilirsin.
