# Cep Var — sollama cebi sesli uyarısı

Türkiye'de tek şeritli (gidiş-geliş) devlet ve il yollarında, yolun kısa bir bölümü iki şeride ayrılır: **sollama cebi**. Yavaş aracı güvenle geçmek için bu ceplerden birini beklemek gerekir, ama navigasyon uygulamaları cebin nerede olduğunu söylemez. Sürücü ya bilmeden riskli sollamaya girer ya da cebi kaçırır.

Bu proje radar uyarısı gibi çalışır: telefon yolda giderken bir sonraki sollama cebini **sesli** olarak haber verir.

> "1 kilometre sonra sollama cebi. Uzunluğu 600 metre."
> "Sollama cebi başladı."
> "Cep bitiyor."
> "Cep bitti. Sonraki cep 12 kilometre sonra."

**Canlı sayfa:** https://pezetel.github.io/Cep-var/ (telefondan açıp *Başlat*'a basın, konum iznini verin)

### Telefona uygulama gibi ekleme
- **Android (Chrome):** Sayfadaki *Ana ekrana ekle → Ekle* düğmesine dokunun (ya da menü ⋮ → *Uygulamayı yükle*).
- **iPhone (Safari):** Alttaki *Paylaş* düğmesi (kare ve ok) → *Ana Ekrana Ekle*.

Eklendikten sonra simgesinden tam ekran açılır. Sayfa ve cep listesi telefonda saklanır; çekim olmayan dağ yollarında da açılır, internet olduğunda kendini günceller.

---

## Nasıl çalışır?

### 1. Cepler nereden geliyor?
Kaynak, herkese açık harita verisi **OpenStreetMap**'tir. Türkiye haritası her ay Geofabrik'ten indirilir (`turkey-latest.osm.pbf`, ~600 MB).

OSM'de bir sollama cebi, normalde tek çizgi olan yolun kısa bir bölümde iki ayrı tek yönlü çizgiye (`oneway=yes`) bölünmesi şeklinde görünür. `cep_turkiye.py` şu kurallarla cepleri bulur:

| Kural | Değer |
|---|---|
| Hangi yollar | `trunk`, `primary`, `secondary` (devlet ve il yolları) |
| Cep sayılması için | İki ucu da gidiş-geliş yola bağlanan tek yönlü kesim |
| En kısa | 250 m (daha kısası kavşak cebi, dönüş cebi vb.) |
| En uzun | 3,5 km (daha uzunu tam bölünmüş yol; uyarı gerekmez) |
| Şehir içi cadde | Yol numarası olmayan ve adı Cadde / Bulvar / Sokak olan ayrımlar (orta refüj) **kapalı** işaretlenir |
| Yerleşim içi | Şehir merkezine 5 km, kasabaya 1,5 km, mahalleye 600 m içindeki cepler **kapalı** işaretlenir (varsayılan olarak uyarılmaz) |

Her cep için ayrıca:
- **yaklaşma hattı:** cepten önceki 2 km yol (uyarı buradan verilir),
- **sonraki cep:** aynı yönde yol boyunca en fazla 60 km ileride bulunan bir sonraki cep ve mesafesi,
- **karşı yön:** aynı yerin diğer yöndeki cebi.

### 2. Telefon nasıl uyarıyor?
`sablon.html` tek dosyalık bir web sayfasıdır, kurulum gerektirmez. Cep listesi sayfanın içine gömülür.

- Telefonun GPS'i ile konum ve yön takip edilir.
- Konum, bir cebin yaklaşma hattına **35 m** yakınsa ve gidiş yönü cebin yönüyle uyuşuyorsa (±60°) eşleşir; ters yöndeki ceplerde uyarı verilmez.
- Kalan mesafe kuş uçuşu değil **yol boyunca** hesaplanır.
- Sesler telefonun kendi Türkçe konuşma motoruyla üretilir (kayıt yoktur), öncesinde kısa bir bip çalar.
- Ekranın kapanmaması için ekran kilidi engellenir.
- *Evde dene* bölümünde **Nereden / Nereye** (ör. Antalya → Konya) yazılır; o yöndeki cepler gidiş sırasıyla listelenir, biri seçilip 80 km/sa simülasyon sürüşü yapılır. Liste iki şehir arasındaki bölgede kalan bütün yolları kapsar (alternatif güzergâhlar dahil).

