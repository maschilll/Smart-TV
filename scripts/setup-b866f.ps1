<#
.SYNOPSIS
  Setup Aman STB IndiHome ZTE ZXV10 B866F V1.1 (CleanYourTV Custom) untuk Windows PowerShell.
.DESCRIPTION
  Menolak men-disable launcher sistem (FLAG_SYSTEM) dan middleware ZTE agar watchdog
  ControlDevice tidak memicu FACTORY_RESET.
.EXAMPLE
  .\scripts\setup-b866f.ps1 -TvHost 192.168.1.50
  .\scripts\setup-b866f.ps1 -TvHost 192.168.1.50 -InstallOnly
  .\scripts\setup-b866f.ps1 -TvHost 192.168.1.50 -Inspect
  .\scripts\setup-b866f.ps1 -TvHost 192.168.1.50 -EnablePrivateDns
  .\scripts\setup-b866f.ps1 -TvHost 192.168.1.50 -DisablePrivateDns
  .\scripts\setup-b866f.ps1 -TvHost 192.168.1.50 -Restore
#>
param(
  [Parameter(Mandatory = $true)]
  [string]$TvHost,
  [switch]$InstallOnly,
  [switch]$Inspect,
  [switch]$EnablePrivateDns,
  [switch]$DisablePrivateDns,
  [switch]$Restore
)

$ErrorActionPreference = "Stop"

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$DistDir = Join-Path $RepoRoot "dist"
$DebloatList = Join-Path $RepoRoot "devices\zte-b866f-v1.1\debloat-safe.txt"
$BackupDir = Join-Path $RepoRoot "backup"
$HomeService = "com.gathin.tvhome/.HomeKeyService"
$PrayerPkg = "com.majnioui.tv.prayer"

$ProtectedPackages = @(
  "com.google.android.tvlauncher",
  "com.ebsproject.drawer",
  "com.control.device",
  "com.ztestb.basecomp",
  "tv.upgrade.service",
  "com.zte.TVDaemon",
  "com.zte.tv.ydaemon",
  "com.BluetoothRemote.Service",
  "com.google.android.tungsten.setupwraith",
  "com.android.tv.settings",
  "com.android.settings",
  "com.gathin.tvhome"
)

if (-not (Get-Command adb -ErrorAction SilentlyContinue)) {
  throw "adb tidak ditemukan di PATH. Instal Android Platform-Tools terlebih dahulu."
}

$Target = if ($TvHost.Contains(":")) { $TvHost } else { "${TvHost}:5555" }
Write-Host "==> Menghubungkan ke STB: $Target"
adb connect $Target | Out-Null
adb -s $Target get-state | Out-Null

function Invoke-AdbShell([string]$Cmd) {
  return (adb -s $Target shell $Cmd) -join "`n"
}

function Get-SystemHomePackages {
  $out = Invoke-AdbShell "cmd package query-activities -a android.intent.action.MAIN -c android.intent.category.HOME --brief"
  $pkgs = @()
  foreach ($line in ($out -split "`r?`n")) {
    if ($line -match '^\s*([a-zA-Z0-9._]+)/') {
      $pkg = $Matches[1]
      if ($pkg -eq "com.gathin.tvhome" -or $pkgs -contains $pkg) { continue }
      $dump = Invoke-AdbShell "dumpsys package $pkg"
      if ($dump -match 'pkgFlags=\[.*SYSTEM') {
        $pkgs += $pkg
      }
    }
  }
  return $pkgs
}

function Save-BackupState {
  New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null
  $ts = Get-Date -Format "yyyyMMdd-HHmmss"
  Write-Host "==> Menyimpan backup state ke backup\*-$ts.txt"
  (Invoke-AdbShell "pm list packages -f") | Set-Content (Join-Path $BackupDir "packages-all-$ts.txt")
  (Invoke-AdbShell "pm list packages -d") | Set-Content (Join-Path $BackupDir "packages-disabled-$ts.txt")
  (Invoke-AdbShell "settings get secure enabled_accessibility_services") | Set-Content (Join-Path $BackupDir "accessibility-$ts.txt")
  (Invoke-AdbShell "settings get global private_dns_mode; settings get global private_dns_specifier") | Set-Content (Join-Path $BackupDir "private-dns-$ts.txt")
}

