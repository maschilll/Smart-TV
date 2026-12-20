# PLAN.md — Custom Android TV Launcher (`ZTE ZXV10 B866F V1.1`)

Dokumen ini adalah kontrak arsitektur final dan acuan bersama untuk eksekusi paralel (*multi-agent*) proyek **Custom Android TV Launcher** menggunakan **Opsi 1: Vanilla HTML/CSS/JS yang dibungkus Android System WebView ringan** (non-root, dipasang sebagai APK biasa via ADB tanpa flashing/modifikasi firmware).

---

## 1. Ringkasan Proyek & Target Hardware

| Parameter | Spesifikasi Final |
| :--- | :--- |
| **Perangkat Target** | ZTE ZXV10 B866F V1.1 (`ro.product.device = oppen`) |
| **SoC / CPU** | Amlogic S905Y4, Quad-Core ARM Cortex-A35 (mode 32-bit `armeabi-v7a`) |
| **GPU** | ARM Mali-G31 MP2 |
| **RAM & Storage** | RAM 2 GB, Storage 32 GB |
| **Sistem Operasi** | Android TV OS 14 (SDK 34, Patch Feb 2026) |
| **Status Sistem** | Bootloader terkunci, **non-root** (sideload APK via ADB) |
| **Runtime Launcher** | Android System WebView bawaan STB (tanpa bundling Chromium/Crosswalk) |
| **Input & Navigasi** | Remot Bluetooth bawaan IndiHome (D-Pad `Up/Down/Left/Right`, `OK/Enter`, `Back`, `Home`, tombol Media) |
| **Resolusi Target** | 16:9 Landscape (`1920x1080`, responsif proporsional ke `1280x720` hingga `4K`) |
| **Workflow Build** | Koding & build APK via Gradle 8.8 / GitHub Actions (JDK 17); instalasi & ADB di laptop lokal |

---

## 2. Batasan Keamanan Kritis Android TV OS 14 (ZTE B866F)

> **PERINGATAN KRITIS:** Pada ZTE ZXV10 B866F V1.1 (build Android TV 14, `oppen`), menonaktifkan **seluruh** launcher sistem secara bersamaan akan memicu ***auto factory reset*** (penghapusan partisi `/data`) sekitar 60 detik setelah reboot.

### 2.1 Mekanisme Watchdog `com.control.device`
- Paket sistem `/system_ext/app/ControlDevice/ControlDevice.apk` (`com.control.device`, UID `android.uid.system`) mendaftarkan receiver `ZteKeyInterceptorReceiver` pada `BOOT_COMPLETED`.
- ~60 detik setelah boot, watchdog memanggil `PackageManager.queryIntentActivities(ACTION_MAIN + CATEGORY_HOME)`.
- Watchdog **mengabaikan** `com.google.android.tungsten.setupwraith` dan `com.android.tv.settings`, serta hanya menghitung valid activity yang memiliki `ApplicationInfo.FLAG_SYSTEM`.
- Launcher sideload di `/data/app` **tidak memiliki** `FLAG_SYSTEM`. Jika **`com.google.android.tvlauncher` dan `com.ebsproject.drawer`** keduanya dinonaktifkan via `pm disable-user --user 0`, watchdog mencatat `"[Broadcast] null is normal? false"` dan mengirim broadcast `android.intent.action.FACTORY_RESET` ke `system_server`.

### 2.2 Perilaku Resolusi Tombol `HOME` (`PMSImpl`)
- `/system/framework/FrameworkCustomization.jar` (`com.zte.framework.services.pm.PMSImpl`) menerapkan:
  1. **Disable guard:** memblokir `pm disable-user --user 0` pada `com.control.device`, `com.ztestb.basecomp`, dan `tv.upgrade.service`.
  2. **HOME override (`PMSImpl.getBestActivity()`):** setelah setup selesai (`tv_user_setup_complete == 1 && user_setup_complete == 1`), tombol fisik `HOME` dipaksa mengarah ke activity ber-`FLAG_SYSTEM`.
- **Strategi pakai aman (non-root):**
  - Pertahankan minimal **1 launcher sistem** tetap aktif (`com.google.android.tvlauncher` atau `com.ebsproject.drawer`).
  - Buka launcher kustom dari menu aplikasi/drawer, atau gunakan aplikasi remapper tombol `Home` berbasis *Accessibility* (mis. *Button Mapper* / *tvQuickActions*) tanpa menonaktifkan launcher bawaan.

### 2.3 Daftar 11 Paket Terlindungi (DILARANG Dinonaktifkan)

