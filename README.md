# Custom Android TV Launcher — ZTE ZXV10 B866F V1.1

Launcher TV kustom ringan (non-root) untuk **ZTE ZXV10 B866F V1.1** (`oppen`, Amlogic S905Y4, Mali-G31 MP2, RAM 2 GB, Android TV OS 14 / SDK 34, `armeabi-v7a`). Antarmuka dibangun dengan Vanilla HTML/CSS/JS bergaya **Apple TV (`tvOS Dark`)** di dalam wrapper Android System WebView ringan (`com.b866f.customlauncher`).

> Kontrak arsitektur lengkap, endpoint API, dan spesifikasi `AndroidBridge` tersedia di [PLAN.md](./PLAN.md).

## Fitur Utama

- **Apple TV (`tvOS Dark`) & Wallpaper Hybrid:** 1 wallpaper statis gelap bawaan (`web/assets/wallpaper-default.webp`, `< 250 KB`) dengan dukungan custom wallpaper via `adb push`, file picker STB, preview file lokal di browser, dan tombol **Reset ke bawaan**.
- **Top Shelf Informatif:** Jam digital besar (`tabular-nums`), tanggal Masehi (Bahasa Indonesia) & Hijriah, jadwal sholat 6 waktu Kemenag RI (default **Kota Tangerang Selatan `1108`**), *countdown* waktu berikutnya, pengingat visual tenang saat `00:00` (tanpa audio otomatis), dan ikon Pengaturan Launcher di pojok kanan atas.
- **Grid Aplikasi Simetris 2×4 (8 Kartu):** YouTube, Netflix, Vidio, Disney+ Hotstar, Prime Video, Spotify, **Murottal Al-Qur'an**, dan Pengaturan.
- **Murottal Al-Qur'an (Layar Penuh):** 3 tab navigasi (**Surah Pilihan**, **Per Juz 1–30**, **Semua Surah 1–114**), 3 Qari (Mishary Rashid Alafasy, Abdurrahman As-Sudais, Saad Al-Ghamdi) dengan fallback mirror otomatis, putar manual, dan otomatis berhenti saat menekan `Back`/`Escape`.
- **Ambient Clock Screensaver:** Layar jam penuh otomatis saat idle di Home (`Mati`, `3`, `5` *[default]*, `10` menit, plus tombol *Uji Sekarang*); tertutup seketika oleh tombol apa pun tanpa memicu klik di belakangnya.
- **App Drawer & Pengaturan Launcher:** Daftar semua aplikasi STB (`getInstalledApps()`), ganti kota jadwal sholat Kemenag via D-Pad, pengelolaan wallpaper custom, pengaturan screensaver, dan info perangkat.
- **Ringan untuk Mali-G31 MP2:** Tanpa `backdrop-filter`, tanpa blur, tanpa animasi `@keyframes` loop, tanpa `box-shadow` berat, `<audio preload="none">`, serta wrapper Android tanpa dependency berat (AppCompat/Material/Leanback/Compose).

## Struktur Proyek

```text
Smart-TV/
├── PLAN.md                       # Kontrak arsitektur, API, bridge & batasan
├── web/                          # Aplikasi TV 16:9 standalone (source of truth)
│   ├── index.html
│   ├── style.css
│   ├── app.js
│   ├── data/quran-meta.js        # Metadata offline 114 surah & Juz 1–30
│   └── assets/wallpaper-default.webp
├── app/                          # Wrapper Android TV ringan (Activity + WebView)
├── .github/workflows/build.yml   # GitHub Actions JDK 17 -> artifact APK
└── scripts/debloat-b866f.ps1     # Audit / Safe Debloat / Rollback ADB (PS 5.1)
```

> Catatan: `app/src/main/assets/web/` di-generate otomatis saat build dari `web/` dan tidak di-commit ke Git.

## Preview Lokal di Browser

Jalankan server statis dari root repository:

```bash
python3 -m http.server 8765 --directory web
```

Buka `http://localhost:8765` pada resolusi `1920x1080` (landscape 16:9).

- **Navigasi keyboard:** `ArrowUp/Down/Left/Right`, `Enter` (OK), `Escape`/`Backspace` (Back).
- **Kontrol Murottal:** `Space` / `MediaPlayPause`, `MediaNext`, `MediaPrev`.

