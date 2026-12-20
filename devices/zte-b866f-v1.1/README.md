# Profil Perangkat: ZTE ZXV10 B866F V1.1 (Ex-IndiHome)

Ringkasan profil aman untuk STB **ZTE ZXV10 B866F V1.1** (Amlogic `oppen`, Android TV 14 / SDK 34).

## File di Folder Ini
- [debloat-safe.txt](debloat-safe.txt) — 15 paket non-launcher yang aman di-disable (`com.google.android.youtube.tv` dikomentari sebagai opsional).
- [upstream-hazard-note.md](upstream-hazard-note.md) — catatan asli dari `Gathin23/cleanyourtv` mengenai watchdog `com.control.device` (`ZteKeyInterceptorReceiver`) dan override `PMSImpl`.

## Checklist Verifikasi Setelah Instal
1. Jalankan `--inspect` / `-Inspect` sebelum mengubah apa pun.
2. Pastikan **tidak ada** launcher `FLAG_SYSTEM` yang di-disable.
3. Aktifkan `HomeKeyService` di Accessibility.
4. Uji tekan tombol **Home** dan **Menu** pada remote fisik (cek apakah keduanya kembali ke CleanYourTV atau ada tombol khusus vendor).
5. Reboot STB dan **tunggu lebih dari 90 detik** untuk memastikan watchdog `com.control.device` menemukan launcher sistem dan tidak memicu factory reset.
6. Setelah selesai konfigurasi, matikan USB/Network Debugging dan verifikasi port 5555 tertutup dengan `python3 tools/adb-closed.py <IP_STB>`.