| No | Nama Paket | Alasan Perlindungan |
| :---: | :--- | :--- |
| 1 | `com.google.android.tvlauncher` | Launcher sistem `FLAG_SYSTEM` utama (mencegah watchdog *factory reset*) |
| 2 | `com.ebsproject.drawer` | Launcher/drawer sistem `FLAG_SYSTEM` alternatif pada build EBS |
| 3 | `com.control.device` | Watchdog sistem & interceptor tombol remot ZTE |
| 4 | `com.ztestb.basecomp` | Komponen inti STB ZTE (dilindungi `PMSImpl`) |
| 5 | `tv.upgrade.service` | Layanan sistem ZTE (dilindungi `PMSImpl`) |
| 6 | `com.zte.TVDaemon` | Daemon hardware & layanan inti STB |
| 7 | `com.zte.tv.ydaemon` | Daemon layanan sistem TV ZTE |
| 8 | `com.BluetoothRemote.Service` | Pairing & komunikasi remot Bluetooth bawaan IndiHome |
| 9 | `com.google.android.tungsten.setupwraith` | Pemilik profil Wi-Fi tersimpan (`cname` di `dumpsys wifi`) |
| 10 | `com.android.tv.settings` | Pengaturan Android TV & `FallbackHome` |
| 11 | `com.android.webview` | Engine Android System WebView untuk merender launcher ini |

---

## 3. Struktur Folder Repository & Pemisahan Tugas Multi-Agent

```text
Smart-TV/
├── PLAN.md                                       # Kontrak arsitektur, API, bridge & batasan (dokumen ini)
├── .gitignore                                    # Ignore standar Android, Gradle, keystore & aset ter-sync
├── README.md                                     # Panduan preview lokal, build, ADB & safe debloat
├── gradle.properties                             # Konfigurasi JVM & Android/Kotlin defaults
├── settings.gradle.kts                           # Deklarasi repository & modul :app
├── build.gradle.kts                              # Pin versi AGP 8.5.2 & Kotlin 1.9.24
├── gradlew / gradlew.bat / gradle/wrapper/       # Gradle 8.8 Wrapper (jar wajib di-commit)
├── web/                                          # [Agent UI/Web] Aplikasi 16:9 standalone + preview lokal
│   ├── index.html                                # Struktur semantik Home, Murottal, Modal & Screensaver
│   ├── style.css                                 # Tema tvOS Dark (ketat tanpa blur/shadow berat/animasi loop)
│   ├── app.js                                    # Modul layanan, bridge adapter, wallpaper, player & D-Pad
│   ├── data/
│   │   └── quran-meta.js                         # Metadata statis 114 surah + pemetaan Juz 1–30 (offline)
│   └── assets/
│       └── wallpaper-default.webp                # 1 wallpaper gelap statis bawaan (1920x1080, < 250 KB)
├── app/                                          # [Agent Android] Wrapper ringan Activity + System WebView
│   ├── build.gradle.kts                          # compileSdk 34, minSdk 24, JDK 17, task syncWebAssets
│   ├── proguard-rules.pro                        # Aturan keep untuk @JavascriptInterface
│   └── src/main/
│       ├── AndroidManifest.xml                   # Intent LAUNCHER, LEANBACK_LAUNCHER, HOME + <queries>
│       ├── java/com/b866f/customlauncher/
│       │   └── MainActivity.kt                   # Fullscreen WebView, key forwarding & AndroidBridge
│       └── res/
│           ├── values/strings.xml                # Nama aplikasi ("TV Launcher")
│           ├── values/themes.xml                 # Fullscreen gelap #0B1014 (tanpa white flash)
│           └── drawable/
│               ├── tv_banner.xml                 # Leanback banner vektor 320x180dp
│               └── ic_launcher_tv.xml            # Ikon launcher vektor (API 24–34)
├── .github/workflows/
│   └── build.yml                                 # [Agent CI/Scripts] GitHub Actions JDK 17 -> upload APK
└── scripts/
    └── debloat-b866f.ps1                         # [Agent CI/Scripts] Audit / Safe Debloat / Rollback ADB
```

> **Catatan:** Folder `app/src/main/assets/web/` di-generate otomatis saat build (menyalin isi `web/`) dan **di-ignore** oleh `.gitignore`. Jangan mengedit file langsung di dalamnya; satu-satunya *source of truth* adalah `web/`.

### 3.1 Batas Ownership Multi-Agent (Eksekusi Paralel)

| Track / Agent | Folder / File yang Dimiliki | Dependensi Kontrak |
| :--- | :--- | :--- |
| **Agent Web** | `web/` (`index.html`, `style.css`, `app.js`, `data/quran-meta.js`, `assets/wallpaper-default.webp`) | Mengikuti Bagian 4, 5, dan 6 (`AndroidBridge` dengan fallback browser preview) |
| **Agent Android** | `app/`, `build.gradle.kts`, `settings.gradle.kts`, `gradle.properties`, `gradlew*`, `gradle/wrapper/` | Mengikuti Bagian 6 (`AndroidBridge` & callback JS) dan Bagian 7.1 |
| **Agent CI & Debloat** | `.github/workflows/build.yml`, `scripts/debloat-b866f.ps1`, `README.md` | Mengikuti Bagian 2.3 (paket terlindungi) dan Bagian 7 |

