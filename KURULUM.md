# RepoLuma 0.2 · Kullanım kılavuzu

## İndirdiğin kodu kullanmadan önce

Node.js 22.15 veya daha yeni bir sürüm gerekir. RepoLuma'yı inceleyeceğin projeden ayrı bir klasörde tut. Ek npm paketi gerekmez.

- **Tara.cmd** dosyasını açıp indirdiğin ZIP'in, tek bir dosyanın veya proje klasörünün tam yolunu gir.
- **Izle.cmd** dosyasını açıp takip edilecek klasörün yolunu gir. Küçük, ayrı bir indirme klasörü önerilir. İlk taramadan sonra her tur bitiminde üç saniye bekler ve eklenen veya değişen dosyaları denetler. Ctrl+C ile kapanır. Bilgisayar açılışına eklenmez.

Terminalden de çalıştırabilirsin.

```powershell
node cli.cjs scan "C:\Gelen\proje.zip" --tr
node cli.cjs watch "C:\Gelen" --tr
node cli.cjs scan "C:\Projeler\uygulamam" --tr --json
```

**Projede kullanmadan önce** güvendiğin derleme adımının başına aşağıdaki kontrolü ekleyebilirsin. Yolları kendi klasörlerine göre değiştir. Bir bulgu veya eksik tarama varsa betik devam etmez.

```powershell
node "C:\Araclar\RepoLuma\cli.cjs" scan ".\gelen" --tr
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
```

Çıkış kodu 0 ise desteklenen kapsamda eşleşme yoktur. 1 inceleme gerektirir. 2 eksik tarama veya okuma hatası anlamına gelir. Terminalde ilk 60 bulgu görünür. Tüm bulgular için `--json` kullan. İzleme açıkken bile kurulum aynı anda çalışabilir. Tarama bitmeden kurulum başlatma. Aracın kendisi paketi kurmaz, çalıştırmaz veya silmez.

Komut satırı aracı node_modules içindeki dosyaları, npm kurulum betiklerini, harici paket kaynaklarını ve kilit dosyasındaki kurulum işaretlerini de inceleyebilir. Uzak paket indirmez. Standart ZIP, JAR ve VSIX arşivlerini diske çıkarmadan okur. İç içe veya şifreli arşivlerde eksik tarama bildirir. Git verileri, bazı medya biçimleri ve geçici indirmeler kapsam dışıdır. Bağlantıların hedefleri izlenmez.

Sınırlar 5.000 dosya, 12.000 dosya sistemi girdisi, 45 dizin derinliği ve toplam 64 MiB okuma bütçesidir. Metin dosyası başına 2 MiB, ZIP başına 16 MiB sıkıştırılmış veri, 20 MiB açılmış veri ve 2.000 girdi desteklenir.

## Hemen dene

`docs/index.html` dosyasını Chrome veya Edge ile aç. Dil düğmesinden Türkçeyi seçebilirsin. **Kuralı dene** yalnızca kurgusal bir değerle eşleştirme kuralını test eder. Gerçek bir API anahtarı girme.

**Klasörümü çevrimdışı tara** ile kendi proje klasörünü seç. Tarayıcı klasör seçimi için “Yükle” diyebilir. Uygulama seçilen dosyaları bu işlemde ağ üzerinden göndermez. Ana klasörünü veya tarayıcı profilini seçme. Dosya adları raporda görünebilir. Klasör kontrolü gizli değerleri ve hassas dosya adlarını arar. Çalışma sırasındaki davranışları incelemez.

**İncele** için herkese açık bir deponun kök adresini gir. Tarama GitHub API'ye bağlanır. Oturum çerezi veya erişim anahtarı göndermez. Varsayılan dalın son commit'indeki dosya listesine ve en fazla 8 seçili dosyanın içeriğine bakar. Bir dal, pull request ya da sürüm sayfasındaysan taranan kaynak farklı olabilir. Rapordaki commit kimliğine bak. Yalnızca açık depo adresi gir. Özel bir deponun adını girmek de bu adı GitHub API'ye gönderir.

## Chrome veya Edge eklentisi

