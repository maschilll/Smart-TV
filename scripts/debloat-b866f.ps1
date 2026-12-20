#Requires -Version 5.1
<#
.SYNOPSIS
    Audit, safe non-destructive debloat, and full rollback script for ZTE ZXV10 B866F V1.1 (Android TV 14).

.DESCRIPTION
    Manages operator/IndiHome/Error 1302 bloat (Group A) and optional Google bloat (Group B) using
    non-destructive `pm disable-user --user 0` and reversible `pm enable --user 0`.

    SAFETY CRITICAL:
    Disabling BOTH system launchers (com.google.android.tvlauncher and com.ebsproject.drawer)
    triggers the com.control.device watchdog auto factory reset ~60 seconds after reboot.
    This script hard-blocks all 11 protected packages listed in PLAN.md section 2.3 and refuses
    to run Debloat unless at least one system launcher is currently enabled.

.PARAMETER Mode
    Audit (default, read-only), Debloat, or Rollback.

.PARAMETER Device
    Optional ADB target serial or IP:5555 (passed as `adb -s <Device>`).

.PARAMETER IncludeGoogleBloat
    When specified with -Mode Debloat, also targets optional Group B Google/system bloat packages.

.PARAMETER DryRun
    Prints the `pm disable-user` / `pm enable` commands that would run without modifying the STB.

.EXAMPLE
    .\scripts\debloat-b866f.ps1 -Mode Audit
.EXAMPLE
    .\scripts\debloat-b866f.ps1 -Mode Debloat -Device 192.168.1.50:5555 -DryRun
.EXAMPLE
    .\scripts\debloat-b866f.ps1 -Mode Debloat -Device 192.168.1.50:5555 -IncludeGoogleBloat
.EXAMPLE
    .\scripts\debloat-b866f.ps1 -Mode Rollback -Device 192.168.1.50:5555
#>
[CmdletBinding()]
param(
    [ValidateSet('Audit', 'Debloat', 'Rollback')]
    [string]$Mode = 'Audit',

    [string]$Device = '',

    [switch]$IncludeGoogleBloat,

    [switch]$DryRun
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

# ---------------------------------------------------------------------------
# Hardcoded Safety Lists (Source of truth: PLAN.md sections 2.3 & 7.2)
# ---------------------------------------------------------------------------
$SystemLaunchers = @(
    'com.google.android.tvlauncher',
    'com.ebsproject.drawer'
)

$ProtectedPackages = @(
    'com.google.android.tvlauncher',
    'com.ebsproject.drawer',
    'com.control.device',
    'com.ztestb.basecomp',
    'tv.upgrade.service',
    'com.zte.TVDaemon',
    'com.zte.tv.ydaemon',
    'com.BluetoothRemote.Service',
    'com.google.android.tungsten.setupwraith',
    'com.android.tv.settings',
    'com.android.webview'
)

# Group A: Default - IndiHome / Error 1302 / operator bloat
$GroupAPackages = @(
    'com.zte.iptvclient.android.stbdash',
    'com.zte.iptvclient.updateui',
    'com.itv.android.iptv.tvclient',
    'id.co.telkom.ippd.indihome.addon',
    'id.co.inovasiriset.tvms',
    'com.zte.mes.floatWin',
    'com.zte.mes.floatwinsub',
    'com.ztestb.LauncherCustomize',
    'com.ztestb.authconfig',
    'com.ztestb.sqm',
    'com.EBS.boot',
    'com.limit.NetSpeed',
    'com.yxt.memoryclean',
    'com.zte.factorytesttool'
)

# Group B: Optional (-IncludeGoogleBloat)
$GroupBPackages = @(
    'com.google.android.tvrecommendations',
    'com.google.android.videos',
    'com.google.android.play.games',
    'com.google.android.feedback',
    'com.android.tv.feedbackconsent',
    'com.google.android.marvin.talkback',
    'com.android.printspooler',
    'com.android.providers.calendar',
    'com.android.syncadapters.calendar',
    'com.android.providers.contacts'
)

$CustomLauncherPackage = 'com.b866f.customlauncher'
$WallpaperDropPath = '/sdcard/Android/data/com.b866f.customlauncher/files/wallpaper.jpg'
$ApkPathHint = 'dist/b866f-custom-tv-launcher-armeabi-v7a-universal.apk'

# Case-insensitive protected lookup set (defense-in-depth)
$ProtectedSet = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)
foreach ($p in $ProtectedPackages) {
    [void]$ProtectedSet.Add($p)
}