### 3.2 Pemetaan Modul JS ke Kotlin Native (Porting Masa Depan)

| Modul Web (`web/app.js`) | Padanan Kotlin Native (Jetpack Compose for TV) | Tanggung Jawab |
| :--- | :--- | :--- |
| `Storage` | `DataStore` / `SharedPreferences` | Persistensi kota sholat, cache jadwal, durasi screensaver, Qari & posisi terakhir |
| `BridgeAdapter` | `AppLauncherRepository` (`PackageManager`) | Peluncuran aplikasi, daftar app terpasang & info STB (fallback toast di browser) |
| `WallpaperService` | `WallpaperManager` / Coil Local Loader | Resolusi wallpaper bawaan vs custom (`adb push`/picker) & reset |
| `ClockAndCalendar` | `ClockViewModel` + `HijriConverter` | Jam real-time, tanggal Masehi/Hijriah, rollover tengah malam (`00:00`) |
| `PrayerService` | `PrayerRepository` (OkHttp + Room) | Ambil jadwal Kemenag bulanan, fallback harian/cache, countdown & banner tenang |
| `MurottalApp` | `Media3` / `ExoPlayer` ViewModel | Aplikasi internal 114 surah, 3 Qari, Juz 1–30, berhenti otomatis saat keluar |
| `ScreensaverController` | `AmbientClockDream` / Idle Timer | Mode jam layar penuh setelah idle (default 5 menit; nonaktif saat Murottal/modal) |
| `FocusManager` | `Compose TV FocusRequester` | Navigasi D-Pad 2D deterministik + konteks modal + *return focus* |

---

## 4. Spesifikasi UI/UX ala Apple TV & Batasan Ketat GPU Mali-G31 MP2

### 4.1 Canvas 16:9, Safe Area & Gaya Visual (`tvOS Dark + Wallpaper Statis Gelap`)
- **Viewport terkunci:** `100vw × 100vh`, `overflow: hidden` (tanpa scrollbar pada layar utama).
- **Skala proporsional:** `html { font-size: clamp(10px, min(0.833333vw, 1.481481vh), 20px); }` → `1rem = 16px` pada `1920x1080`, otomatis pas di `1280x720` hingga `4K`.
- **Safe area *overscan* TV:** padding tepi `~44–56px` pada resolusi 1080p.
- **Tipografi *10-foot UI*:** sistem sans bersih (`"Roboto", "Noto Sans", system-ui, sans-serif`) + Arabic stack untuk nama surah (`"Noto Naskh Arabic", "Amiri", "DejaVu Sans", serif`); wajib `font-variant-numeric: tabular-nums` pada jam, countdown, jadwal sholat, dan durasi audio.
- **Wallpaper:**
  - **1 wallpaper gelap statis bawaan:** pemandangan alam/pegunungan gelap minimalis ala Apple TV Aerial (`web/assets/wallpaper-default.webp`, resolusi `1920x1080`, ukuran `< 250 KB`) dengan *scrim/overlay* gelap statis (`rgba(10, 14, 18, 0.58)` atau gradasi linear vertikal) agar kontras teks tetap tajam.
  - **Custom Wallpaper Hybrid:** mendukung `adb push` / File Manager ke folder khusus aplikasi, tombol file picker STB (`ACTION_OPEN_DOCUMENT`), preview file lokal (`<input type="file" accept="image/*">`) saat dibuka di browser, serta tombol **Reset ke bawaan**.
- **Gaya Fokus D-Pad ala Apple TV:** skala halus `transform: scale(1.04)` + border/outline terang tajam (`3px solid #FFFFFF` / `#F5F5F7`) dengan latar kartu sedikit lebih terang dan transisi singkat `140ms ease-out`.

### 4.2 Larangan Keras GPU & RAM (Mali-G31 MP2, RAM 2 GB)
- **DILARANG:** `backdrop-filter: blur()` maupun `filter: blur()`.
- **DILARANG:** `box-shadow` bertumpuk atau radius blur besar (gunakan perbedaan tone warna solid/semi-transparan dan border tipis `1px`–`1.5px`).
- **DILARANG:** animasi `@keyframes` berkelanjutan (pulse, shimmer, marquee, spin terus-menerus).
- **WAJIB:** hanya transisi ringan `transform`, `border-color`, dan `background-color` (`140ms ease-out`) saat fokus berpindah.
- **WAJIB:** `<audio preload="none">` agar memori tidak terpakai sebelum pengguna menekan *Putar*.
- **WAJIB:** wrapper Android murni tanpa dependency berat (tanpa AppCompat, Material, Leanback, atau Compose) — APK tetap kecil (~1–2 MB) dan tanpa native `.so` bloat.