function Enable-HomeService {
  Write-Host "==> Mengaktifkan Accessibility $HomeService (tanpa menimpa layanan lain)"
  $current = (Invoke-AdbShell "settings get secure enabled_accessibility_services").Trim()
  if ([string]::IsNullOrEmpty($current) -or $current -eq "null") {
    Invoke-AdbShell "settings put secure enabled_accessibility_services '$HomeService'" | Out-Null
  } elseif (":$current:" -notlike "*:$HomeService:*") {
    Invoke-AdbShell "settings put secure enabled_accessibility_services '${current}:${HomeService}'" | Out-Null
  }
  Invoke-AdbShell "settings put secure accessibility_enabled 1" | Out-Null
}

function Disable-HomeService {
  Write-Host "==> Menghapus $HomeService dari enabled_accessibility_services"
  $current = (Invoke-AdbShell "settings get secure enabled_accessibility_services").Trim()
  if ([string]::IsNullOrEmpty($current) -or $current -eq "null") { return }
  $parts = $current -split ":" | Where-Object { $_ -and $_ -ne $HomeService }
  if ($parts.Count -eq 0) {
    Invoke-AdbShell "settings delete secure enabled_accessibility_services" | Out-Null
  } else {
    $joined = $parts -join ":"
    Invoke-AdbShell "settings put secure enabled_accessibility_services '$joined'" | Out-Null
  }
}

function Install-AllApks {
  $apks = Get-ChildItem -Path $DistDir -Filter "*.apk" | Sort-Object Name
  if ($apks.Count -eq 0) { throw "Tidak ada file APK di $DistDir" }
  foreach ($apk in $apks) {
    Write-Host "==> Menginstal $($apk.Name)"
    adb -s $Target install -r -g $apk.FullName
    if ($LASTEXITCODE -ne 0) {
      adb -s $Target install -r $apk.FullName
    }
  }
  Enable-HomeService
  Write-Host "==> Memberi izin pengingat Jadwal Sholat ($PrayerPkg)"
  Invoke-AdbShell "appops set $PrayerPkg SYSTEM_ALERT_WINDOW allow" | Out-Null
  Invoke-AdbShell "appops set $PrayerPkg SCHEDULE_EXACT_ALARM allow" | Out-Null
  Write-Host "==> Membuka CleanYourTV Launcher"
  Invoke-AdbShell "am start -n com.gathin.tvhome/.MainActivity" | Out-Null
}

function Apply-SafeDebloat {
  $installed = (Invoke-AdbShell "pm list packages") -split "`r?`n" | ForEach-Object { $_ -replace '^package:', '' } | Where-Object { $_ }
  $dynProtected = Get-SystemHomePackages
  Write-Host "==> Launcher sistem (FLAG_SYSTEM) yang dilindungi:"
  if ($dynProtected.Count -eq 0) { Write-Host "    - (tidak terdeteksi tambahan)" }
  else { $dynProtected | ForEach-Object { Write-Host "    - $_" } }

  foreach ($raw in (Get-Content $DebloatList)) {
    $pkg = ($raw -replace '#.*$', '').Trim()
    if ([string]::IsNullOrEmpty($pkg)) { continue }
    if ($ProtectedPackages -contains $pkg) {
      Write-Host "SKIP (TERPROTEKSI WATCHDOG/ZTE): $pkg"
      continue
    }
    if ($dynProtected -contains $pkg) {
      Write-Host "SKIP (TERDETEKSI FLAG_SYSTEM LAUNCHER): $pkg"
      continue
    }
    if ($installed -notcontains $pkg) {
      Write-Host "SKIP (tidak terinstal): $pkg"
      continue
    }
    Write-Host "DISABLE: $pkg"
    Invoke-AdbShell "pm disable-user --user 0 $pkg" | Out-Host
  }
}

