#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Setup Aman STB IndiHome ZTE ZXV10 B866F V1.1 (CleanYourTV Custom)
# - Menolak men-disable launcher sistem (FLAG_SYSTEM) dan middleware ZTE
#   agar watchdog ControlDevice tidak memicu FACTORY_RESET.
# - Mendukung: Linux, macOS, dan Termux (Android).
#
# Penggunaan:
#   TV_HOST=192.168.1.50 ./scripts/setup-b866f.sh
#   TV_HOST=192.168.1.50 ./scripts/setup-b866f.sh --install-only
#   TV_HOST=192.168.1.50 ./scripts/setup-b866f.sh --inspect
#   TV_HOST=192.168.1.50 ./scripts/setup-b866f.sh --enable-private-dns
#   TV_HOST=192.168.1.50 ./scripts/setup-b866f.sh --disable-private-dns
#   TV_HOST=192.168.1.50 ./scripts/setup-b866f.sh --restore
# ==============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
DIST_DIR="$REPO_ROOT/dist"
DEBLOAT_LIST="$REPO_ROOT/devices/zte-b866f-v1.1/debloat-safe.txt"
BACKUP_DIR="$REPO_ROOT/backup"
HOME_SERVICE="com.gathin.tvhome/.HomeKeyService"
PRAYER_PKG="com.majnioui.tv.prayer"

# Paket terproteksi yang TIDAK BOLEH di-disable di ZTE B866F V1.1
PROTECTED_PACKAGES=(
  "com.google.android.tvlauncher"
  "com.ebsproject.drawer"
  "com.control.device"
  "com.ztestb.basecomp"
  "tv.upgrade.service"
  "com.zte.TVDaemon"
  "com.zte.tv.ydaemon"
  "com.BluetoothRemote.Service"
  "com.google.android.tungsten.setupwraith"
  "com.android.tv.settings"
  "com.android.settings"
  "com.gathin.tvhome"
)

MODE="default"
if [[ $# -gt 0 ]]; then
  case "$1" in
    --install-only|--inspect|--enable-private-dns|--disable-private-dns|--restore)
      MODE="$1"
      ;;
    -h|--help)
      sed -n '4,18p' "${BASH_SOURCE[0]}"
      exit 0
      ;;
    *)
      echo "Opsi tidak dikenal: $1" >&2
      exit 1
      ;;
  esac
fi

if [[ -z "${TV_HOST:-}" ]]; then
  echo "ERROR: Set TV_HOST ke alamat IP STB Anda, contoh:" >&2
  echo "  TV_HOST=192.168.1.50 $0 $MODE" >&2
  exit 1
fi

if ! command -v adb >/dev/null 2>&1; then
  echo "ERROR: 'adb' tidak ditemukan di PATH. Instal platform-tools terlebih dahulu." >&2
  exit 1
fi

TARGET="$TV_HOST"
if [[ "$TARGET" != *:* ]]; then
  TARGET="$TARGET:5555"
fi

echo "==> Menghubungkan ke STB: $TARGET"
adb connect "$TARGET" >/dev/null || true
adb -s "$TARGET" get-state >/dev/null

adb_sh() {
  adb -s "$TARGET" shell "$@"
}

is_protected() {
  local pkg="$1"
  for p in "${PROTECTED_PACKAGES[@]}"; do
    if [[ "$pkg" == "$p" ]]; then
      return 0
    fi
  done
  return 1
}

# Deteksi dinamis semua package HOME yang memiliki FLAG_SYSTEM (jika tersedia di device)
detect_system_home_packages() {
  adb_sh "cmd package query-activities -a android.intent.action.MAIN -c android.intent.category.HOME --brief" 2>/dev/null \
    | tr -d '\r' \
    | grep -oE '^[[:space:]]*[a-zA-Z0-9._]+/' \
    | sed 's/^[[:space:]]*//;s|/$||' \
    | sort -u \
    | while read -r pkg; do
        [[ -z "$pkg" ]] && continue
        if [[ "$pkg" == "com.gathin.tvhome" ]]; then
          continue
        fi
        if adb_sh "dumpsys package $pkg" 2>/dev/null | grep -qE 'pkgFlags=\[.*SYSTEM'; then
          echo "$pkg"
        fi
      done
}