### 4.3 Tata Letak Layar Utama (Home)

1. **Header Atas (Top Shelf):**
   - **Kiri:** Jam digital besar (`HH:MM` + detik ringkas), tanggal Masehi (Bahasa Indonesia), dan tanggal Hijriah.
   - **Tengah / Kanan-atas:** Strip ringkas **Jadwal Sholat Kemenag RI** (default **Kota Tangerang Selatan**) menampilkan 6 waktu (`Imsak`, `Subuh`, `Dzuhur`, `Ashar`, `Maghrib`, `Isya`) + *countdown* menuju waktu sholat berikutnya (highlight waktu berikutnya).
   - **Pojok kanan atas:** **1 ikon kecil minimalis (⚙️)** untuk membuka **Pengaturan Launcher** (tidak mengambil slot kartu di grid utama).
2. **Grid Utama (Simetris 2 baris × 4 kolom = 8 kartu ala Apple TV):**

| Posisi | Nama Kartu | Target Package / Aksi (`AndroidBridge`) |
| :---: | :--- | :--- |
| `(0, 0)` | **YouTube** | `com.google.android.youtube.tv` |
| `(0, 1)` | **Netflix** | `com.netflix.ninja` |
| `(0, 2)` | **Vidio** | `com.vidio.android.tv` |
| `(0, 3)` | **Disney+ Hotstar** | `in.startv.hotstar.dplus.tv,in.startv.hotstar.dplus,in.startv.hotstar,com.disney.disneyplus` |
| `(1, 0)` | **Prime Video** | `com.amazon.amazonvideo.livingroom` |
| `(1, 1)` | **Spotify** | `com.spotify.tv.android` |
| `(1, 2)` | **Murottal Al-Qur'an** | `action: "murottal"` (membuka aplikasi internal layar penuh) |
| `(1, 3)` | **Pengaturan** | `action: "settings"` (`AndroidBridge.openSettings()`) |

### 4.4 Menu Pengaturan Launcher (Modal dari Ikon Pojok Kanan Atas)
- **Semua Aplikasi (App Drawer):** memanggil `AndroidBridge.getInstalledApps()` (di browser tampil daftar simulasi) untuk membuka aplikasi lain di STB (Play Store, File Manager, Button Mapper, dll.).
- **Ganti Kota Jadwal Sholat:** default **Kota Tangerang Selatan (`1108`)**; pengguna dapat memilih kota/kabupaten Kemenag lain melalui D-Pad.
- **Wallpaper Custom:** menampilkan path folder drop `adb push` dari `AndroidBridge.getWallpaperDropPath()`, tombol *Pilih File dari STB* (`pickCustomWallpaper()`), tombol *Muat Ulang Wallpaper* (`getCustomWallpaperUrl()`), input file lokal khusus preview browser, dan tombol *Reset ke Wallpaper Bawaan* (`resetCustomWallpaper()`).
- **Screensaver Jam:** opsi durasi idle `Mati`, `3 Menit`, `5 Menit` *(default)*, `10 Menit`, plus tombol *Uji Sekarang*.
- **Info Perangkat:** model, OS/SDK, dan ABI dari `AndroidBridge.getDeviceInfo()`.

### 4.5 Aplikasi Internal Murottal Al-Qur'an (Layar Penuh)
- Dibuka dari kartu **Murottal Al-Qur'an** di grid utama → tampilan *full-screen* ramah D-Pad.
- **3 Tab Navigasi:**
  1. **Surah Pilihan:** daftar akses cepat (Al-Fatihah, Al-Kahfi, As-Sajdah, Yasin, Ar-Rahman, Al-Waqi'ah, Al-Mulk, serta surah-surah Juz 'Amma).
  2. **Per Juz (Juz 1–30):** memilih Juz akan menampilkan dan memutar surah-surah yang termasuk dalam Juz tersebut secara berurutan (menggunakan pemetaan offline `web/data/quran-meta.js`).
  3. **Semua Surah (1–114):** daftar lengkap 114 surah Al-Qur'an (nomor, nama Latin, nama Arab, jumlah ayat, Makkiyah/Madaniyah).
- **Pilihan Qari (3 Qari):** Mishary Rashid Alafasy *(default)*, Abdurrahman As-Sudais, Saad Al-Ghamdi.
- **Kontrol Pemutar:** `Prev`, `Putar / Jeda`, `Next`, indikator server aktif (Utama/Cadangan), progress bar & waktu `MM:SS`.
- **Aturan Perilaku:** pemutaran dipicu **manual** saja (tidak ada auto-play sebelum adzan) dan **otomatis berhenti** (`audio.pause()` + reset state putar) saat pengguna menekan `Back / ESC` keluar ke layar Home.