# Self-consistency guard: abort immediately if any target list overlaps ProtectedPackages
foreach ($candidate in @($GroupAPackages + $GroupBPackages)) {
    if ($ProtectedSet.Contains($candidate)) {
        throw "CRITICAL CONFIGURATION ERROR: Target list contains protected package '$candidate'."
    }
}

# ---------------------------------------------------------------------------
# Helper Functions (Pure PowerShell 5.1)
# ---------------------------------------------------------------------------
function Test-IsProtectedPackage {
    param([Parameter(Mandatory = $true)][string]$PackageName)
    return $ProtectedSet.Contains($PackageName)
}

function Get-AdbPrefix {
    if ([string]::IsNullOrWhiteSpace($Device)) {
        return @()
    }
    return @('-s', $Device.Trim())
}

function Format-AdbCommand {
    param([Parameter(Mandatory = $true)][string[]]$Arguments)
    $prefix = @(Get-AdbPrefix)
    $all = @('adb') + $prefix + $Arguments
    return ($all -join ' ')
}

function Invoke-Adb {
    param([Parameter(Mandatory = $true)][string[]]$Arguments)
    $prefix = @(Get-AdbPrefix)
    $allArgs = @($prefix + $Arguments)
    $prevEap = $ErrorActionPreference
    try {
        # Prevent stderr lines from native adb.exe becoming terminating errors in PS 5.1
        $ErrorActionPreference = 'Continue'
        $rawOutput = & adb @allArgs 2>&1
        $exitCode = $LASTEXITCODE
    }
    finally {
        $ErrorActionPreference = $prevEap
    }
    $lines = @()
    if ($null -ne $rawOutput) {
        $lines = @($rawOutput | Where-Object { $null -ne $_ } | ForEach-Object { $_.ToString().TrimEnd("`r") })
    }
    return [PSCustomObject]@{
        ExitCode = $exitCode
        Output   = $lines
    }
}

function Get-PackageSetFromPm {
    param([Parameter(Mandatory = $true)][string[]]$PmArgs)
    $result = Invoke-Adb -Arguments (@('shell', 'pm', 'list', 'packages') + $PmArgs)
    if ($result.ExitCode -ne 0) {
        $errText = ($result.Output -join ' ')
        throw "Failed to query packages (pm list packages $($PmArgs -join ' ')): $errText"
    }
    $set = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::Ordinal)
    foreach ($line in $result.Output) {
        $trimmed = $line.Trim()
        if ($trimmed.StartsWith('package:', [System.StringComparison]::OrdinalIgnoreCase)) {
            $pkg = $trimmed.Substring(8).Trim()
            if (-not [string]::IsNullOrWhiteSpace($pkg)) {
                [void]$set.Add($pkg)
            }
        }
    }
    return ,$set
}

function Get-PackageStatusLabel {
    param(
        [Parameter(Mandatory = $true)][string]$PackageName,
        [Parameter(Mandatory = $true)]$InstalledSet,
        [Parameter(Mandatory = $true)]$EnabledSet,
        [Parameter(Mandatory = $true)]$DisabledSet
    )
    if (-not $InstalledSet.Contains($PackageName)) {
        return 'NOT INSTALLED'
    }
    if ($DisabledSet.Contains($PackageName)) {
        return 'DISABLED'
    }
    if ($EnabledSet.Contains($PackageName)) {
        return 'ENABLED'
    }
    return 'PRESENT (UNKNOWN STATE)'
}

function Write-StatusRow {
    param(
        [Parameter(Mandatory = $true)][string]$PackageName,
        [Parameter(Mandatory = $true)][string]$Status
    )
    $color = 'Gray'
    switch ($Status) {
        'ENABLED'       { $color = 'Green' }
        'DISABLED'      { $color = 'Yellow' }
        'NOT INSTALLED' { $color = 'DarkGray' }
        default         { $color = 'Cyan' }
    }
    Write-Host ("  {0,-42} {1}" -f $PackageName, $Status) -ForegroundColor $color
}