backup_state() {
  mkdir -p "$BACKUP_DIR"
  local ts
  ts="$(date +%Y%m%d-%H%M%S)"
  echo "==> Menyimpan backup state ke backup/*-$ts.txt"
  adb_sh "pm list packages -f" | tr -d '\r' > "$BACKUP_DIR/packages-all-$ts.txt"
  adb_sh "pm list packages -d" | tr -d '\r' > "$BACKUP_DIR/packages-disabled-$ts.txt"
  adb_sh "settings get secure enabled_accessibility_services" | tr -d '\r' > "$BACKUP_DIR/accessibility-$ts.txt"
  adb_sh "settings get global private_dns_mode; settings get global private_dns_specifier" | tr -d '\r' > "$BACKUP_DIR/private-dns-$ts.txt"
}

enable_home_service() {
  echo "==> Mengaktifkan Accessibility $HOME_SERVICE (tanpa menimpa layanan lain)"
  local current
  current="$(adb_sh "settings get secure enabled_accessibility_services" | tr -d '\r')"
  if [[ "$current" == "null" || -z "$current" ]]; then
    adb_sh "settings put secure enabled_accessibility_services '$HOME_SERVICE'"
  elif [[ ":$current:" != *":$HOME_SERVICE:"* ]]; then
    adb_sh "settings put secure enabled_accessibility_services '$current:$HOME_SERVICE'"
  fi
  adb_sh "settings put secure accessibility_enabled 1"
}

disable_home_service() {
  echo "==> Menghapus $HOME_SERVICE dari enabled_accessibility_services"
  local current updated
  current="$(adb_sh "settings get secure enabled_accessibility_services" | tr -d '\r')"
  if [[ "$current" == "null" || -z "$current" ]]; then
    return 0
  fi
  updated="$(echo "$current" | tr ':' '\n' | grep -vxF "$HOME_SERVICE" | paste -sd ':' - || true)"
  if [[ -z "$updated" ]]; then
    adb_sh "settings delete secure enabled_accessibility_services" >/dev/null 2>&1 || adb_sh "settings put secure enabled_accessibility_services ''"
  else
    adb_sh "settings put secure enabled_accessibility_services '$updated'"
  fi
}