### 4.6 Pengingat Waktu Sholat (`00:00`) & Ambient Screensaver
- **Pengingat Waktu Sholat:** saat countdown mencapai `00:00`, tampilkan pengingat **visual tenang** di layar (highlight jadwal aktif + banner *"Waktunya Sholat <Nama>"* selama ~2 menit), **tanpa suara adzan otomatis**.
- **Mode Jam Layar Penuh (Ambient Screensaver):** aktif otomatis saat layar Home idle sesuai durasi yang dipilih (default 5 menit; **nonaktif** selama berada di layar Murottal atau modal). Menampilkan jam digital sangat besar, tanggal Masehi/Hijriah, dan countdown sholat berikutnya di atas latar gelap/wallpaper redup; langsung kembali ke Home saat menekan tombol apa pun (tanpa memicu klik pada kartu di belakangnya).

### 4.7 Peta Navigasi D-Pad 2D (`FocusManager`)

| Konteks Fokus | Navigasi | Aksi `OK/Enter` | Aksi `Back/ESC` |
| :--- | :--- | :--- | :--- |
| **`home`** | Baris ikon header (`0`) + Grid 2×4 (`1` & `2`) | Buka app / Murottal / Pengaturan Launcher | Tetap di Home (jangan tutup launcher) |
| **`settings`** | Daftar vertikal opsi Pengaturan Launcher | Buka sub-panel / jalankan aksi | Tutup & kembalikan fokus ke ikon ⚙️ |
| **`app-drawer`** | Grid 4 kolom scrollable | Luncurkan app terpilih | Kembali ke `settings` |
| **`city-picker`** | Grid 4 kolom scrollable (daftar kota preset/Kemenag) | Simpan kota & sinkron ulang jadwal | Kembali ke `settings` |
| **`murottal`** | Baris kontrol atas (Tab + Qari) + Grid/List + Kontrol player bawah | Pilih tab / Qari / putar surah atau Juz | **Hentikan audio** & kembali ke `home` |
| **`screensaver`** | Tidak ada (layar pasif) | Tutup screensaver | Tutup screensaver |

- **Simulasi Browser:** `ArrowUp/Down/Left/Right`, `Enter`, `Escape`/`Backspace`, `MediaPlayPause`/`Space` (khusus di dalam layar Murottal), `MediaNext`, `MediaPrev`.
- **Anti Bleed-Through:** cegah native button activation pada `keypress`/`keyup` serta terapkan jeda pengaman singkat (`~200–220ms`) setelah membuka modal/screensaver agar penekanan `Enter` pembuka tidak langsung memicu item pertama di dalam modal.

---

## 5. Daftar Endpoint API Terverifikasi & Strategi Offline Cache

### 5.1 Jadwal Sholat Kemenag RI (`https://api.myquran.com/v2`)
- **Kota Default Terverifikasi:** **`1108` — `KOTA TANGERANG SELATAN` (BANTEN)**
  *(Terverifikasi live dari `GET /v2/sholat/kota/cari/tangerang`: `1104` KAB. TANGERANG, `1107` KOTA TANGERANG, `1108` KOTA TANGERANG SELATAN).*
- **Jadwal Bulanan (Utama — 1x fetch/bulan, tahan offline hingga 30 hari):**
  ```text
  GET https://api.myquran.com/v2/sholat/jadwal/{kotaId}/{YYYY}/{MM}
  ```
- **Jadwal Harian (Fallback):**
  ```text
  GET https://api.myquran.com/v2/sholat/jadwal/{kotaId}/{YYYY}/{MM}/{DD}
  ```
- **Daftar & Pencarian Kota:**
  ```text
  GET https://api.myquran.com/v2/sholat/kota/semua
  GET https://api.myquran.com/v2/sholat/kota/cari/{keyword}
  ```
- **Contoh Respons Aktual (`GET /v2/sholat/jadwal/1108/2026/12/20`):**
  ```json
  {
    "status": true,
    "request": { "path": "/sholat/jadwal/1108/2026/12/20" },
    "data": {
      "id": 1108,
      "lokasi": "KOTA TANGERANG SELATAN",
      "daerah": "BANTEN",
      "jadwal": {
        "tanggal": "Minggu, 20/12/2026",
        "imsak": "04:03",
        "subuh": "04:13",
        "terbit": "05:33",
        "dhuha": "06:02",
        "dzuhur": "11:54",
        "ashar": "15:20",
        "maghrib": "18:09",
        "isya": "19:24",
        "date": "2026-12-20"
      }
    }
  }
  ```
- **Kunci `localStorage` & Strategi Fallback:**
  - `b866f_city`: kota aktif `{ id, name, query }`
  - `b866f_cities_cache`: daftar seluruh kota Kemenag (TTL 30 hari)
  - `b866f_prayer_{id}_{YYYY}-{MM}`: array jadwal bulanan
  - `b866f_prayer_last_{id}`: jadwal terakhir valid untuk fallback lintas bulan
  - Urutan fallback: Cache hari ini → API bulanan → API harian → Cache terakhir kota → Jadwal estimasi offline Tangsel (`Estimasi Offline`).

