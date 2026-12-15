/**
 * Nation Study V.2.5 — Tahap 1: Sistem 100 Level, Toko 50.000 Koin, Tukar XP->Koin,
 * Banyak Gelar, Misi & Tantangan Diperbanyak + Smart Routing & Starter Folder (v2-profile.js)
 */

(function () {
  const PROFILE_KEY = "nationStudy_profile";
  const FOLDERS_KEY = "nationStudy_folders";
  const QUOTA_KEY = "nationStudy_aiQuota";
  const CHECKED_QUESTS_KEY = "nationStudy_checkedQuests";
  const AUTH_HINT_KEY = "nationStudy_authHint";
  const PEAK_XP_KEY = "nationStudy_peakXp";

  const cropState = {
    img: null,
    zoom: 1,
    offsetX: 0,
    offsetY: 0,
  };

  const calState = {
    year: new Date().getFullYear(),
    month: new Date().getMonth(),
  };

  const uiState = {
    activeSubPage: "main", // 'main' | 'shop' | 'edit'
    shopTab: "catalog", // 'catalog' | 'exchange'
    shopCategory: "all", // 'all' | 'vip' | 'frame' | 'title' | 'item'
    levelPage: 0,
    lastDateStr: "",
    countdownTimer: null,
    isRendering: false,
  };

  function esc(str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatNum(n) {
    return Number(n || 0).toLocaleString("id-ID");
  }

  function toast(msg) {
    let el = document.getElementById("ns-v2-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "ns-v2-toast";
      el.className = "fixed top-20 right-4 z-50 px-4 py-2.5 rounded-xl shadow-lg text-xs sm:text-sm font-bold text-white transition-opacity duration-300";
      el.style.backgroundColor = "#1B4332";
      el.style.borderLeft = "4px solid #D97706";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.opacity = "1";
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.style.opacity = "0"; }, 3200);
  }

  function getTodayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function getTimeUntilMidnightText() {
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0);
    const diff = Math.max(0, midnight.getTime() - now.getTime());
    const hrs = String(Math.floor(diff / 3600000)).padStart(2, "0");
    const mins = String(Math.floor((diff % 3600000) / 60000)).padStart(2, "0");
    const secs = String(Math.floor((diff % 60000) / 1000)).padStart(2, "0");
    return `${hrs}:${mins}:${secs}`;
  }

  function isVipActive(p) {
    if (!p || !p.vipUntil) return false;
    return new Date(p.vipUntil).getTime() > Date.now();
  }

  // =========================================================================
  // 0. SARAN TAMBAHAN: STARTER FOLDER OTOMATIS UNTUK PENGGUNA BARU
  // =========================================================================
  function ensureStarterFolderIfEmpty() {
    try {
      const raw = localStorage.getItem(FOLDERS_KEY);
      const list = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(list) || list.length === 0) {
        const starter = [
          {
            id: "starter_folder_welcome",
            name: "📘 Panduan & Contoh Materi",
            subject: "Umum",
            createdAt: new Date().toISOString(),
            sources: [
              {
                id: "starter_src_1",
                title: "Teknik Belajar Aktif (Active Recall & Spaced Repetition)",
                type: "text",
                content:
                  "Active Recall adalah metode menguji ingatan secara aktif tanpa melihat catatan terlebih dahulu, misalnya melalui kuis singkat atau menjelaskan kembali materi dengan bahasa sendiri. Spaced Repetition adalah mengulang materi secara berkala (Hari ke-1, ke-3, ke-7, ke-14) agar informasi berpindah ke memori jangka panjang.",
              },
            ],
            notes: "Gunakan folder contoh ini untuk langsung mencoba Tutor AI, Rangkuman Cepat, Kuis, dan Flashcard!",
          },
        ];
        localStorage.setItem(FOLDERS_KEY, JSON.stringify(starter));
      }
    } catch (_) {}
  }

  // =========================================================================
  // PENGUNCI XP & RANK TERTINGGI (ANTI TURUN DARI DIAMOND KE GOLD)
  // =========================================================================
  function getPeakXp() {
    try {
      return Math.max(0, Number(localStorage.getItem(PEAK_XP_KEY)) || 0);
    } catch (_) {
      return 0;
    }
  }

  function recordPeakXp(xpVal) {
    const cur = getPeakXp();
    const next = Math.max(cur, Number(xpVal) || 0);
    if (next > cur) {
      try { localStorage.setItem(PEAK_XP_KEY, String(next)); } catch (_) {}
    }
    return next;
  }

  function getRankTierFromXp(xp) {
    const v = Number(xp) || 0;
    if (v >= 5000) return { name: "Mythic Nusantara", short: "Mythic", icon: "🌌" };
    if (v >= 2000) return { name: "Grandmaster Study", short: "Grandmaster", icon: "👑" };
    if (v >= 1000) return { name: "Berlian (Diamond)", short: "Diamond", icon: "💎" };
    if (v >= 500)  return { name: "Emas (Gold)", short: "Gold", icon: "🥇" };
    if (v >= 200)  return { name: "Perak (Silver)", short: "Silver", icon: "🥈" };
    return { name: "Perunggu (Bronze)", short: "Bronze", icon: "🥉" };
  }

  (function installStorageAntiDowngradeGuard() {
    const origSetItem = localStorage.setItem.bind(localStorage);
    localStorage.setItem = function (key, value) {
      if (key === PROFILE_KEY && typeof value === "string") {
        try {
          const incoming = JSON.parse(value);
          const prevRaw = localStorage.getItem(PROFILE_KEY);
          const prev = prevRaw ? JSON.parse(prevRaw) : {};
          const peak = Math.max(
            getPeakXp(),
            Number(prev.lifetimeXp) || 0,
            Number(prev.xp) || 0,
            Number(incoming.lifetimeXp) || 0,
            Number(incoming.xp) || 0
          );

          recordPeakXp(peak);
          incoming.lifetimeXp = peak;
          if ((Number(incoming.xp) || 0) < (Number(prev.xp) || 0) && !incoming._allowXpSpend) {
            incoming.xp = Math.max(Number(prev.xp) || 0, peak);
          }
          delete incoming._allowXpSpend;
          value = JSON.stringify(incoming);
        } catch (_) {}
      }
      return origSetItem(key, value);
    };
  })();

  // =========================================================================
  // 0A. ANTI-KEDIP LOGIN SAAT REFRESH
  // =========================================================================
  function detectStoredSessionName() {
    try {
      const hintRaw = localStorage.getItem(AUTH_HINT_KEY);
      if (hintRaw) {
        const hint = JSON.parse(hintRaw);
        if (hint?.name) return hint.name;
      }
      const pRaw = localStorage.getItem(PROFILE_KEY);
      if (pRaw) {
        const p = JSON.parse(pRaw);
        if (p?.email || p?.uid) return p.name || "Pelajar";
      }
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i) || "";
        if (k.startsWith("firebase:authUser:")) {
          const fbUser = JSON.parse(localStorage.getItem(k) || "{}");
          if (fbUser?.uid) return fbUser.displayName || fbUser.email?.split("@")[0] || "Pelajar";
        }
      }
    } catch (_) {}
    return "";
  }

  function preventLoginFlickerOnBoot() {
    const savedUserName = detectStoredSessionName();
    if (!savedUserName) return;

    const firstName = savedUserName.trim().split(/\s+/)[0];

    if (!document.getElementById("v2-auth-guard-style")) {
      const st = document.createElement("style");
      st.id = "v2-auth-guard-style";
      st.textContent = `[data-v2-login-masked="1"] { visibility: hidden !important; }`;
      document.head?.appendChild(st);
    }

    const maskLoginNodes = () => {
      document.querySelectorAll("button, a, span, div").forEach(el => {
        if (el.closest("#v2-profile-top-slot") || el.closest("#v2-profile-extras")) return;
        const directText = Array.from(el.childNodes)
          .filter(n => n.nodeType === 3)
          .map(n => n.textContent.trim())
          .join(" ")
          .trim();

        const fullText = (el.textContent || "").trim();

        if ((el.tagName === "BUTTON" || el.tagName === "A") && fullText.length <= 28) {
          if (/\b(masuk\s*\/\s*login|login\s*\/\s*masuk|masuk\s*akun|login\s*akun|masuk|login)\b/i.test(fullText)) {
            el.dataset.v2OriginalLoginText = fullText;
            el.textContent = `👤 ${firstName}`;
            return;
          }
        }

        if (directText && /^(belum login|silakan masuk|masuk untuk sinkron)/i.test(directText)) {
          const box = el.closest(".rounded-xl, .rounded-2xl") || el;
          box.dataset.v2LoginMasked = "1";
        }
      });
    };

    maskLoginNodes();
    const timer = setInterval(maskLoginNodes, 50);

    setTimeout(() => {
      clearInterval(timer);
      document.getElementById("v2-auth-guard-style")?.remove();
      document.querySelectorAll('[data-v2-login-masked="1"]').forEach(el => {
        delete el.dataset.v2LoginMasked;
      });
    }, 2200);
  }

  function setupAuthHintWatcher() {
    const attach = () => {
      const auth = window.firebase?.auth?.();
      if (!auth || auth._v2WatcherReady) return;
      auth._v2WatcherReady = true;

      auth.onAuthStateChanged(user => {
        document.getElementById("v2-auth-guard-style")?.remove();
        document.querySelectorAll('[data-v2-login-masked="1"]').forEach(el => {
          delete el.dataset.v2LoginMasked;
        });

        if (user) {
          const p = getProfile();
          const name = user.displayName || p.name || user.email?.split("@")[0] || "Pelajar";
          localStorage.setItem(AUTH_HINT_KEY, JSON.stringify({ uid: user.uid, name, email: user.email || "" }));
          let changed = false;
          if (p.email !== user.email && user.email) { p.email = user.email; changed = true; }
          if (p.uid !== user.uid) { p.uid = user.uid; changed = true; }
          if ((!p.name || p.name === "Pelajar Nusantara") && user.displayName) { p.name = user.displayName; changed = true; }
          if (changed) localStorage.setItem(PROFILE_KEY, JSON.stringify(p));

          setTimeout(() => {
            saveProfile(getProfile());
            renderProfileAll(true);
            renderHomeHub(true);
          }, 500);
        } else {
          localStorage.removeItem(AUTH_HINT_KEY);
          document.querySelectorAll("[data-v2-original-login-text]").forEach(el => {
            el.textContent = el.dataset.v2OriginalLoginText;
            delete el.dataset.v2OriginalLoginText;
          });
        }
      });
    };
    attach();
    setTimeout(attach, 600);
    setTimeout(attach, 1800);
  }

  // =========================================================================
  // 0B. POOL TANTANGAN, MISI & PENCAPAIAN HARIAN DIPERBANYAK (8 SET ROTASI)
  // =========================================================================
  const TANTANGAN_SETS = [
    [
      "Baca 1 tips belajar di papan berjalan atas",
      "Lengkapi nama dan bio di halaman Profil",
      "Buka 1 Folder Study & tinjau sumber materi",
      "Klaim Check-In kehadiran harian hari ini",
    ],
    [
      "Buka menu Belajar dan buat 1 ringkasan catatan",
      "Ajukan 1 pertanyaan konsep sulit ke Tutor AI",
      "Uji pemahamanmu dengan membuat 1 paket kuis AI",
      "Tulis 3 poin inti hasil belajar di catatan",
    ],
    [
      "Susun target belajar harianmu dalam 25 menit fokus",
      "Rapikan judul atau catatan di dalam Folder Study",
      "Cek peringkatmu di tab Rank & Akun hari ini",
      "Tukar atau cek target hadiahmu di Toko Study",
    ],
    [
      "Ulas kembali 1 materi pelajaran yang sudah tersimpan",
      "Minta Tutor AI menjelaskan contoh soal langkah demi langkah",
      "Buat 1 set kartu kilat (flashcard) dari materi",
      "Selesaikan minimal 2 misi harian di halaman Profil",
    ],
    [
      "Buat folder mata pelajaran baru sesuai jadwal sekolah",
      "Unggah atau tempel ringkasan materi ke dalam folder",
      "Diskusikan 2 topik berbeda bersama Tutor AI",
      "Periksa progres kenaikan level menuju Lv. 100",
    ],
    [
      "Latihan metode Active Recall pada 1 bab pelajaran",
      "Minta AI membuatkan 5 soal latihan pilihan ganda",
      "Evaluasi jawaban salah bersama Tutor AI",
      "Simpan rangkuman akhir ke dalam catatan folder",
    ],
    [
      "Baca ulang catatan minggu lalu selama 10 menit",
      "Tanyakan hubungan antar konsep pada materi pilihanmu",
      "Selesaikan seluruh Misi & Tantangan Harian sesi ini",
      "Bagikan semangat belajar & cek papan peringkat",
    ],
    [
      "Rancang peta konsep dari 1 sumber dokumen belajar",
      "Uji hafalan rumus atau istilah penting dengan AI",
      "Klaim seluruh hadiah pencapaian harian yang terbuka",
      "Kumpulkan XP untuk konversi Koin di Toko Hadiah",
    ],
  ];

  function getCheckedQuestsMap(seed = 0) {
    try {
      const raw = JSON.parse(localStorage.getItem(CHECKED_QUESTS_KEY) || "{}");
      if (raw.date === getTodayISO() && (raw.seed ?? 0) === seed && raw.items) {
        return raw.items;
      }
    } catch (_) {}
    return {};
  }

  function setCheckedQuestState(questKey, isChecked, seed = 0) {
    const current = getCheckedQuestsMap(seed);
    if (isChecked) current[questKey] = true;
    else delete current[questKey];
    localStorage.setItem(CHECKED_QUESTS_KEY, JSON.stringify({ date: getTodayISO(), seed, items: current }));
  }

  function getTantanganCardElement() {
    const anchor = document.getElementById("profile-level-title") || document.getElementById("profile-xp-bar");
    if (!anchor) return null;
    return anchor.closest(".rounded-2xl") || anchor.parentElement?.parentElement;
  }

  function applyRotatedTantanganTasks(p) {
    const tantanganCard = getTantanganCardElement();
    if (!tantanganCard) return;

    const seed = Number(p.questSeed) || 0;
    const tasks = TANTANGAN_SETS[seed % TANTANGAN_SETS.length];
    const checkedMap = getCheckedQuestsMap(seed);

    let box = document.getElementById("v2-tantangan-rotated-list");
    if (!box) {
      tantanganCard.querySelectorAll('input[type="checkbox"]').forEach(cb => {
        const listWrapper = cb.closest(".space-y-2, .space-y-2\\.5, .space-y-3, ul") || cb.closest("label, div")?.parentElement;
        if (listWrapper && listWrapper !== tantanganCard && !listWrapper.contains(document.getElementById("profile-xp-bar"))) {
          listWrapper.style.display = "none";
        }
      });

      tantanganCard.querySelectorAll("div, p, span, h3, h4").forEach(el => {
        if (el.children.length === 0 && /^misi harian$/i.test((el.textContent || "").trim())) {
          el.style.display = "none";
        }
      });

      box = document.createElement("div");
      box.id = "v2-tantangan-rotated-list";
      box.className = "mt-3 space-y-2";
      tantanganCard.appendChild(box);
    }

    box.innerHTML = `
      <div class="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider opacity-70 pt-1">
        <span>TANTANGAN BELAJAR (SET #${seed + 1})</span>
        <span class="text-amber-600">+12 XP & +10 Koin / Tugas</span>
      </div>
      <div class="space-y-2">
        ${tasks.map((label, idx) => {
          const qKey = `t_s${seed}_${idx}`;
          const isDone = Boolean(checkedMap[qKey]);
          return `
            <label data-v2-tantangan-row="${esc(qKey)}" class="flex items-center justify-between gap-3 p-3 rounded-xl border border-gray-200 dark:border-[#263A32] bg-[#F4F7F4] dark:bg-[#0D1512] cursor-pointer transition ${isDone ? "opacity-75" : ""}">
              <div class="flex items-center gap-2.5 min-w-0">
                <input type="checkbox" data-v2-rotated-cb="${esc(qKey)}" ${isDone ? "checked" : ""} class="w-4 h-4 rounded accent-[#1B4332] shrink-0" />
                <span class="text-xs font-semibold ${isDone ? "line-through opacity-70" : ""}">${esc(label)}</span>
              </div>
              <span class="px-2.5 py-0.5 rounded-lg text-[10px] font-extrabold shrink-0 ${
                isDone
                  ? "bg-emerald-600/15 text-emerald-600"
                  : "bg-amber-500/15 text-amber-600"
              }">
                ${isDone ? "Selesai" : "Aktif"}
              </span>
            </label>
          `;
        }).join("")}
      </div>
    `;
  }

  function performDailyRefreshOrMidnightReset(p, isManualRefresh = false) {
    const today = getTodayISO();
    const isNewDay = p.dailyDate !== today || p.lastResetDate !== today;

    if (!isNewDay && !isManualRefresh) return false;

    p.dailyDate = today;
    p.lastResetDate = today;
    p.questSeed = ((Number(p.questSeed) || 0) + 1) % 1000;
    p.dailyClaimed = [];
    p.dailyAchClaimed = [];
    p.dailyStartXp = p.xp || 0;
    p.dailyStartAiCount = getRawAiUsageToday();
    p.dailyStats = {
      checkedIn: false,
      foldersCreatedToday: 0,
      aiUsedToday: 0,
    };

    if (Array.isArray(p.dailyMissions)) p.dailyMissions = [];
    if (Array.isArray(p.completedMissions)) p.completedMissions = [];
    if (Array.isArray(p.missions)) p.missions = [];
    if (p.missionStatus && typeof p.missionStatus === "object") p.missionStatus = {};

    localStorage.setItem(CHECKED_QUESTS_KEY, JSON.stringify({ date: today, seed: p.questSeed, items: {} }));
    return true;
  }

  function getRawAiUsageToday() {
    const today = getTodayISO();
    try {
      const q = JSON.parse(localStorage.getItem(QUOTA_KEY) || "{}");
      if (q.date === today) {
        return (q.tutor || 0) + (q.generate || 0);
      }
    } catch (_) {}
    return 0;
  }

  function mergeProfileSafely(localP, incomingP) {
    if (!localP || typeof localP !== "object") return incomingP;
    if (!incomingP || typeof incomingP !== "object") return localP;

    const merged = { ...localP, ...incomingP };
    const peak = Math.max(
      getPeakXp(),
      Number(localP.xp) || 0,
      Number(incomingP.xp) || 0,
      Number(localP.lifetimeXp) || 0,
      Number(incomingP.lifetimeXp) || 0
    );
    recordPeakXp(peak);

    merged.xp = Math.max(Number(localP.xp) || 0, Number(incomingP.xp) || 0);
    merged.lifetimeXp = peak;
    merged.coins = Math.max(Number(localP.coins) || 0, Number(incomingP.coins) || 0);
    merged.streak = Math.max(Number(localP.streak) || 1, Number(incomingP.streak) || 1);
    merged.streakShields = Math.max(Number(localP.streakShields) || 0, Number(incomingP.streakShields) || 0);

    merged.checkInDates = Array.from(new Set([...(localP.checkInDates || []), ...(incomingP.checkInDates || [])]));
    merged.claimedMilestones = Array.from(new Set([...(localP.claimedMilestones || []), ...(incomingP.claimedMilestones || [])]));
    merged.claimedLevels = Array.from(new Set([...(localP.claimedLevels || []), ...(incomingP.claimedLevels || [])]));
    merged.ownedFrames = Array.from(new Set(["none", ...(localP.ownedFrames || []), ...(incomingP.ownedFrames || [])]));
    merged.ownedTitles = Array.from(new Set(["default", ...(localP.ownedTitles || []), ...(incomingP.ownedTitles || [])]));

    const today = getTodayISO();
    if (localP.dailyDate === today || localP.lastResetDate === today) {
      merged.dailyDate = today;
      merged.lastResetDate = today;
      merged.questSeed = Number(localP.questSeed) || 0;
      merged.dailyClaimed = Array.isArray(localP.dailyClaimed) ? localP.dailyClaimed : [];
      merged.dailyAchClaimed = Array.isArray(localP.dailyAchClaimed) ? localP.dailyAchClaimed : [];
      merged.dailyMissions = Array.isArray(localP.dailyMissions) ? localP.dailyMissions : [];
      merged.completedMissions = Array.isArray(localP.completedMissions) ? localP.completedMissions : [];
    }

    if (localP.vipUntil && (!incomingP.vipUntil || new Date(localP.vipUntil) > new Date(incomingP.vipUntil))) {
      merged.vipUntil = localP.vipUntil;
    }
    if (localP.activeFrame && localP.activeFrame !== "none") merged.activeFrame = localP.activeFrame;
    if (localP.activeTitle && localP.activeTitle !== "default") merged.activeTitle = localP.activeTitle;
    if (localP.avatar && localP.avatar.startsWith("data:")) merged.avatar = localP.avatar;
    if (localP.bio) merged.bio = localP.bio;
    if (localP.name && localP.name !== "Pelajar Nusantara") merged.name = localP.name;

    return merged;
  }

  function getProfile() {
    try {
      const raw = localStorage.getItem(PROFILE_KEY);
      const p = raw ? JSON.parse(raw) : {};
      if (!Array.isArray(p.checkInDates)) p.checkInDates = [];
      if (!Array.isArray(p.claimedMilestones)) p.claimedMilestones = [];
      if (!Array.isArray(p.dailyAchClaimed)) p.dailyAchClaimed = [];
      if (!Array.isArray(p.claimedLevels)) p.claimedLevels = [];
      if (!Array.isArray(p.ownedFrames)) p.ownedFrames = ["none"];
      if (!Array.isArray(p.ownedTitles)) p.ownedTitles = ["default"];
      if (!p.activeFrame) p.activeFrame = "none";
      if (!p.activeTitle) p.activeTitle = "default";
      if (typeof p.bio !== "string") p.bio = "Pelajar aktif yang terus bertumbuh setiap hari di Nation Study.";
      if (typeof p.xp !== "number") p.xp = 0;

      const peak = recordPeakXp(Math.max(p.lifetimeXp || 0, p.xp || 0));
      p.lifetimeXp = peak;
      if (p.xp === 0 && peak > 0) p.xp = peak;

      if (typeof p.coins !== "number") p.coins = 50;
      if (typeof p.streakShields !== "number") p.streakShields = 0;
      if (typeof p.questSeed !== "number") p.questSeed = 0;
      if (typeof p.dailyStartXp !== "number") p.dailyStartXp = p.xp;
      if (typeof p.dailyStartAiCount !== "number") p.dailyStartAiCount = 0;

      const didReset = performDailyRefreshOrMidnightReset(p, false);
      if (!p.certSerial) {
        p.certSerial = "NS-" + new Date().getFullYear() + "-" + Math.floor(100000 + Math.random() * 900000);
        localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
      } else if (didReset) {
        localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
      }
      return p;
    } catch (_) {
      return {
        name: "Pelajar Nusantara",
        bio: "Pelajar aktif di Nation Study.",
        xp: getPeakXp(),
        lifetimeXp: getPeakXp(),
        dailyStartXp: getPeakXp(),
        dailyStartAiCount: 0,
        questSeed: 0,
        coins: 50,
        streak: 1,
        streakShields: 0,
        checkInDates: [],
        claimedMilestones: [],
        dailyAchClaimed: [],
        claimedLevels: [],
        ownedFrames: ["none"],
        activeFrame: "none",
        ownedTitles: ["default"],
        activeTitle: "default",
        dailyDate: getTodayISO(),
        lastResetDate: getTodayISO(),
        dailyClaimed: [],
        dailyStats: { checkedIn: false, foldersCreatedToday: 0, aiUsedToday: 0 },
        certSerial: "NS-2026-100001",
      };
    }
  }

  function saveProfile(p, allowXpSpend = false) {
    const peak = recordPeakXp(Math.max(p.lifetimeXp || 0, p.xp || 0));
    p.lifetimeXp = peak;
    if (allowXpSpend) p._allowXpSpend = true;
    localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
    syncStatsHeader(p);
    renderHomeHub(true);
    try {
      if (typeof window.NS_V2_SOCIAL?.pushProfileToCloud === "function") {
        window.NS_V2_SOCIAL.pushProfileToCloud();
      }
    } catch (_) {}
  }

  // =========================================================================
  // 1. GELAR AKADEMIK DIPERBANYAK (12 GELAR) & BINGKAI AVATAR (6 BINGKAI)
  // =========================================================================
  function getTitleLabel(titleId, lv) {
    const map = {
      default: getRankTitle(lv),
      pioneer: "🌱 Perintis Ilmu",
      seeker: "🔍 Pejuang Ilmu",
      note_master: "📝 Ahli Rangkuman",
      quiz_ace: "🎯 Maestro Kuis",
      night_owl: "🦉 Penjelajah Malam",
      critical_thinker: "🧠 Pemikir Kritis",
      scholar_young: "🎓 Cendekiawan Muda",
      polymath: "📚 Polimatik Nusantara",
      sage_akademik: "🏛️ Begawan Akademik",
      legend_nusantara: "🏆 Legenda Nusantara",
      eternal_grandmaster: "🌌 Grandmaster Abadi Lv.100",
    };
    return map[titleId] || getRankTitle(lv);
  }

  function getRankTitle(lv) {
    if (lv <= 5) return "Pelajar Pemula";
    if (lv <= 15) return "Penjelajah Ilmu";
    if (lv <= 30) return "Pembelajar Tekun";
    if (lv <= 50) return "Cendekia Utama";
    if (lv <= 75) return "Master Akademik";
    if (lv <= 99) return "Grandmaster Nusantara";
    return "Legenda Abadi Lv.100";
  }

  function applyAvatarFrame(frameId) {
    ["profile-avatar-img", "v2-top-avatar", "v2-edit-preview-avatar"].forEach(id => {
      const imgEl = document.getElementById(id);
      if (!imgEl) return;
      if (frameId === "gold") {
        imgEl.style.boxShadow = "0 0 0 3px #D97706, 0 0 16px rgba(217, 119, 6, 0.7)";
      } else if (frameId === "diamond") {
        imgEl.style.boxShadow = "0 0 0 3px #38BDF8, 0 0 18px rgba(56, 189, 248, 0.8)";
      } else if (frameId === "fire") {
        imgEl.style.boxShadow = "0 0 0 3px #EF4444, 0 0 20px rgba(239, 68, 68, 0.85)";
      } else if (frameId === "aurora") {
        imgEl.style.boxShadow = "0 0 0 3px #10B981, 0 0 20px rgba(16, 185, 129, 0.85)";
      } else if (frameId === "galaxy") {
        imgEl.style.boxShadow = "0 0 0 3px #A855F7, 0 0 22px rgba(168, 85, 247, 0.9)";
      } else {
        imgEl.style.boxShadow = "";
      }
    });
  }

  function syncHomeRankCard(baseXp) {
    const tier = getRankTierFromXp(baseXp);
    document.querySelectorAll("span, div, p").forEach(el => {
      if (el.closest("#v2-profile-top-slot") || el.closest("#v2-profile-extras")) return;
      if (el.children.length > 0) return;
      const txt = (el.textContent || "").trim();
      if (/^(🥇|🥈|🥉|💎|👑|🌌)?\s*(Perunggu|Perak|Emas|Berlian|Grandmaster|Mythic)\s*\((Bronze|Silver|Gold|Diamond|Mythic)\)\s*•/i.test(txt)) {
        const parts = txt.split("•");
        const emailPart = parts[1] ? ` • ${parts[1].trim()}` : "";
        el.textContent = `${tier.icon} ${tier.name}${emailPart}`;
      }
    });
  }

  function syncStatsHeader(p) {
    const baseXp = Math.max(getPeakXp(), p.lifetimeXp || 0, p.xp || 0);
    const lv = Math.min(100, Math.floor(baseXp / 100) + 1);
    const modXp = lv >= 100 ? 100 : baseXp % 100;
    const vip = isVipActive(p);

    const hx = document.getElementById("home-xp");
    const hl = document.getElementById("home-level");
    const hs = document.getElementById("home-streak");
    if (hx) hx.textContent = `${formatNum(baseXp)} XP`;
    if (hl) hl.textContent = `Lv. ${lv}/100`;
    if (hs) hs.textContent = `${p.streak || 1} Hari`;

    const lvTitle = document.getElementById("profile-level-title");
    const xpTxt = document.getElementById("profile-xp-text");
    const xpBar = document.getElementById("profile-xp-bar");
    const badge = document.getElementById("profile-streak-badge");
    if (lvTitle) {
      lvTitle.textContent = `Level ${lv}/100 — ${getTitleLabel(p.activeTitle, lv)}${vip ? " ⭐ VIP" : ""}`;
    }
    if (xpTxt) xpTxt.textContent = `${modXp} / 100 XP • ✨ ${formatNum(p.xp || 0)} XP Tukar • 🪙 ${formatNum(p.coins || 0)} Koin`;
    if (xpBar) xpBar.style.width = `${modXp}%`;
    if (badge) badge.textContent = `🔥 ${p.streak || 1} Hari Streak${p.streakShields > 0 ? ` • 🛡️ ${p.streakShields}` : ""}`;

    syncHomeRankCard(baseXp);
    applyAvatarFrame(p.activeFrame);
  }

  window.NationStudyRewards = {
    isVip: () => isVipActive(getProfile()),
    getCoins: () => getProfile().coins || 0,
    mergeProfileSafely,
    addRewards: (xpAdd = 0, coinAdd = 0, reason = "") => {
      const p = getProfile();
      p.xp = (p.xp || 0) + xpAdd;
      p.lifetimeXp = Math.max(getPeakXp(), p.lifetimeXp || 0, p.xp) + xpAdd;
      p.coins = (p.coins || 0) + coinAdd;
      if (reason.toLowerCase().includes("ai") || reason.toLowerCase().includes("rangkuman") || reason.toLowerCase().includes("kuis")) {
        p.dailyStats.aiUsedToday = (p.dailyStats.aiUsedToday || 0) + 1;
      }
      saveProfile(p);
      renderProfileAll(true);
      if (reason) toast(`+${xpAdd} XP & +${coinAdd} Koin: ${reason}`);
    },
  };

  // =========================================================================
  // 2. PANGKAS & SELARASKAN FOTO PROFIL
  // =========================================================================
  function openCropModal(file) {
    const reader = new FileReader();
    reader.onload = function (ev) {
      const image = new Image();
      image.onload = function () {
        cropState.img = image;
        cropState.zoom = 1;
        cropState.offsetX = 0;
        cropState.offsetY = 0;

        let modal = document.getElementById("ns-crop-modal");
        let body = document.getElementById("ns-crop-modal-body");
        if (!modal) {
          modal = document.createElement("div");
          modal.id = "ns-crop-modal";
          modal.className = "fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4";
          body = document.createElement("div");
          body.id = "ns-crop-modal-body";
          body.className = "w-full flex justify-center";
          modal.appendChild(body);
          document.body.appendChild(modal);
        }

        body.innerHTML = `
          <div class="bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] rounded-2xl max-w-sm w-full p-5 shadow-2xl space-y-4">
            <div class="flex items-center justify-between border-b border-gray-200 dark:border-[#263A32] pb-2.5">
              <h3 class="text-base font-extrabold">✂️ Pangkas & Selaraskan Foto</h3>
              <button type="button" id="v2-close-crop" class="px-2 py-1 rounded text-sm font-bold">✕</button>
            </div>
            <div class="flex justify-center">
              <canvas id="v2-crop-canvas" width="240" height="240" class="rounded-2xl border-2 border-[#1B4332] bg-black/10 shadow-inner"></canvas>
            </div>
            <div class="space-y-2.5 text-xs">
              <div>
                <div class="flex justify-between font-bold opacity-75 mb-1">
                  <span>Perbesar (Zoom)</span>
                  <span id="v2-zoom-label">100%</span>
                </div>
                <input type="range" id="v2-crop-zoom" min="1" max="3" step="0.05" value="1" class="w-full accent-[#1B4332]" />
              </div>
              <div class="grid grid-cols-2 gap-2">
                <div>
                  <label class="block font-bold opacity-75 mb-1">Geser Kiri / Kanan</label>
                  <input type="range" id="v2-crop-x" min="-150" max="150" step="2" value="0" class="w-full accent-[#1B4332]" />
                </div>
                <div>
                  <label class="block font-bold opacity-75 mb-1">Geser Atas / Bawah</label>
                  <input type="range" id="v2-crop-y" min="-150" max="150" step="2" value="0" class="w-full accent-[#1B4332]" />
                </div>
              </div>
            </div>
            <div class="flex justify-end gap-2 pt-2 border-t border-gray-200 dark:border-[#263A32]">
              <button type="button" id="v2-cancel-crop" class="px-4 py-2 rounded-xl border border-gray-300 dark:border-[#263A32] text-xs font-bold">Batal</button>
              <button type="button" id="v2-apply-crop" class="px-4 py-2 rounded-xl bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-xs font-bold">Simpan Foto</button>
            </div>
          </div>
        `;

        modal.classList.remove("hidden");
        drawCropCanvas();
      };
      image.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  function drawCropCanvas() {
    const canvas = document.getElementById("v2-crop-canvas");
    if (!canvas || !cropState.img) return;
    const ctx = canvas.getContext("2d");
    const size = canvas.width;
    const img = cropState.img;

    ctx.clearRect(0, 0, size, size);
    const baseScale = Math.max(size / img.width, size / img.height);
    const scale = baseScale * cropState.zoom;
    const drawW = img.width * scale;
    const drawH = img.height * scale;
    const dx = (size - drawW) / 2 + cropState.offsetX;
    const dy = (size - drawH) / 2 + cropState.offsetY;
    ctx.drawImage(img, dx, dy, drawW, drawH);
  }

  // =========================================================================
  // 3. SISTEM 100 LEVEL (LV. 2 - LV. 100), MISI & PENCAPAIAN DIPERBANYAK, TOKO 50.000 KOIN
  // =========================================================================
  function getAllLevelRewards(currentLv) {
    const milestones = {
      5:   { title: "🎉 HADIAH BESAR Lv.5: Gelar Perintis Ilmu 🌱 + 250 Koin", desc: "Tonggak awal perjalanan akademis + 250 Koin", titleUnlock: "pioneer", coins: 250, major: true },
      10:  { title: "🎉 HADIAH BESAR Lv.10: Bingkai Emas 👑 + 600 Koin", desc: "Bingkai cahaya emas + modal besar Toko Hadiah", frame: "gold", coins: 600, major: true },
      15:  { title: "🎉 HADIAH BESAR Lv.15: Gelar Pejuang Ilmu 🔍 + 900 Koin", desc: "Identitas pelajar tangguh + 900 Koin Study", titleUnlock: "seeker", coins: 900, major: true },
      20:  { title: "🎉 HADIAH BESAR Lv.20: 3x Perisai 🛡️ + 1.500 Koin", desc: "Perlindungan penuh streak + 1.500 Koin Study", shield: 3, coins: 1500, major: true },
      25:  { title: "🎉 HADIAH BESAR Lv.25: Gelar Ahli Rangkuman 📝 + 2.000 Koin", desc: "Penghargaan catatan terbaik + 2.000 Koin", titleUnlock: "note_master", coins: 2000, major: true },
      30:  { title: "🎉 HADIAH BESAR Lv.30: Bingkai Berlian 💎 + 2.800 Koin", desc: "Bingkai kristal biru + 2.800 Koin Study", frame: "diamond", coins: 2800, major: true },
      40:  { title: "🎉 HADIAH BESAR Lv.40: Gelar Maestro Kuis 🎯 + 4.000 Koin", desc: "Penguasa latihan soal + 4.000 Koin Study", titleUnlock: "quiz_ace", coins: 4000, major: true },
      50:  { title: "⭐ HADIAH BESAR Lv.50: Trial VIP (3 Hari) + 6.000 Koin", desc: "Separuh jalan menuju Lv.100! Buka AI 70B 3 Hari + 6.000 Koin", vipDays: 3, coins: 6000, major: true },
      60:  { title: "🎉 HADIAH BESAR Lv.60: Bingkai Aurora 🌿 + 7.500 Koin", desc: "Bingkai hijau zamrud bercahaya + 7.500 Koin", frame: "aurora", coins: 7500, major: true },
      70:  { title: "🎉 HADIAH BESAR Lv.70: Gelar Pemikir Kritis 🧠 + 9.000 Koin", desc: "Gelar analis tingkat tinggi + 9.000 Koin", titleUnlock: "critical_thinker", coins: 9000, major: true },
      75:  { title: "⭐ HADIAH BESAR Lv.75: Trial VIP (5 Hari) + 11.000 Koin", desc: "Tiga perempat perjalanan! VIP 5 Hari + 11.000 Koin", vipDays: 5, coins: 11000, major: true },
      80:  { title: "🎉 HADIAH BESAR Lv.80: Bingkai Api Legendaris 🔥 + 13.000 Koin", desc: "Bingkai api merah menyala + 13.000 Koin", frame: "fire", coins: 13000, major: true },
      90:  { title: "🎉 HADIAH BESAR Lv.90: Gelar Begawan Akademik 🏛️ + 16.000 Koin", desc: "Selangkah lagi menuju puncak + 16.000 Koin", titleUnlock: "sage_akademik", coins: 16000, major: true },
      95:  { title: "🎉 HADIAH BESAR Lv.95: Bingkai Galaksi 🌌 + 20.000 Koin", desc: "Bingkai kosmik paling langka + 20.000 Koin", frame: "galaxy", coins: 20000, major: true },
      100: { title: "👑 HADIAH UTAMA LV. 100: SCHOLAR VIP (30 HARI) + 10.000 KOIN", desc: "Puncak tertinggi! Akses VIP 30 Hari penuh + Gelar Grandmaster Abadi + 10.000 Koin!", vipDays: 30, coins: 10000, titleUnlock: "eternal_grandmaster", major: true },
    };

    const list = [];
    for (let lv = 2; lv <= 100; lv++) {
      if (milestones[lv]) {
        list.push({ level: lv, ...milestones[lv], unlocked: currentLv >= lv });
      } else if (lv % 4 === 0) {
        const shieldCount = lv >= 50 ? 2 : 1;
        const bonusCoins = lv * 20;
        list.push({
          level: lv,
          title: `${shieldCount}x Perisai Streak 🛡️ + ${formatNum(bonusCoins)} Koin`,
          desc: `Perlindungan streak & tabungan koin Level ${lv}`,
          shield: shieldCount,
          coins: bonusCoins,
          unlocked: currentLv >= lv,
        });
      } else {
        const coinReward = lv * 25;
        list.push({
          level: lv,
          title: `+${formatNum(coinReward)} Koin Study`,
          desc: `Hadiah kenaikan Level ${lv} untuk ditukar di Toko Hadiah`,
          coins: coinReward,
          unlocked: currentLv >= lv,
        });
      }
    }
    return list;
  }

  // Misi & Tantangan Harian Diperbanyak (6 Misi per sesi)
  function getDailyQuestsData(profile) {
    const today = getTodayISO();
    const seed = Number(profile.questSeed) || 0;
    const checkedToday = (profile.checkInDates || []).includes(today) || Boolean(profile.dailyStats?.checkedIn);
    const checkedMap = getCheckedQuestsMap(seed);
    const checkedCount = Object.keys(checkedMap).length;

    const currentRawAi = getRawAiUsageToday();
    const aiDelta = Math.max(profile.dailyStats?.aiUsedToday || 0, currentRawAi - (profile.dailyStartAiCount || 0));

    let folderCount = 0;
    try {
      const f = JSON.parse(localStorage.getItem(FOLDERS_KEY) || "[]");
      folderCount = Array.isArray(f) ? f.length : 0;
    } catch (_) {}

    const pools = [
      [
        { id: `dq_${seed}_1`, title: "Check-In Kehadiran Harian", desc: "Klik tombol Check-In di kalender belajar", xp: 15, coins: 25, done: checkedToday },
        { id: `dq_${seed}_2`, title: "Selesaikan 1 Tantangan Belajar", desc: "Centang minimal 1 item di kartu Tantangan Belajar", xp: 15, coins: 25, done: checkedCount >= 1 },
        { id: `dq_${seed}_3`, title: "Tanya Tutor AI Minimal 1x", desc: "Diskusikan topik pelajaran dengan Tutor AI", xp: 20, coins: 35, done: aiDelta >= 1 },
        { id: `dq_${seed}_4`, title: "Selesaikan 3 Tantangan Belajar", desc: "Centang minimal 3 item di Tantangan Belajar", xp: 25, coins: 45, done: checkedCount >= 3 },
        { id: `dq_${seed}_5`, title: "Sesi Belajar Aktif (3x AI)", desc: "Gunakan fitur AI sebanyak 3 kali pada sesi ini", xp: 35, coins: 60, done: aiDelta >= 3 },
        { id: `dq_${seed}_6`, title: "Sapu Bersih 4/4 Tantangan", desc: "Tuntaskan seluruh 4 tantangan belajar hari ini", xp: 45, coins: 80, done: checkedCount >= 4 },
      ],
      [
        { id: `dq_${seed}_1`, title: "Selesaikan 2 Tantangan Belajar", desc: "Centang 2 item di kartu Tantangan Belajar", xp: 20, coins: 35, done: checkedCount >= 2 },
        { id: `dq_${seed}_2`, title: "Latihan Soal / Rangkuman AI", desc: "Gunakan Alat Belajar AI minimal 1 kali", xp: 20, coins: 35, done: aiDelta >= 1 },
        { id: `dq_${seed}_3`, title: "Arsip Materi Terorganisir", desc: "Pastikan memiliki minimal 1 Folder Study aktif", xp: 15, coins: 25, done: folderCount >= 1 },
        { id: `dq_${seed}_4`, title: "Maraton Tanya Jawab AI (2x)", desc: "Lakukan minimal 2 interaksi belajar dengan AI", xp: 25, coins: 45, done: aiDelta >= 2 },
        { id: `dq_${seed}_5`, title: "Absensi Harian Tercatat", desc: "Pastikan status Check-In hari ini sudah aktif", xp: 15, coins: 25, done: checkedToday },
        { id: `dq_${seed}_6`, title: "Eksplorasi AI Mendalam (5x)", desc: "Gunakan AI minimal 5 kali untuk memperdalam materi", xp: 55, coins: 100, done: aiDelta >= 5 },
      ],
    ];

    return pools[seed % pools.length];
  }

  // Pencapaian Harian Diperbanyak (5 Pencapaian per sesi)
  function getDailyAchievementsData(profile) {
    const today = getTodayISO();
    const seed = Number(profile.questSeed) || 0;
    const checkedToday = (profile.checkInDates || []).includes(today) || Boolean(profile.dailyStats?.checkedIn);
    const sessionXp = Math.max(0, (profile.xp || 0) - (profile.dailyStartXp ?? (profile.xp || 0)));
    const questsDoneCount = getDailyQuestsData(profile).filter(q => q.done).length;
    const checkedTasksCount = Object.keys(getCheckedQuestsMap(seed)).length;

    const pools = [
      [
        { id: `dach_${seed}_1`, title: "Langkah Pertama Sesi Ini", desc: "Centang minimal 1 item di Tantangan Belajar", xp: 15, coins: 25, unlocked: checkedTasksCount >= 1 },
        { id: `dach_${seed}_2`, title: "Penakluk 2 Misi Harian", desc: `Selesaikan minimal 2 misi sesi ini (${questsDoneCount}/2)`, xp: 25, coins: 40, unlocked: questsDoneCount >= 2 },
        { id: `dach_${seed}_3`, title: "Pemburu 30 XP Sesi Baru", desc: `Kumpulkan +30 XP baru (${sessionXp}/30 XP)`, xp: 30, coins: 50, unlocked: sessionXp >= 30 },
        { id: `dach_${seed}_4`, title: "Disiplin 4/4 Tantangan", desc: `Tuntaskan semua 4 tugas tantangan (${checkedTasksCount}/4)`, xp: 40, coins: 70, unlocked: checkedTasksCount >= 4 },
        { id: `dach_${seed}_5`, title: "Dominasi 5 Misi Harian", desc: `Selesaikan minimal 5 misi sesi ini (${questsDoneCount}/5)`, xp: 50, coins: 90, unlocked: questsDoneCount >= 5 },
      ],
      [
        { id: `dach_${seed}_1`, title: "Disiplin Tanpa Henti", desc: "Pastikan absensi Check-In harian aktif", xp: 15, coins: 25, unlocked: checkedToday },
        { id: `dach_${seed}_2`, title: "Fokus Ganda (2/4 Tugas)", desc: `Selesaikan 2 tugas di Tantangan Belajar (${checkedTasksCount}/2)`, xp: 20, coins: 35, unlocked: checkedTasksCount >= 2 },
        { id: `dach_${seed}_3`, title: "Kolektor 50 XP Sesi Baru", desc: `Kumpulkan +50 XP baru (${sessionXp}/50 XP)`, xp: 45, coins: 75, unlocked: sessionXp >= 50 },
        { id: `dach_${seed}_4`, title: "Pelajar Produktif (4 Misi)", desc: `Selesaikan minimal 4 misi sesi ini (${questsDoneCount}/4)`, xp: 40, coins: 70, unlocked: questsDoneCount >= 4 },
        { id: `dach_${seed}_5`, title: "Sapu Bersih 6/6 Misi", desc: `Tuntaskan semua 6 misi sesi ini (${questsDoneCount}/6)`, xp: 60, coins: 120, unlocked: questsDoneCount >= 6 },
      ],
    ];

    return pools[seed % pools.length];
  }

  // Pencapaian Karier Bertingkat Diperbanyak (4 Jalur x 5 Tier)
  function getTieredCareerMilestones(profile) {
    let folderCount = 0;
    try {
      const f = JSON.parse(localStorage.getItem(FOLDERS_KEY) || "[]");
      folderCount = Array.isArray(f) ? f.length : 0;
    } catch (_) {}

    const baseXp = Math.max(getPeakXp(), profile.lifetimeXp || 0, profile.xp || 0);
    const currentLv = Math.min(100, Math.floor(baseXp / 100) + 1);
    const checkIns = (profile.checkInDates || []).length;
    const claimed = new Set(profile.claimedMilestones || []);

    const tracks = [
      {
        tiers: [
          { id: "ms_folder_t1", title: "Arsitek Catatan (Tier 1): 1 Folder", cur: folderCount, target: 1, xp: 25, coins: 40 },
          { id: "ms_folder_t2", title: "Arsitek Catatan (Tier 2): 3 Folder", cur: folderCount, target: 3, xp: 50, coins: 90 },
          { id: "ms_folder_t3", title: "Arsitek Catatan (Tier 3): 6 Folder", cur: folderCount, target: 6, xp: 100, coins: 180 },
          { id: "ms_folder_t4", title: "Arsitek Catatan (Tier 4): 10 Folder", cur: folderCount, target: 10, xp: 200, coins: 350 },
          { id: "ms_folder_t5", title: "Arsitek Catatan (Tier 5): 15 Folder", cur: folderCount, target: 15, xp: 350, coins: 600 },
        ],
      },
      {
        tiers: [
          { id: "ms_checkin_t1", title: "Disiplin Hadir (Tier 1): 3 Hari", cur: checkIns, target: 3, xp: 40, coins: 60 },
          { id: "ms_checkin_t2", title: "Disiplin Hadir (Tier 2): 7 Hari", cur: checkIns, target: 7, xp: 80, coins: 140 },
          { id: "ms_checkin_t3", title: "Disiplin Hadir (Tier 3): 14 Hari", cur: checkIns, target: 14, xp: 150, coins: 280 },
          { id: "ms_checkin_t4", title: "Disiplin Hadir (Tier 4): 30 Hari", cur: checkIns, target: 30, xp: 300, coins: 600 },
          { id: "ms_checkin_t5", title: "Disiplin Hadir (Tier 5): 60 Hari", cur: checkIns, target: 60, xp: 600, coins: 1200 },
        ],
      },
      {
        tiers: [
          { id: "ms_xp_t1", title: "Akumulasi Ilmu (Tier 1): 500 Total XP", cur: baseXp, target: 500, xp: 60, coins: 100 },
          { id: "ms_xp_t2", title: "Akumulasi Ilmu (Tier 2): 1.500 Total XP", cur: baseXp, target: 1500, xp: 150, coins: 250 },
          { id: "ms_xp_t3", title: "Akumulasi Ilmu (Tier 3): 3.500 Total XP", cur: baseXp, target: 3500, xp: 300, coins: 550 },
          { id: "ms_xp_t4", title: "Akumulasi Ilmu (Tier 4): 6.500 Total XP", cur: baseXp, target: 6500, xp: 550, coins: 1000 },
          { id: "ms_xp_t5", title: "Akumulasi Ilmu (Tier 5): 9.900 Total XP", cur: baseXp, target: 9900, xp: 1000, coins: 2500 },
        ],
      },
      {
        tiers: [
          { id: "ms_lv_t1", title: "Pendaki Level (Tier 1): Capai Lv. 10", cur: currentLv, target: 10, xp: 80, coins: 150 },
          { id: "ms_lv_t2", title: "Pendaki Level (Tier 2): Capai Lv. 25", cur: currentLv, target: 25, xp: 180, coins: 350 },
          { id: "ms_lv_t3", title: "Pendaki Level (Tier 3): Capai Lv. 50", cur: currentLv, target: 50, xp: 400, coins: 800 },
          { id: "ms_lv_t4", title: "Pendaki Level (Tier 4): Capai Lv. 75", cur: currentLv, target: 75, xp: 700, coins: 1500 },
          { id: "ms_lv_t5", title: "Pendaki Level (Tier 5): Capai Lv. 100", cur: currentLv, target: 100, xp: 1200, coins: 3000 },
        ],
      },
    ];

    return tracks.map(tr => {
      const nextUnclaimed = tr.tiers.find(t => !claimed.has(t.id)) || tr.tiers[tr.tiers.length - 1];
      return {
        ...nextUnclaimed,
        unlocked: nextUnclaimed.cur >= nextUnclaimed.target,
        allCompleted: claimed.has(nextUnclaimed.id),
      };
    });
  }

  // Paket Penukaran/Pembelian Koin dengan XP (6 Paket)
  function getXpExchangePackages() {
    return [
      { id: "xp_to_coin_1", xpCost: 50, coinGain: 60, tag: "Pemula", label: "50 XP → 60 Koin" },
      { id: "xp_to_coin_2", xpCost: 150, coinGain: 200, tag: "+20 Bonus", label: "150 XP → 200 Koin" },
      { id: "xp_to_coin_3", xpCost: 300, coinGain: 450, tag: "+50 Bonus", label: "300 XP → 450 Koin" },
      { id: "xp_to_coin_4", xpCost: 600, coinGain: 1000, tag: "+100 Bonus", label: "600 XP → 1.000 Koin" },
      { id: "xp_to_coin_5", xpCost: 1200, coinGain: 2200, tag: "Populer", label: "1.200 XP → 2.200 Koin" },
      { id: "xp_to_coin_6", xpCost: 2500, coinGain: 5000, tag: "Sultan XP", label: "2.500 XP → 5.000 Koin" },
    ];
  }

  // Katalog Toko Hadiah (VIP 30 Hari = 50.000 Koin)
  function getShopCatalog() {
    return [
      {
        id: "shop_vip_30",
        icon: "👑",
        name: "Paket Scholar VIP (30 Hari)",
        shortDesc: "Akses penuh AI 70B + Kuota AI 6x lipat 1 bulan!",
        cost: 50000,
        cat: "vip",
        badge: "VIP 30 HARI",
        bg: "from-amber-500/30 to-yellow-500/15",
        featured: true,
      },
      {
        id: "shop_vip_7",
        icon: "⭐",
        name: "Scholar VIP Mingguan (7 Hari)",
        shortDesc: "Buka AI Llama 3.3 70B & kuota ekstra 7 hari",
        cost: 14000,
        cat: "vip",
        badge: "7 HARI",
        bg: "from-amber-400/20 to-orange-500/10",
      },
      {
        id: "shop_vip_3",
        icon: "🌟",
        name: "Scholar VIP Trial (3 Hari)",
        shortDesc: "Coba fitur AI 70B & 30x tanya/hari",
        cost: 6500,
        cat: "vip",
        badge: "TRIAL 3D",
        bg: "from-yellow-400/20 to-amber-500/10",
      },
      {
        id: "shop_frame_galaxy",
        icon: "🌌",
        name: "Bingkai Kosmik Galaksi",
        shortDesc: "Aura ungu kosmik paling eksklusif",
        cost: 8000,
        cat: "frame",
        badge: "MYTHIC",
        bg: "from-purple-600/25 to-indigo-500/10",
      },
      {
        id: "shop_frame_fire",
        icon: "🔥",
        name: "Bingkai Api Legendaris",
        shortDesc: "Cahaya api merah di foto profil",
        cost: 4500,
        cat: "frame",
        badge: "LANGKA",
        bg: "from-red-500/20 to-orange-500/10",
      },
      {
        id: "shop_frame_aurora",
        icon: "🌿",
        name: "Bingkai Aurora Zamrud",
        shortDesc: "Cahaya hijau zamrud khas Nation Study",
        cost: 3000,
        cat: "frame",
        badge: "EKSKLUSIF",
        bg: "from-emerald-500/20 to-teal-500/10",
      },
      {
        id: "shop_frame_diamond",
        icon: "💎",
        name: "Bingkai Berlian Biru",
        shortDesc: "Kilau kristal biru menawan",
        cost: 2000,
        cat: "frame",
        badge: "POPULER",
        bg: "from-sky-500/20 to-blue-500/10",
      },
      {
        id: "shop_frame_gold",
        icon: "👑",
        name: "Bingkai Emas Kerajaan",
        shortDesc: "Lingkaran cahaya emas elegan",
        cost: 900,
        cat: "frame",
        badge: "KLASIK",
        bg: "from-yellow-500/20 to-amber-500/10",
      },
      {
        id: "shop_title_polymath",
        icon: "📚",
        name: "Gelar: Polimatik Nusantara",
        shortDesc: "Julukan penguasa berbagai cabang ilmu",
        cost: 3500,
        cat: "title",
        badge: "GELAR ELIT",
        bg: "from-indigo-500/20 to-blue-500/10",
      },
      {
        id: "shop_title_owl",
        icon: "🦉",
        name: "Gelar: Penjelajah Malam",
        shortDesc: "Julukan pejuang belajar hingga larut",
        cost: 1500,
        cat: "title",
        badge: "GELAR",
        bg: "from-purple-500/20 to-indigo-500/10",
      },
      {
        id: "shop_title_seeker",
        icon: "🔍",
        name: "Gelar: Pejuang Ilmu",
        shortDesc: "Identitas pelajar tekun & pantang menyerah",
        cost: 600,
        cat: "title",
        badge: "GELAR",
        bg: "from-emerald-500/20 to-teal-500/10",
      },
      {
        id: "shop_shield_3",
        icon: "🛡️",
        name: "Paket 3x Perisai Streak",
        shortDesc: "Lindungi streak harian hingga 3 hari",
        cost: 500,
        cat: "item",
        badge: "HEMAT",
        bg: "from-teal-500/20 to-emerald-500/10",
      },
      {
        id: "shop_shield_1",
        icon: "🔰",
        name: "1x Perisai Streak",
        shortDesc: "Penyelamat streak harian 1x",
        cost: 200,
        cat: "item",
        badge: "PELINDUNG",
        bg: "from-green-500/20 to-emerald-500/10",
      },
      {
        id: "shop_xp_boost",
        icon: "⚡",
        name: "Kapsul +150 XP Instan",
        shortDesc: "Naikkan +1,5 Level seketika!",
        cost: 250,
        cat: "item",
        badge: "BOOSTER",
        bg: "from-lime-500/20 to-green-500/10",
      },
    ];
  }

  // =========================================================================
  // 4. WIDGET BERANDA (SMART ROUTING INFO & PROGRES MISI HARIAN)
  // =========================================================================
  function getDailyQuote() {
    const quotes = [
      "Sedikit kemajuan setiap hari akan menumpuk menjadi hasil yang luar biasa besar.",
      "Bukan seberapa cepat kamu paham, tapi seberapa konsisten kamu mencoba lagi.",
      "Catatan yang rapi hari ini adalah penyelamat saat ujian tiba nanti.",
      "Tanyakan apa yang belum kamu pahami—rasa ingin tahu adalah kunci kecerdasan.",
      "Disiplin 20 menit belajar setiap hari mengalahkan belajar semalam suntuk.",
    ];
    return quotes[Math.floor(Date.now() / 86400000) % quotes.length];
  }

  function renderHomeHub(force = false) {
    const homeXpEl = document.getElementById("home-xp");
    if (!homeXpEl) return;

    const existing = document.getElementById("v2-home-daily-hub");
    if (existing && !force) return;

    const homeRoot = homeXpEl.closest("section") || homeXpEl.closest("[data-page]") || homeXpEl.parentElement?.parentElement?.parentElement;
    if (!homeRoot) return;

    let hub = existing;
    if (!hub) {
      hub = document.createElement("div");
      hub.id = "v2-home-daily-hub";
      hub.className = "mt-4 space-y-3";
      homeRoot.appendChild(hub);
    }

    const p = getProfile();
    const vip = isVipActive(p);
    const quests = getDailyQuestsData(p);
    const claimedSet = new Set(p.dailyClaimed || []);
    const completedCount = quests.filter(q => q.done).length;
    const readyToClaim = quests.find(q => q.done && !claimedSet.has(q.id));
    const progressPct = Math.round((completedCount / quests.length) * 100);

    hub.innerHTML = `
      <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-4 sm:p-5 shadow-xs space-y-3.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div class="text-xs font-extrabold uppercase tracking-wider text-amber-600">🎯 Misi Harian & Target Hari Ini</div>
            <div class="text-xs opacity-70 mt-0.5">Selesai: <strong>${completedCount}/${quests.length} Misi</strong> • Saldo: <strong>🪙 ${formatNum(p.coins || 0)} Koin</strong></div>
          </div>
          <span class="v2-midnight-timer px-2.5 py-1 rounded-lg bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200 dark:border-[#263A32] text-[11px] font-mono font-extrabold text-[#1B4332] dark:text-emerald-400">
            🕛 Reset: ${getTimeUntilMidnightText()}
          </span>
        </div>

        <div class="w-full h-2.5 rounded-full bg-gray-200 dark:bg-[#0D1512] overflow-hidden">
          <div class="h-full bg-gradient-to-r from-[#1B4332] to-amber-500 transition-all duration-300" style="width:${progressPct}%"></div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div class="text-xs font-semibold">
            ${
              readyToClaim
                ? `🎁 Misi <strong>"${esc(readyToClaim.title)}"</strong> siap diklaim!`
                : completedCount === quests.length
                ? "🌟 Semua misi sesi ini sudah tuntas!"
                : `📌 Target berikutnya: <strong>${esc(quests.find(q => !q.done)?.title || "")}</strong>`
            }
          </div>
          <div class="flex items-center gap-2">
            ${
              readyToClaim
                ? `<button type="button" data-claim-daily="${esc(readyToClaim.id)}" class="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold shadow-xs">
                     Klaim +${readyToClaim.coins} Koin
                   </button>`
                : `<button type="button" id="v2-home-goto-missions" class="px-3.5 py-1.5 rounded-xl bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-xs font-bold">
                     Misi & Toko (Lv. 100) →
                   </button>`
            }
          </div>
        </div>

        <div class="p-3 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200/70 dark:border-[#263A32] flex flex-wrap items-center justify-between gap-2 text-xs">
          <span class="italic opacity-80">💡 "${esc(getDailyQuote())}"</span>
          <span class="font-extrabold ${vip ? "text-amber-500" : "text-[#1B4332] dark:text-emerald-400"}">
            ${vip ? "⭐ Scholar VIP (AI 70B Penuh)" : "⚡ Smart AI (8B Cepat • 70B Rangkuman)"}
          </span>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // 5. KARTU PROFIL PALING ATAS + BAR RESET 00:00 PADA TANTANGAN BELAJAR
  // =========================================================================
  function enhanceTantanganCardHeader(tantanganCard, p) {
    if (!tantanganCard) return;
    let bar = document.getElementById("v2-tantangan-reset-bar");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "v2-tantangan-reset-bar";
      bar.className = "mt-3 mb-2 px-3 py-2 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200/80 dark:border-[#263A32] flex flex-wrap items-center justify-between gap-2 text-[11px]";
      const xpBar = document.getElementById("profile-xp-bar");
      const xpBox = xpBar?.closest(".rounded-xl, .bg-gray-50, div") || tantanganCard.children[1];
      if (xpBox && xpBox.parentNode === tantanganCard) {
        xpBox.insertAdjacentElement("afterend", bar);
      } else {
        tantanganCard.appendChild(bar);
      }
    }

    bar.innerHTML = `
      <span class="v2-midnight-timer font-mono font-extrabold text-amber-600">
        🕛 Reset Tantangan: ${getTimeUntilMidnightText()}
      </span>
      <button type="button" data-v2-refresh-all="1" class="px-2.5 py-1 rounded-lg bg-[#1B4332] hover:bg-[#2D6A4F] text-white font-extrabold">
        🔄 Segarkan Baru
      </button>
    `;

    applyRotatedTantanganTasks(p);
  }

  function isolateLegacyProfileForm() {
    ["profile-name-input", "profile-bio-input", "save-profile-btn"].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      const card = el.closest(".rounded-2xl") || el.parentElement;
      if (
        card &&
        card.id !== "v2-profile-extras" &&
        card.id !== "v2-profile-top-slot" &&
        !card.contains(document.getElementById("v2-profile-extras"))
      ) {
        card.style.display = "none";
      }
    });
  }

  function buildCalendarHTML(profile) {
    const monthNames = [
      "Januari", "Februari", "Maret", "April", "Mei", "Juni",
      "Juli", "Agustus", "September", "Oktober", "November", "Desember"
    ];
    const dayLabels = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

    const year = calState.year;
    const month = calState.month;
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const todayStr = getTodayISO();
    const checkedSet = new Set(profile.checkInDates || []);

    let cells = "";
    for (let empty = 0; empty < firstDay; empty++) {
      cells += `<div class="h-9"></div>`;
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const isChecked = checkedSet.has(iso);
      const isToday = iso === todayStr;

      let cls = "bg-[#F4F7F4] dark:bg-[#0D1512] text-inherit";
      if (isChecked) {
        cls = "bg-[#1B4332] text-white font-extrabold shadow-xs";
      } else if (isToday) {
        cls = "border-2 border-amber-500 font-extrabold text-amber-600";
      }

      cells += `
        <div class="h-9 rounded-xl flex flex-col items-center justify-center text-xs ${cls}">
          <span>${d}</span>
          ${isChecked ? `<span class="text-[8px] leading-none text-amber-300">✓</span>` : ""}
        </div>
      `;
    }

    return `
      <div class="space-y-3">
        <div class="flex items-center justify-between">
          <button type="button" id="v2-cal-prev" class="px-3 py-1 rounded-lg border border-gray-300 dark:border-[#263A32] text-xs font-bold">←</button>
          <span class="text-sm font-extrabold">${monthNames[month]} ${year}</span>
          <button type="button" id="v2-cal-next" class="px-3 py-1 rounded-lg border border-gray-300 dark:border-[#263A32] text-xs font-bold">→</button>
        </div>
        <div class="grid grid-cols-7 gap-1 text-center text-[10px] font-bold opacity-60">
          ${dayLabels.map(l => `<div>${l}</div>`).join("")}
        </div>
        <div class="grid grid-cols-7 gap-1 text-center">
          ${cells}
        </div>
      </div>
    `;
  }

  function renderProfileAll(force = false) {
    const bottomContainer = document.getElementById("v2-profile-extras");
    const tantanganCard = getTantanganCardElement();
    if (!bottomContainer || uiState.isRendering) return;

    let topSlot = document.getElementById("v2-profile-top-slot");
    if (!topSlot && tantanganCard && tantanganCard.parentNode) {
      topSlot = document.createElement("div");
      topSlot.id = "v2-profile-top-slot";
      topSlot.className = "mb-4";
      tantanganCard.parentNode.insertBefore(topSlot, tantanganCard);
    }

    if (!force && topSlot?.querySelector("#v2-top-mounted-flag")) return;

    uiState.isRendering = true;
    try {
      const p = getProfile();
      syncStatsHeader(p);
      isolateLegacyProfileForm();

      const baseXp = Math.max(getPeakXp(), p.lifetimeXp || 0, p.xp || 0);
      const lv = Math.min(100, Math.floor(baseXp / 100) + 1);
      const vip = isVipActive(p);
      const vipExpiryStr = vip
        ? new Date(p.vipUntil).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })
        : "";
      const avatarSrc =
        p.avatar ||
        document.getElementById("profile-avatar-img")?.src ||
        "https://ui-avatars.com/api/?name=" + encodeURIComponent(p.name || "Pelajar") + "&background=1B4332&color=fff";

      if (uiState.activeSubPage === "edit") {
        if (tantanganCard) tantanganCard.style.display = "none";
        bottomContainer.innerHTML = "";
        if (topSlot) {
          topSlot.innerHTML = `
            <div id="v2-top-mounted-flag" class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-5 shadow-xs space-y-5">
              <div class="flex items-center justify-between border-b border-gray-200 dark:border-[#263A32] pb-3">
                <button type="button" id="v2-back-to-profile" class="px-3 py-1.5 rounded-xl border border-gray-300 dark:border-[#263A32] text-xs font-extrabold">
                  ← Kembali
                </button>
                <h2 class="text-sm sm:text-base font-extrabold">✏️ Edit Profil Pelajar</h2>
              </div>

              <div class="flex flex-col items-center gap-3 pt-1">
                <img id="v2-edit-preview-avatar" src="${esc(avatarSrc)}" alt="Avatar" class="w-24 h-24 rounded-full object-cover border-2 border-[#1B4332]" />
                <label class="px-4 py-2 rounded-xl bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-xs font-bold cursor-pointer shadow-xs">
                  📷 Ganti & Pangkas Foto Profil
                  <input type="file" id="v2-subpage-photo-input" accept="image/*" class="hidden" />
                </label>
              </div>

              <div class="space-y-3 text-xs">
                <div>
                  <label class="block font-extrabold uppercase tracking-wider opacity-75 mb-1">Nama Tampilan</label>
                  <input type="text" id="v2-edit-name" maxlength="35" value="${esc(p.name || "")}" placeholder="Masukkan nama panggilanmu..." class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-[#F4F7F4] dark:bg-[#0D1512] px-3.5 py-2.5 text-sm font-bold" />
                </div>

                <div>
                  <label class="block font-extrabold uppercase tracking-wider opacity-75 mb-1">Bio Singkat (Maks. 120 karakter)</label>
                  <textarea id="v2-edit-bio" rows="2" maxlength="120" placeholder="Tulis target atau motto belajarmu..." class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-[#F4F7F4] dark:bg-[#0D1512] px-3.5 py-2 text-xs leading-relaxed">${esc(p.bio || "")}</textarea>
                </div>
              </div>

              <div class="space-y-2 text-xs">
                <div class="font-extrabold uppercase tracking-wider opacity-75">🖼️ Bingkai Foto Profil</div>
                <div class="flex flex-wrap gap-2">
                  ${p.ownedFrames.map(fr => {
                    const labels = {
                      none: "Polos",
                      gold: "👑 Emas",
                      diamond: "💎 Berlian",
                      aurora: "🌿 Aurora",
                      fire: "🔥 Api Legendaris",
                      galaxy: "🌌 Galaksi",
                    };
                    const active = p.activeFrame === fr;
                    return `<button type="button" data-equip-frame="${esc(fr)}" class="px-3 py-1.5 rounded-xl font-bold border ${
                      active ? "bg-[#1B4332] text-white border-[#1B4332]" : "border-gray-300 dark:border-[#263A32]"
                    }">${labels[fr] || fr}</button>`;
                  }).join("")}
                </div>
              </div>

              <div class="space-y-2 text-xs">
                <div class="font-extrabold uppercase tracking-wider opacity-75">🏷️ Gelar Akademik Aktif (${p.ownedTitles.length} Dimiliki)</div>
                <div class="flex flex-wrap gap-2">
                  ${p.ownedTitles.map(tid => {
                    const active = p.activeTitle === tid;
                    return `<button type="button" data-equip-title="${esc(tid)}" class="px-3 py-1.5 rounded-xl font-bold border ${
                      active ? "bg-amber-500 text-white border-amber-500" : "border-gray-300 dark:border-[#263A32]"
                    }">${esc(getTitleLabel(tid, lv))}</button>`;
                  }).join("")}
                </div>
              </div>

              <div class="pt-2 border-t border-gray-200 dark:border-[#263A32]">
                <button type="button" id="v2-save-edit-profile" class="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs sm:text-sm font-extrabold shadow-xs">
                  💾 Simpan Perubahan Profil
                </button>
              </div>
            </div>
          `;
        }
        applyAvatarFrame(p.activeFrame);
        return;
      }

      if (uiState.activeSubPage === "shop") {
        if (tantanganCard) tantanganCard.style.display = "none";
        bottomContainer.innerHTML = "";

        const xpPackages = getXpExchangePackages();
        const catalog = getShopCatalog();
        const filteredCatalog = uiState.shopCategory === "all"
          ? catalog
          : catalog.filter(item => item.cat === uiState.shopCategory);

        const categories = [
          { id: "all", label: "🏪 Semua" },
          { id: "vip", label: "⭐ Paket VIP" },
          { id: "frame", label: "🖼️ Bingkai" },
          { id: "title", label: "🏷️ Gelar" },
          { id: "item", label: "🛡️ Item & XP" },
        ];

        if (topSlot) {
          topSlot.innerHTML = `
            <div id="v2-top-mounted-flag" class="space-y-3.5">
              <div class="rounded-2xl bg-gradient-to-br from-[#1B4332] via-[#23533E] to-[#132E22] text-white p-4 shadow-sm space-y-3">
                <div class="flex items-center justify-between gap-2">
                  <button type="button" id="v2-back-to-profile" class="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-extrabold">
                    ← Profil
                  </button>
                  <div class="text-right">
                    <div class="text-sm sm:text-base font-extrabold tracking-tight">🏪 NATION STUDY STORE</div>
                    <div class="text-[10px] text-white/75">VIP 30 Hari = 50.000 Koin • Beli Koin dengan XP</div>
                  </div>
                </div>

                <div class="grid grid-cols-2 gap-2 pt-1">
                  <div class="rounded-xl bg-black/25 border border-white/10 px-3 py-2 flex items-center justify-between">
                    <span class="text-[11px] text-white/80 font-bold">Saldo Koin</span>
                    <span class="text-sm font-extrabold text-amber-300">🪙 ${formatNum(p.coins || 0)}</span>
                  </div>
                  <div class="rounded-xl bg-black/25 border border-white/10 px-3 py-2 flex items-center justify-between">
                    <span class="text-[11px] text-white/80 font-bold">XP Tukar</span>
                    <span class="text-sm font-extrabold text-emerald-300">✨ ${formatNum(p.xp || 0)}</span>
                  </div>
                </div>

                <div class="grid grid-cols-2 gap-1.5 bg-black/25 p-1 rounded-xl">
                  <button type="button" data-shop-tab="catalog" class="py-1.5 rounded-lg text-xs font-extrabold transition ${
                    uiState.shopTab === "catalog" ? "bg-amber-500 text-white shadow-2xs" : "text-white/80"
                  }">
                    🛍️ Etalase Hadiah
                  </button>
                  <button type="button" data-shop-tab="exchange" class="py-1.5 rounded-lg text-xs font-extrabold transition ${
                    uiState.shopTab === "exchange" ? "bg-amber-500 text-white shadow-2xs" : "text-white/80"
                  }">
                    🔄 Beli Koin dgn XP
                  </button>
                </div>
              </div>

              ${
                uiState.shopTab === "exchange"
                  ? `
                    <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-4 shadow-xs space-y-3">
                      <div>
                        <h3 class="text-sm font-extrabold">🔄 Pembelian / Penukaran Koin dengan XP</h3>
                        <p class="text-[11px] opacity-70 mt-0.5">Level (Lv. ${lv}/100) dan Rank kamu tetap aman dan tidak akan turun saat menukar XP ke Koin.</p>
                      </div>
                      <div class="grid grid-cols-2 gap-2.5">
                        ${xpPackages.map(pkg => {
                          const enoughXp = (p.xp || 0) >= pkg.xpCost;
                          return `
                            <div class="rounded-xl border border-gray-200 dark:border-[#263A32] bg-[#F4F7F4] dark:bg-[#0D1512] p-3 flex flex-col justify-between gap-2.5">
                              <div>
                                <span class="px-2 py-0.5 rounded bg-amber-500/20 text-amber-600 text-[9px] font-extrabold uppercase">${esc(pkg.tag)}</span>
                                <div class="text-xs font-extrabold mt-1.5">${esc(pkg.label)}</div>
                              </div>
                              <button
                                type="button"
                                data-exchange-xp="${esc(pkg.id)}"
                                ${enoughXp ? "" : "disabled"}
                                class="w-full py-1.5 rounded-lg text-[11px] font-extrabold ${
                                  enoughXp
                                    ? "bg-[#1B4332] hover:bg-[#2D6A4F] text-white"
                                    : "bg-gray-200 dark:bg-gray-800 opacity-50"
                                }"
                              >
                                ${enoughXp ? `Tukar ${formatNum(pkg.xpCost)} XP` : `Kurang ${formatNum(pkg.xpCost - (p.xp || 0))} XP`}
                              </button>
                            </div>
                          `;
                        }).join("")}
                      </div>
                    </div>
                  `
                  : `
                    <div class="space-y-3">
                      <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                        ${categories.map(c => {
                          const active = uiState.shopCategory === c.id;
                          return `<button type="button" data-shop-cat="${esc(c.id)}" class="px-3 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap shrink-0 border ${
                            active
                              ? "bg-[#1B4332] text-white border-[#1B4332]"
                              : "bg-white dark:bg-[#16221D] border-gray-200 dark:border-[#263A32]"
                          }">${esc(c.label)}</button>`;
                        }).join("")}
                      </div>

                      <div class="grid grid-cols-2 gap-3">
                        ${filteredCatalog.map(item => {
                          const owned =
                            (item.id === "shop_frame_gold" && p.ownedFrames.includes("gold")) ||
                            (item.id === "shop_frame_diamond" && p.ownedFrames.includes("diamond")) ||
                            (item.id === "shop_frame_aurora" && p.ownedFrames.includes("aurora")) ||
                            (item.id === "shop_frame_fire" && p.ownedFrames.includes("fire")) ||
                            (item.id === "shop_frame_galaxy" && p.ownedFrames.includes("galaxy")) ||
                            (item.id === "shop_title_seeker" && p.ownedTitles.includes("seeker")) ||
                            (item.id === "shop_title_owl" && p.ownedTitles.includes("night_owl")) ||
                            (item.id === "shop_title_polymath" && p.ownedTitles.includes("polymath"));
                          const canAfford = (p.coins || 0) >= item.cost;

                          return `
                            <div class="rounded-2xl bg-white dark:bg-[#16221D] border ${
                              item.featured ? "border-amber-500 shadow-sm" : "border-gray-200 dark:border-[#263A32]"
                            } overflow-hidden flex flex-col justify-between">
                              <div class="relative h-24 bg-gradient-to-br ${item.bg} flex items-center justify-center border-b border-gray-200/60 dark:border-[#263A32]">
                                <span class="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/65 text-white text-[9px] font-extrabold tracking-wide">
                                  ${esc(item.badge)}
                                </span>
                                <span class="text-4xl drop-shadow-xs select-none">${item.icon}</span>
                              </div>

                              <div class="p-3 flex-1 flex flex-col justify-between gap-2.5">
                                <div>
                                  <h3 class="text-xs font-extrabold leading-snug line-clamp-2">${esc(item.name)}</h3>
                                  <p class="text-[10px] opacity-70 leading-tight mt-1 line-clamp-2">${esc(item.shortDesc)}</p>
                                </div>

                                <div class="pt-2 border-t border-gray-200/70 dark:border-[#263A32] flex items-center justify-between gap-1.5">
                                  <span class="text-xs font-extrabold text-amber-600">🪙 ${formatNum(item.cost)}</span>
                                  <button
                                    type="button"
                                    data-buy-shop="${esc(item.id)}"
                                    ${owned || !canAfford ? "disabled" : ""}
                                    class="px-2.5 py-1 rounded-lg text-[11px] font-extrabold ${
                                      owned
                                        ? "bg-emerald-600/15 text-emerald-600"
                                        : canAfford
                                        ? "bg-amber-500 hover:bg-amber-600 text-white shadow-2xs"
                                        : "bg-gray-200 dark:bg-gray-800 opacity-50"
                                    }"
                                  >
                                    ${owned ? "✓ Punya" : "Tukar"}
                                  </button>
                                </div>
                              </div>
                            </div>
                          `;
                        }).join("")}
                      </div>
                    </div>
                  `
              }
            </div>
          `;
        }
        return;
      }

      // HALAMAN UTAMA PROFIL
      if (tantanganCard) {
        tantanganCard.style.display = "";
        enhanceTantanganCardHeader(tantanganCard, p);
      }

      if (topSlot) {
        topSlot.innerHTML = `
          <div
            id="v2-top-mounted-flag"
            class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-4 sm:p-5 shadow-xs space-y-3"
          >
            <div id="v2-open-edit-profile" role="button" tabindex="0" class="flex items-center justify-between gap-3 cursor-pointer">
              <div class="flex items-center gap-3.5 min-w-0">
                <img id="v2-top-avatar" src="${esc(avatarSrc)}" alt="Foto Profil" class="w-16 h-16 sm:w-18 sm:h-18 rounded-full object-cover shrink-0 border-2 border-[#1B4332]" />
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <h2 class="text-base sm:text-lg font-extrabold truncate">${esc(p.name || "Pelajar Nusantara")}</h2>
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      vip ? "bg-amber-500 text-white" : "bg-[#1B4332]/15 text-[#1B4332] dark:text-emerald-400"
                    }">
                      ${vip ? `⭐ VIP (s.d. ${esc(vipExpiryStr)})` : esc(getTitleLabel(p.activeTitle, lv))}
                    </span>
                  </div>
                  <p class="text-xs opacity-75 line-clamp-2 mt-1">${esc(p.bio || "Belum ada bio singkat.")}</p>
                </div>
              </div>
              <span class="px-3 py-1.5 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200 dark:border-[#263A32] text-xs font-extrabold whitespace-nowrap shrink-0">
                ✏️ Edit
              </span>
            </div>
          </div>
        `;
      }

      const today = getTodayISO();
      const alreadyCheckedIn = (p.checkInDates || []).includes(today);
      const totalCheckIns = (p.checkInDates || []).length;

      const allLevels = getAllLevelRewards(lv);
      const perPage = 5;
      const maxPage = Math.ceil(allLevels.length / perPage) - 1;
      uiState.levelPage = Math.max(0, Math.min(uiState.levelPage, maxPage));
      const visibleLevels = allLevels.slice(uiState.levelPage * perPage, (uiState.levelPage + 1) * perPage);
      const claimedLvSet = new Set(p.claimedLevels || []);

      const dailyQuests = getDailyQuestsData(p);
      const dailyClaimedSet = new Set(p.dailyClaimed || []);

      const dailyAchievements = getDailyAchievementsData(p);
      const dailyAchClaimedSet = new Set(p.dailyAchClaimed || []);
      const careerMilestones = getTieredCareerMilestones(p);

      const issueDate = new Date().toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
      });

      bottomContainer.innerHTML = `
        <div class="space-y-4">
          <!-- PINTU MASUK TOKO HADIAH (VIP 30 HARI = 50.000 KOIN) -->
          <div
            id="v2-open-shop-page"
            role="button"
            tabindex="0"
            class="rounded-2xl bg-gradient-to-r from-[#1B4332] to-[#2D6A4F] text-white p-4 sm:p-5 shadow-sm hover:opacity-95 transition cursor-pointer flex items-center justify-between gap-3"
          >
            <div>
              <div class="text-base sm:text-lg font-extrabold flex items-center gap-2">
                <span>🏪 Toko Hadiah & Beli Koin dgn XP</span>
              </div>
              <div class="text-xs text-white/85 mt-0.5">
                Saldo: <strong>🪙 ${formatNum(p.coins || 0)} Koin</strong> • <strong>✨ ${formatNum(p.xp || 0)} XP</strong> (VIP 30 Hari: 50.000 Koin)
              </div>
            </div>
            <span class="px-3.5 py-2 rounded-xl bg-amber-500 text-white text-xs font-extrabold whitespace-nowrap shrink-0 shadow-xs">
              Buka Toko →
            </span>
          </div>

          <!-- JALUR 100 LEVEL (LV. 2 - LV. 100, HADIAH UTAMA VIP 30 HARI DI LV. 100) -->
          <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-5 shadow-xs space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 class="text-base sm:text-lg font-extrabold">🎖️ Jalur 100 Level & Hadiah Besar</h2>
                <p class="text-xs opacity-70">Levelmu: <strong>Lv. ${lv}/100</strong> • Lv. 100 = <strong>VIP 30 Hari</strong></p>
              </div>
              <div class="flex items-center gap-1">
                <button
                  type="button"
                  id="v2-lv-prev"
                  ${uiState.levelPage === 0 ? "disabled" : ""}
                  class="px-2.5 py-1.5 rounded-xl border border-gray-300 dark:border-[#263A32] text-xs font-extrabold ${uiState.levelPage === 0 ? "opacity-40" : "hover:bg-gray-100 dark:hover:bg-[#0D1512]"}"
                >
                  ←
                </button>
                <span class="text-[11px] font-extrabold px-1">Hal. ${uiState.levelPage + 1}/${maxPage + 1}</span>
                <button
                  type="button"
                  id="v2-lv-next"
                  ${uiState.levelPage >= maxPage ? "disabled" : ""}
                  class="px-2.5 py-1.5 rounded-xl border border-gray-300 dark:border-[#263A32] text-xs font-extrabold ${uiState.levelPage >= maxPage ? "opacity-40" : "hover:bg-gray-100 dark:hover:bg-[#0D1512]"}"
                >
                  →
                </button>
                <button
                  type="button"
                  id="v2-lv-end"
                  title="Lompat ke Level 100"
                  class="px-2.5 py-1.5 rounded-xl bg-amber-500/20 text-amber-600 text-[11px] font-extrabold"
                >
                  Lv.100 ⏭
                </button>
              </div>
            </div>

            <div class="space-y-2">
              ${visibleLevels.map(lr => {
                const isClaimed = claimedLvSet.has(lr.level);
                return `
                  <div class="flex items-center justify-between gap-3 p-3 rounded-xl border ${
                    lr.major
                      ? "border-amber-500/70 bg-amber-500/10"
                      : "border-gray-200 dark:border-[#263A32] bg-[#F4F7F4] dark:bg-[#0D1512]"
                  }">
                    <div>
                      <div class="text-xs sm:text-sm font-extrabold">
                        <span class="px-2 py-0.5 rounded bg-amber-500/20 text-amber-600 text-[10px] mr-1">Lv. ${lr.level}</span>
                        ${esc(lr.title)}
                      </div>
                      <div class="text-[11px] opacity-70 mt-0.5">${esc(lr.desc)}</div>
                    </div>
                    <button
                      type="button"
                      data-claim-level="${lr.level}"
                      ${isClaimed || !lr.unlocked ? "disabled" : ""}
                      class="px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 ${
                        isClaimed
                          ? "bg-emerald-600/15 text-emerald-600"
                          : lr.unlocked
                          ? "bg-amber-500 hover:bg-amber-600 text-white shadow-xs"
                          : "bg-gray-200 dark:bg-gray-800 opacity-50"
                      }"
                    >
                      ${isClaimed ? "✓ Diklaim" : lr.unlocked ? "Klaim Hadiah" : `Lv. ${lr.level}`}
                    </button>
                  </div>
                `;
              }).join("")}
            </div>
          </div>

          <!-- MISI & TANTANGAN HARIAN DIPERBANYAK (6 MISI) -->
          <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-5 shadow-xs space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 class="text-base sm:text-lg font-extrabold">⚡ Misi & Tantangan Harian (6 Misi)</h2>
                <p class="text-xs opacity-70">Otomatis berganti baru setiap pukul <strong>00:00</strong> atau klik Segarkan</p>
              </div>
              <div class="flex items-center gap-1.5">
                <span class="v2-midnight-timer px-2.5 py-1 rounded-xl bg-amber-500/15 text-amber-600 text-xs font-mono font-extrabold">
                  🕛 Reset: ${getTimeUntilMidnightText()}
                </span>
                <button type="button" data-v2-refresh-all="1" class="px-2.5 py-1 rounded-xl border border-gray-300 dark:border-[#263A32] text-xs font-extrabold">
                  🔄 Segarkan Baru
                </button>
              </div>
            </div>

            <div class="space-y-2">
              ${dailyQuests.map(dq => {
                const isClaimed = dailyClaimedSet.has(dq.id);
                return `
                  <div class="flex items-center justify-between gap-3 p-3 rounded-xl border border-gray-200 dark:border-[#263A32] bg-[#F4F7F4] dark:bg-[#0D1512]">
                    <div>
                      <div class="text-xs sm:text-sm font-bold">${esc(dq.title)}</div>
                      <div class="text-[11px] opacity-70">${esc(dq.desc)} • <strong>+${dq.xp} XP & +${dq.coins} Koin</strong></div>
                    </div>
                    <button
                      type="button"
                      data-claim-daily="${esc(dq.id)}"
                      ${isClaimed || !dq.done ? "disabled" : ""}
                      class="px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 ${
                        isClaimed
                          ? "bg-emerald-600/15 text-emerald-600"
                          : dq.done
                          ? "bg-[#1B4332] hover:bg-[#2D6A4F] text-white shadow-xs"
                          : "bg-gray-200 dark:bg-gray-800 opacity-50"
                      }"
                    >
                      ${isClaimed ? "✓ Selesai" : dq.done ? "Klaim" : "Berjalan"}
                    </button>
                  </div>
                `;
              }).join("")}
            </div>
          </div>

          <!-- CHECK-IN HARIAN & KALENDER BELAJAR -->
          <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-5 shadow-xs space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 class="text-base sm:text-lg font-extrabold">📅 Kalender & Check-In Harian</h2>
                <p class="text-xs opacity-70">Total kehadiran belajar: <strong>${totalCheckIns} Hari</strong> • Perisai: <strong>🛡️ ${p.streakShields || 0}</strong></p>
              </div>
              <button
                type="button"
                id="v2-daily-checkin-btn"
                ${alreadyCheckedIn ? "disabled" : ""}
                class="px-4 py-2 rounded-xl text-xs font-bold shadow-xs transition ${
                  alreadyCheckedIn
                    ? "bg-emerald-600/15 text-emerald-600"
                    : "bg-amber-500 hover:bg-amber-600 text-white active:scale-95"
                }"
              >
                ${alreadyCheckedIn ? "✓ Sudah Check-In Hari Ini" : "🎁 Check-In (+15 XP & +25 Koin)"}
              </button>
            </div>

            ${buildCalendarHTML(p)}
          </div>

          <!-- PENCAPAIAN HARIAN & KARIER BERTINGKAT DIPERBANYAK -->
          <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-5 shadow-xs space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 class="text-base sm:text-lg font-extrabold">🏅 Pencapaian & Rekor Belajar</h2>
                <p class="text-xs opacity-70">Pencapaian harian berganti baru pukul <strong>00:00</strong> • Tier karier otomatis naik tingkat</p>
              </div>
              <div class="flex items-center gap-1.5">
                <span class="v2-midnight-timer px-2.5 py-1 rounded-xl bg-amber-500/15 text-amber-600 text-xs font-mono font-extrabold">
                  🕛 Reset: ${getTimeUntilMidnightText()}
                </span>
                <button type="button" data-v2-refresh-all="1" class="px-2.5 py-1 rounded-xl border border-gray-300 dark:border-[#263A32] text-xs font-extrabold">
                  🔄 Segarkan Baru
                </button>
              </div>
            </div>

            <div class="space-y-2">
              <div class="text-[11px] font-extrabold uppercase tracking-wider text-amber-600">☀️ Pencapaian Harian (Set #${(Number(p.questSeed) || 0) + 1})</div>
              ${dailyAchievements.map(da => {
                const isClaimed = dailyAchClaimedSet.has(da.id);
                return `
                  <div class="flex items-center justify-between gap-3 p-3 rounded-xl border border-gray-200 dark:border-[#263A32] bg-[#F4F7F4] dark:bg-[#0D1512]">
                    <div>
                      <div class="text-xs sm:text-sm font-bold">${esc(da.title)}</div>
                      <div class="text-[11px] opacity-70">${esc(da.desc)} • <strong>+${da.xp} XP & +${da.coins} Koin</strong></div>
                    </div>
                    <button
                      type="button"
                      data-claim-daily-ach="${esc(da.id)}"
                      ${isClaimed || !da.unlocked ? "disabled" : ""}
                      class="px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 ${
                        isClaimed
                          ? "bg-emerald-600/15 text-emerald-600"
                          : da.unlocked
                          ? "bg-amber-500 hover:bg-amber-600 text-white shadow-xs"
                          : "bg-gray-200 dark:bg-gray-800 opacity-50"
                      }"
                    >
                      ${isClaimed ? "✓ Diklaim" : da.unlocked ? "Klaim Hadiah" : "Terkunci"}
                    </button>
                  </div>
                `;
              }).join("")}
            </div>

            <div class="space-y-2 pt-2 border-t border-gray-200/70 dark:border-[#263A32]">
              <div class="text-[11px] font-extrabold uppercase tracking-wider text-[#1B4332] dark:text-emerald-400">🏆 Pencapaian Karier Bertingkat (Tier 1 - Tier 5)</div>
              ${careerMilestones.map(m => {
                return `
                  <div class="flex items-center justify-between gap-3 p-3 rounded-xl border border-gray-200 dark:border-[#263A32] bg-[#F4F7F4] dark:bg-[#0D1512]">
                    <div>
                      <div class="text-xs sm:text-sm font-bold">${esc(m.title)}</div>
                      <div class="text-[11px] opacity-70">Progres: <strong>${formatNum(Math.min(m.cur, m.target))}/${formatNum(m.target)}</strong> • Hadiah: +${m.xp} XP & +${formatNum(m.coins)} Koin</div>
                    </div>
                    <button
                      type="button"
                      data-claim-milestone="${esc(m.id)}"
                      ${m.allCompleted || !m.unlocked ? "disabled" : ""}
                      class="px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 ${
                        m.allCompleted
                          ? "bg-emerald-600/15 text-emerald-600"
                          : m.unlocked
                          ? "bg-[#1B4332] text-white hover:bg-[#2D6A4F]"
                          : "bg-gray-200 dark:bg-gray-800 opacity-50"
                      }"
                    >
                      ${m.allCompleted ? "✓ Maksimal" : m.unlocked ? "Klaim & Naik Tier" : "Terkunci"}
                    </button>
                  </div>
                `;
              }).join("")}
            </div>
          </div>

          <!-- PEMBUATAN SERTIFIKAT ASLI -->
          <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-5 shadow-xs space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 class="text-base sm:text-lg font-extrabold">🎓 Sertifikat Pencapaian Resmi</h2>
                <p class="text-xs opacity-70">Sertifikat otomatis berdasarkan nama, level, dan rekor belajarmu</p>
              </div>
              <div class="flex gap-2">
                <button type="button" id="v2-dl-cert-png" class="px-3 py-1.5 rounded-xl border border-gray-300 dark:border-[#263A32] text-xs font-bold">
                  🖼️ PNG
                </button>
                <button type="button" id="v2-dl-cert-pdf" class="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shadow-xs">
                  📄 Download PDF
                </button>
              </div>
            </div>

            <div id="v2-official-certificate" class="rounded-2xl p-5 sm:p-7 border-4 border-double relative overflow-hidden" style="background: linear-gradient(135deg, #FFFDF7 0%, #F4F7F4 100%); border-color: #1B4332; color: #1F2937;">
              <div class="border border-amber-500/50 rounded-xl p-4 sm:p-6 text-center space-y-3">
                <div class="flex items-center justify-between text-[10px] font-bold uppercase tracking-widest text-gray-500">
                  <span>NATION STUDY ACADEMY</span>
                  <span>No. Seri: ${esc(p.certSerial)}</span>
                </div>

                <div class="pt-1">
                  <div class="text-xs font-extrabold uppercase tracking-[0.2em]" style="color: #D97706;">Sertifikat Apresiasi Belajar</div>
                  <h3 class="text-xl sm:text-2xl font-extrabold mt-1" style="color: #1B4332; font-family: 'Lora', Georgia, serif;">
                    SERTIFIKAT PENCAPAIAN
                  </h3>
                </div>

                <p class="text-xs text-gray-600">Diberikan secara resmi kepada:</p>

                <div class="py-1 border-b-2 border-[#1B4332]/30 max-w-md mx-auto">
                  <div class="text-lg sm:text-2xl font-extrabold tracking-tight" style="color: #1B4332;">
                    ${esc(p.name || "Pelajar Nusantara")}
                  </div>
                </div>

                <p class="text-xs sm:text-sm text-gray-700 max-w-lg mx-auto leading-relaxed font-serif">
                  Atas dedikasi dan konsistensi dalam pembelajaran mandiri pada platform <strong>Nation Study</strong> dengan capaian predikat <strong>${esc(getTitleLabel(p.activeTitle, lv))} (Level ${lv}/100)</strong>, total <strong>${formatNum(baseXp)} XP</strong>, serta rekor <strong>${totalCheckIns} Hari Kehadiran Belajar</strong>.
                </p>

                <div class="pt-3 flex items-end justify-between text-left text-[11px] text-gray-600">
                  <div>
                    <div>Diterbitkan pada:</div>
                    <div class="font-bold text-gray-900">${esc(issueDate)}</div>
                  </div>

                  <div class="h-12 w-12 rounded-full border-2 flex flex-col items-center justify-center text-[8px] font-extrabold text-center leading-tight" style="border-color: #D97706; color: #1B4332; background-color: rgba(217, 119, 6, 0.12);">
                    <span>VERIFIED</span>
                    <span>2026</span>
                  </div>

                  <div class="text-right">
                    <div class="font-extrabold" style="color: #1B4332;">Nation Study</div>
                    <div class="text-[10px]">@2026study•lancar</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      `;

      applyAvatarFrame(p.activeFrame);
    } finally {
      uiState.isRendering = false;
    }
  }

  // =========================================================================
  // 6. DOWNLOAD SERTIFIKAT (PNG & PDF)
  // =========================================================================
  async function downloadCertificate(format) {
    const el = document.getElementById("v2-official-certificate");
    if (!el || typeof window.html2canvas === "undefined") {
      toast("Library unduh belum siap, muat ulang halaman.");
      return;
    }

    const p = getProfile();
    const safeName = (p.name || "Pelajar").replace(/\s+/g, "_");
    toast(`Menyiapkan Sertifikat ${format.toUpperCase()}...`);

    try {
      const canvas = await window.html2canvas(el, { scale: 2, backgroundColor: "#FFFDF7" });
      const imgData = canvas.toDataURL("image/png");

      if (format === "png") {
        const a = document.createElement("a");
        a.download = `Sertifikat-NationStudy-${safeName}.png`;
        a.href = imgData;
        a.click();
      } else if (format === "pdf" && window.jspdf) {
        const { jsPDF } = window.jspdf;
        const pdf = new jsPDF({
          orientation: "landscape",
          unit: "px",
          format: [canvas.width, canvas.height],
        });
        pdf.addImage(imgData, "PNG", 0, 0, canvas.width, canvas.height);
        pdf.save(`Sertifikat-NationStudy-${safeName}.pdf`);
      }
      toast("Sertifikat berhasil diunduh!");
    } catch (err) {
      console.error(err);
      toast("Gagal mengunduh sertifikat.");
    }
  }

  // =========================================================================
  // 7. EVENT LISTENERS & PENGAWAS JAM 00:00
  // =========================================================================
  document.addEventListener("change", function (e) {
    const id = e.target?.id;
    if ((id === "profile-photo-input" || id === "v2-subpage-photo-input") && e.target.files?.[0]) {
      e.stopImmediatePropagation();
      const file = e.target.files[0];
      e.target.value = "";
      openCropModal(file);
      return;
    }

    const rotKey = e.target?.getAttribute?.("data-v2-rotated-cb");
    if (rotKey) {
      const p = getProfile();
      const seed = Number(p.questSeed) || 0;
      const wasChecked = Boolean(getCheckedQuestsMap(seed)[rotKey]);
      setCheckedQuestState(rotKey, e.target.checked, seed);

      if (e.target.checked && !wasChecked) {
        p.xp = (p.xp || 0) + 12;
        p.lifetimeXp = Math.max(getPeakXp(), p.lifetimeXp || 0, p.xp) + 12;
        p.coins = (p.coins || 0) + 10;
        saveProfile(p);
        toast("+12 XP & +10 Koin: Tantangan belajar selesai!");
      }
      renderProfileAll(true);
      renderHomeHub(true);
    }
  }, true);

  document.addEventListener("input", function (e) {
    const id = e.target?.id;
    if (id === "v2-crop-zoom") {
      cropState.zoom = Number(e.target.value);
      const lbl = document.getElementById("v2-zoom-label");
      if (lbl) lbl.textContent = `${Math.round(cropState.zoom * 100)}%`;
      drawCropCanvas();
    } else if (id === "v2-crop-x") {
      cropState.offsetX = Number(e.target.value);
      drawCropCanvas();
    } else if (id === "v2-crop-y") {
      cropState.offsetY = Number(e.target.value);
      drawCropCanvas();
    }
  });

  document.addEventListener("click", function (e) {
    const t = e.target;

    if (t.closest("[data-v2-refresh-all]")) {
      const p = getProfile();
      performDailyRefreshOrMidnightReset(p, true);
      saveProfile(p);
      renderProfileAll(true);
      renderHomeHub(true);
      toast(`✨ Tantangan, Misi & Pencapaian Baru (Set #${(p.questSeed || 0) + 1}) telah muncul!`);
      return;
    }

    if (t.closest("#v2-open-shop-page")) {
      uiState.activeSubPage = "shop";
      uiState.shopTab = "catalog";
      renderProfileAll(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (t.closest("#v2-open-edit-profile")) {
      uiState.activeSubPage = "edit";
      renderProfileAll(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (t.closest("#v2-back-to-profile")) {
      uiState.activeSubPage = "main";
      renderProfileAll(true);
      return;
    }

    const shopTabBtn = t.closest("[data-shop-tab]");
    if (shopTabBtn) {
      uiState.shopTab = shopTabBtn.getAttribute("data-shop-tab");
      renderProfileAll(true);
      return;
    }

    const shopCatBtn = t.closest("[data-shop-cat]");
    if (shopCatBtn) {
      uiState.shopCategory = shopCatBtn.getAttribute("data-shop-cat");
      renderProfileAll(true);
      return;
    }

    if (t.closest("#v2-home-goto-missions")) {
      uiState.activeSubPage = "main";
      const navBtn =
        document.querySelector('[data-nav-target="profil"]') ||
        document.querySelector('[data-tab="profil"]') ||
        document.getElementById("nav-profil");
      if (navBtn) navBtn.click();
      setTimeout(() => renderProfileAll(true), 60);
      return;
    }

    if (t.closest("#v2-save-edit-profile")) {
      const p = getProfile();
      const nameVal = document.getElementById("v2-edit-name")?.value.trim();
      const bioVal = document.getElementById("v2-edit-bio")?.value.trim();
      if (nameVal) p.name = nameVal;
      p.bio = bioVal || "";
      saveProfile(p);

      const oldName = document.getElementById("profile-name-input");
      const oldBio = document.getElementById("profile-bio-input");
      if (oldName) oldName.value = p.name;
      if (oldBio) oldBio.value = p.bio;

      uiState.activeSubPage = "main";
      renderProfileAll(true);
      toast("✅ Profil berhasil diperbarui!");
      return;
    }

    if (t.closest("#v2-lv-prev")) {
      uiState.levelPage = Math.max(0, uiState.levelPage - 1);
      renderProfileAll(true);
      return;
    }
    if (t.closest("#v2-lv-next")) {
      uiState.levelPage += 1;
      renderProfileAll(true);
      return;
    }
    if (t.closest("#v2-lv-end")) {
      uiState.levelPage = 19; // Halaman terakhir (Level 97 - 100)
      renderProfileAll(true);
      return;
    }

    if (t.closest("#v2-close-crop") || t.closest("#v2-cancel-crop")) {
      document.getElementById("ns-crop-modal")?.classList.add("hidden");
      return;
    }

    if (t.closest("#v2-apply-crop")) {
      const canvas = document.getElementById("v2-crop-canvas");
      if (canvas) {
        const dataUrl = canvas.toDataURL("image/png");
        const p = getProfile();
        p.avatar = dataUrl;
        saveProfile(p);
        ["profile-avatar-img", "v2-top-avatar", "v2-edit-preview-avatar"].forEach(id => {
          const imgEl = document.getElementById(id);
          if (imgEl) imgEl.src = dataUrl;
        });
        document.getElementById("ns-crop-modal")?.classList.add("hidden");
        toast("Foto profil berhasil dipangkas & disimpan!");
      }
      return;
    }

    const equipBtn = t.closest("[data-equip-frame]");
    if (equipBtn) {
      const fr = equipBtn.getAttribute("data-equip-frame");
      const p = getProfile();
      if (p.ownedFrames.includes(fr)) {
        p.activeFrame = fr;
        saveProfile(p);
        renderProfileAll(true);
        toast("Bingkai foto diperbarui!");
      }
      return;
    }

    const titleBtn = t.closest("[data-equip-title]");
    if (titleBtn) {
      const tid = titleBtn.getAttribute("data-equip-title");
      const p = getProfile();
      if (p.ownedTitles.includes(tid)) {
        p.activeTitle = tid;
        saveProfile(p);
        renderProfileAll(true);
        toast("Gelar akademik diperbarui!");
      }
      return;
    }

    if (t.closest("#v2-daily-checkin-btn")) {
      const p = getProfile();
      const today = getTodayISO();
      if (!p.checkInDates.includes(today)) {
        p.checkInDates.push(today);
        p.xp = (p.xp || 0) + 15;
        p.lifetimeXp = Math.max(getPeakXp(), p.lifetimeXp || 0, p.xp) + 15;
        p.coins = (p.coins || 0) + 25;
        p.dailyStats.checkedIn = true;
        saveProfile(p);
        renderProfileAll(true);
        toast("+15 XP & +25 Koin: Check-In harian berhasil!");
      }
      return;
    }

    const dailyBtn = t.closest("[data-claim-daily]");
    if (dailyBtn) {
      const qid = dailyBtn.getAttribute("data-claim-daily");
      const p = getProfile();
      const q = getDailyQuestsData(p).find(x => x.id === qid);
      if (q && q.done && !p.dailyClaimed.includes(qid)) {
        p.dailyClaimed.push(qid);
        p.xp = (p.xp || 0) + q.xp;
        p.lifetimeXp = Math.max(getPeakXp(), p.lifetimeXp || 0, p.xp) + q.xp;
        p.coins = (p.coins || 0) + q.coins;
        saveProfile(p);
        renderProfileAll(true);
        renderHomeHub(true);
        toast(`+${q.xp} XP & +${q.coins} Koin: Misi harian diklaim!`);
      }
      return;
    }

    const dailyAchBtn = t.closest("[data-claim-daily-ach]");
    if (dailyAchBtn) {
      const aid = dailyAchBtn.getAttribute("data-claim-daily-ach");
      const p = getProfile();
      const ach = getDailyAchievementsData(p).find(x => x.id === aid);
      if (ach && ach.unlocked && !p.dailyAchClaimed.includes(aid)) {
        p.dailyAchClaimed.push(aid);
        p.xp = (p.xp || 0) + ach.xp;
        p.lifetimeXp = Math.max(getPeakXp(), p.lifetimeXp || 0, p.xp) + ach.xp;
        p.coins = (p.coins || 0) + ach.coins;
        saveProfile(p);
        renderProfileAll(true);
        toast(`+${ach.xp} XP & +${ach.coins} Koin: Pencapaian harian diklaim!`);
      }
      return;
    }

    if (t.closest("#v2-cal-prev")) {
      calState.month -= 1;
      if (calState.month < 0) { calState.month = 11; calState.year -= 1; }
      renderProfileAll(true);
      return;
    }
    if (t.closest("#v2-cal-next")) {
      calState.month += 1;
      if (calState.month > 11) { calState.month = 0; calState.year += 1; }
      renderProfileAll(true);
      return;
    }

    const lvBtn = t.closest("[data-claim-level]");
    if (lvBtn) {
      const targetLv = Number(lvBtn.getAttribute("data-claim-level"));
      const p = getProfile();
      const baseXp = Math.max(getPeakXp(), p.lifetimeXp || 0, p.xp || 0);
      const currentLv = Math.min(100, Math.floor(baseXp / 100) + 1);
      const lr = getAllLevelRewards(currentLv).find(x => x.level === targetLv);

      if (lr && lr.unlocked && !p.claimedLevels.includes(targetLv)) {
        p.claimedLevels.push(targetLv);
        if (lr.coins) p.coins = (p.coins || 0) + lr.coins;
        if (lr.shield) p.streakShields = (p.streakShields || 0) + lr.shield;
        if (lr.frame && !p.ownedFrames.includes(lr.frame)) {
          p.ownedFrames.push(lr.frame);
          p.activeFrame = lr.frame;
        }
        if (lr.titleUnlock && !p.ownedTitles.includes(lr.titleUnlock)) {
          p.ownedTitles.push(lr.titleUnlock);
          p.activeTitle = lr.titleUnlock;
        }
        if (lr.vipDays) {
          const baseTime = isVipActive(p) ? new Date(p.vipUntil).getTime() : Date.now();
          p.vipUntil = new Date(baseTime + lr.vipDays * 86400000).toISOString();
        }
        saveProfile(p);
        renderProfileAll(true);
        toast(`🎉 Hadiah Level ${targetLv} berhasil diklaim!`);
      }
      return;
    }

    const exBtn = t.closest("[data-exchange-xp]");
    if (exBtn) {
      const exId = exBtn.getAttribute("data-exchange-xp");
      const p = getProfile();
      const pkg = getXpExchangePackages().find(x => x.id === exId);
      if (pkg && (p.xp || 0) >= pkg.xpCost) {
        p.xp -= pkg.xpCost;
        p.coins = (p.coins || 0) + pkg.coinGain;
        saveProfile(p, true);
        renderProfileAll(true);
        toast(`🔄 Berhasil membeli +${formatNum(pkg.coinGain)} Koin dengan ${formatNum(pkg.xpCost)} XP!`);
      }
      return;
    }

    const buyBtn = t.closest("[data-buy-shop]");
    if (buyBtn) {
      const itemId = buyBtn.getAttribute("data-buy-shop");
      const p = getProfile();
      const item = getShopCatalog().find(x => x.id === itemId);
      if (item && (p.coins || 0) >= item.cost) {
        p.coins -= item.cost;
        if (itemId === "shop_vip_30") {
          const baseTime = isVipActive(p) ? new Date(p.vipUntil).getTime() : Date.now();
          p.vipUntil = new Date(baseTime + 30 * 86400000).toISOString();
          toast("👑 Selamat! Paket Scholar VIP (30 Hari) aktif — AI Llama 3.3 70B terbuka penuh!");
        } else if (itemId === "shop_vip_7") {
          const baseTime = isVipActive(p) ? new Date(p.vipUntil).getTime() : Date.now();
          p.vipUntil = new Date(baseTime + 7 * 86400000).toISOString();
          toast("⭐ Paket Scholar VIP Mingguan (7 Hari) aktif!");
        } else if (itemId === "shop_vip_3") {
          const baseTime = isVipActive(p) ? new Date(p.vipUntil).getTime() : Date.now();
          p.vipUntil = new Date(baseTime + 3 * 86400000).toISOString();
          toast("🌟 Paket Scholar VIP Trial (3 Hari) aktif!");
        } else if (itemId === "shop_shield_3") {
          p.streakShields = (p.streakShields || 0) + 3;
          toast("🛡️ +3 Perisai Streak ditambahkan!");
        } else if (itemId === "shop_shield_1") {
          p.streakShields = (p.streakShields || 0) + 1;
          toast("🛡️ +1 Perisai Streak ditambahkan!");
        } else if (itemId === "shop_xp_boost") {
          p.xp = (p.xp || 0) + 150;
          p.lifetimeXp = Math.max(getPeakXp(), p.lifetimeXp || 0, p.xp) + 150;
          toast("⚡ +150 XP Instan ditambahkan!");
        } else if (itemId === "shop_frame_gold") {
          if (!p.ownedFrames.includes("gold")) p.ownedFrames.push("gold");
          p.activeFrame = "gold";
          toast("👑 Bingkai Avatar Emas terpasang!");
        } else if (itemId === "shop_frame_diamond") {
          if (!p.ownedFrames.includes("diamond")) p.ownedFrames.push("diamond");
          p.activeFrame = "diamond";
          toast("💎 Bingkai Avatar Berlian terpasang!");
        } else if (itemId === "shop_frame_aurora") {
          if (!p.ownedFrames.includes("aurora")) p.ownedFrames.push("aurora");
          p.activeFrame = "aurora";
          toast("🌿 Bingkai Aurora Zamrud terpasang!");
        } else if (itemId === "shop_frame_fire") {
          if (!p.ownedFrames.includes("fire")) p.ownedFrames.push("fire");
          p.activeFrame = "fire";
          toast("🔥 Bingkai Api Legendaris terpasang!");
        } else if (itemId === "shop_frame_galaxy") {
          if (!p.ownedFrames.includes("galaxy")) p.ownedFrames.push("galaxy");
          p.activeFrame = "galaxy";
          toast("🌌 Bingkai Kosmik Galaksi terpasang!");
        } else if (itemId === "shop_title_seeker") {
          if (!p.ownedTitles.includes("seeker")) p.ownedTitles.push("seeker");
          p.activeTitle = "seeker";
          toast("🔍 Gelar 'Pejuang Ilmu' terpasang!");
        } else if (itemId === "shop_title_owl") {
          if (!p.ownedTitles.includes("night_owl")) p.ownedTitles.push("night_owl");
          p.activeTitle = "night_owl";
          toast("🦉 Gelar 'Penjelajah Malam' terpasang!");
        } else if (itemId === "shop_title_polymath") {
          if (!p.ownedTitles.includes("polymath")) p.ownedTitles.push("polymath");
          p.activeTitle = "polymath";
          toast("📚 Gelar 'Polimatik Nusantara' terpasang!");
        }
        saveProfile(p);
        renderProfileAll(true);
      }
      return;
    }

    const claimBtn = t.closest("[data-claim-milestone]");
    if (claimBtn) {
      const mid = claimBtn.getAttribute("data-claim-milestone");
      const p = getProfile();
      const ms = getTieredCareerMilestones(p).find(x => x.id === mid);
      if (ms && ms.unlocked && !p.claimedMilestones.includes(mid)) {
        p.claimedMilestones.push(mid);
        p.xp = (p.xp || 0) + ms.xp;
        p.lifetimeXp = Math.max(getPeakXp(), p.lifetimeXp || 0, p.xp) + ms.xp;
        p.coins = (p.coins || 0) + (ms.coins || 0);
        saveProfile(p);
        renderProfileAll(true);
        toast(`🏅 +${ms.xp} XP & +${formatNum(ms.coins)} Koin diklaim! Pencapaian naik ke Tier berikutnya!`);
      }
      return;
    }

    if (t.closest("#v2-dl-cert-png")) {
      downloadCertificate("png");
      return;
    }
    if (t.closest("#v2-dl-cert-pdf")) {
      downloadCertificate("pdf");
      return;
    }

    if (t.closest("nav button, [data-nav-target], [data-tab]")) {
      setTimeout(() => {
        const p = getProfile();
        syncStatsHeader(p);
        renderProfileAll(false);
        renderHomeHub(false);
      }, 60);
    }
  });

  function startMidnightWatcher() {
    uiState.lastDateStr = getTodayISO();
    clearInterval(uiState.countdownTimer);
    uiState.countdownTimer = setInterval(() => {
      const nowIso = getTodayISO();
      if (nowIso !== uiState.lastDateStr) {
        uiState.lastDateStr = nowIso;
        const p = getProfile();
        performDailyRefreshOrMidnightReset(p, true);
        saveProfile(p);
        renderProfileAll(true);
        renderHomeHub(true);
        toast("🕛 Pukul 00:00! Tantangan, Misi & Pencapaian Harian baru telah muncul!");
        return;
      }

      const timerText = getTimeUntilMidnightText();
      document.querySelectorAll(".v2-midnight-timer").forEach(el => {
        if (el.textContent.includes("Tantangan")) {
          el.textContent = `🕛 Reset Tantangan: ${timerText}`;
        } else {
          el.textContent = `🕛 Reset: ${timerText}`;
        }
      });
    }, 1000);
  }

  function bootAll() {
    ensureStarterFolderIfEmpty();
    preventLoginFlickerOnBoot();
    setupAuthHintWatcher();
    const p = getProfile();
    if (performDailyRefreshOrMidnightReset(p, false)) {
      saveProfile(p);
    }
    syncStatsHeader(p);
    renderProfileAll(false);
    renderHomeHub(false);
    startMidnightWatcher();

    const observer = new MutationObserver(() => {
      const topSlot = document.getElementById("v2-profile-top-slot");
      if (!topSlot || !topSlot.querySelector("#v2-top-mounted-flag")) {
        renderProfileAll(true);
      }
      if (document.getElementById("home-xp") && !document.getElementById("v2-home-daily-hub")) {
        renderHomeHub(true);
      }
      const pCur = getProfile();
      syncHomeRankCard(Math.max(getPeakXp(), pCur.lifetimeXp || 0, pCur.xp || 0));
    });

    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: true });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootAll);
  } else {
    bootAll();
  }
})();
