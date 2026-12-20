/* TV Launcher (ZTE ZXV10 B866F V1.1) — Vanilla ES5/ES6 Compatible Module Suite
 * Structured for clear 1:1 future porting to Kotlin/Jetpack Compose for TV.
 */
(function () {
  "use strict";

  /* ===== Constants & Verified Endpoints (PLAN.md §5) ===== */

  var API_BASE = "https://api.myquran.com/v2";
  var DEFAULT_WALLPAPER_URL = "assets/wallpaper-default.webp";
  var DEFAULT_DROP_PATH = "/sdcard/Android/data/com.b866f.customlauncher/files/wallpaper.jpg";
  var FETCH_TIMEOUT_MS = 6500;
  var CITIES_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
  var PRAYER_BANNER_DURATION_MS = 120 * 1000;
  var TOAST_DURATION_MS = 2700;
  var INPUT_GUARD_MS = 240;

  var DEFAULT_CITY = {
    id: 1108,
    name: "KOTA TANGERANG SELATAN",
    daerah: "BANTEN",
    query: "tangerang selatan"
  };

  var TANGSEL_OFFLINE_ESTIMATE = {
    tanggal: "Estimasi Offline",
    imsak: "04:03",
    subuh: "04:13",
    dzuhur: "11:54",
    ashar: "15:20",
    maghrib: "18:09",
    isya: "19:24"
  };

  var PRAYER_KEYS = [
    { key: "imsak", label: "Imsak", isSholat: false },
    { key: "subuh", label: "Subuh", isSholat: true },
    { key: "dzuhur", label: "Dzuhur", isSholat: true },
    { key: "ashar", label: "Ashar", isSholat: true },
    { key: "maghrib", label: "Maghrib", isSholat: true },
    { key: "isya", label: "Isya", isSholat: true }
  ];

  /* Verified preset IDs from PLAN.md §5.1; remaining cities resolve live via MyQuran API */
  var PRESET_CITIES = [
    { id: 1108, name: "KOTA TANGERANG SELATAN", daerah: "BANTEN", query: "tangerang selatan" },
    { id: 1107, name: "KOTA TANGERANG", daerah: "BANTEN", query: "kota tangerang" },
    { id: 1104, name: "KAB. TANGERANG", daerah: "BANTEN", query: "kab. tangerang" },
    { id: null, name: "KOTA JAKARTA PUSAT", daerah: "DKI JAKARTA", query: "jakarta pusat" },
    { id: null, name: "KOTA JAKARTA SELATAN", daerah: "DKI JAKARTA", query: "jakarta selatan" },
    { id: null, name: "KOTA JAKARTA BARAT", daerah: "DKI JAKARTA", query: "jakarta barat" },
    { id: null, name: "KOTA JAKARTA TIMUR", daerah: "DKI JAKARTA", query: "jakarta timur" },
    { id: null, name: "KOTA JAKARTA UTARA", daerah: "DKI JAKARTA", query: "jakarta utara" },
    { id: null, name: "KOTA DEPOK", daerah: "JAWA BARAT", query: "kota depok" },
    { id: null, name: "KOTA BEKASI", daerah: "JAWA BARAT", query: "kota bekasi" },
    { id: null, name: "KOTA BOGOR", daerah: "JAWA BARAT", query: "kota bogor" },
    { id: null, name: "KOTA BANDUNG", daerah: "JAWA BARAT", query: "kota bandung" },
    { id: null, name: "KOTA SEMARANG", daerah: "JAWA TENGAH", query: "kota semarang" },
    { id: null, name: "KOTA YOGYAKARTA", daerah: "DI YOGYAKARTA", query: "kota yogyakarta" },
    { id: null, name: "KOTA SURAKARTA", daerah: "JAWA TENGAH", query: "kota surakarta" },
    { id: null, name: "KOTA SURABAYA", daerah: "JAWA TIMUR", query: "kota surabaya" },
    { id: null, name: "KOTA MALANG", daerah: "JAWA TIMUR", query: "kota malang" },
    { id: null, name: "KOTA DENPASAR", daerah: "BALI", query: "kota denpasar" },
    { id: null, name: "KOTA MEDAN", daerah: "SUMATERA UTARA", query: "kota medan" },
    { id: null, name: "KOTA PADANG", daerah: "SUMATERA BARAT", query: "kota padang" },
    { id: null, name: "KOTA PEKANBARU", daerah: "RIAU", query: "kota pekanbaru" },
    { id: null, name: "KOTA PALEMBANG", daerah: "SUMATERA SELATAN", query: "kota palembang" },
    { id: null, name: "KOTA BALIKPAPAN", daerah: "KALIMANTAN TIMUR", query: "kota balikpapan" },
    { id: null, name: "KOTA MAKASSAR", daerah: "SULAWESI SELATAN", query: "kota makassar" }
  ];

  /* Verified HTTP 200 Murottal streams (PLAN.md §5.3).
   * Note: cdn.islamic.network is ONLY valid for alafasy (returns 403 for Sudais/Ghamdi).
   */
  var QARIS = [
    {
      id: "alafasy",
      shortName: "Alafasy",
      name: "Syaikh Mishary Rashid Alafasy",
      mirrors: [
        {
          label: "Utama",
          build: function (p3) {
            return "https://download.quranicaudio.com/quran/mishaari_raashid_al_3afaasee/" + p3 + ".mp3";
          }
        },
        {
          label: "Cadangan 1",
          build: function (p3) {
            return "https://cdn.mp3quran.net/audio/mishary-alafasy/r1/" + p3 + ".mp3";
          }
        },
        {
          label: "Cadangan 2",
          build: function (p3, num) {
            return "https://cdn.islamic.network/quran/audio-surah/128/ar.alafasy/" + num + ".mp3";
          }
        }
      ]
    },
    {
      id: "sudais",
      shortName: "As-Sudais",
      name: "Syaikh Abdurrahman As-Sudais",
      mirrors: [
        {
          label: "Utama",
          build: function (p3) {
            return "https://download.quranicaudio.com/quran/abdurrahmaan_as-sudays/" + p3 + ".mp3";
          }
        },
        {
          label: "Cadangan 1",
          build: function (p3) {
            return "https://cdn.mp3quran.net/audio/abdulrahman-sudais/r1/" + p3 + ".mp3";
          }
        }
      ]
    },
    {
      id: "ghamdi",
      shortName: "Al-Ghamdi",
      name: "Syaikh Saad Al-Ghamdi",
      mirrors: [
        {
          label: "Utama",
          build: function (p3) {
            return "https://download.quranicaudio.com/quran/sa3d_al-ghaamidi/complete/" + p3 + ".mp3";
          }
        },
        {
          label: "Cadangan 1",
          build: function (p3) {
            return "https://cdn.mp3quran.net/audio/saad-ghamdi/r1/" + p3 + ".mp3";
          }
        }
      ]
    }
  ];

  var MOCK_INSTALLED_APPS = [
    { name: "Button Mapper", packageName: "flar2.homebutton", isLeanback: false },
    { name: "File Manager", packageName: "com.alphainventor.filemanager", isLeanback: true },
    { name: "Google Play Store", packageName: "com.android.vending", isLeanback: true },
    { name: "Jellyfin TV", packageName: "org.jellyfin.androidtv", isLeanback: true },
    { name: "Kodi", packageName: "org.xbmc.kodi", isLeanback: true },
    { name: "Netflix", packageName: "com.netflix.ninja", isLeanback: true },
    { name: "Plex", packageName: "com.plexapp.android", isLeanback: true },
    { name: "Prime Video", packageName: "com.amazon.amazonvideo.livingroom", isLeanback: true },
    { name: "SmartTube", packageName: "com.teamsmart.videomanager.tv", isLeanback: true },
    { name: "Spotify", packageName: "com.spotify.tv.android", isLeanback: true },
    { name: "Vidio", packageName: "com.vidio.android.tv", isLeanback: true },
    { name: "VLC for Android", packageName: "org.videolan.vlc", isLeanback: true },
    { name: "YouTube", packageName: "com.google.android.youtube.tv", isLeanback: true }
  ];

  var STORAGE_KEYS = {
    city: "b866f_city",
    citiesCache: "b866f_cities_cache",
    prayerPrefix: "b866f_prayer_",
    prayerLastPrefix: "b866f_prayer_last_",
    hijriPrefix: "b866f_hijri_",
    screensaverMin: "b866f_screensaver_min",
    murottalQari: "b866f_murottal_qari",
    murottalLastSurah: "b866f_murottal_last_surah"
  };

  /* ===== Helpers ===== */

  function $(id) {
    return document.getElementById(id);
  }

  function pad2(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function pad3(n) {
    if (n < 10) return "00" + n;
    if (n < 100) return "0" + n;
    return String(n);
  }

  function formatDateKey(date) {
    return date.getFullYear() + "-" + pad2(date.getMonth() + 1) + "-" + pad2(date.getDate());
  }

  function formatMonthKey(date) {
    return date.getFullYear() + "-" + pad2(date.getMonth() + 1);
  }

  function formatDuration(sec) {
    if (!Number.isFinite(sec) || sec < 0) return "00:00";
    var total = Math.floor(sec);
    var m = Math.floor(total / 60);
    var s = total % 60;
    return pad2(m) + ":" + pad2(s);
  }

  function parseHmToMinutes(hm) {
    if (!hm || typeof hm !== "string") return null;
    var match = hm.trim().match(/^(\d{1,2}):(\d{2})/);
    if (!match) return null;
    var h = parseInt(match[1], 10);
    var m = parseInt(match[2], 10);
    if (h < 0 || h > 23 || m < 0 || m > 59) return null;
    return h * 60 + m;
  }

  function normalizeTimeText(hm) {
    if (!hm || typeof hm !== "string") return "--:--";
    var match = hm.trim().match(/^(\d{1,2}):(\d{2})/);
    if (!match) return "--:--";
    return pad2(parseInt(match[1], 10)) + ":" + match[2];
  }

  function safeFetchJson(url) {
    var controller = typeof AbortController === "function" ? new AbortController() : null;
    var timerId = null;
    if (controller) {
      timerId = setTimeout(function () {
        controller.abort();
      }, FETCH_TIMEOUT_MS);
    }
    return fetch(url, controller ? { signal: controller.signal } : undefined)
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .finally(function () {
        if (timerId !== null) clearTimeout(timerId);
      });
  }

  function setCssBgUrl(el, rawUrl) {
    if (!el) return;
    var escaped = String(rawUrl).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    el.style.backgroundImage = 'url("' + escaped + '")';
  }

  /* ===== Storage Module (DataStore / SharedPreferences) ===== */

  var Storage = {
    getRaw: function (key) {
      try {
        return localStorage.getItem(key);
      } catch (_err) {
        return null;
      }
    },
    setRaw: function (key, value) {
      try {
        localStorage.setItem(key, String(value));
        return true;
      } catch (_err) {
        return false;
      }
    },
    getJson: function (key, fallback) {
      var raw = this.getRaw(key);
      if (!raw) return fallback;
      try {
        return JSON.parse(raw);
      } catch (_err) {
        return fallback;
      }
    },
    setJson: function (key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
      } catch (_err) {
        return false;
      }
    }
  };

  /* ===== Toast Module (Top-Center so App Cards Stay Clear) ===== */

  var Toast = {
    timer: null,
    show: function (message, durationMs) {
      var el = $("toast");
      if (!el) return;
      el.textContent = message;
      el.hidden = false;
      if (this.timer !== null) clearTimeout(this.timer);
      this.timer = setTimeout(function () {
        el.hidden = true;
        Toast.timer = null;
      }, durationMs || TOAST_DURATION_MS);
    }
  };

  /* ===== BridgeAdapter Module (PLAN.md §6.1 Contract) ===== */

  var BridgeAdapter = {
    hasNative: function () {
      return typeof window.AndroidBridge !== "undefined" && window.AndroidBridge !== null;
    },

    launchApp: function (packageCsv, displayLabel) {
      if (this.hasNative() && typeof window.AndroidBridge.launchApp === "function") {
        try {
          var ok = Boolean(window.AndroidBridge.launchApp(String(packageCsv)));
          if (!ok) {
            Toast.show((displayLabel || packageCsv) + " belum terpasang di STB");
          }
          return ok;
        } catch (_err) {
          Toast.show("Gagal membuka " + (displayLabel || packageCsv));
          return false;
        }
      }
      var primaryPkg = String(packageCsv).split(",")[0];
      Toast.show("[Preview] Membuka " + (displayLabel || primaryPkg) + " (" + primaryPkg + ")");
      return true;
    },

    openSettings: function () {
      if (this.hasNative() && typeof window.AndroidBridge.openSettings === "function") {
        try {
          var ok = Boolean(window.AndroidBridge.openSettings());
          if (!ok) Toast.show("Pengaturan Android TV tidak tersedia");
          return ok;
        } catch (_err) {
          Toast.show("Gagal membuka Pengaturan Android TV");
          return false;
        }
      }
      Toast.show("[Preview] Membuka Pengaturan Android TV (Settings.ACTION_SETTINGS)");
      return true;
    },

    isAppInstalled: function (packageCsv) {
      if (this.hasNative() && typeof window.AndroidBridge.isAppInstalled === "function") {
        try {
          return Boolean(window.AndroidBridge.isAppInstalled(String(packageCsv)));
        } catch (_err) {
          return false;
        }
      }
      return true;
    },

    getInstalledApps: function () {
      if (this.hasNative() && typeof window.AndroidBridge.getInstalledApps === "function") {
        try {
          var raw = window.AndroidBridge.getInstalledApps();
          var parsed = JSON.parse(raw || "[]");
          if (Array.isArray(parsed)) return parsed;
        } catch (_err) {
          return [];
        }
      }
      return MOCK_INSTALLED_APPS.slice().sort(function (a, b) {
        return a.name.localeCompare(b.name, "id");
      });
    },

    getCustomWallpaperUrl: function () {
      if (this.hasNative() && typeof window.AndroidBridge.getCustomWallpaperUrl === "function") {
        try {
          return String(window.AndroidBridge.getCustomWallpaperUrl() || "");
        } catch (_err) {
          return "";
        }
      }
      return "";
    },

    pickCustomWallpaper: function () {
      if (this.hasNative() && typeof window.AndroidBridge.pickCustomWallpaper === "function") {
        try {
          var ok = Boolean(window.AndroidBridge.pickCustomWallpaper());
          if (!ok) {
            Toast.show("File picker tidak tersedia di STB. Gunakan adb push ke folder Drop.");
          }
          return ok;
        } catch (_err) {
          Toast.show("Gagal membuka file picker STB");
          return false;
        }
      }
      Toast.show("[Preview] Membuka pemilih gambar lokal browser");
      var input = $("wallpaper-file-input");
      if (input) input.click();
      return true;
    },

    resetCustomWallpaper: function () {
      if (this.hasNative() && typeof window.AndroidBridge.resetCustomWallpaper === "function") {
        try {
          return Boolean(window.AndroidBridge.resetCustomWallpaper());
        } catch (_err) {
          return false;
        }
      }
      return true;
    },

    getWallpaperDropPath: function () {
      if (this.hasNative() && typeof window.AndroidBridge.getWallpaperDropPath === "function") {
        try {
          return String(window.AndroidBridge.getWallpaperDropPath() || DEFAULT_DROP_PATH);
        } catch (_err) {
          return DEFAULT_DROP_PATH;
        }
      }
      return DEFAULT_DROP_PATH;
    },

    getDeviceInfo: function () {
      if (this.hasNative() && typeof window.AndroidBridge.getDeviceInfo === "function") {
        try {
          var info = JSON.parse(window.AndroidBridge.getDeviceInfo() || "{}");
          if (info && typeof info === "object") return info;
        } catch (_err) {
          /* fallback below */
        }
      }
      return {
        model: "ZXV10 B866F V1.1 (Preview Browser)",
        manufacturer: "ZTE Corporation",
        device: "oppen",
        androidRelease: "14",
        sdkInt: 34,
        supportedAbis: ["armeabi-v7a"]
      };
    }
  };

  /* ===== WallpaperService Module ===== */

  var WallpaperService = {
    currentUrl: "",
    sourceKind: "default",
    browserObjectUrl: null,

    apply: function (url, kind) {
      var layer = $("wallpaper-layer");
      if (url && String(url).trim().length > 0) {
        this.currentUrl = String(url).trim();
        this.sourceKind = kind || "custom";
        setCssBgUrl(layer, this.currentUrl);
      } else {
        this.currentUrl = "";
        this.sourceKind = "default";
        setCssBgUrl(layer, DEFAULT_WALLPAPER_URL);
      }
      this.renderStatus();
    },

    revokeBrowserPreview: function () {
      if (this.browserObjectUrl) {
        try {
          URL.revokeObjectURL(this.browserObjectUrl);
        } catch (_err) {
          /* ignore */
        }
        this.browserObjectUrl = null;
      }
    },

    syncFromBridge: function (notifyIfEmpty) {
      var url = BridgeAdapter.getCustomWallpaperUrl();
      if (url) {
        this.revokeBrowserPreview();
        this.apply(url, "custom-stb");
        return true;
      }
      if (!this.browserObjectUrl) {
        this.apply("", "default");
      }
      if (notifyIfEmpty) {
        Toast.show(
          BridgeAdapter.hasNative()
            ? "Belum ada wallpaper custom di folder Drop"
            : "[Preview] Tidak ada wallpaper native — menampilkan wallpaper bawaan"
        );
      }
      return false;
    },

    handleBrowserFile: function (file) {
      if (!file || !file.type || file.type.indexOf("image/") !== 0) {
        Toast.show("Pilih file gambar yang valid");
        return;
      }
      this.revokeBrowserPreview();
      this.browserObjectUrl = URL.createObjectURL(file);
      this.apply(this.browserObjectUrl, "custom-browser");
      Toast.show("Wallpaper preview diterapkan: " + file.name);
    },

    reset: function () {
      this.revokeBrowserPreview();
      BridgeAdapter.resetCustomWallpaper();
      this.apply("", "default");
      Toast.show("Wallpaper dikembalikan ke bawaan");
    },

    renderStatus: function () {
      var settingsVal = $("settings-wallpaper-value");
      var activeLabel = $("wallpaper-active-label");
      var dropEl = $("wallpaper-drop-path");
      var shortText = "Bawaan";
      var longText = "Wallpaper Bawaan (Aerial Night Mountain)";
      if (this.sourceKind === "custom-stb") {
        shortText = "Custom STB";
        longText = "Wallpaper Custom Aktif (STB)";
      } else if (this.sourceKind === "custom-browser") {
        shortText = "Preview Lokal";
        longText = "Wallpaper Custom Aktif (Preview Lokal Browser)";
      }
      if (settingsVal) settingsVal.textContent = shortText;
      if (activeLabel) activeLabel.textContent = longText;
      if (dropEl) dropEl.textContent = BridgeAdapter.getWallpaperDropPath();
    }
  };

  /* ===== ClockAndCalendar Module ===== */

  var ClockAndCalendar = {
    lastDateKey: "",
    hijriText: "",
    gregorianText: "",
    hijriFetcherToken: 0,
    gregorianFmt: null,
    hijriFmt: null,

    initFormatters: function () {
      try {
        this.gregorianFmt = new Intl.DateTimeFormat("id-ID", {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric"
        });
      } catch (_err) {
        this.gregorianFmt = null;
      }
      try {
        this.hijriFmt = new Intl.DateTimeFormat("id-ID-u-ca-islamic-umalqura", {
          day: "numeric",
          month: "long",
          year: "numeric"
        });
      } catch (_err1) {
        try {
          this.hijriFmt = new Intl.DateTimeFormat("id-ID-u-ca-islamic", {
            day: "numeric",
            month: "long",
            year: "numeric"
          });
        } catch (_err2) {
          this.hijriFmt = null;
        }
      }
    },

    formatGregorian: function (date) {
      if (this.gregorianFmt) {
        try {
          return this.gregorianFmt.format(date);
        } catch (_err) {
          /* fallback below */
        }
      }
      var days = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
      var months = [
        "Januari", "Februari", "Maret", "April", "Mei", "Juni",
        "Juli", "Agustus", "September", "Oktober", "November", "Desember"
      ];
      return days[date.getDay()] + ", " + date.getDate() + " " + months[date.getMonth()] + " " + date.getFullYear();
    },

    formatOfflineHijri: function (date) {
      if (this.hijriFmt) {
        try {
          var raw = this.hijriFmt.format(date);
          return /\bH\b/.test(raw) ? raw : raw + " H";
        } catch (_err) {
          /* fallback below */
        }
      }
      return "Kalender Hijriah";
    },

    syncHijri: function (date) {
      var dateKey = formatDateKey(date);
      var cacheKey = STORAGE_KEYS.hijriPrefix + dateKey;
      var cached = Storage.getRaw(cacheKey);
      if (cached) {
        this.hijriText = cached;
        this.renderDates();
        return;
      }

      this.hijriText = this.formatOfflineHijri(date);
      this.renderDates();

      var token = ++this.hijriFetcherToken;
      safeFetchJson(API_BASE + "/cal/hijr/" + dateKey)
        .then(function (json) {
          if (token !== ClockAndCalendar.hijriFetcherToken) return;
          if (json && json.status && json.data && Array.isArray(json.data.date) && json.data.date[1]) {
            var formatted = String(json.data.date[1]);
            Storage.setRaw(cacheKey, formatted);
            ClockAndCalendar.hijriText = formatted;
            ClockAndCalendar.renderDates();
          }
        })
        .catch(function () {
          /* Keep offline Intl Hijri date silently */
        });
    },

    renderDates: function () {
      var gEl = $("date-gregorian");
      var hEl = $("date-hijri");
      var ssEl = $("ss-dates");
      if (gEl) gEl.textContent = this.gregorianText;
      if (hEl) hEl.textContent = this.hijriText;
      if (ssEl) ssEl.textContent = this.gregorianText + "  ·  " + this.hijriText;
    },

    tick: function (forceDateRefresh) {
      var now = new Date();
      var hm = pad2(now.getHours()) + ":" + pad2(now.getMinutes());
      var sec = ":" + pad2(now.getSeconds());

      var hmEl = $("clock-hm");
      var secEl = $("clock-sec");
      var ssHm = $("ss-clock-hm");
      var ssSec = $("ss-clock-sec");
      if (hmEl) hmEl.textContent = hm;
      if (secEl) secEl.textContent = sec;
      if (ssHm) ssHm.textContent = hm;
      if (ssSec) ssSec.textContent = sec;

      var dateKey = formatDateKey(now);
      if (forceDateRefresh || dateKey !== this.lastDateKey) {
        this.lastDateKey = dateKey;
        this.gregorianText = this.formatGregorian(now);
        this.syncHijri(now);
        PrayerService.syncForDate(now, false);
      }

      PrayerService.updateCountdown(now);
    }
  };

  /* ===== PrayerService Module (Kemenag RI / MyQuran v2) ===== */

  var PrayerService = {
    city: DEFAULT_CITY,
    schedule: null,
    isEstimate: false,
    syncToken: 0,
    lastTriggeredKey: "",
    activeBannerPrayer: null,
    bannerUntil: 0,
    citiesList: [],
    citiesLoadedFromApi: false,

    loadSavedCity: function () {
      var saved = Storage.getJson(STORAGE_KEYS.city, null);
      if (saved && saved.name) {
        this.city = saved;
      } else {
        this.city = {
          id: DEFAULT_CITY.id,
          name: DEFAULT_CITY.name,
          daerah: DEFAULT_CITY.daerah,
          query: DEFAULT_CITY.query
        };
      }
      this.renderCityLabels();
    },

    saveCity: function (cityObj) {
      this.city = {
        id: cityObj.id,
        name: String(cityObj.name || "").toUpperCase(),
        daerah: cityObj.daerah || "",
        query: cityObj.query || String(cityObj.name || "").toLowerCase()
      };
      Storage.setJson(STORAGE_KEYS.city, this.city);
      this.renderCityLabels();
      this.syncForDate(new Date(), true);
    },

    renderCityLabels: function () {
      var label = this.city.name || DEFAULT_CITY.name;
      var cityEl = $("prayer-city");
      var ssCity = $("ss-prayer-city");
      var settingsVal = $("settings-city-value");
      if (cityEl) cityEl.textContent = label;
      if (ssCity) ssCity.textContent = label;
      if (settingsVal) settingsVal.textContent = label;
    },

    findDayInMonthlyArray: function (days, dateKey) {
      if (!Array.isArray(days)) return null;
      for (var i = 0; i < days.length; i++) {
        if (days[i] && days[i].date === dateKey) return days[i];
      }
      return null;
    },

    applySchedule: function (jadwal, isEstimate) {
      this.schedule = jadwal;
      this.isEstimate = Boolean(isEstimate);
      var srcEl = $("prayer-source");
      if (srcEl) srcEl.hidden = !this.isEstimate;

      for (var i = 0; i < PRAYER_KEYS.length; i++) {
        var pk = PRAYER_KEYS[i].key;
        var itemEl = document.querySelector('.prayer-item[data-prayer="' + pk + '"] .prayer-time');
        if (itemEl) {
          itemEl.textContent = normalizeTimeText(jadwal ? jadwal[pk] : "");
        }
      }
      this.updateCountdown(new Date());
    },

    /* Fallback order (PLAN.md §5.1): Today monthly cache -> Monthly API -> Daily API -> Last valid cache -> Tangsel offline estimate */
    syncForDate: function (date, forceRefresh) {
      var cityId = this.city.id || DEFAULT_CITY.id;
      var dateKey = formatDateKey(date);
      var monthKey = formatMonthKey(date);
      var year = date.getFullYear();
      var mm = pad2(date.getMonth() + 1);
      var dd = pad2(date.getDate());
      var monthlyCacheKey = STORAGE_KEYS.prayerPrefix + cityId + "_" + monthKey;
      var lastCacheKey = STORAGE_KEYS.prayerLastPrefix + cityId;

      if (!forceRefresh) {
        var cachedMonth = Storage.getJson(monthlyCacheKey, null);
        var todayCached = this.findDayInMonthlyArray(cachedMonth, dateKey);
        if (todayCached) {
          Storage.setJson(lastCacheKey, todayCached);
          this.applySchedule(todayCached, false);
          return;
        }
      }

      /* Paint last valid cache or offline estimate immediately while syncing */
      var lastValid = Storage.getJson(lastCacheKey, null);
      if (lastValid) {
        this.applySchedule(lastValid, false);
      } else {
        this.applySchedule(TANGSEL_OFFLINE_ESTIMATE, true);
      }

      var token = ++this.syncToken;
      var monthlyUrl = API_BASE + "/sholat/jadwal/" + cityId + "/" + year + "/" + mm;
      var dailyUrl = monthlyUrl + "/" + dd;

      safeFetchJson(monthlyUrl)
        .then(function (json) {
          if (token !== PrayerService.syncToken) return;
          var list = json && json.status && json.data && Array.isArray(json.data.jadwal)
            ? json.data.jadwal
            : null;
          if (!list || list.length === 0) throw new Error("Monthly payload empty");
          Storage.setJson(monthlyCacheKey, list);
          var todayEntry = PrayerService.findDayInMonthlyArray(list, dateKey) || list[0];
          Storage.setJson(lastCacheKey, todayEntry);
          PrayerService.applySchedule(todayEntry, false);
        })
        .catch(function () {
          if (token !== PrayerService.syncToken) return;
          safeFetchJson(dailyUrl)
            .then(function (json) {
              if (token !== PrayerService.syncToken) return;
              var entry = json && json.status && json.data && json.data.jadwal ? json.data.jadwal : null;
              if (!entry) throw new Error("Daily payload empty");
              Storage.setJson(lastCacheKey, entry);
              PrayerService.applySchedule(entry, false);
            })
            .catch(function () {
              if (token !== PrayerService.syncToken) return;
              var fallbackLast = Storage.getJson(lastCacheKey, null);
              if (fallbackLast) {
                PrayerService.applySchedule(fallbackLast, false);
              } else {
                PrayerService.applySchedule(TANGSEL_OFFLINE_ESTIMATE, true);
              }
            });
        });
    },

    updateCountdown: function (now) {
      if (!this.schedule) return;
      var nowMs = now.getTime();
      var nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
      var dateKey = formatDateKey(now);

      /* Check if a prayer time hit 00:00 (exact minute start) -> calm visual banner for ~2 min */
      for (var t = 0; t < PRAYER_KEYS.length; t++) {
        var entry = PRAYER_KEYS[t];
        var mins = parseHmToMinutes(this.schedule[entry.key]);
        if (mins === null) continue;
        var diffSec = nowSec - mins * 60;
        var triggerKey = dateKey + "_" + entry.key;
        if (diffSec >= 0 && diffSec <= 5 && this.lastTriggeredKey !== triggerKey) {
          this.lastTriggeredKey = triggerKey;
          this.activeBannerPrayer = entry.key;
          this.bannerUntil = nowMs + PRAYER_BANNER_DURATION_MS;
          var bannerText = entry.isSholat
            ? "Waktunya Sholat " + entry.label + " · " + normalizeTimeText(this.schedule[entry.key])
            : "Waktu " + entry.label + " · " + normalizeTimeText(this.schedule[entry.key]);
          var btEl = $("prayer-banner-text");
          if (btEl) btEl.textContent = bannerText;
        }
      }

      var bannerEl = $("prayer-banner");
      var showBanner = nowMs < this.bannerUntil && !FocusManager.isOverlayOpen();
      if (bannerEl) bannerEl.hidden = !showBanner;
      if (nowMs >= this.bannerUntil) {
        this.activeBannerPrayer = null;
      }

      /* Find next upcoming prayer */
      var nextItem = null;
      var remainSec = 0;
      for (var i = 0; i < PRAYER_KEYS.length; i++) {
        var item = PRAYER_KEYS[i];
        var m = parseHmToMinutes(this.schedule[item.key]);
        if (m === null) continue;
        var targetSec = m * 60;
        if (targetSec > nowSec) {
          nextItem = item;
          remainSec = targetSec - nowSec;
          break;
        }
      }
      if (!nextItem) {
        nextItem = PRAYER_KEYS[0];
        var tomorrowFirst = parseHmToMinutes(this.schedule[nextItem.key]);
        remainSec = tomorrowFirst !== null ? (86400 - nowSec + tomorrowFirst * 60) : 0;
      }

      var h = Math.floor(remainSec / 3600);
      var mn = Math.floor((remainSec % 3600) / 60);
      var sc = remainSec % 60;
      var timerStr = "-" + pad2(h) + ":" + pad2(mn) + ":" + pad2(sc);

      var npName = $("next-prayer-name");
      var npTimer = $("next-prayer-timer");
      var ssLabel = $("ss-prayer-label");
      var ssTimer = $("ss-prayer-timer");
      if (npName) npName.textContent = nextItem.label;
      if (npTimer) npTimer.textContent = timerStr;
      if (ssLabel) ssLabel.textContent = "Menuju " + nextItem.label + " (" + normalizeTimeText(this.schedule[nextItem.key]) + ")";
      if (ssTimer) ssTimer.textContent = timerStr;

      var items = document.querySelectorAll(".prayer-item");
      for (var j = 0; j < items.length; j++) {
        var key = items[j].getAttribute("data-prayer");
        items[j].classList.toggle("is-next", key === nextItem.key && key !== this.activeBannerPrayer);
        items[j].classList.toggle("is-active-prayer", key === this.activeBannerPrayer);
      }
    },

    getDisplayCities: function () {
      var cached = Storage.getJson(STORAGE_KEYS.citiesCache, null);
      if (cached && Array.isArray(cached.items) && cached.items.length > 0 &&
          (Date.now() - (cached.savedAt || 0) < CITIES_CACHE_TTL_MS)) {
        this.citiesList = cached.items;
        this.citiesLoadedFromApi = true;
        return this.citiesList;
      }
      if (this.citiesList.length > 0) return this.citiesList;
      return PRESET_CITIES;
    },

    syncAllCities: function (onDone) {
      var statusEl = $("city-status-text");
      if (statusEl) statusEl.textContent = "Mengambil daftar kota resmi Kemenag RI...";
      safeFetchJson(API_BASE + "/sholat/kota/semua")
        .then(function (json) {
          var raw = json && json.status && Array.isArray(json.data) ? json.data : null;
          if (!raw || raw.length === 0) throw new Error("Empty city list");
          var mapped = raw.map(function (c) {
            return {
              id: Number(c.id),
              name: String(c.lokasi || "").toUpperCase(),
              daerah: "",
              query: String(c.lokasi || "").toLowerCase()
            };
          });
          /* Pin Kota Tangerang Selatan (1108) first, then other Kota Tangerang entries */
          mapped.sort(function (a, b) {
            if (a.id === 1108) return -1;
            if (b.id === 1108) return 1;
            if (a.id === 1107) return -1;
            if (b.id === 1107) return 1;
            if (a.id === 1104) return -1;
            if (b.id === 1104) return 1;
            return a.name.localeCompare(b.name, "id");
          });
          PrayerService.citiesList = mapped;
          PrayerService.citiesLoadedFromApi = true;
          Storage.setJson(STORAGE_KEYS.citiesCache, { savedAt: Date.now(), items: mapped });
          if (statusEl) statusEl.textContent = mapped.length + " kota Kemenag RI tersimpan offline (30 hari)";
          if (typeof onDone === "function") onDone(true, mapped);
        })
        .catch(function () {
          if (statusEl) statusEl.textContent = "Gagal memuat API — menampilkan daftar kota utama";
          if (typeof onDone === "function") onDone(false, PrayerService.getDisplayCities());
        });
    },

    selectCityCandidate: function (candidate, onApplied) {
      if (candidate.id !== null && typeof candidate.id === "number" && !Number.isNaN(candidate.id)) {
        this.saveCity(candidate);
        Toast.show("Kota jadwal sholat: " + candidate.name);
        if (typeof onApplied === "function") onApplied(true);
        return;
      }
      /* Resolve missing ID authoritatively from MyQuran search endpoint */
      var q = encodeURIComponent(candidate.query || candidate.name);
      Toast.show("Mencari ID Kemenag untuk " + candidate.name + "...");
      safeFetchJson(API_BASE + "/sholat/kota/cari/" + q)
        .then(function (json) {
          var matches = json && json.status && Array.isArray(json.data) ? json.data : [];
          if (!matches.length) throw new Error("Not found");
          var chosen = matches[0];
          PrayerService.saveCity({
            id: Number(chosen.id),
            name: String(chosen.lokasi || candidate.name).toUpperCase(),
            daerah: candidate.daerah || "",
            query: candidate.query || candidate.name
          });
          Toast.show("Kota jadwal sholat: " + PrayerService.city.name);
          if (typeof onApplied === "function") onApplied(true);
        })
        .catch(function () {
          Toast.show("Perlu koneksi internet untuk mengambil ID kota ini");
          if (typeof onApplied === "function") onApplied(false);
        });
    }
  };

  /* ===== MurottalApp Module (Manual Play, Auto-Stop on Exit, Verified Mirrors) ===== */

  var MurottalApp = {
    meta: null,
    surahByNum: {},
    audio: null,
    activeTab: "featured",
    selectedJuz: null,
    qariId: "alafasy",
    queue: [],
    queueLabel: "",
    queueIndex: -1,
    currentSurahNum: 1,
    mirrorIndex: 0,
    isPlaying: false,
    isLoading: false,
    loadToken: 0,

    init: function () {
      this.meta = window.QURAN_META || { SURAHS: [], JUZ: [], FEATURED_SURAHS: [] };
      this.surahByNum = {};
      for (var i = 0; i < this.meta.SURAHS.length; i++) {
        var s = this.meta.SURAHS[i];
        this.surahByNum[s.number] = s;
      }

      var savedQari = Storage.getRaw(STORAGE_KEYS.murottalQari);
      if (savedQari && this.getQariById(savedQari)) {
        this.qariId = savedQari;
      }
      var savedSurah = parseInt(Storage.getRaw(STORAGE_KEYS.murottalLastSurah) || "1", 10);
      if (this.surahByNum[savedSurah]) {
        this.currentSurahNum = savedSurah;
      }
      this.queue = this.meta.FEATURED_SURAHS.slice();
      this.queueLabel = "Surah Pilihan";
      this.queueIndex = Math.max(0, this.queue.indexOf(this.currentSurahNum));

      this.audio = $("murottal-audio");
      this.bindAudioEvents();
      this.updateControlStates();
      this.renderPlayerInfo("Siap diputar", "Server: Siap");
    },

    getQariById: function (id) {
      for (var i = 0; i < QARIS.length; i++) {
        if (QARIS[i].id === id) return QARIS[i];
      }
      return null;
    },

    getActiveQari: function () {
      return this.getQariById(this.qariId) || QARIS[0];
    },

    bindAudioEvents: function () {
      var self = this;
      var audio = this.audio;
      if (!audio) return;

      audio.addEventListener("playing", function () {
        if (!self.audio.src) return;
        self.isPlaying = true;
        self.isLoading = false;
        self.updatePlayIcons();
        var qari = self.getActiveQari();
        var mirror = qari.mirrors[self.mirrorIndex];
        self.renderPlayerInfo("Memutar", "Server: " + (mirror ? mirror.label : "Aktif"));
      });

      audio.addEventListener("pause", function () {
        if (self.isLoading) return;
        self.isPlaying = false;
        self.updatePlayIcons();
        if (audio.currentTime > 0 && !audio.ended) {
          self.setStatusText("Dijeda");
        }
      });

      audio.addEventListener("timeupdate", function () {
        self.updateProgress();
      });

      audio.addEventListener("loadedmetadata", function () {
        self.updateProgress();
      });

      audio.addEventListener("ended", function () {
        self.isPlaying = false;
        self.updatePlayIcons();
        if (self.queue.length > 0 && self.queueIndex < self.queue.length - 1) {
          self.next();
        } else {
          self.setStatusText("Selesai");
        }
      });

      audio.addEventListener("error", function () {
        if (!audio.getAttribute("src")) return;
        var token = self.loadToken;
        var qari = self.getActiveQari();
        if (self.mirrorIndex + 1 < qari.mirrors.length) {
          self.mirrorIndex += 1;
          self.startStreamForToken(self.currentSurahNum, self.mirrorIndex, token);
        } else {
          self.isPlaying = false;
          self.isLoading = false;
          self.updatePlayIcons();
          self.renderPlayerInfo("Gagal memuat audio", "Server: Gagal");
          Toast.show("Semua server audio gagal untuk Surah " + self.currentSurahNum);
        }
      });
    },

    updatePlayIcons: function () {
      var iconPlay = $("icon-play");
      var iconPause = $("icon-pause");
      if (iconPlay) iconPlay.hidden = this.isPlaying;
      if (iconPause) iconPause.hidden = !this.isPlaying;
    },

    setStatusText: function (text) {
      var el = $("player-status");
      if (el) el.textContent = text;
    },

    updateProgress: function () {
      var audio = this.audio;
      if (!audio) return;
      var cur = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
      var dur = Number.isFinite(audio.duration) ? audio.duration : 0;
      var pct = dur > 0 ? Math.min(100, (cur / dur) * 100) : 0;
      var curEl = $("player-time-current");
      var durEl = $("player-time-duration");
      var fillEl = $("player-progress-fill");
      if (curEl) curEl.textContent = formatDuration(cur);
      if (durEl) durEl.textContent = formatDuration(dur);
      if (fillEl) fillEl.style.width = pct.toFixed(1) + "%";
    },

    renderPlayerInfo: function (statusText, serverText) {
      var surah = this.surahByNum[this.currentSurahNum];
      var qari = this.getActiveQari();
      var titleEl = $("player-surah-title");
      var arabicEl = $("player-surah-arabic");
      var qariEl = $("player-qari-name");
      var srvEl = $("player-server-badge");
      var qInfoEl = $("player-queue-info");

      if (surah) {
        if (titleEl) titleEl.textContent = surah.number + ". " + surah.name + " (" + surah.ayahs + " ayat)";
        if (arabicEl) arabicEl.textContent = surah.arabic;
      } else {
        if (titleEl) titleEl.textContent = "Pilih surah untuk diputar";
        if (arabicEl) arabicEl.textContent = "";
      }
      if (qariEl) qariEl.textContent = qari.name;
      if (srvEl && serverText) srvEl.textContent = serverText;
      if (statusText) this.setStatusText(statusText);
      if (qInfoEl) {
        if (this.queue.length > 0 && this.queueIndex >= 0) {
          qInfoEl.textContent = "· " + this.queueLabel + " (" + (this.queueIndex + 1) + "/" + this.queue.length + ")";
        } else {
          qInfoEl.textContent = "";
        }
      }
    },

    updateControlStates: function () {
      var tabBtns = document.querySelectorAll("#murottal-tabs .seg-btn");
      for (var i = 0; i < tabBtns.length; i++) {
        var tab = tabBtns[i].getAttribute("data-tab");
        var active = tab === this.activeTab;
        tabBtns[i].classList.toggle("is-selected", active);
        tabBtns[i].setAttribute("aria-selected", active ? "true" : "false");
      }
      var qariBtns = document.querySelectorAll("#murottal-qaris .seg-btn");
      for (var j = 0; j < qariBtns.length; j++) {
        var qid = qariBtns[j].getAttribute("data-qari");
        qariBtns[j].classList.toggle("is-selected", qid === this.qariId);
      }
    },

    highlightPlayingCards: function () {
      var cards = document.querySelectorAll("#murottal-content .surah-card");
      for (var i = 0; i < cards.length; i++) {
        var num = parseInt(cards[i].getAttribute("data-surah-num"), 10);
        cards[i].classList.toggle("is-playing", num === this.currentSurahNum && (this.isPlaying || this.isLoading));
      }
      var juzCards = document.querySelectorAll("#murottal-content .juz-card");
      for (var j = 0; j < juzCards.length; j++) {
        var jNum = parseInt(juzCards[j].getAttribute("data-juz-num"), 10);
        juzCards[j].classList.toggle("is-playing", this.selectedJuz === jNum && (this.isPlaying || this.isLoading));
      }
    },

    startStreamForToken: function (surahNum, mirrorIdx, token) {
      if (token !== this.loadToken || !this.audio) return;
      var qari = this.getActiveQari();
      var mirror = qari.mirrors[mirrorIdx];
      if (!mirror) return;

      var url = mirror.build(pad3(surahNum), surahNum);
      this.isLoading = true;
      this.renderPlayerInfo(
        mirrorIdx === 0 ? "Memuat..." : "Beralih ke " + mirror.label + "...",
        "Server: " + mirror.label
      );
      this.audio.src = url;
      this.audio.load();
      var attemptMirror = mirrorIdx;
      var p = this.audio.play();
      if (p && typeof p.catch === "function") {
        p.catch(function (err) {
          if (token !== MurottalApp.loadToken || attemptMirror !== MurottalApp.mirrorIndex) return;
          if (err && err.name === "AbortError") return;
          /* Allow error handler to switch mirror if network/codec fails */
          MurottalApp.isLoading = false;
          MurottalApp.isPlaying = false;
          MurottalApp.updatePlayIcons();
          MurottalApp.setStatusText("Tekan Putar untuk mencoba lagi");
        });
      }
      this.highlightPlayingCards();
    },

    playSurah: function (surahNum, queueList, queueLabel) {
      if (!this.surahByNum[surahNum]) return;
      this.currentSurahNum = surahNum;
      Storage.setRaw(STORAGE_KEYS.murottalLastSurah, String(surahNum));

      if (Array.isArray(queueList) && queueList.length > 0) {
        this.queue = queueList.slice();
        this.queueLabel = queueLabel || "Daftar";
      }
      var idx = this.queue.indexOf(surahNum);
      this.queueIndex = idx >= 0 ? idx : 0;

      this.mirrorIndex = 0;
      var token = ++this.loadToken;
      this.startStreamForToken(surahNum, 0, token);
    },

    togglePlay: function () {
      if (!this.audio) return;
      if (this.isPlaying) {
        this.audio.pause();
        this.isPlaying = false;
        this.isLoading = false;
        this.updatePlayIcons();
        this.setStatusText("Dijeda");
        this.highlightPlayingCards();
      } else if (this.audio.getAttribute("src")) {
        var self = this;
        var p = this.audio.play();
        if (p && typeof p.catch === "function") {
          p.catch(function () {
            self.playSurah(self.currentSurahNum, self.queue, self.queueLabel);
          });
        }
      } else {
        this.playSurah(this.currentSurahNum, this.queue, this.queueLabel);
      }
    },

    prev: function () {
      if (!this.queue.length) return;
      var nextIdx = this.queueIndex > 0 ? this.queueIndex - 1 : this.queue.length - 1;
      this.queueIndex = nextIdx;
      this.playSurah(this.queue[nextIdx], this.queue, this.queueLabel);
    },

    next: function () {
      if (!this.queue.length) return;
      var nextIdx = this.queueIndex < this.queue.length - 1 ? this.queueIndex + 1 : 0;
      this.queueIndex = nextIdx;
      this.playSurah(this.queue[nextIdx], this.queue, this.queueLabel);
    },

    setQari: function (qariId) {
      if (!this.getQariById(qariId)) return;
      this.qariId = qariId;
      Storage.setRaw(STORAGE_KEYS.murottalQari, qariId);
      this.updateControlStates();
      if (this.isPlaying || this.isLoading) {
        this.playSurah(this.currentSurahNum, this.queue, this.queueLabel);
      } else {
        this.renderPlayerInfo("Siap diputar", "Server: Siap");
      }
    },

    setTab: function (tabId) {
      this.activeTab = tabId;
      if (tabId !== "juz") {
        this.selectedJuz = null;
      }
      this.updateControlStates();
      this.renderContent();
    },

    openJuz: function (juzNum) {
      var target = null;
      for (var i = 0; i < this.meta.JUZ.length; i++) {
        if (this.meta.JUZ[i].juz === juzNum) {
          target = this.meta.JUZ[i];
          break;
        }
      }
      if (!target) return;
      this.selectedJuz = juzNum;
      this.renderContent();
      if (target.surahs && target.surahs.length > 0) {
        this.playSurah(target.surahs[0], target.surahs, "Juz " + target.juz);
      }
      FocusManager.refreshMurottalFocus(true);
    },

    backToJuzGrid: function () {
      this.selectedJuz = null;
      this.renderContent();
      FocusManager.refreshMurottalFocus(false);
    },

    /* Strictly stop audio and free stream buffer when leaving Murottal or onPause */
    stop: function () {
      this.loadToken += 1;
      this.isPlaying = false;
      this.isLoading = false;
      this.mirrorIndex = 0;
      if (this.audio) {
        try {
          this.audio.pause();
          this.audio.removeAttribute("src");
          this.audio.load();
        } catch (_err) {
          /* ignore */
        }
      }
      this.updatePlayIcons();
      var curEl = $("player-time-current");
      var durEl = $("player-time-duration");
      var fillEl = $("player-progress-fill");
      if (curEl) curEl.textContent = "00:00";
      if (durEl) durEl.textContent = "00:00";
      if (fillEl) fillEl.style.width = "0%";
      this.renderPlayerInfo("Siap diputar", "Server: Siap");
      this.highlightPlayingCards();
    },

    createSurahCard: function (surah, listNums, listLabel) {
      var self = this;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "surah-card focusable";
      btn.setAttribute("data-surah-num", String(surah.number));
      if (surah.number === this.currentSurahNum && (this.isPlaying || this.isLoading)) {
        btn.classList.add("is-playing");
      }

      var left = document.createElement("div");
      left.className = "surah-card-left";

      var num = document.createElement("span");
      num.className = "surah-num tabular";
      num.textContent = String(surah.number);

      var info = document.createElement("div");
      info.className = "surah-info";

      var name = document.createElement("span");
      name.className = "surah-name";
      name.textContent = surah.name;

      var meta = document.createElement("span");
      meta.className = "surah-meta";
      meta.textContent = surah.ayahs + " ayat · " + surah.type;

      info.appendChild(name);
      info.appendChild(meta);
      left.appendChild(num);
      left.appendChild(info);

      var arabic = document.createElement("span");
      arabic.className = "surah-arabic";
      arabic.textContent = surah.arabic;

      btn.appendChild(left);
      btn.appendChild(arabic);

      btn.addEventListener("click", function () {
        if (FocusManager.isGuarded()) return;
        self.playSurah(surah.number, listNums, listLabel);
      });
      return btn;
    },

    renderContent: function () {
      var container = $("murottal-content");
      var juzBar = $("juz-detail-bar");
      var juzTitle = $("juz-detail-title");
      if (!container) return;

      container.innerHTML = "";
      container.scrollTop = 0;

      if (this.activeTab === "juz" && this.selectedJuz === null) {
        if (juzBar) juzBar.hidden = true;
        var jGrid = document.createElement("div");
        jGrid.className = "juz-grid";
        var self = this;
        for (var i = 0; i < this.meta.JUZ.length; i++) {
          (function (juzObj) {
            var card = document.createElement("button");
            card.type = "button";
            card.className = "juz-card focusable";
            card.setAttribute("data-juz-num", String(juzObj.juz));

            var label = document.createElement("span");
            label.className = "juz-card-num";
            label.textContent = "Juz " + juzObj.juz;

            var range = document.createElement("span");
            range.className = "juz-card-range";
            range.textContent = juzObj.range || juzObj.name;

            var count = document.createElement("span");
            count.className = "juz-card-count";
            count.textContent = juzObj.surahs.length + " surah";

            card.appendChild(label);
            card.appendChild(range);
            card.appendChild(count);
            card.addEventListener("click", function () {
              if (FocusManager.isGuarded()) return;
              self.openJuz(juzObj.juz);
            });
            jGrid.appendChild(card);
          })(this.meta.JUZ[i]);
        }
        container.appendChild(jGrid);
        return;
      }

      if (this.activeTab === "juz" && this.selectedJuz !== null) {
        var juzData = null;
        for (var k = 0; k < this.meta.JUZ.length; k++) {
          if (this.meta.JUZ[k].juz === this.selectedJuz) {
            juzData = this.meta.JUZ[k];
            break;
          }
        }
        if (juzBar && juzData) {
          juzBar.hidden = false;
          if (juzTitle) juzTitle.textContent = juzData.name + " · " + (juzData.range || "");
        }
        var jdGrid = document.createElement("div");
        jdGrid.className = "surah-grid";
        var jSurahs = juzData ? juzData.surahs : [];
        for (var m = 0; m < jSurahs.length; m++) {
          var js = this.surahByNum[jSurahs[m]];
          if (js) jdGrid.appendChild(this.createSurahCard(js, jSurahs, "Juz " + juzData.juz));
        }
        container.appendChild(jdGrid);
        return;
      }

      if (juzBar) juzBar.hidden = true;
      var sGrid = document.createElement("div");
      sGrid.className = "surah-grid";
      var nums = this.activeTab === "featured"
        ? this.meta.FEATURED_SURAHS.slice()
        : this.meta.SURAHS.map(function (s) { return s.number; });
      var labelText = this.activeTab === "featured" ? "Surah Pilihan" : "Semua Surah";

      for (var n = 0; n < nums.length; n++) {
        var sObj = this.surahByNum[nums[n]];
        if (sObj) sGrid.appendChild(this.createSurahCard(sObj, nums, labelText));
      }
      container.appendChild(sGrid);
    },

    open: function () {
      this.updateControlStates();
      this.renderContent();
      var el = $("murottal-screen");
      if (el) el.hidden = false;
      this.renderPlayerInfo(
        this.isPlaying ? "Memutar" : "Siap diputar",
        this.isPlaying ? "Server: " + this.getActiveQari().mirrors[this.mirrorIndex].label : "Server: Siap"
      );
    },

    close: function () {
      this.stop();
      var el = $("murottal-screen");
      if (el) el.hidden = true;
    }
  };

  /* ===== ScreensaverController Module ===== */

  var ScreensaverController = {
    minutes: 5,
    timerId: null,
    active: false,

    loadSetting: function () {
      var raw = Storage.getRaw(STORAGE_KEYS.screensaverMin);
      if (raw !== null) {
        var val = parseInt(raw, 10);
        if (val === 0 || val === 3 || val === 5 || val === 10) {
          this.minutes = val;
        }
      }
      this.renderSettingLabels();
    },

    setMinutes: function (mins) {
      this.minutes = mins;
      Storage.setRaw(STORAGE_KEYS.screensaverMin, String(mins));
      this.renderSettingLabels();
      this.resetIdle();
      Toast.show(mins === 0 ? "Screensaver jam dimatikan" : "Screensaver jam: " + mins + " menit");
    },

    renderSettingLabels: function () {
      var label = this.minutes === 0 ? "Mati" : this.minutes + " Menit";
      var valEl = $("settings-screensaver-value");
      if (valEl) valEl.textContent = label;
      var btns = document.querySelectorAll("#screensaver-options .option-tile");
      for (var i = 0; i < btns.length; i++) {
        var m = parseInt(btns[i].getAttribute("data-ss-min"), 10);
        btns[i].classList.toggle("is-selected", m === this.minutes);
      }
    },

    clearTimer: function () {
      if (this.timerId !== null) {
        clearTimeout(this.timerId);
        this.timerId = null;
      }
    },

    resetIdle: function () {
      this.clearTimer();
      if (this.active || this.minutes <= 0 || FocusManager.context !== "home") {
        return;
      }
      var self = this;
      this.timerId = setTimeout(function () {
        self.timerId = null;
        if (FocusManager.context === "home" && !self.active) {
          FocusManager.openScreensaver();
        }
      }, this.minutes * 60 * 1000);
    },

    show: function () {
      this.clearTimer();
      this.active = true;
      ClockAndCalendar.tick(false);
      var bannerEl = $("prayer-banner");
      if (bannerEl) bannerEl.hidden = true;
      var el = $("screensaver-screen");
      if (el) el.hidden = false;
    },

    hide: function () {
      this.active = false;
      var el = $("screensaver-screen");
      if (el) el.hidden = true;
      this.resetIdle();
    }
  };

  /* ===== FocusManager Module (Deterministic 2D D-Pad Navigation) ===== */

  var FocusManager = {
    context: "home",
    guardUntil: 0,
    lastFocusedEl: null,

    homeArea: "grid",
    homeRow: 0,
    homeCol: 0,
    returnHomeArea: "grid",
    returnHomeRow: 0,
    returnHomeCol: 0,

    settingsIndex: 0,
    settingsReturnIndex: 0,
    subPanelReturnFocus: 0,

    drawerIndex: 0,
    cityIndex: 0,
    cityHeaderFocus: false,
    wpIndex: 0,
    ssOptionIndex: 0,
    modalBackFocused: false,

    murottalZone: "top",
    murottalTopIndex: 0,
    murottalGridIndex: 0,
    murottalPlayerIndex: 1,

    armGuard: function (ms) {
      this.guardUntil = Date.now() + (ms || INPUT_GUARD_MS);
    },

    isGuarded: function () {
      return Date.now() < this.guardUntil;
    },

    isOverlayOpen: function () {
      return this.context !== "home";
    },

    clearFocusClass: function () {
      if (this.lastFocusedEl) {
        this.lastFocusedEl.classList.remove("is-focused");
        this.lastFocusedEl = null;
      }
      var old = document.querySelectorAll(".is-focused");
      for (var i = 0; i < old.length; i++) {
        old[i].classList.remove("is-focused");
      }
    },

    setFocusedEl: function (el, shouldScroll) {
      this.clearFocusClass();
      if (!el) return;
      el.classList.add("is-focused");
      this.lastFocusedEl = el;
      if (shouldScroll && typeof el.scrollIntoView === "function") {
        try {
          el.scrollIntoView({ block: "nearest", inline: "nearest" });
        } catch (_err) {
          el.scrollIntoView(false);
        }
      }
    },

    applyFocus: function () {
      if (this.context === "screensaver") {
        this.clearFocusClass();
        return;
      }

      if (this.context === "home") {
        if (this.homeArea === "gear") {
          this.setFocusedEl($("btn-open-settings"), false);
        } else {
          var card = document.querySelector(
            '#app-grid .app-slot[data-row="' + this.homeRow + '"][data-col="' + this.homeCol + '"]'
          );
          this.setFocusedEl(card, false);
        }
        return;
      }

      if (this.context === "settings") {
        if (this.modalBackFocused) {
          this.setFocusedEl($("btn-modal-back"), false);
        } else {
          var rows = document.querySelectorAll("#panel-settings-main .settings-row");
          this.settingsIndex = Math.max(0, Math.min(this.settingsIndex, rows.length - 1));
          this.setFocusedEl(rows[this.settingsIndex], false);
        }
        return;
      }

      if (this.context === "app-drawer") {
        if (this.modalBackFocused) {
          this.setFocusedEl($("btn-modal-back"), false);
        } else {
          var tiles = document.querySelectorAll("#app-drawer-grid .drawer-tile");
          if (tiles.length > 0) {
            this.drawerIndex = Math.max(0, Math.min(this.drawerIndex, tiles.length - 1));
            this.setFocusedEl(tiles[this.drawerIndex], true);
          } else {
            this.setFocusedEl($("btn-modal-back"), false);
          }
        }
        return;
      }

      if (this.context === "city-picker") {
        if (this.modalBackFocused) {
          this.setFocusedEl($("btn-modal-back"), false);
        } else if (this.cityHeaderFocus) {
          this.setFocusedEl($("btn-city-sync"), false);
        } else {
          var cTiles = document.querySelectorAll("#city-picker-grid .city-tile");
          if (cTiles.length > 0) {
            this.cityIndex = Math.max(0, Math.min(this.cityIndex, cTiles.length - 1));
            this.setFocusedEl(cTiles[this.cityIndex], true);
          } else {
            this.setFocusedEl($("btn-city-sync"), false);
          }
        }
        return;
      }

      if (this.context === "wallpaper") {
        if (this.modalBackFocused) {
          this.setFocusedEl($("btn-modal-back"), false);
        } else {
          var wpBtns = document.querySelectorAll("#panel-wallpaper .action-btn");
          this.wpIndex = Math.max(0, Math.min(this.wpIndex, wpBtns.length - 1));
          this.setFocusedEl(wpBtns[this.wpIndex], false);
        }
        return;
      }

      if (this.context === "screensaver-settings") {
        if (this.modalBackFocused) {
          this.setFocusedEl($("btn-modal-back"), false);
        } else {
          var ssItems = this.getScreensaverControls();
          this.ssOptionIndex = Math.max(0, Math.min(this.ssOptionIndex, ssItems.length - 1));
          this.setFocusedEl(ssItems[this.ssOptionIndex], false);
        }
        return;
      }

      if (this.context === "device-info") {
        this.modalBackFocused = true;
        this.setFocusedEl($("btn-modal-back"), false);
        return;
      }

      if (this.context === "murottal") {
        this.applyMurottalFocus();
      }
    },

    getScreensaverControls: function () {
      var opts = Array.prototype.slice.call(document.querySelectorAll("#screensaver-options .option-tile"));
      var testBtn = $("btn-ss-test");
      if (testBtn) opts.push(testBtn);
      return opts;
    },

    getMurottalTopControls: function () {
      var tabs = Array.prototype.slice.call(document.querySelectorAll("#murottal-tabs .seg-btn"));
      var qaris = Array.prototype.slice.call(document.querySelectorAll("#murottal-qaris .seg-btn"));
      return tabs.concat(qaris);
    },

    getMurottalGridItems: function () {
      return Array.prototype.slice.call(
        document.querySelectorAll("#murottal-content .surah-card, #murottal-content .juz-card")
      );
    },

    getMurottalGridCols: function () {
      return MurottalApp.activeTab === "juz" && MurottalApp.selectedJuz === null ? 5 : 3;
    },

    getMurottalPlayerControls: function () {
      return Array.prototype.slice.call(document.querySelectorAll(".player-buttons .player-btn"));
    },

    applyMurottalFocus: function () {
      if (this.murottalZone === "back") {
        this.setFocusedEl($("btn-murottal-back"), false);
        return;
      }
      if (this.murottalZone === "top") {
        var topEls = this.getMurottalTopControls();
        this.murottalTopIndex = Math.max(0, Math.min(this.murottalTopIndex, topEls.length - 1));
        this.setFocusedEl(topEls[this.murottalTopIndex], false);
        return;
      }
      if (this.murottalZone === "juz-back") {
        this.setFocusedEl($("btn-juz-back"), false);
        return;
      }
      if (this.murottalZone === "grid") {
        var items = this.getMurottalGridItems();
        if (items.length > 0) {
          this.murottalGridIndex = Math.max(0, Math.min(this.murottalGridIndex, items.length - 1));
          this.setFocusedEl(items[this.murottalGridIndex], true);
          return;
        }
        this.murottalZone = "top";
        this.applyMurottalFocus();
        return;
      }
      if (this.murottalZone === "player") {
        var pBtns = this.getMurottalPlayerControls();
        this.murottalPlayerIndex = Math.max(0, Math.min(this.murottalPlayerIndex, pBtns.length - 1));
        this.setFocusedEl(pBtns[this.murottalPlayerIndex], false);
      }
    },

    refreshMurottalFocus: function (focusFirstGrid) {
      if (focusFirstGrid) {
        this.murottalZone = "grid";
        this.murottalGridIndex = 0;
      } else {
        this.murottalZone = "grid";
        this.murottalGridIndex = Math.max(0, (MurottalApp.selectedJuz || 1) - 1);
      }
      this.applyMurottalFocus();
    },

    /* ===== Screen / Modal Transitions ===== */

    saveHomeReturn: function () {
      this.returnHomeArea = this.homeArea;
      this.returnHomeRow = this.homeRow;
      this.returnHomeCol = this.homeCol;
    },

    restoreHome: function () {
      this.context = "home";
      this.homeArea = this.returnHomeArea;
      this.homeRow = this.returnHomeRow;
      this.homeCol = this.returnHomeCol;
      this.armGuard(INPUT_GUARD_MS);
      this.applyFocus();
      ScreensaverController.resetIdle();
    },

    hideAllSettingsPanels: function () {
      var ids = [
        "panel-settings-main",
        "panel-app-drawer",
        "panel-city-picker",
        "panel-wallpaper",
        "panel-screensaver",
        "panel-device-info"
      ];
      for (var i = 0; i < ids.length; i++) {
        var el = $(ids[i]);
        if (el) el.hidden = true;
      }
    },

    openSettingsModal: function () {
      this.saveHomeReturn();
      ScreensaverController.clearTimer();
      var banner = $("prayer-banner");
      if (banner) banner.hidden = true;
      WallpaperService.renderStatus();
      ScreensaverController.renderSettingLabels();
      PrayerService.renderCityLabels();

      var modal = $("settings-modal");
      if (modal) modal.hidden = false;
      this.showSettingsMain(0);
      this.armGuard(INPUT_GUARD_MS);
    },

    showSettingsMain: function (focusIdx) {
      this.hideAllSettingsPanels();
      var main = $("panel-settings-main");
      if (main) main.hidden = false;
      $("settings-title").textContent = "Pengaturan Launcher";
      $("settings-subtitle").textContent = "Kelola aplikasi, kota jadwal sholat, wallpaper, dan screensaver";
      this.context = "settings";
      this.modalBackFocused = false;
      if (typeof focusIdx === "number") this.settingsIndex = focusIdx;
      this.applyFocus();
    },

    closeSettingsModal: function () {
      var modal = $("settings-modal");
      if (modal) modal.hidden = true;
      this.restoreHome();
    },

    openSubPanel: function (action) {
      this.settingsReturnIndex = this.settingsIndex;
      this.hideAllSettingsPanels();
      this.modalBackFocused = false;

      if (action === "app-drawer") {
        $("settings-title").textContent = "Semua Aplikasi (App Drawer)";
        $("settings-subtitle").textContent = "Aplikasi terpasang di Android TV — tekan OK untuk membuka";
        renderAppDrawer();
        $("panel-app-drawer").hidden = false;
        this.context = "app-drawer";
        this.drawerIndex = 0;
      } else if (action === "city-picker") {
        $("settings-title").textContent = "Ganti Kota Jadwal Sholat";
        $("settings-subtitle").textContent = "Pilih kota/kabupaten Kemenag RI (default: Kota Tangerang Selatan · 1108)";
        renderCityPicker();
        $("panel-city-picker").hidden = false;
        this.context = "city-picker";
        this.cityHeaderFocus = false;
        this.cityIndex = 0;
        if (!PrayerService.citiesLoadedFromApi) {
          PrayerService.syncAllCities(function (ok) {
            if (ok && FocusManager.context === "city-picker") {
              renderCityPicker();
              FocusManager.applyFocus();
            }
          });
        }
      } else if (action === "wallpaper") {
        $("settings-title").textContent = "Wallpaper Custom";
        $("settings-subtitle").textContent = "Gunakan adb push, file picker STB, preview lokal browser, atau reset bawaan";
        WallpaperService.renderStatus();
        $("panel-wallpaper").hidden = false;
        this.context = "wallpaper";
        this.wpIndex = 0;
      } else if (action === "screensaver") {
        $("settings-title").textContent = "Screensaver Jam";
        $("settings-subtitle").textContent = "Atur waktu tunggu idle sebelum jam layar penuh tampil";
        ScreensaverController.renderSettingLabels();
        $("panel-screensaver").hidden = false;
        this.context = "screensaver-settings";
        this.ssOptionIndex = [0, 3, 5, 10].indexOf(ScreensaverController.minutes);
        if (this.ssOptionIndex < 0) this.ssOptionIndex = 2;
      } else if (action === "device-info") {
        $("settings-title").textContent = "Info Perangkat";
        $("settings-subtitle").textContent = "Spesifikasi STB dan status koneksi AndroidBridge";
        renderDeviceInfo();
        $("panel-device-info").hidden = false;
        this.context = "device-info";
        this.modalBackFocused = true;
      }

      this.armGuard(INPUT_GUARD_MS);
      this.applyFocus();
    },

    openMurottal: function () {
      this.saveHomeReturn();
      ScreensaverController.clearTimer();
      var banner = $("prayer-banner");
      if (banner) banner.hidden = true;
      this.context = "murottal";
      this.murottalZone = "top";
      this.murottalTopIndex = ["featured", "juz", "all"].indexOf(MurottalApp.activeTab);
      if (this.murottalTopIndex < 0) this.murottalTopIndex = 0;
      this.murottalGridIndex = 0;
      MurottalApp.open();
      this.armGuard(INPUT_GUARD_MS);
      this.applyFocus();
    },

    closeMurottal: function () {
      MurottalApp.close();
      this.restoreHome();
    },

    openScreensaver: function () {
      if (this.context === "home") {
        this.saveHomeReturn();
      }
      var modal = $("settings-modal");
      if (modal && !modal.hidden) modal.hidden = true;
      this.context = "screensaver";
      this.armGuard(INPUT_GUARD_MS);
      ScreensaverController.show();
      this.clearFocusClass();
    },

    closeScreensaver: function () {
      ScreensaverController.hide();
      this.restoreHome();
    },

    handleBack: function () {
      if (this.context === "screensaver") {
        this.closeScreensaver();
        return;
      }
      if (this.context === "murottal") {
        this.closeMurottal();
        return;
      }
      if (this.context === "app-drawer" || this.context === "city-picker" ||
          this.context === "wallpaper" || this.context === "screensaver-settings" ||
          this.context === "device-info") {
        this.showSettingsMain(this.settingsReturnIndex);
        this.armGuard(INPUT_GUARD_MS);
        return;
      }
      if (this.context === "settings") {
        this.closeSettingsModal();
        return;
      }
      /* On home: intentionally do nothing so Back never exits the launcher */
    },

    activateHomeElement: function () {
      if (this.homeArea === "gear") {
        this.openSettingsModal();
        return;
      }
      var card = document.querySelector(
        '#app-grid .app-slot[data-row="' + this.homeRow + '"][data-col="' + this.homeCol + '"]'
      );
      if (!card) return;
      var action = card.getAttribute("data-action");
      var pkg = card.getAttribute("data-pkg");
      var labelEl = card.querySelector(".app-label");
      var label = labelEl ? labelEl.textContent : "";

      if (action === "murottal") {
        this.openMurottal();
      } else if (action === "settings") {
        BridgeAdapter.openSettings();
      } else if (pkg) {
        BridgeAdapter.launchApp(pkg, label);
      }
    },

    activateCurrent: function () {
      if (this.context === "home") {
        this.activateHomeElement();
        return;
      }
      if (this.context === "settings") {
        if (this.modalBackFocused) {
          this.closeSettingsModal();
          return;
        }
        var rows = document.querySelectorAll("#panel-settings-main .settings-row");
        var row = rows[this.settingsIndex];
        if (row) this.openSubPanel(row.getAttribute("data-settings-action"));
        return;
      }
      if (this.context === "app-drawer") {
        if (this.modalBackFocused) {
          this.handleBack();
          return;
        }
        var tiles = document.querySelectorAll("#app-drawer-grid .drawer-tile");
        if (tiles[this.drawerIndex]) tiles[this.drawerIndex].click();
        return;
      }
      if (this.context === "city-picker") {
        if (this.modalBackFocused) {
          this.handleBack();
          return;
        }
        if (this.cityHeaderFocus) {
          $("btn-city-sync").click();
          return;
        }
        var cTiles = document.querySelectorAll("#city-picker-grid .city-tile");
        if (cTiles[this.cityIndex]) cTiles[this.cityIndex].click();
        return;
      }
      if (this.context === "wallpaper") {
        if (this.modalBackFocused) {
          this.handleBack();
          return;
        }
        var wpBtns = document.querySelectorAll("#panel-wallpaper .action-btn");
        if (wpBtns[this.wpIndex]) wpBtns[this.wpIndex].click();
        return;
      }
      if (this.context === "screensaver-settings") {
        if (this.modalBackFocused) {
          this.handleBack();
          return;
        }
        var ssItems = this.getScreensaverControls();
        if (ssItems[this.ssOptionIndex]) ssItems[this.ssOptionIndex].click();
        return;
      }
      if (this.context === "device-info") {
        this.handleBack();
        return;
      }
      if (this.context === "murottal") {
        if (this.murottalZone === "back") {
          this.closeMurottal();
        } else if (this.murottalZone === "juz-back") {
          MurottalApp.backToJuzGrid();
        } else if (this.murottalZone === "top") {
          var topEls = this.getMurottalTopControls();
          var el = topEls[this.murottalTopIndex];
          if (el) el.click();
        } else if (this.murottalZone === "grid") {
          var gItems = this.getMurottalGridItems();
          if (gItems[this.murottalGridIndex]) gItems[this.murottalGridIndex].click();
        } else if (this.murottalZone === "player") {
          var pBtns = this.getMurottalPlayerControls();
          if (pBtns[this.murottalPlayerIndex]) pBtns[this.murottalPlayerIndex].click();
        }
      }
    },

    handleLogicalKey: function (key) {
      /* Any key exits screensaver immediately without triggering underlying elements */
      if (this.context === "screensaver") {
        if (!this.isGuarded()) {
          this.closeScreensaver();
        }
        return true;
      }

      if (this.context === "home") {
        ScreensaverController.resetIdle();
      }

      if (key === "Escape") {
        if (this.isGuarded()) return true;
        this.handleBack();
        return true;
      }

      if (key === "MediaPlayPause") {
        if (this.context === "murottal") MurottalApp.togglePlay();
        return true;
      }
      if (key === "MediaNext") {
        if (this.context === "murottal") MurottalApp.next();
        return true;
      }
      if (key === "MediaPrev") {
        if (this.context === "murottal") MurottalApp.prev();
        return true;
      }

      if (key === "Enter") {
        if (this.isGuarded()) return true;
        this.activateCurrent();
        return true;
      }

      /* Directional D-Pad handling */
      if (this.context === "home") {
        if (this.homeArea === "gear") {
          if (key === "ArrowDown") {
            this.homeArea = "grid";
            this.homeRow = 0;
            this.homeCol = 3;
          }
        } else {
          if (key === "ArrowLeft" && this.homeCol > 0) this.homeCol -= 1;
          else if (key === "ArrowRight" && this.homeCol < 3) this.homeCol += 1;
          else if (key === "ArrowUp") {
            if (this.homeRow > 0) this.homeRow -= 1;
            else this.homeArea = "gear";
          } else if (key === "ArrowDown" && this.homeRow < 1) {
            this.homeRow += 1;
          }
        }
        this.applyFocus();
        return true;
      }

      if (this.context === "settings") {
        var rows = document.querySelectorAll("#panel-settings-main .settings-row");
        if (key === "ArrowUp") {
          if (this.modalBackFocused) return true;
          if (this.settingsIndex > 0) this.settingsIndex -= 1;
          else this.modalBackFocused = true;
        } else if (key === "ArrowDown") {
          if (this.modalBackFocused) {
            this.modalBackFocused = false;
            this.settingsIndex = 0;
          } else if (this.settingsIndex < rows.length - 1) {
            this.settingsIndex += 1;
          }
        }
        this.applyFocus();
        return true;
      }

      if (this.context === "app-drawer") {
        var dTiles = document.querySelectorAll("#app-drawer-grid .drawer-tile");
        var dCols = 4;
        if (this.modalBackFocused) {
          if (key === "ArrowDown" && dTiles.length > 0) {
            this.modalBackFocused = false;
            this.drawerIndex = 0;
          }
        } else {
          if (key === "ArrowLeft" && this.drawerIndex % dCols > 0) this.drawerIndex -= 1;
          else if (key === "ArrowRight" && this.drawerIndex % dCols < dCols - 1 && this.drawerIndex + 1 < dTiles.length) this.drawerIndex += 1;
          else if (key === "ArrowUp") {
            if (this.drawerIndex - dCols >= 0) this.drawerIndex -= dCols;
            else this.modalBackFocused = true;
          } else if (key === "ArrowDown" && this.drawerIndex + dCols < dTiles.length) {
            this.drawerIndex += dCols;
          }
        }
        this.applyFocus();
        return true;
      }

      if (this.context === "city-picker") {
        var cTiles = document.querySelectorAll("#city-picker-grid .city-tile");
        var cCols = 4;
        if (this.modalBackFocused) {
          if (key === "ArrowDown") {
            this.modalBackFocused = false;
            this.cityHeaderFocus = true;
          }
        } else if (this.cityHeaderFocus) {
          if (key === "ArrowUp") {
            this.cityHeaderFocus = false;
            this.modalBackFocused = true;
          } else if (key === "ArrowDown" && cTiles.length > 0) {
            this.cityHeaderFocus = false;
            this.cityIndex = 0;
          }
        } else {
          if (key === "ArrowLeft" && this.cityIndex % cCols > 0) this.cityIndex -= 1;
          else if (key === "ArrowRight" && this.cityIndex % cCols < cCols - 1 && this.cityIndex + 1 < cTiles.length) this.cityIndex += 1;
          else if (key === "ArrowUp") {
            if (this.cityIndex - cCols >= 0) this.cityIndex -= cCols;
            else this.cityHeaderFocus = true;
          } else if (key === "ArrowDown" && this.cityIndex + cCols < cTiles.length) {
            this.cityIndex += cCols;
          }
        }
        this.applyFocus();
        return true;
      }

      if (this.context === "wallpaper") {
        var wpBtns = document.querySelectorAll("#panel-wallpaper .action-btn");
        if (this.modalBackFocused) {
          if (key === "ArrowDown") {
            this.modalBackFocused = false;
            this.wpIndex = 0;
          }
        } else {
          if (key === "ArrowLeft" && this.wpIndex > 0) this.wpIndex -= 1;
          else if (key === "ArrowRight" && this.wpIndex < wpBtns.length - 1) this.wpIndex += 1;
          else if (key === "ArrowUp") this.modalBackFocused = true;
        }
        this.applyFocus();
        return true;
      }

      if (this.context === "screensaver-settings") {
        if (this.modalBackFocused) {
          if (key === "ArrowDown") {
            this.modalBackFocused = false;
            this.ssOptionIndex = 0;
          }
        } else {
          if (this.ssOptionIndex === 4) {
            if (key === "ArrowUp") this.ssOptionIndex = 0;
          } else {
            if (key === "ArrowLeft" && this.ssOptionIndex > 0) this.ssOptionIndex -= 1;
            else if (key === "ArrowRight" && this.ssOptionIndex < 3) this.ssOptionIndex += 1;
            else if (key === "ArrowUp") this.modalBackFocused = true;
            else if (key === "ArrowDown") this.ssOptionIndex = 4;
          }
        }
        this.applyFocus();
        return true;
      }

      if (this.context === "murottal") {
        this.navigateMurottal(key);
        return true;
      }

      return false;
    },

    navigateMurottal: function (key) {
      var topEls = this.getMurottalTopControls();
      var gItems = this.getMurottalGridItems();
      var cols = this.getMurottalGridCols();
      var pBtns = this.getMurottalPlayerControls();
      var hasJuzBack = !$("juz-detail-bar").hidden;

      if (this.murottalZone === "back") {
        if (key === "ArrowDown") {
          this.murottalZone = "top";
          this.murottalTopIndex = topEls.length - 1;
        }
      } else if (this.murottalZone === "top") {
        if (key === "ArrowLeft" && this.murottalTopIndex > 0) this.murottalTopIndex -= 1;
        else if (key === "ArrowRight" && this.murottalTopIndex < topEls.length - 1) this.murottalTopIndex += 1;
        else if (key === "ArrowUp") this.murottalZone = "back";
        else if (key === "ArrowDown") {
          if (hasJuzBack) {
            this.murottalZone = "juz-back";
          } else if (gItems.length > 0) {
            this.murottalZone = "grid";
            this.murottalGridIndex = Math.min(this.murottalGridIndex, gItems.length - 1);
          } else {
            this.murottalZone = "player";
          }
        }
      } else if (this.murottalZone === "juz-back") {
        if (key === "ArrowUp") this.murottalZone = "top";
        else if (key === "ArrowDown" && gItems.length > 0) {
          this.murottalZone = "grid";
          this.murottalGridIndex = 0;
        }
      } else if (this.murottalZone === "grid") {
        if (key === "ArrowLeft" && this.murottalGridIndex % cols > 0) {
          this.murottalGridIndex -= 1;
        } else if (key === "ArrowRight" && this.murottalGridIndex % cols < cols - 1 && this.murottalGridIndex + 1 < gItems.length) {
          this.murottalGridIndex += 1;
        } else if (key === "ArrowUp") {
          if (this.murottalGridIndex - cols >= 0) {
            this.murottalGridIndex -= cols;
          } else if (hasJuzBack) {
            this.murottalZone = "juz-back";
          } else {
            this.murottalZone = "top";
          }
        } else if (key === "ArrowDown") {
          if (this.murottalGridIndex + cols < gItems.length) {
            this.murottalGridIndex += cols;
          } else {
            this.murottalZone = "player";
          }
        }
      } else if (this.murottalZone === "player") {
        if (key === "ArrowLeft" && this.murottalPlayerIndex > 0) this.murottalPlayerIndex -= 1;
        else if (key === "ArrowRight" && this.murottalPlayerIndex < pBtns.length - 1) this.murottalPlayerIndex += 1;
        else if (key === "ArrowUp") {
          if (gItems.length > 0) this.murottalZone = "grid";
          else this.murottalZone = "top";
        }
      }
      this.applyMurottalFocus();
    }
  };

  /* ===== Settings Sub-Panel Renderers ===== */

  function renderAppDrawer() {
    var grid = $("app-drawer-grid");
    if (!grid) return;
    grid.innerHTML = "";
    var apps = BridgeAdapter.getInstalledApps();
    if (!apps.length) {
      var empty = document.createElement("p");
      empty.className = "panel-note";
      empty.textContent = "Tidak ada aplikasi lain yang terdeteksi.";
      grid.appendChild(empty);
      return;
    }
    for (var i = 0; i < apps.length; i++) {
      (function (app, idx) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "drawer-tile focusable";
        var title = document.createElement("span");
        title.className = "drawer-tile-title";
        title.textContent = app.name || app.packageName;
        var pkg = document.createElement("span");
        pkg.className = "drawer-tile-pkg";
        pkg.textContent = app.packageName + (app.isLeanback ? " · TV" : "");
        btn.appendChild(title);
        btn.appendChild(pkg);
        btn.addEventListener("click", function () {
          if (FocusManager.isGuarded()) return;
          FocusManager.drawerIndex = idx;
          BridgeAdapter.launchApp(app.packageName, app.name);
        });
        grid.appendChild(btn);
      })(apps[i], i);
    }
  }

  function renderCityPicker() {
    var grid = $("city-picker-grid");
    var statusEl = $("city-status-text");
    if (!grid) return;
    grid.innerHTML = "";
    var cities = PrayerService.getDisplayCities();
    if (statusEl) {
      statusEl.textContent = PrayerService.citiesLoadedFromApi
        ? cities.length + " kota Kemenag RI tersimpan offline (30 hari)"
        : "Daftar kota utama Kemenag RI — tekan Muat Semua Kota API untuk katalog lengkap";
    }
    var activeName = String(PrayerService.city.name || "").toUpperCase();
    for (var i = 0; i < cities.length; i++) {
      (function (c, idx) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "city-tile focusable";
        if (String(c.name || "").toUpperCase() === activeName || (c.id && c.id === PrayerService.city.id)) {
          btn.classList.add("is-selected");
        }
        var name = document.createElement("span");
        name.className = "city-tile-name";
        name.textContent = c.name;
        var sub = document.createElement("span");
        sub.className = "city-tile-sub";
        sub.textContent = c.id ? "ID Kemenag: " + c.id + (c.daerah ? " · " + c.daerah : "") : (c.daerah || "Resolusi via API");
        btn.appendChild(name);
        btn.appendChild(sub);
        btn.addEventListener("click", function () {
          if (FocusManager.isGuarded()) return;
          FocusManager.cityIndex = idx;
          PrayerService.selectCityCandidate(c, function (ok) {
            if (ok) {
              renderCityPicker();
              FocusManager.applyFocus();
            }
          });
        });
        grid.appendChild(btn);
      })(cities[i], i);
    }
  }

  function renderDeviceInfo() {
    var grid = $("device-info-grid");
    if (!grid) return;
    grid.innerHTML = "";
    var info = BridgeAdapter.getDeviceInfo();
    var rows = [
      { label: "Model Perangkat", value: info.model || "—" },
      { label: "Manufaktur", value: info.manufacturer || "—" },
      { label: "Nama Kode (Device)", value: info.device || "—" },
      { label: "Versi Android TV", value: "Android " + (info.androidRelease || "—") + " (SDK " + (info.sdkInt || "—") + ")" },
      { label: "Arsitektur ABI", value: Array.isArray(info.supportedAbis) ? info.supportedAbis.join(", ") : "—" },
      { label: "Mode Runtime", value: BridgeAdapter.hasNative() ? "Android System WebView (Native Bridge)" : "Preview Browser Lokal (Simulasi)" }
    ];
    for (var i = 0; i < rows.length; i++) {
      var card = document.createElement("div");
      card.className = "info-card";
      var label = document.createElement("div");
      label.className = "info-label";
      label.textContent = rows[i].label;
      var value = document.createElement("div");
      value.className = "info-value";
      value.textContent = rows[i].value;
      card.appendChild(label);
      card.appendChild(value);
      grid.appendChild(card);
    }
  }

  /* ===== Global Keyboard & Pointer Guards (Anti Bleed-Through) ===== */

  function mapBrowserKey(e) {
    var k = e.key;
    if (k === "ArrowUp" || k === "ArrowDown" || k === "ArrowLeft" || k === "ArrowRight") return k;
    if (k === "Enter") return "Enter";
    if (k === "Escape" || k === "Backspace" || k === "GoBack" || k === "BrowserBack") return "Escape";
    if (k === " " || k === "Spacebar" || k === "MediaPlayPause") {
      if (FocusManager.context === "murottal" || FocusManager.context === "screensaver") {
        return "MediaPlayPause";
      }
      return k === " " ? "Enter" : "MediaPlayPause";
    }
    if (k === "MediaTrackNext" || k === "MediaNext") return "MediaNext";
    if (k === "MediaTrackPrevious" || k === "MediaPrev") return "MediaPrev";
    return null;
  }

  function isHandledControlKey(e) {
    var k = e.key;
    return (
      k === "ArrowUp" || k === "ArrowDown" || k === "ArrowLeft" || k === "ArrowRight" ||
      k === "Enter" || k === "Escape" || k === "Backspace" || k === " " || k === "Spacebar" ||
      k === "MediaPlayPause" || k === "MediaTrackNext" || k === "MediaTrackPrevious" ||
      k === "MediaNext" || k === "MediaPrev" || k === "GoBack" || k === "BrowserBack"
    );
  }

  function bindGlobalInput() {
    window.addEventListener("keydown", function (e) {
      if (FocusManager.context === "screensaver") {
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat && !FocusManager.isGuarded()) {
          FocusManager.closeScreensaver();
        }
        return;
      }

      var mapped = mapBrowserKey(e);
      if (!mapped) return;

      e.preventDefault();
      e.stopPropagation();
      if (e.repeat && (mapped === "Enter" || mapped === "Escape" || mapped === "MediaPlayPause")) {
        return;
      }
      FocusManager.handleLogicalKey(mapped);
    }, true);

    /* Suppress native button activation on keypress & keyup */
    var guardHandler = function (e) {
      if (FocusManager.context === "screensaver" || isHandledControlKey(e)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("keypress", guardHandler, true);
    window.addEventListener("keyup", guardHandler, true);

    /* Pointer activity wakes screensaver / resets idle timer */
    document.addEventListener("mousemove", function () {
      if (FocusManager.context === "home") ScreensaverController.resetIdle();
    }, true);

    var ssEl = $("screensaver-screen");
    if (ssEl) {
      ssEl.addEventListener("click", function (e) {
        e.preventDefault();
        e.stopPropagation();
        if (!FocusManager.isGuarded()) {
          FocusManager.closeScreensaver();
        }
      });
    }
  }

  /* ===== DOM Event Wiring ===== */

  function bindDomEvents() {
    var gear = $("btn-open-settings");
    if (gear) {
      gear.addEventListener("click", function () {
        if (FocusManager.isGuarded()) return;
        FocusManager.homeArea = "gear";
        FocusManager.openSettingsModal();
      });
    }

    var cards = document.querySelectorAll("#app-grid .app-slot");
    for (var i = 0; i < cards.length; i++) {
      (function (card) {
        card.addEventListener("click", function () {
          if (FocusManager.isGuarded()) return;
          FocusManager.homeArea = "grid";
          FocusManager.homeRow = parseInt(card.getAttribute("data-row"), 10);
          FocusManager.homeCol = parseInt(card.getAttribute("data-col"), 10);
          FocusManager.applyFocus();
          FocusManager.activateHomeElement();
        });
      })(cards[i]);
    }

    var modalBack = $("btn-modal-back");
    if (modalBack) {
      modalBack.addEventListener("click", function () {
        if (FocusManager.isGuarded()) return;
        FocusManager.handleBack();
      });
    }

    var settingsRows = document.querySelectorAll("#panel-settings-main .settings-row");
    for (var j = 0; j < settingsRows.length; j++) {
      (function (row, idx) {
        row.addEventListener("click", function () {
          if (FocusManager.isGuarded()) return;
          FocusManager.settingsIndex = idx;
          FocusManager.openSubPanel(row.getAttribute("data-settings-action"));
        });
      })(settingsRows[j], j);
    }

    var citySyncBtn = $("btn-city-sync");
    if (citySyncBtn) {
      citySyncBtn.addEventListener("click", function () {
        if (FocusManager.isGuarded()) return;
        PrayerService.syncAllCities(function (ok) {
          renderCityPicker();
          FocusManager.applyFocus();
          Toast.show(ok ? "Daftar kota Kemenag RI berhasil diperbarui" : "Gagal terhubung ke API MyQuran");
        });
      });
    }

    /* Wallpaper settings controls */
    var wpPick = $("btn-wp-pick-stb");
    if (wpPick) {
      wpPick.addEventListener("click", function () {
        if (FocusManager.isGuarded()) return;
        BridgeAdapter.pickCustomWallpaper();
      });
    }
    var wpReload = $("btn-wp-reload");
    if (wpReload) {
      wpReload.addEventListener("click", function () {
        if (FocusManager.isGuarded()) return;
        if (WallpaperService.syncFromBridge(true)) {
          Toast.show("Wallpaper custom berhasil dimuat ulang");
        }
      });
    }
    var wpBrowser = $("btn-wp-browser");
    var wpInput = $("wallpaper-file-input");
    if (wpBrowser && wpInput) {
      wpBrowser.addEventListener("click", function () {
        if (FocusManager.isGuarded()) return;
        wpInput.click();
      });
      wpInput.addEventListener("change", function () {
        if (wpInput.files && wpInput.files[0]) {
          WallpaperService.handleBrowserFile(wpInput.files[0]);
        }
        wpInput.value = "";
      });
    }
    var wpReset = $("btn-wp-reset");
    if (wpReset) {
      wpReset.addEventListener("click", function () {
        if (FocusManager.isGuarded()) return;
        WallpaperService.reset();
      });
    }

    /* Screensaver settings controls */
    var ssBtns = document.querySelectorAll("#screensaver-options .option-tile");
    for (var s = 0; s < ssBtns.length; s++) {
      (function (btn) {
        btn.addEventListener("click", function () {
          if (FocusManager.isGuarded()) return;
          ScreensaverController.setMinutes(parseInt(btn.getAttribute("data-ss-min"), 10));
        });
      })(ssBtns[s]);
    }
    var ssTest = $("btn-ss-test");
    if (ssTest) {
      ssTest.addEventListener("click", function () {
        if (FocusManager.isGuarded()) return;
        FocusManager.openScreensaver();
      });
    }

    /* Murottal controls */
    var mBack = $("btn-murottal-back");
    if (mBack) {
      mBack.addEventListener("click", function () {
        if (FocusManager.isGuarded()) return;
        FocusManager.closeMurottal();
      });
    }
    var juzBack = $("btn-juz-back");
    if (juzBack) {
      juzBack.addEventListener("click", function () {
        if (FocusManager.isGuarded()) return;
        MurottalApp.backToJuzGrid();
      });
    }
    var tabBtns = document.querySelectorAll("#murottal-tabs .seg-btn");
    for (var t = 0; t < tabBtns.length; t++) {
      (function (btn, idx) {
        btn.addEventListener("click", function () {
          if (FocusManager.isGuarded()) return;
          FocusManager.murottalZone = "top";
          FocusManager.murottalTopIndex = idx;
          MurottalApp.setTab(btn.getAttribute("data-tab"));
          FocusManager.applyFocus();
        });
      })(tabBtns[t], t);
    }
    var qariBtns = document.querySelectorAll("#murottal-qaris .seg-btn");
    for (var q = 0; q < qariBtns.length; q++) {
      (function (btn, idx) {
        btn.addEventListener("click", function () {
          if (FocusManager.isGuarded()) return;
          FocusManager.murottalZone = "top";
          FocusManager.murottalTopIndex = 3 + idx;
          MurottalApp.setQari(btn.getAttribute("data-qari"));
          FocusManager.applyFocus();
        });
      })(qariBtns[q], q);
    }
    var prevBtn = $("btn-player-prev");
    var toggleBtn = $("btn-player-toggle");
    var nextBtn = $("btn-player-next");
    if (prevBtn) prevBtn.addEventListener("click", function () { if (!FocusManager.isGuarded()) MurottalApp.prev(); });
    if (toggleBtn) toggleBtn.addEventListener("click", function () { if (!FocusManager.isGuarded()) MurottalApp.togglePlay(); });
    if (nextBtn) nextBtn.addEventListener("click", function () { if (!FocusManager.isGuarded()) MurottalApp.next(); });
  }

  /* ===== Global Callbacks for MainActivity.kt (PLAN.md §6.2) ===== */

  window.__tvKey = function (key) {
    var normalized = String(key || "");
    if (normalized === "Back" || normalized === "GoBack" || normalized === "Backspace") {
      normalized = "Escape";
    } else if (normalized === "OK" || normalized === "Select") {
      normalized = "Enter";
    }
    return FocusManager.handleLogicalKey(normalized);
  };

  window.__tvOnPause = function () {
    MurottalApp.stop();
    ScreensaverController.clearTimer();
  };

  window.__tvOnResume = function () {
    WallpaperService.syncFromBridge(false);
    ClockAndCalendar.tick(false);
    FocusManager.applyFocus();
    ScreensaverController.resetIdle();
  };

  window.__tvOnWallpaperUpdated = function (url) {
    WallpaperService.revokeBrowserPreview();
    if (url && String(url).trim().length > 0) {
      WallpaperService.apply(String(url), "custom-stb");
      Toast.show("Wallpaper custom diperbarui");
    } else {
      WallpaperService.apply("", "default");
      Toast.show("Wallpaper dikembalikan ke bawaan");
    }
  };

  /* ===== Bootstrap ===== */

  function bootstrap() {
    ClockAndCalendar.initFormatters();
    PrayerService.loadSavedCity();
    WallpaperService.syncFromBridge(false);
    ScreensaverController.loadSetting();
    MurottalApp.init();

    bindDomEvents();
    bindGlobalInput();

    ClockAndCalendar.tick(true);
    setInterval(function () {
      ClockAndCalendar.tick(false);
    }, 1000);

    FocusManager.applyFocus();
    ScreensaverController.resetIdle();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootstrap);
  } else {
    bootstrap();
  }
})();