function Get-DeviceProp {
    param([Parameter(Mandatory = $true)][string]$PropName)
    $res = Invoke-Adb -Arguments @('shell', 'getprop', $PropName)
    if ($res.ExitCode -ne 0 -or $res.Output.Count -eq 0) {
        return ''
    }
    return ($res.Output[0]).Trim()
}

function Show-FooterCommands {
    $sFlag = ''
    if (-not [string]::IsNullOrWhiteSpace($Device)) {
        $sFlag = "-s $($Device.Trim()) "
    }
    Write-Host ''
    Write-Host '========================================================================' -ForegroundColor DarkCyan
    Write-Host 'Helpful ADB Commands (Custom TV Launcher & Custom Wallpaper)' -ForegroundColor Cyan
    Write-Host '========================================================================' -ForegroundColor DarkCyan
    Write-Host "  Install / update launcher APK:" -ForegroundColor White
    Write-Host "    adb ${sFlag}install -r $ApkPathHint" -ForegroundColor Gray
    Write-Host "  Push custom wallpaper (supports .webp, .jpg, .jpeg, .png):" -ForegroundColor White
    Write-Host "    adb ${sFlag}push wallpaper.jpg $WallpaperDropPath" -ForegroundColor Gray
    Write-Host "  Launch custom launcher:" -ForegroundColor White
    Write-Host "    adb ${sFlag}shell am start -n $CustomLauncherPackage/.MainActivity" -ForegroundColor Gray
    Write-Host "  Rollback all debloated packages:" -ForegroundColor White
    if ([string]::IsNullOrWhiteSpace($Device)) {
        Write-Host "    .\scripts\debloat-b866f.ps1 -Mode Rollback" -ForegroundColor Gray
    }
    else {
        Write-Host "    .\scripts\debloat-b866f.ps1 -Mode Rollback -Device $($Device.Trim())" -ForegroundColor Gray
    }
    Write-Host ''
    Write-Host 'Reminder: Keep at least 1 system launcher enabled (com.google.android.tvlauncher' -ForegroundColor Yellow
    Write-Host 'or com.ebsproject.drawer). Use an Accessibility remapper (Button Mapper /' -ForegroundColor Yellow
    Write-Host 'tvQuickActions) if you want the physical HOME button to open TV Launcher.' -ForegroundColor Yellow
    Write-Host '========================================================================' -ForegroundColor DarkCyan
}

function Assert-AdbReady {
    $adbCmd = Get-Command adb -ErrorAction SilentlyContinue
    if ($null -eq $adbCmd) {
        Write-Error 'adb not found in PATH. Install Android Platform Tools and retry.'
        exit 1
    }

    if ([string]::IsNullOrWhiteSpace($Device)) {
        $devRes = Invoke-Adb -Arguments @('devices')
        if ($devRes.ExitCode -ne 0) {
            Write-Error ("adb devices failed: " + ($devRes.Output -join ' '))
            exit 1
        }
        $onlineDevices = @()
        foreach ($line in $devRes.Output) {
            if ($line -match '^(\S+)\s+device$') {
                $onlineDevices += $Matches[1]
            }
        }
        if ($onlineDevices.Count -eq 0) {
            Write-Error 'No authorized ADB device found. Connect via USB or run `adb connect <STB_IP>:5555`.'
            exit 1
        }
        if ($onlineDevices.Count -gt 1) {
            Write-Error ("Multiple ADB devices detected (" + ($onlineDevices -join ', ') + "). Pass -Device <serial|IP:5555>.")
            exit 1
        }
    }

    $stateRes = Invoke-Adb -Arguments @('get-state')
    $state = ''
    if ($stateRes.Output.Count -gt 0) {
        $state = ($stateRes.Output[0]).Trim()
    }
    if ($stateRes.ExitCode -ne 0 -or $state -ne 'device') {
        Write-Error "Target ADB device is not ready (state='$state'). Check connection and USB/Network debugging authorization."
        exit 1
    }
}

