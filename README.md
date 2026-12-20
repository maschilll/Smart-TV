# Smart-TV — CleanYourTV Custom untuk STB IndiHome ZTE ZXV10 B866F V1.1

Repository ini berisi kustomisasi [Gathin23/cleanyourtv](https://github.com/Gathin23/cleanyourtv) beserta **7 APK release siap instal (`dist/`)**, konfigurasi tema ala **Apple TV**, preset **Tangerang Selatan**, dukungan **IPTV Indonesia (FTA)** satu klik, dan skrip ADB aman khusus STB bekas IndiHome **ZTE ZXV10 B866F V1.1** (Amlogic `oppen`, Android TV 14).

> [!CAUTION]
> **Peringatan Watchdog ZTE ZXV10 B866F V1.1:**
> Di firmware ZTE B866F, proses sistem `com.control.device` (`ZteKeyInterceptorReceiver`) memeriksa launcher `FLAG_SYSTEM` sekitar **60 detik setelah boot**.
> **Jangan pernah men-disable semua launcher bawaan** (`com.google.android.tvlauncher`, `com.ebsproject.drawer`, atau launcher bawaan IndiHome/ZTE). Jika semuanya nonaktif, watchdog akan mengirim `FACTORY_RESET` dan menghapus data STB!
>
> Karena itu, launcher di repo ini memakai **`HomeKeyService` + `stock_home_redirect=auto`** untuk otomatis mengalihkan layar Home ke CleanYourTV **tanpa men-disable launcher bawaan**. Baca detail teknisnya di [devices/zte-b866f-v1.1/upstream-hazard-note.md](devices/zte-b866f-v1.1/upstream-hazard-note.md).

---

## Daftar APK Siap Instal (`dist/`)

| File APK | Fungsi Utama | Catatan |
|---|---|---|
| `01-CleanYourTV-Launcher-B866F-Tangsel.apk` | Launcher ala Apple TV (5 kolom, dock kaca, cinematic top shelf, langit dinamis Tangsel, App Library, statistik CPU/RAM/storage, Bahasa Indonesia) | Pre-configured `stock_home_redirect=auto` |
| `02-TV-Hub-IPTV-Indonesia.apk` | Pemutar & panduan IPTV / Live TV dengan tombol **1-klik TV Nasional Indonesia (FTA / iptv-org)** | Bisa tambah M3U/XMLTV sendiri |
| `03-Jadwal-Sholat-Tangsel-Kemenag.apk` | Jadwal Sholat **Tangerang Selatan** (metode **Kemenag RI / 20**, Bahasa Indonesia) + pengingat pop-up | Beri izin overlay & alarm via ADB untuk pengingat |
| `04-Cuaca-Tangsel-ID.apk` | Prakiraan cuaca 5 hari + kelembapan + angin + kualitas udara (default **Tangerang Selatan, Banten**, Bahasa Indonesia) | Bisa ganti kota kapan saja dari TV |
| `05-Sleep-Timer.apk` | Timer tidur otomatis (15–120 menit) & jadwal mingguan | Butuh Android 9+ (aman di B866F Android 14) |
| `06-Files-Card.apk` | Kartu shortcut file manager TV (Amaze / X-plore / Solid / FX / CX / Files) | Instal file manager terpisah jika belum ada |
| `07-TV-Inspector.apk` | Membaca `keycode` / `scancode` asli tombol remote IndiHome (UseeTV, Live TV, dll.) | Berguna untuk kustomisasi `app_keys` |

Semua APK sudah di-build dengan mode `release` (R8 shrink) dan ditandatangani sehingga siap langsung di-sideload.

---

## Apakah Bisa IPTV Indonesia?

**Ya, bisa langsung melalui `TV Hub` (`02-TV-Hub-IPTV-Indonesia.apk`).**
- Saat pertama kali dibuka (atau dari menu **Sources > Add a source**), pilih tombol paling atas: **`TV Nasional Indonesia (FTA / iptv-org)`**.
- Sumber bawaan menggunakan playlist publik legal dari [iptv-org/iptv](https://github.com/iptv-org/iptv) (`https://iptv-org.github.io/iptv/countries/id.m3u`).
- **Catatan realistis:** kanal gratis publik kadang berubah URL, geo-block, atau tidak aktif 24/7; beberapa kanal premium/berbayar membutuhkan playlist M3U resmi milik Anda sendiri. Tidak ada dukungan DRM, DASH, RTSP, RTMP, atau UDP multicast.

---

## Penjelasan Blokir Iklan ("Iklan Apa?")

Ada **3 jenis iklan berbeda** di STB Android TV:

1. **Iklan / rekomendasi layar Home bawaan**  
   Otomatis hilang saat memakai CleanYourTV Launcher (`01-CleanYourTV-Launcher-B866F-Tangsel.apk`) dan men-disable `com.google.android.tvrecommendations` lewat skrip debloat aman.
2. **Iklan & tracker di dalam aplikasi / sistem (opsional: Private DNS AdGuard)**  
   Aktifkan lewat skrip:
   ```bash
   TV_HOST=192.168.1.50 ./scripts/setup-b866f.sh --enable-private-dns
   ```
   atau di Windows:
   ```powershell
   .\scripts\setup-b866f.ps1 -TvHost 192.168.1.50 -EnablePrivateDns
   ```
   > **Catatan penting STB tanpa baterai CMOS:** Jika listrik rumah padam dan jam STB reset ke tanggal lama, DNS-over-TLS (`dns.adguard-dns.com`) bisa menolak sertifikat sehingga STB tampil *"Tidak ada internet"*. Jika itu terjadi, jalankan `--disable-private-dns` / `-DisablePrivateDns` via ADB untuk kembali ke normal.
3. **Iklan video YouTube**  
   Private DNS **tidak bisa** memblokir iklan YouTube karena berasal dari server yang sama dengan video. Untuk pengalaman YouTube tanpa iklan di STB, pasang **SmartTube** (`com.liskovsoft.smarttubetv.beta`) secara terpisah (sudah disiapkan di urutan dock launcher).

---

## Cara Instalasi

### Opsi A — Manual lewat USB Flashdisk (Tanpa PC)
1. Salin seluruh file `.apk` dari folder `dist/` ke USB flashdisk.
2. Colokkan ke port USB STB, buka File Manager di STB, lalu instal satu per satu (izinkan *Sumber tidak dikenal*).
3. **Langkah penting agar tombol Home mengarah ke CleanYourTV:**  
   Buka **Settings → Device Preferences → Accessibility → HomeKeyService (CleanYourTV)** → aktifkan (**On**).
4. Untuk mengaktifkan **TV Hub IPTV Indonesia**, buka **TV Hub** dan klik **`Add TV Nasional Indonesia (FTA / iptv-org)`**.
5. Untuk pengingat waktu sholat di atas layar (opsional), aktifkan izin *Display over other apps* pada **Jadwal Sholat** (jika menu tersedia) atau lewat perintah ADB di bawah.

### Opsi B — Otomatis lewat ADB (PC / Laptop / Termux Android)
Aktifkan **USB debugging / Network debugging** di **Settings → Device Preferences → About → tekan Build 7× → Developer options**.

**1. Cek dulu isi STB (read-only, aman):**
```bash
TV_HOST=192.168.1.50 ./scripts/setup-b866f.sh --inspect
```
```powershell
.\scripts\setup-b866f.ps1 -TvHost 192.168.1.50 -Inspect
```

**2. Backup + Instal 7 APK + Aktifkan HomeKeyService + Izin Sholat + Debloat aman:**
```bash
TV_HOST=192.168.1.50 ./scripts/setup-b866f.sh
```
```powershell
.\scripts\setup-b866f.ps1 -TvHost 192.168.1.50
```
*(Gunakan `--install-only` / `-InstallOnly` jika ingin instal APK saja tanpa debloat.)*

**3. Kembalikan ke kondisi semula (Restore):**
```bash
TV_HOST=192.168.1.50 ./scripts/setup-b866f.sh --restore
```
```powershell
.\scripts\setup-b866f.ps1 -TvHost 192.168.1.50 -Restore
```

---

## Kustomisasi Tema & Tombol Remote IndiHome

- **Tema & tampilan:** edit [themes/b866f-tangsel/config.json](themes/b866f-tangsel/config.json) lalu kirim ke STB tanpa rebuild:
  ```bash
  TV_HOST=192.168.1.50 tools/theme.sh themes/b866f-tangsel
  ```
- **Cek kode tombol remote IndiHome (UseeTV / Home / warna):** buka aplikasi **TV Inspector**, tekan tombol fisik di remote, catat `keycode` / `scancode`, lalu masukkan ke `app_keys` di `themes/b866f-tangsel/config.json` (contoh: `"KEYCODE_TV:io.github.maxhayim.tvhub"` atau `"scan:490:com.netflix.ninja"`).
- **Build ulang APK:** tersedia workflow GitHub Actions di [.github/workflows/build-apks.yml](.github/workflows/build-apks.yml) (JDK 17 + Android SDK 34).

---

## Struktur Repository

```text
dist/                          # 7 APK release siap instal (terverifikasi apksigner)
devices/zte-b866f-v1.1/        # Daftar debloat aman & catatan watchdog ZTE B866F
scripts/                       # Skrip ADB aman (setup-b866f.sh & setup-b866f.ps1)
themes/                        # Preset tema b866f-tangsel, default, aurora, onyx
launcher/                      # Source code CleanYourTV Launcher (dimodifikasi auto-redirect)
addons/                        # Source code tv-hub, prayer-times, weather, sleep-timer, files-card, tv-inspector
tools/                         # Utilitas upstream CleanYourTV (tv.py, theme.sh, disable/restore, adb-closed.py)
```

---

## Kredit & Lisensi

Berbasis proyek open-source [Gathin23/cleanyourtv](https://github.com/Gathin23/cleanyourtv) (commit SHA tersimpan di `UPSTREAM-COMMIT.txt`, lisensi MIT di [UPSTREAM-LICENSE-CLEANYOURTV.txt](UPSTREAM-LICENSE-CLEANYOURTV.txt)). Repo ini dilisensikan di bawah [LICENSE](LICENSE).