# Otel Odası Rezervasyon Sistemi — Domain-Driven Design (DDD) MVP

Yazılım Mühendisliği dersi kapsamında **Domain-Driven Design (DDD)** prensiplerine uygun olarak geliştirilmiş, katmanlı mimariye sahip, üretim ortamına (Render + PostgreSQL & Vercel) hazır **Otel Odası Rezervasyon Sistemi (MVP)**.

---

## 1. Proje Özeti ve Teknoloji Yığını

| Katman / Bileşen | Teknoloji |
| :--- | :--- |
| **Backend API** | Node.js (TypeScript), Express.js |
| **Veritabanı** | PostgreSQL (`pg` sürücüsü + işlem içi satır kilidi `SELECT ... FOR UPDATE`), yerel geliştirme/test için otomatik In-Memory geri dönüşü |
| **Frontend Arayüz** | React + TypeScript + Vite |
| **Test & V&V** | Vitest + Supertest (Backend), Vitest + React Testing Library (Frontend) |
| **Dağıtım (Deployment)** | Render Blueprint (`render.yaml` — Web Service + Managed PostgreSQL) & Vercel (`frontend/vercel.json`) |

---

## 2. Domain-Driven Design (DDD) Mimarisi

### 2.1. Bounded Context (Sınırlı Bağlam)

Sistem, **Konaklama ve Rezervasyon Bağlamı (`Reservation Bounded Context`)** etrafında modellenmiştir. Bu bağlam; odaların müsaitlik durumunu yönetmek, rezervasyon yaşam döngüsünü (`CONFIRMED` → `CANCELLED`) iş kurallarıyla korumak ve yaşam döngüsü olaylarını (`Domain Events`) bildirim alt sistemine iletmekten sorumludur.

### 2.2. Ubiquitous Language (Ortak Dil)

| Terim | Kod Karşılığı | Tanım |
| :--- | :--- | :--- |
| **Oda (Room)** | `Room` (Entity) | Benzersiz oda numarası, tipi (`STANDARD`, `DELUXE`, `SUITE`), kişi kapasitesi, gecelik ücreti ve olanaklarına sahip konaklama birimi. |
| **Rezervasyon (Reservation)** | `Reservation` (Aggregate Root) | Bir misafirin belirli bir oda ve tarih aralığı için oluşturduğu, tüm iş kurallarının korunduğu tutarlılık sınırı. |
| **Tarih Aralığı (Date Range)** | `DateRange` (Value Object) | Yarı açık `[checkIn, checkOut)` aralığı olarak modellenen, gece sayısını ve çakışmayı hesaplayan değişmez tarih çifti. |
| **Para (Money)** | `Money` (Value Object) | Negatif olamayan, 2 ondalık basamağa yuvarlanan ve `TRY` para birimine sahip değişmez parasal değer. |
| **Misafir Bilgisi (Guest Info)** | `GuestInfo` & `Email` (Value Objects) | Doğrulanmış ad-soyad, normalize edilmiş e-posta ve telefon numarasından oluşan misafir kimlik bilgisi. |
| **Dinamik Fiyatlandırma** | `DynamicPricingService` (Domain Service) | Seçili tarihlerin doluluk oranı, hafta sonu ve yüksek sezon takvimi, girişe kalan gün sayısı ve resepsiyon talep seviyesine (`LOW`/`NORMAL`/`HIGH`/`PEAK`) göre güncel oda ve rezervasyon fiyatını hesaplayan saf alan servisi. |
| **Alan Olayı (Domain Event)** | `ReservationCreatedEvent`, `ReservationCancelledEvent` | Rezervasyon oluşturulduğunda veya iptal edildiğinde üretilen, e-posta bildirim simülasyonunu tetikleyen olaylar. |
| **Alan Hatası (Domain Error)** | `DomainError` hiyerarşisi | İş kuralı ihlallerini standart hata kodu, Türkçe açıklama ve uygun HTTP durum koduyla ifade eden hata modeli. |

### 2.3. 4 Katmanlı DDD Yapısı (`backend/src/`)