function Get-EnabledSystemLaunchers {
    param(
        [Parameter(Mandatory = $true)]$InstalledSet,
        [Parameter(Mandatory = $true)]$EnabledSet
    )
    $active = @()
    foreach ($launcher in $SystemLaunchers) {
        if ($InstalledSet.Contains($launcher) -and $EnabledSet.Contains($launcher)) {
            $active += $launcher
        }
    }
    return @($active)
}

# ---------------------------------------------------------------------------
# Main Execution
# ---------------------------------------------------------------------------
Write-Host '========================================================================' -ForegroundColor DarkCyan
Write-Host "ZTE ZXV10 B866F V1.1 - Safe Debloat Tool [Mode: $Mode]" -ForegroundColor Cyan
if ($DryRun) {
    Write-Host 'DRY-RUN ENABLED: No changes will be applied to the STB.' -ForegroundColor Yellow
}
Write-Host '========================================================================' -ForegroundColor DarkCyan

Assert-AdbReady

$model = Get-DeviceProp -PropName 'ro.product.model'
$devName = Get-DeviceProp -PropName 'ro.product.device'
$release = Get-DeviceProp -PropName 'ro.build.version.release'
$sdk = Get-DeviceProp -PropName 'ro.build.version.sdk'
$abis = Get-DeviceProp -PropName 'ro.product.cpu.abilist'

Write-Host ''
Write-Host 'Device Info:' -ForegroundColor White
Write-Host "  Model   : $model"
Write-Host "  Device  : $devName"
Write-Host "  Android : $release (SDK $sdk)"
Write-Host "  ABIs    : $abis"
if (-not [string]::IsNullOrWhiteSpace($devName) -and $devName -ne 'oppen') {
    Write-Host "  [NOTE] Expected ro.product.device='oppen' for B866F V1.1; detected '$devName'." -ForegroundColor Yellow
}

$installedSet = Get-PackageSetFromPm -PmArgs @('--user', '0')
$enabledSet = Get-PackageSetFromPm -PmArgs @('-e', '--user', '0')
$disabledSet = Get-PackageSetFromPm -PmArgs @('-d', '--user', '0')

if ($installedSet.Count -eq 0 -or $enabledSet.Count -eq 0) {
    Write-Error 'Package query returned empty installed/enabled list. Aborting for safety.'
    exit 1
}

$enabledLaunchers = @(Get-EnabledSystemLaunchers -InstalledSet $installedSet -EnabledSet $enabledSet)

Write-Host ''
Write-Host 'Pre-flight System Launcher Watchdog Check:' -ForegroundColor White
foreach ($launcher in $SystemLaunchers) {
    $st = Get-PackageStatusLabel -PackageName $launcher -InstalledSet $installedSet -EnabledSet $enabledSet -DisabledSet $disabledSet
    Write-StatusRow -PackageName $launcher -Status $st
}

if ($enabledLaunchers.Count -ge 1) {
    Write-Host "  [OK] $($enabledLaunchers.Count) system launcher(s) enabled: $($enabledLaunchers -join ', ')" -ForegroundColor Green
}
else {
    Write-Host '  [CRITICAL WARNING] NO system launcher is currently enabled!' -ForegroundColor Red
    Write-Host '  com.control.device watchdog may trigger FACTORY_RESET ~60s after reboot.' -ForegroundColor Red
}