### 5.2 Kalender Hijriah
- **Offline Instan:** `Intl.DateTimeFormat('id-ID-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' })` (fallback ke `islamic` jika WebView lama tidak mendukung).
- **Sinkronisasi Harian:**
  ```text
  GET https://api.myquran.com/v2/cal/hijr/{YYYY-MM-DD}
  ```
  Field utama: `data.date[1]` (contoh aktual `2026-12-20`: `"10 Rajab 1448 H"`), disimpan di `localStorage` dengan kunci `b866f_hijri_{YYYY-MM-DD}`.

### 5.3 Streaming Audio Murottal MP3 (114 Surah, Terverifikasi HTTP 200)
Format variabel: `{padded3}` = nomor surah 3 digit (`001`–`114`), `{num}` = nomor surah tanpa nol (`1`–`114`).

| ID Qari | Nama Qari | Server Utama (HTTP 200) | Cadangan 1 (HTTP 200 via redirect) | Cadangan 2 (HTTP 200) |
| :--- | :--- | :--- | :--- | :--- |
| `alafasy` *(default)* | Syaikh Mishary Rashid Alafasy | `https://download.quranicaudio.com/quran/mishaari_raashid_al_3afaasee/{padded3}.mp3` | `https://cdn.mp3quran.net/audio/mishary-alafasy/r1/{padded3}.mp3` | `https://cdn.islamic.network/quran/audio-surah/128/ar.alafasy/{num}.mp3` |
| `sudais` | Syaikh Abdurrahman As-Sudais | `https://download.quranicaudio.com/quran/abdurrahmaan_as-sudays/{padded3}.mp3` | `https://cdn.mp3quran.net/audio/abdulrahman-sudais/r1/{padded3}.mp3` | — |
| `ghamdi` | Syaikh Saad Al-Ghamdi | `https://download.quranicaudio.com/quran/sa3d_al-ghaamidi/complete/{padded3}.mp3` | `https://cdn.mp3quran.net/audio/saad-ghamdi/r1/{padded3}.mp3` | — |

> **Catatan API:** Jangan gunakan `cdn.islamic.network/quran/audio-surah/128/...` untuk Sudais maupun Ghamdi karena pengujian live mengembalikan HTTP `403`. URL redirect lama `server8/11/7.mp3quran.net` juga mengarah ke `cdn.mp3quran.net` di atas.

---

## 6. Kontrak `AndroidBridge` (`JavascriptInterface`) & Callback WebView

Objek Kotlin diekspos ke WebView sebagai `window.AndroidBridge`. Di browser biasa (`typeof window.AndroidBridge === 'undefined'`), `BridgeAdapter` otomatis menjalankan mode simulasi (*toast* & daftar dummy).

### 6.1 Metode Kotlin yang Dipanggil dari JavaScript

| Metode | Return | Kontrak & Perilaku |
| :--- | :---: | :--- |
| `launchApp(packageName: String)` | `Boolean` | Menerima 1 package atau daftar fallback dipisahkan koma (CSV). Memprioritaskan `getLeanbackLaunchIntentForPackage(pkg)`, lalu `getLaunchIntentForPackage(pkg)`. Dijalankan di UI thread dengan `FLAG_ACTIVITY_NEW_TASK`. |
| `openSettings()` | `Boolean` | Membuka `Intent(Settings.ACTION_SETTINGS)` (`FLAG_ACTIVITY_NEW_TASK`). |
| `isAppInstalled(packageName: String)` | `Boolean` | Mengecek apakah minimal satu package pada daftar CSV memiliki launch intent aktif. |
| `getInstalledApps()` | `String` | Mengembalikan JSON array berisi seluruh aplikasi yang dapat diluncurkan (kecuali package launcher ini sendiri), diurutkan alfabet: `[{"name":"...","packageName":"...","isLeanback":true}]`. |
| `getCustomWallpaperUrl()` | `String` | Mengecek `getExternalFilesDir(null)` dan `filesDir` untuk `wallpaper.{webp,jpg,jpeg,png}`. Jika ditemukan, kembalikan `"file://<absPath>?t=<lastModified>"`; jika tidak ada, kembalikan `""`. |
| `pickCustomWallpaper()` | `Boolean` | Membuka `Intent(ACTION_OPEN_DOCUMENT)` (`type = "image/*"`, `CATEGORY_OPENABLE`). File terpilih disalin ke `filesDir/wallpaper.<ext>` lalu memanggil `window.__tvOnWallpaperUpdated(url)`. Kembalikan `false` jika STB tidak memiliki file picker grafis. |
| `resetCustomWallpaper()` | `Boolean` | Menghapus seluruh file `wallpaper.*` custom pada `filesDir` / `getExternalFilesDir(null)` lalu memanggil `window.__tvOnWallpaperUpdated("")`. |
| `getWallpaperDropPath()` | `String` | Mengembalikan path folder drop `adb push` (contoh: `/sdcard/Android/data/com.b866f.customlauncher/files/wallpaper.jpg`). |
| `getDeviceInfo()` | `String` | Mengembalikan JSON: `{"model":"...","manufacturer":"...","device":"...","androidRelease":"14","sdkInt":34,"supportedAbis":["armeabi-v7a"]}`. |