### 3. Sağlama (doğrulama)
Proje ilk olarak Antalya–Konya arasında (D687 ve D695) elle kontrol edilen **26 cep** ile başladı. Bu cepler `referans_antalya_konya.json` dosyasındadır. Türkiye geneli her üretimde `karsilastir.py` bu 26 cebin yeni sonuçta da bulunup bulunmadığını, uzunluk ve açık/kapalı farklarını kontrol eder. Sonuç her çalışmanın özetinde ve sitede `karsilastirma.txt` olarak yayınlanır.

---

## Otomatik üretim (GitHub Actions)

Kendi bilgisayarınızda hiçbir şey çalıştırmanız gerekmez. `.github/workflows/cepleri-uret.yml`:

1. Türkiye haritasını indirir,
2. `cep_turkiye.py` ile cepleri çıkarır (`cepler.json`, `cepler.geojson`),
3. `karsilastir.py` ile Antalya–Konya sağlamasını yapar,
4. `site_olustur.py` ile cep listesini sayfaya gömer,
5. Sonucu **GitHub Pages**'te yayınlar.

Bu iş akışı şu durumlarda çalışır: `main` dalına kod gönderildiğinde, her ayın 1'inde (güncel harita için) ve **Actions → Cepleri üret ve yayınla → Run workflow** ile elle başlatıldığında.

## Dosyalar

| Dosya | Görevi |
|---|---|
| `cep_turkiye.py` | OSM dosyasından cepleri çıkarır |
| `karsilastir.py` | Antalya–Konya referansıyla karşılaştırır |
| `referans_antalya_konya.json` | Elle doğrulanmış 26 cep |
| `sablon.html` | Telefon sayfası (uyarı mantığı, ses, simülasyon) |
| `pwa/` | Ana ekran dosyaları: manifest, çevrimdışı çalışma (`sw.js`), simgeler |
| `uygulama/` | iPhone / Android uygulaması (Expo) |
| `site_olustur.py` | Cep listesini sayfaya gömer, `yayinla/index.html` üretir |

---

## iPhone uygulaması (`uygulama/`)

Web sayfasından farkı: **ekran kapalıyken ve navigasyon açıkken de** sesli uyarır (arka planda konum). React Native (Expo) ile yazıldı; aynı koddan Android sürümü de çıkar. Uyarı mantığı `uygulama/src/motor.ts` dosyasında, web sürümüyle aynıdır ve `npm test` ile gerçek cep listesi üzerinde sahte sürüşle test edilir.

Derleme bulutta yapılır; Mac gerekmez. `.github/workflows/uygulama.yml`:
- Her gönderimde: test, tip kontrolü, lint, iPhone paketi.
- **Actions → Uygulama → Run workflow** (platform: ios): Expo bulutunda derler, **TestFlight**'a yükler.

### Bir kerelik kurulum (GitHub → Settings → Secrets and variables → Actions)

| Sır | Nereden |
|---|---|
| `EXPO_TOKEN` | expo.dev hesabı → Account settings → Access tokens → Create |
| `ASC_API_KEY_P8` | App Store Connect → Users and Access → Integrations → App Store Connect API → anahtar oluştur (rol: App Manager), indirilen `.p8` dosyasının **içeriği** |
| `ASC_KEY_ID` | Aynı sayfada anahtarın *Key ID* değeri |
| `ASC_ISSUER_ID` | Aynı sayfanın üstündeki *Issuer ID* |
| `APPLE_TEAM_ID` | developer.apple.com → Account → Membership details → *Team ID* |
| `ASC_APP_ID` | App Store Connect → uygulama → App Information → *Apple ID* (sayı) |

Uygulamanın paket kimliği: `io.github.pezetel.cepuyari` (App Store Connect'te uygulama oluştururken bunu seçin).

Gizlilik politikası: https://pezetel.github.io/Cep-var/gizlilik.html

## Sınırlamalar
- Veri OpenStreetMap'te çizildiği kadar doğrudur; haritada çizilmemiş bir cep uyarılmaz.
- Sayfanın açık ve ekranın yanık olması gerekir (arka planda çalışan bir uygulama değildir).
- Uyarılar yardımcıdır; sollama kararı her zaman sürücünündür.

Harita verisi © OpenStreetMap katkıcıları, ODbL lisansı ile.