if ($Mode -eq 'Audit') {
    Write-Host ''
    Write-Host 'Protected Packages (11 - NEVER DISABLE):' -ForegroundColor White
    foreach ($pkg in $ProtectedPackages) {
        $st = Get-PackageStatusLabel -PackageName $pkg -InstalledSet $installedSet -EnabledSet $enabledSet -DisabledSet $disabledSet
        Write-StatusRow -PackageName $pkg -Status $st
    }

    Write-Host ''
    Write-Host 'Group A - IndiHome / Error 1302 / Operator Bloat (Default Debloat Target):' -ForegroundColor White
    foreach ($pkg in $GroupAPackages) {
        $st = Get-PackageStatusLabel -PackageName $pkg -InstalledSet $installedSet -EnabledSet $enabledSet -DisabledSet $disabledSet
        Write-StatusRow -PackageName $pkg -Status $st
    }

    Write-Host ''
    Write-Host 'Group B - Optional Google / System Bloat (-IncludeGoogleBloat):' -ForegroundColor White
    foreach ($pkg in $GroupBPackages) {
        $st = Get-PackageStatusLabel -PackageName $pkg -InstalledSet $installedSet -EnabledSet $enabledSet -DisabledSet $disabledSet
        Write-StatusRow -PackageName $pkg -Status $st
    }

    Write-Host ''
    $customSt = Get-PackageStatusLabel -PackageName $CustomLauncherPackage -InstalledSet $installedSet -EnabledSet $enabledSet -DisabledSet $disabledSet
    Write-Host 'Custom TV Launcher Status:' -ForegroundColor White
    Write-StatusRow -PackageName $CustomLauncherPackage -Status $customSt

    $homeRes = Invoke-Adb -Arguments @('shell', 'cmd', 'package', 'resolve-activity', '--brief', '-a', 'android.intent.action.MAIN', '-c', 'android.intent.category.HOME')
    if ($homeRes.ExitCode -eq 0 -and $homeRes.Output.Count -gt 0) {
        Write-Host ''
        Write-Host 'Current Resolved HOME Activity:' -ForegroundColor White
        foreach ($line in $homeRes.Output) {
            if (-not [string]::IsNullOrWhiteSpace($line)) {
                Write-Host "  $line" -ForegroundColor Gray
            }
        }
    }

    if ($enabledLaunchers.Count -lt 1) {
        Write-Host ''
        Write-Host 'URGENT: Re-enable a system launcher before rebooting:' -ForegroundColor Red
        Write-Host "  $(Format-AdbCommand -Arguments @('shell', 'pm', 'enable', '--user', '0', 'com.google.android.tvlauncher'))" -ForegroundColor Yellow
    }

    Show-FooterCommands
    exit 0
}

if ($Mode -eq 'Debloat') {
    if ($enabledLaunchers.Count -lt 1) {
        Write-Error 'ABORTED: Neither com.google.android.tvlauncher nor com.ebsproject.drawer is enabled. Refusing to run any debloat command to prevent watchdog auto factory reset.'
        exit 1
    }

    $targets = @($GroupAPackages)
    if ($IncludeGoogleBloat) {
        $targets = @($GroupAPackages + $GroupBPackages)
    }

    Write-Host ''
    if ($IncludeGoogleBloat) {
        Write-Host 'Debloat Scope: Group A (IndiHome/operator) + Group B (Google optional)' -ForegroundColor White
    }
    else {
        Write-Host 'Debloat Scope: Group A only (pass -IncludeGoogleBloat to include Group B)' -ForegroundColor White
    }

    $disabledCount = 0
    $skippedNotInstalled = 0
    $skippedAlreadyDisabled = 0
    $blockedCount = 0
    $failedCount = 0

    foreach ($pkg in $targets) {
        if (Test-IsProtectedPackage -PackageName $pkg) {
            Write-Host "  [BLOCKED-PROTECTED] $pkg" -ForegroundColor Red
            $blockedCount++
            continue
        }
        if (-not $installedSet.Contains($pkg)) {
            Write-Host "  [SKIP-NOT-INSTALLED] $pkg" -ForegroundColor DarkGray
            $skippedNotInstalled++
            continue
        }
        if ($disabledSet.Contains($pkg)) {
            Write-Host "  [SKIP-ALREADY-DISABLED] $pkg" -ForegroundColor Yellow
            $skippedAlreadyDisabled++
            continue
        }

        $pmArgs = @('shell', 'pm', 'disable-user', '--user', '0', $pkg)
        if ($DryRun) {
            Write-Host "  [DRY-RUN] $(Format-AdbCommand -Arguments $pmArgs)" -ForegroundColor Cyan
            $disabledCount++
            continue
        }

        $res = Invoke-Adb -Arguments $pmArgs
        $outText = ($res.Output -join ' ').Trim()
        if ($res.ExitCode -eq 0 -and $outText -notmatch 'SecurityException|Exception') {
            Write-Host "  [DISABLED] $pkg ($outText)" -ForegroundColor Green
            $disabledCount++
        }
        else {
            Write-Host "  [FAILED] $pkg ($outText)" -ForegroundColor Red
            $failedCount++
        }
    }

    Write-Host ''
    Write-Host 'Debloat Summary:' -ForegroundColor White
    if ($DryRun) {
        Write-Host "  Would disable    : $disabledCount"
    }
    else {
        Write-Host "  Disabled         : $disabledCount"
    }
    Write-Host "  Already disabled : $skippedAlreadyDisabled"
    Write-Host "  Not installed    : $skippedNotInstalled"
    Write-Host "  Blocked          : $blockedCount"
    Write-Host "  Failed           : $failedCount"

    if (-not $DryRun) {
        $postEnabledSet = Get-PackageSetFromPm -PmArgs @('-e', '--user', '0')
        $postLaunchers = @(Get-EnabledSystemLaunchers -InstalledSet $installedSet -EnabledSet $postEnabledSet)
        if ($postLaunchers.Count -ge 1) {
            Write-Host "  [SAFETY CHECK OK] System launcher still enabled: $($postLaunchers -join ', ')" -ForegroundColor Green
        }
        else {
            Write-Host '  [CRITICAL] No enabled system launcher detected after debloat! Re-enable immediately!' -ForegroundColor Red
            Show-FooterCommands
            exit 1
        }
    }

    Show-FooterCommands
    if ($failedCount -gt 0) {
        exit 1
    }
    exit 0
}