### 6.2 Callback Global JavaScript yang Dipanggil dari `MainActivity.kt`

| Fungsi Global JS | Pemicu Android | Tugas |
| :--- | :--- | :--- |
| `window.__tvKey(key)` | `dispatchKeyEvent` / `OnBackInvokedCallback` | Meneruskan `ArrowUp`, `ArrowDown`, `ArrowLeft`, `ArrowRight`, `Enter`, `Escape`, `MediaPlayPause`, `MediaNext`, `MediaPrev` ke `FocusManager` (konsumsi `ACTION_DOWN` & `ACTION_UP` agar tidak double-fire). |
| `window.__tvOnPause()` | `MainActivity.onPause()` | Menghentikan pemutar Murottal & menjeda timer idle saat berpindah ke aplikasi lain. |
| `window.__tvOnResume()` | `MainActivity.onResume()` | Menyegarkan jam/countdown, memeriksa ulang wallpaper custom (mis. setelah `adb push`), dan memulihkan fokus aktif. |
| `window.__tvOnWallpaperUpdated(url)` | Hasil `pickCustomWallpaper()` / `resetCustomWallpaper()` | Memperbarui background wallpaper secara langsung (`""` = kembali ke wallpaper bawaan). |

### 6.3 Konfigurasi Wajib `WebView` & `AndroidManifest.xml`
- `WebSettings`: `javaScriptEnabled = true`, `domStorageEnabled = true`, `databaseEnabled = true`, `mediaPlaybackRequiresUserGesture = false`, `allowFileAccess = true`, `allowFileAccessFromFileURLs = true`, `allowUniversalAccessFromFileURLs = true` (agar `fetch()` HTTPS dari `file:///android_asset/web/` berjalan), `cacheMode = LOAD_DEFAULT`, `mixedContentMode = MIXED_CONTENT_COMPATIBILITY_MODE`, zoom dimatikan.
- `WebView`: latar `#0B1014`, `overScrollMode = OVER_SCROLL_NEVER`, scrollbar dimatikan, `hardwareAccelerated = true`.
- `AndroidManifest.xml`: izin `INTERNET`, `ACCESS_NETWORK_STATE`, `QUERY_ALL_PACKAGES` (+ `<queries>` untuk `CATEGORY_LEANBACK_LAUNCHER` & `CATEGORY_LAUNCHER`), `screenOrientation="landscape"`, `launchMode="singleTask"`, `clearTaskOnLaunch="true"`, `stateNotNeeded="true"`, intent filter `LAUNCHER` + `LEANBACK_LAUNCHER` dan `HOME` + `DEFAULT`.
- Proteksi tombol `Back`: gunakan `OnBackInvokedDispatcher` pada API ≥ 33 (Android 13/14) dan override `onBackPressed()` pada API < 33 agar tombol `Back` menutup modal/Murottal, bukan menutup launcher.

---

## 7. Spesifikasi Build CI/CD & Skrip Safe Debloat

### 7.1 `.github/workflows/build.yml`
- Runner `ubuntu-latest`, **JDK 17 (Temurin)**, `gradle/actions/setup-gradle@v4`.
- Menyalin eksplisit `web/.` ke `app/src/main/assets/web/` (juga diotomatisasi oleh task Gradle `syncWebAssets` sebelum `preBuild`).
- Menjalankan `./gradlew assembleDebug --no-daemon --stacktrace`.
- Menyalin hasil APK ke `dist/b866f-custom-tv-launcher-armeabi-v7a-universal.apk` + membuat `dist/SHA256SUMS.txt`.
- Mengunggah `dist/` sebagai artifact `b866f-custom-tv-launcher-apk` (retensi 30 hari).

### 7.2 `scripts/debloat-b866f.ps1`
- Non-destruktif (`pm disable-user --user 0`), dapat dikembalikan penuh (`pm enable --user 0`).
- Parameter: `-Mode Audit` *(default aman read-only)* | `Debloat` | `Rollback`, `-Device <serial/IP:5555>`, `-IncludeGoogleBloat` *(opsional)*, `-DryRun`.
- **Guard wajib:**
  1. Memblokir keras seluruh 11 paket pada Bagian 2.3.
  2. Memverifikasi minimal 1 launcher sistem (`com.google.android.tvlauncher` / `com.ebsproject.drawer`) dalam status **enabled** sebelum menjalankan debloat.
  3. Mengecek ketersediaan paket aktual di STB sebelum memanggil `pm disable-user`.