1. ZIP kullandıysan önce çıkar. Chrome'da `chrome://extensions` veya Edge'de `edge://extensions` sayfasına git.
2. Geliştirici modunu aç. **Paketlenmemiş öğe yükle** seçeneğiyle `manifest.json` dosyasının bulunduğu **docs** klasörünü seç. Eklentinin çalışması için klasör yerinde kalmalı.
3. GitHub veya Gist sekmesini yenile. Eklenti simgesinden yapıştırma korumasının o sekmede etkin olduğunu doğrula.
4. Deneme için boş bir GitHub yorum alanına `API_KEY=` yaz ve hemen sonuna `DEMO_VALUE_ONLY` metnini yapıştır. İkinci parçanın engellenmesi ve uyarı çıkması beklenir. Yorumu gönderme. Kaldırmak için tarayıcının uzantılar sayfasından RepoLuma'yı kaldır ve sekmeyi yenile.

Eklenti yalnızca github.com ve gist.github.com ana sayfa çerçevelerinde çalışır. Düz metin yapıştırma ve sürüklemede bazı anahtar, parola, bağlantı dizesi ve özel anahtar biçimlerini arar. Yapıştırılan veya sürüklenen dosyalarda sadece adlara bakar. Standart form gönderimlerinde bazı metin alanlarını da denetler. Parola kutularına müdahale etmez. Dosya seçici, otomatik taslak kaydı, özel JavaScript gönderimleri ve önceden paylaşılmış içerikler kapsam dışıdır. İzin verilen bir işlemde sitenin kendi veri akışı devam eder.

## Commit öncesi kontrol

Git ve Node.js 22 veya daha yeni bir sürüm gerekir. Komutları yalnızca kendi güvendiğin Git projesinin içinde çalıştır. Tırnak içindeki yolu bu paketteki staged.cjs dosyasının tam yolu ile değiştir.

Tek seferlik denetim

```powershell
node "C:\Araclar\RepoLuma\staged.cjs"
```

Bu projede otomatik denetim

```powershell
node "C:\Araclar\RepoLuma\staged.cjs" --install
```

Kurulum mevcut pre-commit dosyasının üzerine yazmaz ve özel core.hooksPath varsa durur. Aynı Git deposunun bağlı çalışma ağaçları bu kancayı paylaşır. Kurulum, denetleyicinin bir kopyasını Git'in hooks klasörüne koyar. Kaynak paketi güncellemek bu kopyayı değiştirmez.

Kontrol, commit için eklenen dosyaların tamamını Git indeksinden okur. Hassas dosya adları, olası sırlar, 2 MiB üzeri dosyalar veya okuma hataları commit'i durdurur. İkili dosya denetimi sınırlıdır. Alt modüllerin içi taranmaz. Dosya yolları ve kategori terminalde görünür. Anahtarın değeri rapora eklenmez. Hatalı eşleşmeler olabilir. Geçmiş commit'ler ve bu kancayı çağırmayan işlemler korunmaz.

Kaldırmak için kurulumun yazdırdığı hooks klasörünü aç. Yalnızca içinde `# RepoLuma v1` işareti bulunan `pre-commit` dosyasını ve bu kurulumun oluşturduğu `repoluma-v1` klasörünü kaldır. Başka kancalar varsa olduğu gibi bırak.

## Sonucu yorumla

- Ortam değişkeni ve ağ isteği aynı dosyadaysa hangi değerlerin nereye gönderildiğini incele. İki işaret tek başına veri sızıntısını kanıtlamaz. Yorum satırları da eşleşebilir.
- Uzak incelemede 192 KiB üzeri içerikler, sembolik bağlantılar, kurulan bağımlılıklar ve indirilebilir sürüm paketleri doğrulanmaz. Hassas görünen dosyalar için yalnızca dosya adına bakılır. API kotası dolduğunda erişim kesilebilir.
- Yerel tarama en fazla 500 UTF-8 dosyası, dosya başına 2 MiB ve toplam 20 MiB ile sınırlı. İlk 60 bulgu gösterilir. .git, node_modules, .venv, vendor, dist, build, __pycache__ klasörleri ve birçok ikili biçim atlanır.
- Araç antivirüs veya çalışma zamanı koruması sağlamaz. Bilinmeyen bir projeye gerçek anahtar verme. Anahtar zaten açığa çıktıysa sağlayıcının panelinden iptal edip yenile. Sadece dosyadan silmek anahtarı geçersiz kılmaz.

[GitHub push koruması](https://docs.github.com/en/code-security/concepts/secret-security/push-protection) · [Chrome kurulumu](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world) · [Edge kurulumu](https://learn.microsoft.com/en-us/microsoft-edge/extensions/getting-started/extension-sideloading) · [Git kancaları](https://git-scm.com/docs/githooks)