Bağımlılıklar her zaman dış katmandan iç katmana (Domain'e) doğru yönlenir (**Dependency Inversion**):

```text
backend/src/
├── domain/                 # %100 saf TypeScript — Express, pg veya dış kütüphane bağımlılığı YOKTUR
│   ├── entities/           # Room (Entity), Reservation (Aggregate Root)
│   ├── value-objects/      # DateRange, Money, Email, GuestInfo, RoomType, ReservationStatus, DemandLevel
│   ├── services/           # DynamicPricingService (doluluk + takvim + talep seviyesi)
│   ├── events/             # DomainEvent, ReservationCreatedEvent, ReservationCancelledEvent
│   ├── errors/             # 13 tipli DomainError sınıfı (400 / 404 / 409)
│   └── ports/              # IRoomRepository, IReservationRepository, INotificationRepository, INotificationService, IAssistantReplyService, IDemandPolicyStore, IClock, IIdGenerator
├── application/            # Kullanım senaryoları, hibrit Türkçe tercih sınıflandırıcısı ve olay dağıtımı
│   ├── use-cases/          # ListRooms, CreateReservation, ListReservations, GetReservation, CancelReservation, ListNotifications, SuggestRooms, ManageDemandLevel
│   ├── services/           # TurkishPreferenceClassifier (karakter trigram kosinüs benzerliği + bütçe/kişi ayrıştırıcı)
│   ├── events/             # DomainEventDispatcher & Notification Event Handlers
│   └── dto/                # RoomDTO, ReservationDTO, NotificationDTO, AssistantSuggestionDTO
├── infrastructure/         # Teknik adaptörler (DB, Gemini 3.1 Flash-Lite, talep politikası, e-posta simülasyonu, sistem saati)
│   ├── ai/                 # GeminiAssistantReplyService (IAssistantReplyService adaptörü)
│   ├── pricing/            # InMemoryDemandPolicyStore (IDemandPolicyStore adaptörü)
│   ├── persistence/
│   │   ├── postgres/       # schema.sql, PostgresDatabase (SSL + seed), Postgres*Repository
│   │   └── in-memory/      # InMemory*Repository (hızlı test & DATABASE_URL yokken otomatik fallback)
│   ├── notifications/      # SimulatedEmailNotificationService (EMAIL_SIMULATION)
│   ├── seed/               # 5 varsayılan oda (101, 102, 201, 202, 301)
│   ├── clock/              # SystemClock
│   └── id/                 # UuidGenerator
├── presentation/           # HTTP REST API (Express), oturum erişimi, CORS ve merkezi hata yöneticisi
│   ├── app.ts              # createApp(container) — Supertest ile doğrudan test edilebilir
│   ├── access.ts           # Oturum girişi, çıkış ve sahiplik kontrolü
│   ├── assistant.ts        # /api/assistant HTTP uç noktası ve hız sınırı (doğrudan infrastructure importu yok)
│   └── middleware/         # errorHandler.ts, asyncHandler.ts
├── container.ts            # Composition Root (PostgreSQL / In-Memory bağımlılık enjeksiyonu)
├── demo.ts                 # Geçici erişim anahtarlarıyla yerel demo sunucusu
└── server.ts               # Sunucu başlatma ve graceful shutdown (SIGINT/SIGTERM)
```

---

## 3. İş Kuralları (Domain Invariants) ve Hata Kodları

Tüm iş kuralları öncelikli olarak **Domain** katmanındaki Value Object ve Aggregate Root içinde (ve eşzamanlı çakışma kontrolü için Repository işlem kilidiyle) zorunlu tutulur:

| # | İş Kuralı | Hata Kodu | HTTP |
| :-: | :--- | :--- | :-: |
| 1 | Tarihler geçerli takvim tarihi (`YYYY-AA-GG`) olmalı ve çıkış tarihi giriş tarihinden en az 1 gün sonra olmalıdır. | `INVALID_DATE_RANGE` | `400` |
| 2 | Giriş tarihi bugünden (UTC tarihi) önce olamaz. | `PAST_DATE_NOT_ALLOWED` | `400` |
| 3 | Maksimum konaklama süresi **30 gece** ile sınırlıdır. | `MAX_STAY_EXCEEDED` | `400` |
| 4 | Misafir adı en az 2 karakter, telefon numarası en az 10 rakam içermelidir. | `INVALID_GUEST_INFO` | `400` |
| 5 | E-posta adresi geçerli formatta olmalıdır (otomatik kırpılır ve küçük harfe çevrilir). | `INVALID_EMAIL` | `400` |
| 6 | Misafir sayısı en az 1 tam sayı olmalıdır. | `INVALID_GUEST_COUNT` | `400` |
| 7 | Misafir sayısı seçilen odanın kişi kapasitesini aşamaz. | `CAPACITY_EXCEEDED` | `400` |
| 8 | Rezervasyon yalnızca sistemde kayıtlı bir oda için oluşturulabilir. | `ROOM_NOT_FOUND` | `404` |
| 9 | Aynı oda için tarih aralığı çakışan ikinci bir `CONFIRMED` rezervasyon oluşturulamaz. Yarı açık `[checkIn, checkOut)` mantığı sayesinde aynı gün çıkış/giriş (ör. 10–12 ve 12–14) **serbesttir** ve iptal edilen rezervasyonun tarihleri yeniden açılır. | `ROOM_NOT_AVAILABLE` | `409` |
| 10 | Sorgulanan veya iptal edilmek istenen rezervasyon mevcut olmalıdır. | `RESERVATION_NOT_FOUND` | `404` |
| 11 | Zaten `CANCELLED` durumundaki bir rezervasyon tekrar iptal edilemez. | `ALREADY_CANCELLED` | `409` |
| 12 | Giriş saatine (`${checkIn}T14:00:00.000Z`) **24 saatten az** süre kaldıysa rezervasyon iptal edilemez. | `CANCELLATION_DEADLINE_PASSED` | `409` |

**Dinamik Fiyatlandırma (`DynamicPricingService`):** Toplam tutar her zaman domain içinde hesaplanır; istemciden fiyat alınmaz. Taban fiyat üzerine mevsimsel tarife eğrisi (kış düşük sezonu `-%15`, Mart/Ekim standart `%0`, bahar `+%15`, Yılbaşı haftası `+%40`, Haziran yaz sezonu `+%45`, Temmuz–Ağustos yaz zirvesi `+%65`), hafta sonu geceleri (`+%15`), seçili tarihlerdeki gerçek otel doluluğu (`%40` → `+%10`, `%60` → `+%20`, `%80+` → `+%35`), girişe kalan süre (son 3 gün `+%10`, 30+ gün `-%10`) ve resepsiyonun canlı talep simülatörü (`Düşük -%10`, `Normal %0`, `Yüksek +%20`, `Zirve +%40`) uygulanır; toplam çarpan `0,70x` ile `2,50x` arasında sınırlandırılır. Onaylanmış rezervasyonların kayıtlı tutarı sonradan değişmez.

**Domain Events ve E-posta Simülasyonu:**
- `ReservationCreated` olayı → `ReservationCreatedNotificationHandler` → Türkçe onay e-postası simülasyonu (`EMAIL_SIMULATION`).
- `ReservationCancelled` olayı → `ReservationCancelledNotificationHandler` → Türkçe iptal e-postası simülasyonu (`EMAIL_SIMULATION`).

---

## 4. REST API Sözleşmesi

Sağlık ve oda sorguları ile giriş herkese açıktır. Diğer isteklerde `Authorization: Bearer <token>` kullanın. Misafir yalnız kendi kayıtlarına erişir. Resepsiyon tüm kayıtları yönetebilir.

| Yöntem | Uç Nokta | Açıklama |
| :--- | :--- | :--- |
| `POST` | `/api/login` | Hesap adı ve erişim anahtarını doğrular |
| `POST` | `/api/logout` | Oturumu sonlandırır |
| `POST` | `/api/assistant` | Seçili tarihlerde oda önerir. Kota ve servis hatalarında 429 veya 503 döner |
| `GET` | `/api/health` | Sunucu durumu, aktif depolama modu (`postgres` \| `memory`) ve UTC zaman damgası |
| `GET` | `/api/pricing/demand` | Aktif dinamik fiyatlandırma talep seviyesini döner |
| `PUT` | `/api/pricing/demand` | Yalnızca `resepsiyon` rolüyle talep seviyesini (`LOW`, `NORMAL`, `HIGH`, `PEAK`) günceller |
| `GET` | `/api/rooms?checkIn=YYYY-MM-DD&checkOut=YYYY-MM-DD` | Odaları listeler; tarih aralığı verilirse her oda için `available` durumunu ve dinamik fiyat kırılımını hesaplar |
| `GET` | `/api/reservations?status=CONFIRMED\|CANCELLED` | Rezervasyonları en yeniden eskiye listeler |
| `GET` | `/api/reservations/:id` | Tekil rezervasyon detayını döner |
| `POST` | `/api/reservations` | Yeni rezervasyon oluşturur (`201`) ve `ReservationCreated` olayını tetikler |
| `POST` | `/api/reservations/:id/cancel` | Rezervasyonu iptal eder (`200`, opsiyonel `{ "reason": "..." }`) ve `ReservationCancelled` olayını tetikler |
| `GET` | `/api/notifications` | Domain Event'ler tarafından oluşturulan simüle e-posta bildirim kayıtlarını listeler |

İş kuralı ihlali için örnek yanıt

```json
{
  "error": {
    "code": "ROOM_NOT_AVAILABLE",
    "message": "Seçilen oda bu tarih aralığında başka bir aktif rezervasyonla çakışıyor."
  }
}
```

### Varsayılan Odalar (Otomatik Seed)

| ID | Oda No | Oda Adı | Tip | Kapasite | Gecelik Fiyat |
| :--- | :---: | :--- | :---: | :---: | :---: |
| `room-101` | 101 | Standart Şehir Manzaralı | `STANDARD` | 2 kişi | 1.800 TRY |
| `room-102` | 102 | Standart Bahçe Manzaralı | `STANDARD` | 2 kişi | 1.950 TRY |
| `room-201` | 201 | Deluxe Deniz Manzaralı | `DELUXE` | 3 kişi | 2.900 TRY |
| `room-202` | 202 | Deluxe Teraslı | `DELUXE` | 3 kişi | 3.100 TRY |
| `room-301` | 301 | Panoramik Kral Suit | `SUITE` | 4 kişi | 4.800 TRY |

---

## 5. Yerel Ortamda Çalıştırma

### Ön Koşullar
- Node.js `>= 20` ve `npm`

### 1) Backend'i Başlatma

`npm run dev` öncesinde .env içindeki üç giriş anahtarını belirleyin. Geçici hesaplarla çalışmak için aşağıdaki yerel demo seçeneğini kullanabilirsiniz.

```bash
cd backend
cp .env.example .env
npm install
npm run dev
```

- `DATABASE_URL` boş bırakıldığında backend otomatik olarak **In-Memory** modda 5 varsayılan oda ile başlar (`http://localhost:3001`).
- PostgreSQL kullanmak için `.env` dosyasında `DATABASE_URL=postgres://...` tanımlamanız yeterlidir; açılışta `schema.sql` otomatik ve idempotent biçimde uygulanır ve odalar boşsa seed edilir.

Üretim derlemesi ile çalıştırmak için:

```bash
cd backend
npm run build
npm start
```

### 2) Frontend'i Başlatma

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Varsayılan olarak `VITE_API_URL=http://localhost:3001` adresindeki backend API'ye bağlanır.

---

## 6. Doğrulama ve Geçerleme (V&V) Test Paketi

### Backend Testleri (`backend/tests/`)

```bash
cd backend
npm test
```

Kapsanan test katmanları:
- **`tests/domain/valueObjects.test.ts`**: `DateRange` (takvim doğruluğu, artık yıl, maksimum 30 gece, yarı açık aralık çakışma/bitişik gün testi, geçmiş tarih), `Money`, `Email`, `GuestInfo`, enum guard testleri.
- **`tests/domain/reservationAggregate.test.ts`**: `Reservation.create`, otomatik fiyat hesaplama, kapasite aşımı, geçmiş tarih, 24 saat iptal sınır değeri (tam 24:00:00 izinli, 23:59:59 reddedilir), mükerrer iptal engeli, Domain Event üretimi.
- **`tests/domain/architecturePurity.test.ts`**: `src/domain/` altında hiçbir dış kütüphane (`express`, `pg` vb.) veya dış katman importu bulunmadığını ve `src/presentation/` katmanının `src/infrastructure/` katmanından doğrudan import yapmadığını doğrulayan mimari saflık testleri.
- **`tests/application/useCasesAndEvents.test.ts`**: Kullanım senaryoları, `DomainEventDispatcher`, `SimulatedEmailNotificationService` ve deterministik `IClock` testleri.
- **`tests/infrastructure/postgresRepositories.test.ts`**: Render SSL yapılandırması, `schema.sql` idempotent kurulum + seed, `PostgresRoomRepository`, `PostgresReservationRepository` (`BEGIN` → `SELECT ... FOR UPDATE` → çakışma kontrolü → `INSERT` → `COMMIT` / `ROLLBACK`) ve `PostgresNotificationRepository` SQL testleri.
- **`tests/presentation/api.integration.test.ts`**: Supertest ile tüm REST API uç noktaları, 12 `DomainError` kodunun tamamı (`400`/`404`/`409`), aynı gün çıkış/giriş izni, iptal sonrası yeniden rezervasyon ve bildirim akışı uçtan uca entegrasyon testleri.
- **`tests/presentation/assistant.test.ts`**: Gizlilik garantisi, çok turlu bağlam ve filtre sıfırlama, ondalıklı binlik bütçe ayrıştırması, bekleyen oda karşılaştırması, hız sınırı (`429`) ve Gemini kesintisinde sunucu geri dönüşü testleri.

### Frontend Testleri (`frontend/src/`)

```bash
cd frontend
npm test
```

Vitest + React Testing Library ile oda, rezervasyon ve bildirim görüntüleme, rezervasyon oluşturma, DDD kural ihlali hata kodlarının gösterimi, durum filtreleme, iptal akışları, yerel tercih sınıflandırıcısı (`suggest.test.ts`) ve oda asistanı hata/bağlam akışlarını (`Assistant.test.tsx`, `Access.test.tsx`) doğrular.

---

## 7. Bulut Dağıtımı (Render & Vercel)

### Backend + PostgreSQL — Render (`render.yaml`)

Depo kökündeki [`render.yaml`](./render.yaml) Blueprint dosyası tek tıkla iki kaynak oluşturur:
1. **`ddd-hotel-reservation-db`**: Managed PostgreSQL veritabanı (`hotel_reservations`).
2. **`ddd-hotel-reservation-api`**: `rootDir: backend` üzerinden Node.js Web Service (`npm ci --include=dev && npm run build`, `npm start`, health check: `/api/health`).

Render dağıtım adımları:
1. Render panelinde **New → Blueprint** seçeneğinden bu GitHub deposunu bağlayın.
2. Render, `DATABASE_URL` ortam değişkenini veritabanından otomatik enjekte eder ve SSL (`rejectUnauthorized: false`) otomatik etkinleşir.
3. Frontend Vercel'de yayına alındıktan sonra Render ortam değişkenlerinde `CORS_ORIGIN` değerini Vercel alan adınızla (ör. `https://proje-adiniz.vercel.app`) güncelleyin.

### Frontend — Vercel (`frontend/vercel.json`)

1. Vercel panelinde projeyi içe aktarın ve **Root Directory** olarak `frontend` klasörünü seçin.
2. **Environment Variables** bölümüne `VITE_API_URL` değişkenini ekleyin ve Render API adresinizi (ör. `https://ddd-hotel-reservation-api.onrender.com`) yazın.
3. [`frontend/vercel.json`](./frontend/vercel.json) SPA fallback yönlendirmelerini otomatik olarak sağlar.

## Yerel demo

Bağımlılıklar kuruluysa proje kökünden iki ayrı terminalde çalıştırın.

1. `npm --prefix backend run demo` yalnızca 127.0.0.1:3001 üzerinde, boş bellek deposuyla başlar. Her açılışta üç ayrı erişim anahtarı terminalde üretilir. Terminali sunumda paylaşmayın.
2. `VITE_API_URL=http://127.0.0.1:3001 npm --prefix frontend run dev -- --port 5173 --strictPort` komutunu çalıştırın. http://localhost:5173 adresini açın.
3. Misafir 1 ile giriş yapın. Giriş tarihini en az üç gün ileri seçin. Sağ alt köşedeki sohbeti açıp “3 kişi deniz manzaralı 3000 TL” yazın. Öneri kartında **Forma aktar** düğmesine basın. 201 numaralı odayı ve kişi sayısını kontrol edin. Örnek bilgilerle rezervasyonu tamamlayın.
4. Misafir 2 listesinde kayıt görünmez. Aynı tarih ve oda için ikinci istek çakışır. Resepsiyonda ilk kayıt ve bildirim görünür. İptal edip müsaitliği tekrar kontrol edin.

Tarayıcıdaki yerel yedek asistan (`frontend/src/suggest.ts`) seçili tarihleri kullanır. Karakter üçlülerinin kosinüs benzerliğiyle en yakın etiketli örneği bulur; kişi sayısı, binlik ayraçlı veya ondalıklı (`3.000 TL`, `2,5 bin TL`) ve toplam bütçe sınırlarını destekler. Belirsiz tercihte en ucuz uygun odaları kart olarak listeler ve kullanıcının **Forma aktar** onayıyla forma taşır. Serbest metin tarayıcıdan çıkmaz.

Normal sunucuda GUEST_ONE_KEY, GUEST_TWO_KEY ve STAFF_KEY için birbirinden farklı, rastgele en az 16 karakterli gizli anahtarlar ayarlayın. Tanımsız hesap kapalıdır. Uzak ortamda HTTPS kullanın. POST /api/login gövdesi user (misafir1, misafir2 veya resepsiyon) ve password alır. Dönen token, Authorization başlığında Bearer olarak gönderilir. Sağlık ve odalar herkese açıktır. Rezervasyonlar, bildirimler ve POST /api/logout oturum gerektirir. Oturum tek sunucu belleğinde bir saat tutulur. Aynı hesaba yeni giriş eskisini kapatır. Sayfa yenilenince yeniden giriş gerekir. PostgreSQL başlangıcında owner_id eklenir. Eski kayıtları yalnız resepsiyon görebilir. Bu üç sabit hesap ders demosu içindir.

## Hibrit Yapay Zeka Asistanı ve Gemini 3.1 Flash-Lite

Yerel sunucu için `backend/.env.local` dosyasında `GEMINI_API_KEY` tanımlanır. Render ortamında aynı değişken ile üç hesap anahtarı gizli olarak tanımlanmalıdır. Ücret çıkmaması için faturalandırma bağlanmamış ücretsiz bir proje kullanın.

`POST /api/assistant` oturum gerektirir. Mesaj, seçili tarihler (`checkIn`, `checkOut`) ve `reset` alanı alır. Örnek akış “iki kişi deniz manzaralı 3.000 TL” → “daha ucuz” → “ilkini” → “Forma aktar” şeklindedir. Kullanıcı “bütçe önemli değil” veya “fark etmez” diyerek önceki filtreleri temizleyebilir, ayrıca önce oda numaralarını (“201 ile 202”) sonra kişi sayısını vererek karşılaştırma yapabilir. İlk teklif, kişi sayısı, bütçe ve tercih bağlamı aynı oturumda sunucu belleğinde bir saat süreyle tutulur.

Sunucu tarafındaki `SuggestRoomsUseCase` bileşeni, `TurkishPreferenceClassifier` (doğrudan anahtar kelime eşleşmesi ve karakter trigram kosinüs benzerliği) ile doğal Türkçe tercihleri, kişi sayısını ve bütçe sınırlarını yerel olarak ayrıştırır. Müsaitlik ve toplam fiyat uygulama katmanında hesaplanır. `IAssistantReplyService` portu üzerinden çalışan `GeminiAssistantReplyService`, Google’a yalnızca yedi sabit sahne talimatından birini göndererek doğal Türkçe yanıt üretir; kullanıcı metni, katalog, tarih ve form değerleri sunucu dışına çıkmaz. Hesap başına dakikada altı istek (`429`) ve 12 saniye zaman aşımı vardır. Gemini geçici olarak yanıt vermezse sunucu eşleşen odaları ve bağlamı koruyarak yerleşik Türkçe yanıtla `fallback: true` döner; sunucunun kendisine ulaşılamazsa tarayıcıdaki yerel arama devreye girer ve öneriyi **Forma aktar** kartı olarak sunar. Rezervasyon için her zaman form onayı gerekir.