- **Group A (default — IndiHome / Error 1302 / operator bloat):** `com.zte.iptvclient.android.stbdash`, `com.zte.iptvclient.updateui`, `com.itv.android.iptv.tvclient`, `id.co.telkom.ippd.indihome.addon`, `id.co.inovasiriset.tvms`, `com.zte.mes.floatWin`, `com.zte.mes.floatwinsub`, `com.ztestb.LauncherCustomize`, `com.ztestb.authconfig`, `com.ztestb.sqm`, `com.EBS.boot`, `com.limit.NetSpeed`, `com.yxt.memoryclean`, `com.zte.factorytesttool`.
- **Group B (opsional `-IncludeGoogleBloat`):** `com.google.android.tvrecommendations`, `com.google.android.videos`, `com.google.android.play.games`, `com.google.android.feedback`, `com.android.tv.feedbackconsent`, `com.google.android.marvin.talkback`, `com.android.printspooler`, `com.android.providers.calendar`, `com.android.syncadapters.calendar`, `com.android.providers.contacts`.

---

## 8. Checklist Pengujian

### A. Preview Web Lokal (`1920x1080`)
- [ ] `node --check web/app.js` dan `node --check web/data/quran-meta.js` lulus tanpa error.
- [ ] Audit GPU CSS pada `web/style.css`: nol kemunculan `backdrop-filter`, `blur(`, `@keyframes`, maupun `box-shadow` bertumpuk.
- [ ] Ukuran `web/assets/wallpaper-default.webp` `< 250 KB` dan tajam di `1920x1080`.
- [ ] Tidak ada scrollbar/overflow maupun error console di `1920x1080`.
- [ ] Header menampilkan jam digital, tanggal Masehi/Hijriah, 6 waktu sholat **Kota Tangerang Selatan (`1108`)**, countdown, dan 1 ikon Pengaturan Launcher di pojok kanan atas.
- [ ] Grid utama simetris 2×4 (YouTube, Netflix, Vidio, Disney+ Hotstar, Prime Video, Spotify, Murottal Al-Qur'an, Pengaturan) dengan fokus ala Apple TV jelas.
- [ ] Navigasi keyboard (`Arrow*`, `Enter`, `Escape`/`Backspace`) mulus di seluruh konteks (`home`, `settings`, `app-drawer`, `city-picker`, `murottal`, `screensaver`) tanpa bleed-through `Enter`.
- [ ] Murottal menampilkan tab **Surah Pilihan**, **Per Juz (1–30)**, **Semua Surah (1–114)**, 3 Qari terverifikasi (Alafasy, Sudais, Ghamdi), fallback mirror otomatis, dan **otomatis berhenti** saat `Back/ESC`.
- [ ] Pengingat waktu sholat tampil tenang (visual saja, tanpa audio otomatis).
- [ ] Ambient Screensaver jam aktif saat idle (default 5 menit) dan langsung tertutup saat menekan tombol apa pun.
- [ ] Custom wallpaper preview file lokal + reset di browser berjalan baik.

### B. Build APK & Validasi File
- [ ] `.github/workflows/build.yml` valid YAML dan berhasil menghasilkan artifact `.apk`.
- [ ] Seluruh XML Android (`AndroidManifest.xml`, `res/**/*.xml`) valid.
- [ ] `./gradlew assembleDebug` sukses menghasilkan APK ringan pure DEX tanpa native `.so` bloat.
- [ ] `.gitignore` mengabaikan `app/src/main/assets/web/`, `app/build/`, `dist/`, `*.apk`, `*.keystore`, dan `local.properties`, serta tetap mengikutkan `gradle/wrapper/gradle-wrapper.jar`.
- [ ] `scripts/debloat-b866f.ps1` lulus uji mode `Audit` dan `DryRun`, memblokir paket terlindungi, dan menyediakan `Rollback`.

### C. Pengujian Fisik di ZTE ZXV10 B866F V1.1 (ADB)
- [ ] Instalasi APK (`adb install -r ...`) berhasil di Android TV 14 (`armeabi-v7a`).
- [ ] Tidak ada flash putih saat startup; tampil fullscreen immersive.
- [ ] Remot Bluetooth IndiHome responsif tanpa double-fire; tombol `Back` tidak menutup launcher.
- [ ] Semua 6 app eksternal, Pengaturan Android TV, dan App Drawer (`getInstalledApps()`) berfungsi normal.
- [ ] Penggantian wallpaper via `adb push` ke path `getWallpaperDropPath()` dan tombol reset bekerja.
- [ ] Setelah `debloat-b866f.ps1 -Mode Debloat`, minimal 1 launcher sistem tetap `enabled` dan STB reboot normal tanpa memicu *auto factory reset*.