## Build APK

### 1. GitHub Actions (Direkomendasikan)

Workflow [`.github/workflows/build.yml`](./.github/workflows/build.yml) otomatis berjalan pada `push`/`pull_request` ke `main`/`master` atau manual lewat **Actions → Run workflow**:

- Runner `ubuntu-latest`, JDK 17 (Temurin), `gradle/actions/setup-gradle@v4`.
- Menyalin `web/.` ke `app/src/main/assets/web/` dan menjalankan `./gradlew assembleDebug --no-daemon --stacktrace`.
- Menghasilkan artifact **`b866f-custom-tv-launcher-apk`** (retensi 30 hari) berisi:
  - `b866f-custom-tv-launcher-armeabi-v7a-universal.apk`
  - `SHA256SUMS.txt`

### 2. Gradle Lokal

Prasyarat: **JDK 17** dan **Android SDK Platform 34**.

```bash
chmod +x ./gradlew
./gradlew assembleDebug --no-daemon --stacktrace
```

Output APK tersedia di `app/build/outputs/apk/debug/app-debug.apk`.

## Instalasi & Custom Wallpaper via ADB

Aktifkan *USB/Network Debugging* pada STB, lalu jalankan dari komputer lokal:

```bash
# Hubungkan ke STB
adb connect <IP_STB>:5555

# Pasang / perbarui launcher
adb install -r b866f-custom-tv-launcher-armeabi-v7a-universal.apk

# Jalankan launcher
adb shell am start -n com.b866f.customlauncher/.MainActivity
```

### Mengganti Wallpaper Custom

Kirim file gambar (`.webp`, `.jpg`, `.jpeg`, atau `.png`) ke folder khusus aplikasi:

```bash
adb push wallpaper.jpg /sdcard/Android/data/com.b866f.customlauncher/files/wallpaper.jpg
```

Setelah `adb push`, kembali ke launcher (atau tekan **Muat Ulang Wallpaper** di menu Pengaturan Launcher). Anda juga dapat memilih gambar melalui file picker STB atau kembali ke bawaan lewat tombol **Reset ke Wallpaper Bawaan**.

## Peringatan Keamanan Watchdog & Safe Debloat

> **PENTING:** Pada ZTE ZXV10 B866F V1.1 (Android TV 14, `oppen`), menonaktifkan **kedua** launcher sistem (`com.google.android.tvlauncher` dan `com.ebsproject.drawer`) secara bersamaan akan memicu watchdog `com.control.device` melakukan ***auto factory reset*** ~60 detik setelah reboot.
>
> **Pertahankan minimal 1 launcher sistem tetap aktif.** Jika ingin tombol fisik `HOME` membuka launcher ini, gunakan aplikasi remapper berbasis *Accessibility* (seperti *Button Mapper* atau *tvQuickActions*).

Skrip [`scripts/debloat-b866f.ps1`](./scripts/debloat-b866f.ps1) (PowerShell 5.1+) memblokir keras seluruh **11 paket terlindungi** (lihat `PLAN.md` §2.3), memverifikasi minimal 1 launcher sistem dalam status `enabled` sebelum debloat, dan menggunakan `pm disable-user --user 0` yang dapat dikembalikan penuh:

```powershell
# 1. Audit read-only (default)
.\scripts\debloat-b866f.ps1 -Mode Audit -Device <IP_STB>:5555

# 2. Simulasi debloat tanpa mengubah STB
.\scripts\debloat-b866f.ps1 -Mode Debloat -Device <IP_STB>:5555 -DryRun

# 3. Safe debloat Group A (IndiHome / Error 1302 / operator bloat)
.\scripts\debloat-b866f.ps1 -Mode Debloat -Device <IP_STB>:5555

# 4. Opsional: ikut sertakan Group B (Google/system bloat opsional)
.\scripts\debloat-b866f.ps1 -Mode Debloat -Device <IP_STB>:5555 -IncludeGoogleBloat

# 5. Rollback penuh (pm enable --user 0)
.\scripts\debloat-b866f.ps1 -Mode Rollback -Device <IP_STB>:5555
```