if ($Inspect) {
  Write-Host "=== INFO PERANGKAT ==="
  Write-Host "Model    : $((Invoke-AdbShell 'getprop ro.product.model').Trim())"
  Write-Host "Device   : $((Invoke-AdbShell 'getprop ro.product.device').Trim())"
  Write-Host "Android  : $((Invoke-AdbShell 'getprop ro.build.version.release').Trim()) (SDK $((Invoke-AdbShell 'getprop ro.build.version.sdk').Trim()))"
  Write-Host "Build ID : $((Invoke-AdbShell 'getprop ro.build.display.id').Trim())"
  Write-Host "=== LAUNCHER FLAG_SYSTEM (JANGAN DI-DISABLE) ==="
  Get-SystemHomePackages | ForEach-Object { Write-Host "  - $_" }
  Write-Host "=== PAKET TELKOM / USEE / INDI / ZTE / EBS ==="
  (Invoke-AdbShell "pm list packages") -split "`r?`n" | Where-Object { $_ -match 'telkom|usee|indi|zte|ebs|control\.device|setupwraith' } | Sort-Object | ForEach-Object { Write-Host "  $_" }
  Write-Host "=== ACCESSIBILITY & PRIVATE DNS ==="
  Write-Host "Accessibility: $((Invoke-AdbShell 'settings get secure enabled_accessibility_services').Trim())"
  Write-Host "Private DNS  : $((Invoke-AdbShell 'settings get global private_dns_mode').Trim()) / $((Invoke-AdbShell 'settings get global private_dns_specifier').Trim())"
  exit 0
}

if ($EnablePrivateDns) {
  Write-Warning "STB tanpa baterai CMOS: jika listrik padam dan jam reset ke tanggal lama, DNS-over-TLS AdGuard bisa menolak sertifikat sehingga tampil 'Tidak ada internet'. Pulihkan dengan: .\scripts\setup-b866f.ps1 -TvHost $TvHost -DisablePrivateDns"
  Invoke-AdbShell "settings put global auto_time 1" | Out-Null
  Invoke-AdbShell "settings put global private_dns_specifier dns.adguard-dns.com" | Out-Null
  Invoke-AdbShell "settings put global private_dns_mode hostname" | Out-Null
  Write-Host "Private DNS AdGuard (dns.adguard-dns.com) AKTIF."
  exit 0
}

if ($DisablePrivateDns) {
  Invoke-AdbShell "settings put global private_dns_mode opportunistic" | Out-Null
  Invoke-AdbShell "settings put global auto_time 1" | Out-Null
  Write-Host "Private DNS dikembalikan ke opportunistic (default)."
  exit 0
}

if ($Restore) {
  Save-BackupState
  $installed = (Invoke-AdbShell "pm list packages") -split "`r?`n" | ForEach-Object { $_ -replace '^package:', '' } | Where-Object { $_ }
  foreach ($raw in (Get-Content $DebloatList)) {
    $pkg = ($raw -replace '#.*$', '').Trim()
    if ([string]::IsNullOrEmpty($pkg)) { continue }
    if ($installed -contains $pkg) {
      Write-Host "ENABLE: $pkg"
      Invoke-AdbShell "pm enable $pkg" | Out-Null
    }
  }
  Disable-HomeService
  Invoke-AdbShell "settings put global private_dns_mode opportunistic; settings put global auto_time 1" | Out-Null
  Write-Host "Selesai restore."
  exit 0
}

Save-BackupState
Install-AllApks
if (-not $InstallOnly) {
  Apply-SafeDebloat
}
Write-Host ""
Write-Host "Selesai! Tekan tombol Home di remote, buka TV Hub untuk mengaktifkan IPTV Indonesia, lalu reboot STB dan tunggu >90 detik."