install_apks() {
  if [[ ! -d "$DIST_DIR" ]]; then
    echo "ERROR: Folder dist/ tidak ditemukan: $DIST_DIR" >&2
    exit 1
  fi
  shopt -s nullglob
  local apks=("$DIST_DIR"/*.apk)
  shopt -u nullglob
  if [[ ${#apks[@]} -eq 0 ]]; then
    echo "ERROR: Tidak ada file APK di $DIST_DIR" >&2
    exit 1
  fi
  for apk in "${apks[@]}"; do
    echo "==> Menginstal $(basename "$apk")"
    adb -s "$TARGET" install -r -g "$apk" || adb -s "$TARGET" install -r "$apk"
  done
  enable_home_service
  echo "==> Memberi izin pengingat Jadwal Sholat ($PRAYER_PKG)"
  adb_sh "appops set $PRAYER_PKG SYSTEM_ALERT_WINDOW allow" || true
  adb_sh "appops set $PRAYER_PKG SCHEDULE_EXACT_ALARM allow" || true
  echo "==> Membuka CleanYourTV Launcher"
  adb_sh "am start -n com.gathin.tvhome/.MainActivity" >/dev/null 2>&1 || true
}

apply_safe_debloat() {
  if [[ ! -f "$DEBLOAT_LIST" ]]; then
    echo "ERROR: Daftar debloat tidak ditemukan: $DEBLOAT_LIST" >&2
    exit 1
  fi
  local installed dynamic_protected=()
  installed="$(adb_sh "pm list packages" | tr -d '\r' | sed 's/^package://')"
  while IFS= read -r spkg; do
    [[ -n "$spkg" ]] && dynamic_protected+=("$spkg")
  done < <(detect_system_home_packages || true)

  echo "==> Launcher sistem (FLAG_SYSTEM) yang dilindungi:"
  printf '    - %s\n' "${dynamic_protected[@]:-(tidak terdeteksi tambahan)}"

  while IFS= read -r line; do
    line="${line%%#*}"
    line="$(echo "$line" | xargs)"
    [[ -z "$line" ]] && continue
    if is_protected "$line"; then
      echo "SKIP (TERPROTEKSI WATCHDOG/ZTE): $line"
      continue
    fi
    local skip_dyn=0
    for dp in "${dynamic_protected[@]:-}"; do
      if [[ -n "$dp" && "$line" == "$dp" ]]; then
        echo "SKIP (TERDETEKSI FLAG_SYSTEM LAUNCHER): $line"
        skip_dyn=1
        break
      fi
    done
    [[ $skip_dyn -eq 1 ]] && continue
    if ! echo "$installed" | grep -qxF "$line"; then
      echo "SKIP (tidak terinstal): $line"
      continue
    fi
    echo "DISABLE: $line"
    adb_sh "pm disable-user --user 0 $line"
  done < "$DEBLOAT_LIST"
}

restore_box() {
  backup_state
  echo "==> Mengaktifkan kembali paket dari debloat-safe.txt"
  local installed
  installed="$(adb_sh "pm list packages" | tr -d '\r' | sed 's/^package://')"
  while IFS= read -r line; do
    line="${line%%#*}"
    line="$(echo "$line" | xargs)"
    [[ -z "$line" ]] && continue
    if echo "$installed" | grep -qxF "$line"; then
      echo "ENABLE: $line"
      adb_sh "pm enable $line" >/dev/null || true
    fi
  done < "$DEBLOAT_LIST"
  disable_home_service
  echo "==> Mengembalikan Private DNS ke opportunistic"
  adb_sh "settings put global private_dns_mode opportunistic; settings put global auto_time 1"
  echo "Selesai restore."
}

case "$MODE" in
  --inspect)
    echo "=== INFO PERANGKAT ==="
    echo "Model     : $(adb_sh 'getprop ro.product.model' | tr -d '\r')"
    echo "Device    : $(adb_sh 'getprop ro.product.device' | tr -d '\r')"
    echo "Android   : $(adb_sh 'getprop ro.build.version.release' | tr -d '\r') (SDK $(adb_sh 'getprop ro.build.version.sdk' | tr -d '\r'))"
    echo "Build ID  : $(adb_sh 'getprop ro.build.display.id' | tr -d '\r')"
    echo "=== LAUNCHER FLAG_SYSTEM (JANGAN DI-DISABLE) ==="
    detect_system_home_packages || true
    echo "=== PAKET TELKOM / USEE / INDI / ZTE / EBS ==="
    adb_sh "pm list packages" | tr -d '\r' | grep -iE 'telkom|usee|indi|zte|ebs|control\.device|setupwraith' | sort || true
    echo "=== ACCESSIBILITY & PRIVATE DNS ==="
    echo "Accessibility: $(adb_sh 'settings get secure enabled_accessibility_services' | tr -d '\r')"
    echo "Private DNS  : $(adb_sh 'settings get global private_dns_mode' | tr -d '\r') / $(adb_sh 'settings get global private_dns_specifier' | tr -d '\r')"
    ;;
  --install-only)
    backup_state
    install_apks
    echo "Selesai (install-only). Jangan lupa reboot STB dan tunggu >90 detik untuk uji watchdog."
    ;;
  --enable-private-dns)
    echo "=== PERINGATAN STB TANPA BATERAI CMOS ==="
    echo "Jika listrik rumah padam dan jam STB reset ke tanggal lama, DNS-over-TLS AdGuard"
    echo "bisa menolak sertifikat TLS sehingga STB tampil 'Tidak ada internet'."
    echo "Jika itu terjadi, pulihkan dengan:"
    echo "  TV_HOST=$TV_HOST $0 --disable-private-dns"
    echo ""
    adb_sh "settings put global auto_time 1"
    adb_sh "settings put global private_dns_specifier dns.adguard-dns.com"
    adb_sh "settings put global private_dns_mode hostname"
    echo "Private DNS AdGuard (dns.adguard-dns.com) AKTIF."
    ;;
  --disable-private-dns)
    adb_sh "settings put global private_dns_mode opportunistic"
    adb_sh "settings put global auto_time 1"
    echo "Private DNS dikembalikan ke opportunistic (default)."
    ;;
  --restore)
    restore_box
    ;;
  default)
    backup_state
    install_apks
    apply_safe_debloat
    echo ""
    echo "Selesai! Langkah verifikasi:"
    echo "1. Tekan tombol Home di remote -> harus otomatis masuk ke CleanYourTV."
    echo "2. Buka TV Hub -> klik 'Add TV Nasional Indonesia (FTA / iptv-org)'."
    echo "3. Reboot STB dan tunggu >90 detik untuk memastikan stabil tanpa factory reset."
    echo "4. Opsional blokir iklan sistem: TV_HOST=$TV_HOST $0 --enable-private-dns"
    ;;
esac