if ($Mode -eq 'Rollback') {
    Write-Host ''
    Write-Host 'Rollback Scope: Group A + Group B (re-enabling all currently disabled packages)' -ForegroundColor White

    $rollbackTargets = @($GroupAPackages + $GroupBPackages)
    $enabledCount = 0
    $skippedNotInstalled = 0
    $skippedAlreadyEnabled = 0
    $failedCount = 0

    # Safety recovery: if a system launcher is installed but disabled, include it in rollback
    foreach ($launcher in $SystemLaunchers) {
        if ($installedSet.Contains($launcher) -and $disabledSet.Contains($launcher)) {
            Write-Host "  [RECOVERY] System launcher '$launcher' is DISABLED and will be re-enabled first." -ForegroundColor Yellow
            $rollbackTargets = @($launcher) + $rollbackTargets
        }
    }

    foreach ($pkg in $rollbackTargets) {
        if (-not $installedSet.Contains($pkg)) {
            Write-Host "  [SKIP-NOT-INSTALLED] $pkg" -ForegroundColor DarkGray
            $skippedNotInstalled++
            continue
        }
        if ($enabledSet.Contains($pkg) -and -not $disabledSet.Contains($pkg)) {
            Write-Host "  [SKIP-ALREADY-ENABLED] $pkg" -ForegroundColor DarkGray
            $skippedAlreadyEnabled++
            continue
        }

        $pmArgs = @('shell', 'pm', 'enable', '--user', '0', $pkg)
        if ($DryRun) {
            Write-Host "  [DRY-RUN] $(Format-AdbCommand -Arguments $pmArgs)" -ForegroundColor Cyan
            $enabledCount++
            continue
        }

        $res = Invoke-Adb -Arguments $pmArgs
        $outText = ($res.Output -join ' ').Trim()
        if ($res.ExitCode -eq 0 -and $outText -notmatch 'SecurityException|Exception') {
            Write-Host "  [ENABLED] $pkg ($outText)" -ForegroundColor Green
            $enabledCount++
        }
        else {
            Write-Host "  [FAILED] $pkg ($outText)" -ForegroundColor Red
            $failedCount++
        }
    }

    Write-Host ''
    Write-Host 'Rollback Summary:' -ForegroundColor White
    if ($DryRun) {
        Write-Host "  Would enable    : $enabledCount"
    }
    else {
        Write-Host "  Enabled         : $enabledCount"
    }
    Write-Host "  Already enabled : $skippedAlreadyEnabled"
    Write-Host "  Not installed   : $skippedNotInstalled"
    Write-Host "  Failed          : $failedCount"

    Show-FooterCommands
    if ($failedCount -gt 0) {
        exit 1
    }
    exit 0
}
