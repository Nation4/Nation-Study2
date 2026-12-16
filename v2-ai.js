/**
 * Nation Study V.4.3 — Level 1–500 Terpadu di Profil, 25 Rank & Gelar, & 6 Misi Sulit (v2-ai.js)
 * - Menampilkan Bagian Level (1–500) + XP + Streak + Jalur 500 Level tepat di bawah kartu identitas Profil
 * - Menambahkan tombol cepat & daftar lengkap 25 Tingkatan Rank & Gelar (Lv. 1 – Lv. 500)
 * - Mengganti daftar Rank lama di sub-tab Rank & Akun menjadi 25 Tingkatan Rank & Gelar
 * - Mengganti 6 Misi Harian lama dengan 6 Misi Tantangan Sulit (Hard Mode)
 * - Menjaga halaman Beranda & seluruh 6 poin Cara Kerja Nation Study tetap utuh
 */

(function () {
  // Bersihkan cache Service Worker lama jika ada agar pembaruan UI selalu langsung termuat
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.getRegistrations().then(regs => {
      regs.forEach(r => r.unregister());
    }).catch(() => {});
  }

  const FOLDERS_KEY = "nationStudy_folders";
  const FOLDERS_BACKUP_KEY = "nationStudy_folders_backup";
  const PROFILE_KEY = "nationStudy_profile";
  const CLAIMS_BACKUP_KEY = "nationStudy_claimedLevels_backup";
  const DAILY_CAP_KEY = "nationStudy_dailyEarnCap";
  const HARD_MISSIONS_KEY = "nationStudy_hardMissions_v4";
  const CF_KEY = "nationStudy_cfSettings";
  const QUOTA_KEY = "nationStudy_aiQuota";
  const QUOTA_SCHEMA_VER = "4.3";

  const MAX_LEVEL = 500;
  const DAILY_XP_CAP = 450;
  const DAILY_COIN_CAP = 150;

  const MODEL_8B_ACTIVE = "@cf/meta/llama-3.1-8b-instruct-fp8";
  const MODEL_70B_ACTIVE = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

  // =========================================================================
  // DAFTAR 25 TINGKATAN RANK & GELAR AKADEMIK (LEVEL 1 – LEVEL 500)
  // =========================================================================
  const RANK_TIERS = [
    { minLvl: 1,   maxLvl: 9,   icon: "🌱", title: "Perintis Belajar",         subtitle: "Novice Learner",         perk: "Awal perjalanan membangun kebiasaan belajar mandiri",       bonusCoins: 0,     bonusShields: 0, vipDays: 0 },
    { minLvl: 10,  maxLvl: 19,  icon: "📖", title: "Pelajar Pemula",           subtitle: "Junior Scholar",         perk: "+300 Koin & +1 Perisai Streak",                             bonusCoins: 300,   bonusShields: 1, vipDays: 0 },
    { minLvl: 20,  maxLvl: 29,  icon: "✏️", title: "Pencatat Tekun",           subtitle: "Diligent Note-Taker",    perk: "+500 Koin & +1 Perisai Streak",                             bonusCoins: 500,   bonusShields: 1, vipDays: 0 },
    { minLvl: 30,  maxLvl: 39,  icon: "🧩", title: "Penjelajah Konsep",        subtitle: "Concept Explorer",       perk: "+750 Koin & +1 Perisai Streak",                             bonusCoins: 750,   bonusShields: 1, vipDays: 0 },
    { minLvl: 40,  maxLvl: 49,  icon: "📝", title: "Ahli Rangkuman",           subtitle: "Summary Specialist",     perk: "+1.000 Koin & +1 Perisai Streak",                           bonusCoins: 1000,  bonusShields: 1, vipDays: 0 },
    { minLvl: 50,  maxLvl: 59,  icon: "🎯", title: "Pemburu Akurasi",          subtitle: "Precision Learner",      perk: "+1.250 Koin & +1 Perisai Streak",                           bonusCoins: 1250,  bonusShields: 1, vipDays: 0 },
    { minLvl: 60,  maxLvl: 74,  icon: "🧠", title: "Analis Muda",              subtitle: "Young Analyst",          perk: "+1.500 Koin & +2 Perisai Streak",                           bonusCoins: 1500,  bonusShields: 2, vipDays: 0 },
    { minLvl: 75,  maxLvl: 89,  icon: "🏅", title: "Kandidat Cendekia",        subtitle: "Scholar Candidate",      perk: "+1.850 Koin & +2 Perisai Streak",                           bonusCoins: 1850,  bonusShields: 2, vipDays: 0 },
    { minLvl: 90,  maxLvl: 99,  icon: "🎖️", title: "Peraih Kehormatan",        subtitle: "Honors Fellow",          perk: "+2.150 Koin & +2 Perisai Streak",                           bonusCoins: 2150,  bonusShields: 2, vipDays: 0 },
    { minLvl: 100, maxLvl: 119, icon: "🌟", title: "Cendekiawan Muda",         subtitle: "Junior Laureate",        perk: "+2.500 Koin & +2 Perisai Streak",                           bonusCoins: 2500,  bonusShields: 2, vipDays: 0 },
    { minLvl: 120, maxLvl: 139, icon: "🔭", title: "Peneliti Mandiri",         subtitle: "Independent Researcher", perk: "+3.000 Koin & +2 Perisai Streak",                           bonusCoins: 3000,  bonusShields: 2, vipDays: 0 },
    { minLvl: 140, maxLvl: 159, icon: "⚡", title: "Pemikir Kritis",           subtitle: "Critical Thinker",       perk: "+3.500 Koin & +2 Perisai Streak",                           bonusCoins: 3500,  bonusShields: 2, vipDays: 0 },
    { minLvl: 160, maxLvl: 179, icon: "🏛️", title: "Arsitek Pengetahuan",      subtitle: "Knowledge Architect",    perk: "+4.200 Koin & +2 Perisai Streak",                           bonusCoins: 4200,  bonusShields: 2, vipDays: 0 },
    { minLvl: 180, maxLvl: 199, icon: "🔥", title: "Master Analis",            subtitle: "Master Analyst",         perk: "+5.000 Koin & +2 Perisai Streak",                           bonusCoins: 5000,  bonusShields: 2, vipDays: 0 },
    { minLvl: 200, maxLvl: 224, icon: "🛡️", title: "Ksatria Literasi",         subtitle: "Literacy Vanguard",      perk: "+6.000 Koin & +3 Perisai Streak",                           bonusCoins: 6000,  bonusShields: 3, vipDays: 0 },
    { minLvl: 225, maxLvl: 249, icon: "🎓", title: "Sarjana Utama",            subtitle: "Senior Fellow",          perk: "+7.000 Koin & +3 Perisai Streak",                           bonusCoins: 7000,  bonusShields: 3, vipDays: 0 },
    { minLvl: 250, maxLvl: 274, icon: "🏆", title: "Mahaguru Belajar",         subtitle: "Grand Scholar",          perk: "Scholar VIP 3 Bulan (90 Hari) + 8.000 Koin + 3 Perisai",    bonusCoins: 8000,  bonusShields: 3, vipDays: 90 },
    { minLvl: 275, maxLvl: 299, icon: "📜", title: "Pujangga Cendekia",        subtitle: "Master of Letters",      perk: "+8.800 Koin & +3 Perisai Streak",                           bonusCoins: 8800,  bonusShields: 3, vipDays: 0 },
    { minLvl: 300, maxLvl: 329, icon: "💎", title: "Profesor Muda",            subtitle: "Associate Professor",    perk: "+9.800 Koin & +3 Perisai Streak",                           bonusCoins: 9800,  bonusShields: 3, vipDays: 0 },
    { minLvl: 330, maxLvl: 359, icon: "🧭", title: "Navigator Ilmu",           subtitle: "Navigator of Wisdom",    perk: "+11.000 Koin & +3 Perisai Streak",                          bonusCoins: 11000, bonusShields: 3, vipDays: 0 },
    { minLvl: 360, maxLvl: 399, icon: "🌌", title: "Begawan Akademik",         subtitle: "Sage of Academia",       perk: "+12.500 Koin & +4 Perisai Streak",                          bonusCoins: 12500, bonusShields: 4, vipDays: 0 },
    { minLvl: 400, maxLvl: 439, icon: "⚜️", title: "Legenda Akademik",         subtitle: "Academic Legend",        perk: "+14.000 Koin & +4 Perisai Streak",                          bonusCoins: 14000, bonusShields: 4, vipDays: 0 },
    { minLvl: 440, maxLvl: 474, icon: "🐉", title: "Adipati Cendekia",         subtitle: "Archduke of Wisdom",     perk: "+16.000 Koin & +4 Perisai Streak",                          bonusCoins: 16000, bonusShields: 4, vipDays: 0 },
    { minLvl: 475, maxLvl: 499, icon: "🌠", title: "Maharaja Literasi",        subtitle: "Emperor of Knowledge",   perk: "+18.000 Koin & +4 Perisai Streak",                          bonusCoins: 18000, bonusShields: 4, vipDays: 0 },
    { minLvl: 500, maxLvl: 500, icon: "👑", title: "Grandmaster Nation Study", subtitle: "Supreme Grandmaster",    perk: "Scholar VIP 6 Bulan (180 Hari) + 20.000 Koin + 5 Perisai",  bonusCoins: 20000, bonusShields: 5, vipDays: 180 },
  ];

  const aiState = {
    busy: false,
    waitTimerId: null,
    waitSeconds: 0,
    lastAudioFile: null,
  };

  function esc(str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function getTodayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function toast(msg) {
    let el = document.getElementById("ns-v2-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "ns-v2-toast";
      el.className = "fixed top-20 right-4 z-[10000] px-4 py-2.5 rounded-xl shadow-lg text-xs sm:text-sm font-bold text-white transition-opacity duration-300";
      el.style.backgroundColor = "#1B4332";
      el.style.borderLeft = "4px solid #D97706";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.opacity = "1";
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.style.opacity = "0"; }, 3600);
  }

  // =========================================================================
  // 0. SISTEM KURVA XP PROGRESIF (1–500 LEVEL) & 25 RANK GELAR
  // =========================================================================
  function getXpNeededForNextLevel(level) {
    const lvl = Math.max(1, Math.min(MAX_LEVEL, Number(level) || 1));
    return Math.round(120 + lvl * 1.22);
  }

  function computeLevelStateFromXP(totalXp) {
    let remaining = Math.max(0, Math.floor(Number(totalXp) || 0));
    let level = 1;
    while (level < MAX_LEVEL) {
      const needed = getXpNeededForNextLevel(level);
      if (remaining >= needed) {
        remaining -= needed;
        level += 1;
      } else {
        break;
      }
    }
    const nextLevelXp = level >= MAX_LEVEL ? getXpNeededForNextLevel(MAX_LEVEL) : getXpNeededForNextLevel(level);
    const pct = level >= MAX_LEVEL ? 100 : Math.min(100, Math.round((remaining / nextLevelXp) * 100));
    return { level, currentLevelXp: remaining, nextLevelXp, pct };
  }

  function getRankInfoForLevel(level) {
    const lvl = Math.max(1, Math.min(MAX_LEVEL, Number(level) || 1));
    let currentIdx = 0;
    for (let i = 0; i < RANK_TIERS.length; i++) {
      if (lvl >= RANK_TIERS[i].minLvl && lvl <= RANK_TIERS[i].maxLvl) {
        currentIdx = i;
        break;
      }
    }
    const current = RANK_TIERS[currentIdx];
    const next = currentIdx + 1 < RANK_TIERS.length ? RANK_TIERS[currentIdx + 1] : null;
    return { current, next, index: currentIdx };
  }

  function getDailyEarnState() {
    const today = getTodayISO();
    try {
      const raw = JSON.parse(localStorage.getItem(DAILY_CAP_KEY) || "{}");
      if (raw.date === today) {
        return {
          date: today,
          xp: Number(raw.xp) || 0,
          coins: Number(raw.coins) || 0,
          quizRewards: Number(raw.quizRewards) || 0,
          toolRewards: Number(raw.toolRewards) || 0,
          chatRewards: Number(raw.chatRewards) || 0,
        };
      }
    } catch (_) {}
    return { date: today, xp: 0, coins: 0, quizRewards: 0, toolRewards: 0, chatRewards: 0 };
  }

  function saveDailyEarnState(state, origSetFn) {
    const setter = origSetFn || localStorage.setItem.bind(localStorage);
    try {
      setter(DAILY_CAP_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function extendVipDays(daysToAdd, origSetFn) {
    try {
      const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}");
      const now = Date.now();
      const currentExpiry = p.vipUntil ? new Date(p.vipUntil).getTime() : 0;
      const baseTime = currentExpiry > now ? currentExpiry : now;
      p.vipUntil = new Date(baseTime + daysToAdd * 24 * 60 * 60 * 1000).toISOString();
      const setter = origSetFn || localStorage.setItem.bind(localStorage);
      setter(PROFILE_KEY, JSON.stringify(p));
    } catch (_) {}
  }

  function getLevelRewardDefinition(lvl) {
    const rankMilestone = RANK_TIERS.find(r => r.minLvl === lvl && r.minLvl > 1);
    if (rankMilestone) {
      return {
        isMega: true,
        badge: `${rankMilestone.icon} PROMOSI RANK Lv.${lvl}: ${rankMilestone.title}`,
        desc: `Gelar "${rankMilestone.title}" (${rankMilestone.subtitle}) • ${rankMilestone.perk}`,
        coins: rankMilestone.bonusCoins,
        vipDays: rankMilestone.vipDays,
        shields: rankMilestone.bonusShields,
        title: rankMilestone.title,
      };
    }

    const baseCoins = Math.min(250, 45 + Math.floor(lvl * 0.45));
    if (lvl % 10 === 0) {
      return {
        isMega: false,
        badge: `1x Perisai Streak 🛡️ + ${baseCoins} Koin`,
        desc: `Perlindungan streak & tabungan koin Level ${lvl}`,
        coins: baseCoins,
        vipDays: 0,
        shields: 1,
        title: "",
      };
    }
    return {
      isMega: false,
      badge: `+${baseCoins} Koin Study`,
      desc: `Hadiah kenaikan Level ${lvl} untuk ditukar di Toko Hadiah`,
      coins: baseCoins,
      vipDays: 0,
      shields: 0,
      title: "",
    };
  }

  // =========================================================================
  // 0A. PENATAAN PROFIL (LEVEL 500 + JALUR + 25 RANK + 6 MISI SULIT)
  // =========================================================================
  (function installProfileAndProgressionUI() {
    const CLAIM_FIELDS = [
      "claimedLevels",
      "claimedRewards",
      "levelClaims",
      "claimedLevelRewards",
      "rewardsClaimed",
    ];
    let roadmapPage = null;
    let lastProfileRenderSig = "";
    let lastRankTabSig = "";

    function getBackupClaimedSet() {
      try {
        const arr = JSON.parse(localStorage.getItem(CLAIMS_BACKUP_KEY) || "[]");
        return new Set(Array.isArray(arr) ? arr.map(Number).filter(n => n > 0) : []);
      } catch (_) {
        return new Set();
      }
    }

    function saveBackupClaimedSet(set, origSetFn) {
      const sorted = Array.from(set).filter(n => n > 0).sort((a, b) => a - b);
      const setter = origSetFn || localStorage.setItem.bind(localStorage);
      try {
        setter(CLAIMS_BACKUP_KEY, JSON.stringify(sorted));
      } catch (_) {}
      return sorted;
    }

    function normalizeProfileObj(profileObj, origSetFn) {
      if (!profileObj || typeof profileObj !== "object") return profileObj;
      const set = getBackupClaimedSet();

      CLAIM_FIELDS.forEach(field => {
        if (Array.isArray(profileObj[field])) {
          profileObj[field].forEach(lvl => {
            const n = Number(lvl);
            if (n > 0) set.add(n);
          });
        }
      });

      const mergedArr = saveBackupClaimedSet(set, origSetFn);
      if (mergedArr.length > 0) {
        profileObj.claimedLevels = mergedArr;
        CLAIM_FIELDS.forEach(field => {
          if (Array.isArray(profileObj[field])) {
            profileObj[field] = mergedArr;
          }
        });
      }

      const xp = Math.max(0, Math.floor(Number(profileObj.xp) || 0));
      const state = computeLevelStateFromXP(xp);
      const rankInfo = getRankInfoForLevel(state.level);
      profileObj.xp = xp;
      profileObj.level = state.level;
      profileObj.title = rankInfo.current.title;

      return profileObj;
    }

    try {
      const rawP = localStorage.getItem(PROFILE_KEY);
      if (rawP) {
        const parsed = JSON.parse(rawP);
        if (!localStorage.getItem("ns_v32_economy_rebalanced")) {
          if (parsed.vipUntil && !localStorage.getItem("ns_v32_vip_from_milestone")) {
            delete parsed.vipUntil;
          }
          localStorage.setItem("ns_v32_economy_rebalanced", "1");
        }
        const healed = normalizeProfileObj(parsed);
        localStorage.setItem(PROFILE_KEY, JSON.stringify(healed));
      }
    } catch (_) {}

    const origSetItem = localStorage.setItem.bind(localStorage);
    localStorage.setItem = function (key, value) {
      if (key === PROFILE_KEY) {
        try {
          const parsed = JSON.parse(value || "{}");
          const healed = normalizeProfileObj(parsed, origSetItem);
          return origSetItem(key, JSON.stringify(healed));
        } catch (_) {}
      }
      if (/claim/i.test(key) && key !== CLAIMS_BACKUP_KEY) {
        try {
          const arr = JSON.parse(value || "[]");
          if (Array.isArray(arr)) {
            const set = getBackupClaimedSet();
            arr.forEach(n => { if (Number(n) > 0) set.add(Number(n)); });
            const merged = saveBackupClaimedSet(set, origSetItem);
            return origSetItem(key, JSON.stringify(merged));
          }
        } catch (_) {}
      }
      return origSetItem(key, value);
    };

    const hookRewards = setInterval(() => {
      if (window.NationStudyRewards && typeof window.NationStudyRewards.addRewards === "function" && !window.NationStudyRewards.__nsBalanced) {
        const origAdd = window.NationStudyRewards.addRewards.bind(window.NationStudyRewards);
        window.NationStudyRewards.addRewards = function (rawXp, rawCoins, reason) {
          const cap = getDailyEarnState();
          const remXp = Math.max(0, DAILY_XP_CAP - cap.xp);
          const remCoins = Math.max(0, DAILY_COIN_CAP - cap.coins);

          const scaledXp = Math.min(remXp, Math.max(1, Math.round((Number(rawXp) || 0) * 0.45)));
          const scaledCoins = Math.min(remCoins, Math.max(0, Math.round((Number(rawCoins) || 0) * 0.4)));

          if (scaledXp <= 0 && scaledCoins <= 0) {
            toast(`⏳ Batas harian tercapai (${DAILY_XP_CAP} XP & ${DAILY_COIN_CAP} Koin/hari). Lanjutkan lagi besok!`);
            return;
          }

          cap.xp += scaledXp;
          cap.coins += scaledCoins;
          saveDailyEarnState(cap, origSetItem);

          const res = origAdd(scaledXp, scaledCoins, reason);
          try {
            const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}");
            origSetItem(PROFILE_KEY, JSON.stringify(normalizeProfileObj(p, origSetItem)));
          } catch (_) {}
          updateTopStatsUI();
          return res;
        };
        window.NationStudyRewards.__nsBalanced = true;
        clearInterval(hookRewards);
      }
    }, 250);

    function updateTopStatsUI() {
      try {
        const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}");
        const st = computeLevelStateFromXP(p.xp || 0);
        const hx = document.getElementById("home-xp");
        const hl = document.getElementById("home-level");
        if (hx) hx.textContent = `${(p.xp || 0).toLocaleString("id-ID")} XP`;
        if (hl) hl.textContent = `Lv. ${st.level}`;

        const walkers = document.querySelectorAll("marquee, span, div");
        for (let i = 0; i < walkers.length; i++) {
          const el = walkers[i];
          if (el.children.length === 0 && /100\s+Level\s+dengan\s+Hadiah\s+VIP/i.test(el.textContent || "")) {
            el.textContent = el.textContent.replace(
              /100\s+Level\s+dengan\s+Hadiah\s+VIP\s+30\s+Hari\s+di\s+Lv\.\s*100/gi,
              "500 Level • 25 Rank Gelar • VIP 3 Bulan di Lv. 250 & VIP 6 Bulan di Lv. 500"
            );
          }
        }
      } catch (_) {}
    }

    function claimLevelReward500(lvl) {
      const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}");
      const st = computeLevelStateFromXP(p.xp || 0);
      if (lvl > st.level) {
        toast(`🔒 Capai Level ${lvl} terlebih dahulu untuk membuka hadiah ini!`);
        return;
      }
      const claimedSet = getBackupClaimedSet();
      if (claimedSet.has(lvl)) return;

      const def = getLevelRewardDefinition(lvl);
      claimedSet.add(lvl);
      const mergedArr = saveBackupClaimedSet(claimedSet, origSetItem);

      p.claimedLevels = mergedArr;
      p.coins = (Number(p.coins) || 0) + def.coins;
      if (def.shields > 0) {
        p.streakShields = (Number(p.streakShields) || 0) + def.shields;
      }
      if (def.title) {
        p.title = def.title;
      }
      origSetItem(PROFILE_KEY, JSON.stringify(normalizeProfileObj(p, origSetItem)));

      if (def.vipDays > 0) {
        localStorage.setItem("ns_v32_vip_from_milestone", "1");
        extendVipDays(def.vipDays, origSetItem);
        toast(`🎉 SELAMAT! Hadiah Lv.${lvl} diklaim: Scholar VIP ${def.vipDays} Hari + ${def.coins.toLocaleString("id-ID")} Koin!`);
      } else {
        toast(`🎁 Hadiah Lv.${lvl} diklaim: +${def.coins.toLocaleString("id-ID")} Koin${def.shields ? ` & +${def.shields} Perisai Streak` : ""}!`);
      }

      lastProfileRenderSig = "";
      lastRankTabSig = "";
      syncAllViews();
    }

    // 1) Sembunyikan blok "Jalur 100 Level" lama di semua halaman (termasuk Beranda)
    function hideOld100LevelRoadmapEverywhere() {
      const nodes = document.querySelectorAll("h1, h2, h3, h4, div, p, span");
      for (let i = 0; i < nodes.length; i++) {
        const el = nodes[i];
        if (el.closest("#ns-profil-merged-level-card, #ns-profil-hard-missions-card, #ns-rank-tiers-card, #ns-rank-modal")) continue;
        const txt = (el.textContent || "").trim();
        if (el.children.length <= 2 && /Jalur\s+100\s+Level/i.test(txt) && txt.length < 75) {
          const card = el.closest("div.rounded-2xl, div.rounded-3xl, div.rounded-xl, div.border, div.shadow-sm, div.shadow");
          if (card && !/Cara\s+Kerja|Mulai\s+Belajar/i.test(card.textContent || "")) {
            card.style.display = "none";
          } else {
            el.style.display = "none";
          }
        }
      }
    }

    // 2) Temukan akar halaman Profil lewat tombol sub-tab "Rank & Akun"
    function getProfilPageContext() {
      const btns = Array.from(document.querySelectorAll("button"));
      const rankTabBtn = btns.find(b =>
        b.offsetParent !== null &&
        !b.closest("#ns-profil-merged-level-card, #ns-profil-hard-missions-card, #ns-rank-tiers-card, #ns-rank-modal") &&
        /Rank\s*&\s*Akun/i.test(b.textContent || "")
      );
      if (!rankTabBtn) return null;

      const subTabBar = rankTabBtn.parentElement;
      let root = subTabBar?.parentElement || document.body;
      for (let i = 0; i < 4 && root && root !== document.body; i++) {
        if (root.children.length >= 2) break;
        root = root.parentElement;
      }
      return { rankTabBtn, subTabBar, root };
    }

    // 3) Temukan Kartu Identitas Profil tanpa batas tinggi kaku
    function findProfileIdentityCard(ctx) {
      if (!ctx || !ctx.root) return null;
      const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}");
      const userName = (p.name || "").trim().toLowerCase();

      // Cari elemen nama user atau tombol Edit di dalam halaman Profil
      let anchor =
        document.getElementById("profile-name") ||
        document.getElementById("profile-bio") ||
        document.getElementById("profile-avatar") ||
        document.getElementById("edit-profile-btn");

      if (anchor && anchor.offsetParent === null) anchor = null;

      if (!anchor) {
        const btns = Array.from(ctx.root.querySelectorAll("button"));
        anchor = btns.find(b =>
          b.offsetParent !== null &&
          !b.closest("#ns-profil-merged-level-card, #ns-profil-hard-missions-card, #ns-rank-tiers-card") &&
          /Edit|Ubah\s+Profil/i.test(b.textContent || "") &&
          (b.textContent || "").trim().length < 25
        );
      }

      if (!anchor && userName.length >= 2) {
        const els = Array.from(ctx.root.querySelectorAll("h1, h2, h3, div, span, p"));
        anchor = els.find(el =>
          el.offsetParent !== null &&
          !el.closest("#ns-profil-merged-level-card, #ns-profil-hard-missions-card, #ns-rank-tiers-card") &&
          (el.textContent || "").trim().toLowerCase() === userName
        );
      }

      if (!anchor) return null;

      // Naik ke atas sampai menemukan kartu identitas yang tepat sebelum pembungkus multi-kartu
      let curr = anchor;
      let bestCard = null;
      for (let depth = 0; depth < 7 && curr && curr !== ctx.root && curr !== document.body; depth++) {
        const txt = curr.textContent || "";
        // Jangan pernah naik melewati batas yang sudah berisi sub-tab atau kartu lain di bawahnya
        if (/Rank\s*&\s*Akun|Tantangan\s+Belajar|Jalur\s+\d+\s+Level|Misi\s*&\s*Tantangan|Toko\s+Penukaran/i.test(txt)) {
          break;
        }
        const rect = curr.getBoundingClientRect ? curr.getBoundingClientRect() : { width: 300, height: 100 };
        if (curr.tagName === "DIV" && rect.width >= 220 && rect.height >= 60) {
          bestCard = curr;
        }
        // Jika parent sudah punya >= 2 anak kartu, berarti `curr` adalah kartu identitasnya
        if (curr.parentElement && curr.parentElement.children.length >= 2 && bestCard) {
          break;
        }
        curr = curr.parentElement;
      }

      return bestCard;
    }

    // 4) Perbarui lencana gelar & level pada kartu identitas Profil
    function patchIdentityCardRankBadge(identityCard, st, rankInfo) {
      if (!identityCard) return;
      const leaves = identityCard.querySelectorAll("span, div, p, small");
      for (let i = 0; i < leaves.length; i++) {
        const el = leaves[i];
        if (el.children.length === 0) {
          const t = (el.textContent || "").trim();
          if (/Lv\.?\s*\d+/i.test(t) || /Legenda\s+Abadi|Cendekiawan\s+Muda|Pelajar\s+Pemula|Perintis\s+Belajar/i.test(t)) {
            const desired = `${rankInfo.current.icon} ${rankInfo.current.title} • Lv.${st.level}`;
            if (t !== desired) {
              el.textContent = desired;
            }
          }
        }
      }
    }

    // 5) Sembunyikan kartu lama di Profil ("Tantangan Belajar", "Jalur 100 Level", "Misi & Tantangan Harian")
    function hideOldProfileLegacyCards(identityCard) {
      if (!identityCard || !identityCard.parentElement) return;
      const siblings = Array.from(identityCard.parentElement.children);
      for (let i = 0; i < siblings.length; i++) {
        const sib = siblings[i];
        if (
          sib === identityCard ||
          sib.id === "ns-profil-merged-level-card" ||
          sib.id === "ns-profil-hard-missions-card" ||
          sib.id === "ns-rank-tiers-card"
        ) {
          continue;
        }
        const txt = sib.textContent || "";
        const isLegacySection =
          /Tantangan\s+Belajar/i.test(txt) ||
          /Level\s+100\s*\/\s*100/i.test(txt) ||
          /Jalur\s+100\s+Level/i.test(txt) ||
          /Misi\s*&\s*Tantangan\s+Harian/i.test(txt) ||
          /^Misi\s+Harian/i.test(txt.trim());

        if (isLegacySection && !/Toko\s+Penukaran|Sertifikat/i.test(txt)) {
          sib.style.display = "none";
        }
      }
    }

    // 6) Bangun HTML Kartu Gabungan: Level (1–500) + Rank & Gelar + XP + Jalur 500 Level
    function buildMergedLevelAndRoadmapHTML(p, st, rankInfo, claimedSet) {
      const totalPages = Math.ceil(MAX_LEVEL / 5);
      if (roadmapPage === null) {
        let targetLvl = st.level;
        for (let l = 1; l <= st.level; l++) {
          if (!claimedSet.has(l)) {
            targetLvl = l;
            break;
          }
        }
        roadmapPage = Math.max(1, Math.min(totalPages, Math.ceil(targetLvl / 5)));
      }

      const vipActive = Boolean(p.vipUntil && new Date(p.vipUntil).getTime() > Date.now());
      const streakDays = Number(p.streak) || Number(p.streakDays) || 2;
      const shields = Number(p.streakShields) || Number(p.shields) || 6;

      const nextRankHtml = rankInfo.next
        ? `Rank Berikutnya: <strong>${rankInfo.next.icon} ${esc(rankInfo.next.title)}</strong> di <strong>Lv. ${rankInfo.next.minLvl}</strong> (kurang ${rankInfo.next.minLvl - st.level} level)`
        : `👑 Kamu telah mencapai <strong>Rank Tertinggi Nation Study!</strong>`;

      const startLvl = (roadmapPage - 1) * 5 + 1;
      const endLvl = Math.min(MAX_LEVEL, startLvl + 4);
      let cardsHtml = "";

      for (let lvl = startLvl; lvl <= endLvl; lvl++) {
        const def = getLevelRewardDefinition(lvl);
        const isClaimed = claimedSet.has(lvl);
        const isUnlocked = st.level >= lvl;

        let actionHtml = "";
        if (isClaimed) {
          actionHtml = `<button type="button" disabled class="px-3 py-1.5 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold cursor-default shrink-0">✓ Diklaim</button>`;
        } else if (isUnlocked) {
          actionHtml = `<button type="button" data-claim-lvl500="${lvl}" class="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold shadow-xs shrink-0">Klaim Hadiah</button>`;
        } else {
          actionHtml = `<span class="px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-[#16221D] text-gray-500 dark:text-gray-400 text-[11px] font-bold shrink-0">🔒 Lv.${lvl}</span>`;
        }

        const cardStyle = def.isMega
          ? "bg-amber-50/90 dark:bg-amber-950/25 border-amber-300 dark:border-amber-700/60"
          : "bg-[#F8FAF8] dark:bg-[#0D1512] border-gray-200 dark:border-[#263A32]";

        cardsHtml += `
          <div class="p-3 rounded-xl border ${cardStyle} flex items-center justify-between gap-2.5">
            <div class="min-w-0 space-y-0.5">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="px-2 py-0.5 rounded-md text-[11px] font-extrabold ${def.isMega ? "bg-amber-500 text-white" : "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300"}">Lv. ${lvl}</span>
                <span class="text-xs font-extrabold leading-snug">${esc(def.badge)}</span>
              </div>
              <p class="text-[11px] opacity-75 leading-snug">${esc(def.desc)}</p>
            </div>
            ${actionHtml}
          </div>
        `;
      }

      return `
        <div class="space-y-3.5">
          <!-- Bagian Atas: Level (1–500), Gelar Rank, XP & Streak -->
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="text-base sm:text-lg font-extrabold text-[#1B4332] dark:text-emerald-400">🎖️ Level ${st.level} / 500</span>
                <span class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${vipActive ? "bg-amber-500 text-white" : "bg-[#1B4332] text-white"}">
                  ${rankInfo.current.icon} ${esc(rankInfo.current.title)}
                </span>
              </div>
              <p class="text-[11px] opacity-80 mt-0.5">
                Total: <strong>✨ ${(p.xp || 0).toLocaleString("id-ID")} XP</strong> • Saldo: <strong>🪙 ${(p.coins || 0).toLocaleString("id-ID")} Koin</strong>
              </p>
            </div>
            <div class="flex items-center gap-1.5">
              <span class="px-2.5 py-1 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50 text-[11px] font-extrabold text-amber-700 dark:text-amber-300">
                🔥 ${streakDays} Hari • 🛡️ ${shields}
              </span>
              <span class="px-2.5 py-1 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200 dark:border-[#263A32] text-xs font-extrabold">
                ${st.currentLevelXp} / ${st.nextLevelXp} XP
              </span>
            </div>
          </div>

          <!-- Progress Bar XP -->
          <div class="space-y-1.5">
            <div class="w-full h-2.5 rounded-full bg-gray-200 dark:bg-[#0D1512] overflow-hidden">
              <div class="h-full bg-gradient-to-r from-[#1B4332] to-amber-500 transition-all duration-300" style="width:${st.pct}%"></div>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
              <span class="opacity-80">${nextRankHtml}</span>
              <button type="button" id="ns-open-rank-modal-btn" class="px-2.5 py-1 rounded-lg bg-[#1B4332] text-white text-[11px] font-extrabold shadow-2xs">
                🏅 Lihat 25 Rank & Gelar
              </button>
            </div>
          </div>

          <!-- Bagian Bawah: Jalur 500 Level & Hadiah Besar (Tergabung) -->
          <div class="pt-3 border-t border-gray-200 dark:border-[#263A32] space-y-2.5">
            <div>
              <h4 class="text-xs sm:text-sm font-extrabold">🏆 Jalur 500 Level & Hadiah Besar</h4>
              <p class="text-[11px] opacity-75">Lv. 250 = <strong>VIP 3 Bulan (90 Hari)</strong> • Lv. 500 = <strong>VIP 6 Bulan (180 Hari)</strong></p>
            </div>

            <div class="flex flex-wrap items-center gap-1.5">
              <button type="button" id="ns-rm-prev" class="px-2.5 py-1 rounded-lg border border-gray-300 dark:border-[#263A32] text-xs font-bold">←</button>
              <span class="px-2.5 py-1 rounded-lg bg-[#F4F7F4] dark:bg-[#0D1512] text-xs font-extrabold">Hal. ${roadmapPage}/${totalPages}</span>
              <button type="button" id="ns-rm-next" class="px-2.5 py-1 rounded-lg border border-gray-300 dark:border-[#263A32] text-xs font-bold">→</button>
              <button type="button" data-jump-lvl="${st.level}" class="px-2.5 py-1 rounded-lg bg-[#1B4332] text-white text-[11px] font-bold">📍 Lv.${st.level}</button>
              <button type="button" data-jump-lvl="250" class="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 text-[11px] font-extrabold">Lv.250 (VIP 3 Bln)</button>
              <button type="button" data-jump-lvl="500" class="px-2.5 py-1 rounded-lg bg-amber-500 text-white text-[11px] font-extrabold">Lv.500 (VIP 6 Bln) ⏭️</button>
            </div>

            <div class="space-y-2">
              ${cardsHtml}
            </div>
          </div>
        </div>
      `;
    }

    // 7) Bangun HTML Kartu 6 Misi Harian Sulit (Hard Mode)
    function buildHardMissionsCardHTML(missionState, cap) {
      const MISSION_DEFS = window.__NS_HARD_MISSION_DEFS__ || [];
      const rowsHtml = MISSION_DEFS.map(m => {
        const cur = Math.min(m.target, Number(missionState.progress[m.id]) || 0);
        const pct = Math.round((cur / m.target) * 100);
        const isDone = cur >= m.target;
        const isClaimed = Boolean(missionState.claimed[m.id]);

        let btnHtml = "";
        if (isClaimed) {
          btnHtml = `<span class="px-3 py-1 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold shrink-0">✓ Selesai</span>`;
        } else if (isDone) {
          btnHtml = `<button type="button" data-claim-hard-mission="${m.id}" class="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-extrabold shadow-xs shrink-0">Klaim +${m.xp} XP</button>`;
        } else {
          btnHtml = `<span class="px-2.5 py-1 rounded-xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] text-[11px] font-extrabold shrink-0">${cur}/${m.target}</span>`;
        }

        return `
          <div class="p-3 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200/80 dark:border-[#263A32] space-y-2">
            <div class="flex items-start justify-between gap-2.5">
              <div class="min-w-0 flex-1">
                <div class="text-xs font-extrabold">${esc(m.title)}</div>
                <div class="text-[11px] opacity-75 leading-snug">${esc(m.desc)}</div>
                <div class="text-[10px] font-bold text-amber-600 dark:text-amber-400 mt-0.5">Hadiah: +${m.xp} XP & +${m.coins} Koin</div>
              </div>
              ${btnHtml}
            </div>
            <div class="w-full h-1.5 rounded-full bg-gray-200 dark:bg-[#1E2E27] overflow-hidden">
              <div class="h-full bg-[#1B4332] dark:bg-emerald-500 transition-all" style="width:${pct}%"></div>
            </div>
          </div>
        `;
      }).join("");

      return `
        <div class="space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-1.5">
            <div>
              <div class="flex items-center gap-1.5">
                <h3 class="text-sm font-extrabold">🔥 Misi & Tantangan Harian (6 Misi Sulit)</h3>
                <span class="px-2 py-0.5 rounded-md bg-red-600 text-white text-[10px] font-extrabold">HARD MODE</span>
              </div>
              <p class="text-[11px] opacity-75 mt-0.5">Batas Perolehan Hari Ini: <strong>${cap.xp}/${DAILY_XP_CAP} XP</strong> • <strong>${cap.coins}/${DAILY_COIN_CAP} Koin</strong></p>
            </div>
          </div>
          <div class="space-y-2.5">
            ${rowsHtml}
          </div>
        </div>
      `;
    }

    // 8) Bangun HTML Daftar 25 Tingkatan Rank & Gelar
    function build25RankTiersListHTML(st, rankInfo) {
      const tiersHtml = RANK_TIERS.map(tier => {
        const isCurrent = st.level >= tier.minLvl && st.level <= tier.maxLvl;
        const isUnlocked = st.level >= tier.minLvl;
        const rangeLabel = tier.minLvl === tier.maxLvl ? `Lv. ${tier.minLvl}` : `Lv. ${tier.minLvl} – ${tier.maxLvl}`;

        let badgeHtml = "";
        if (isCurrent) {
          badgeHtml = `<span class="px-2.5 py-1 rounded-xl bg-amber-500 text-white text-[11px] font-extrabold shrink-0">⭐ Rank Aktif</span>`;
        } else if (isUnlocked) {
          badgeHtml = `<span class="px-2.5 py-1 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold shrink-0">✓ Tercapai</span>`;
        } else {
          badgeHtml = `<span class="px-2.5 py-1 rounded-xl bg-gray-100 dark:bg-[#16221D] text-gray-500 dark:text-gray-400 text-[11px] font-bold shrink-0">🔒 Lv.${tier.minLvl}</span>`;
        }

        const boxCls = isCurrent
          ? "bg-amber-50/90 dark:bg-amber-950/30 border-amber-400 dark:border-amber-600 ring-1 ring-amber-400/50"
          : isUnlocked
          ? "bg-[#F4F7F4] dark:bg-[#0D1512] border-emerald-200 dark:border-emerald-900/50"
          : "bg-[#F8FAF8] dark:bg-[#0D1512] border-gray-200 dark:border-[#263A32] opacity-85";

        return `
          <div class="p-3 rounded-xl border ${boxCls} flex items-center justify-between gap-2.5">
            <div class="min-w-0 space-y-0.5">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-[#1B4332] text-white">${rangeLabel}</span>
                <span class="text-xs font-extrabold">${tier.icon} ${esc(tier.title)}</span>
                <span class="text-[10px] opacity-65 italic">(${esc(tier.subtitle)})</span>
              </div>
              <p class="text-[11px] opacity-80 leading-snug">${esc(tier.perk)}</p>
            </div>
            ${badgeHtml}
          </div>
        `;
      }).join("");

      return `
        <div class="space-y-3">
          <div>
            <h3 class="text-sm sm:text-base font-extrabold">🏅 25 Tingkatan Rank & Gelar Akademik (Lv. 1 – 500)</h3>
            <p class="text-[11px] opacity-75">Gelar Aktifmu: <strong>${rankInfo.current.icon} ${esc(rankInfo.current.title)} (Lv. ${st.level}/500)</strong></p>
          </div>
          <div class="space-y-2 max-h-[62vh] overflow-y-auto pr-1">
            ${tiersHtml}
          </div>
        </div>
      `;
    }

    // 9) Modal Popup Instan 25 Rank & Gelar
    function open25RanksModal() {
      const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}");
      const st = computeLevelStateFromXP(p.xp || 0);
      const rankInfo = getRankInfoForLevel(st.level);

      let modal = document.getElementById("ns-rank-modal");
      if (!modal) {
        modal = document.createElement("div");
        modal.id = "ns-rank-modal";
        modal.className = "fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs";
        document.body.appendChild(modal);
      }
      modal.classList.remove("hidden");
      modal.innerHTML = `
        <div class="w-full max-w-lg rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-4 shadow-2xl space-y-3">
          ${build25RankTiersListHTML(st, rankInfo)}
          <div class="pt-2 border-t border-gray-200 dark:border-[#263A32] flex justify-end">
            <button type="button" id="ns-close-rank-modal-btn" class="px-4 py-2 rounded-xl bg-[#1B4332] text-white text-xs font-extrabold">Tutup</button>
          </div>
        </div>
      `;
    }

    // 10) Render sub-tab "Rank & Akun" agar menampilkan 25 Rank & Gelar
    function renderExpandedRankTab(ctx, st, rankInfo) {
      if (!ctx || !ctx.root) return;
      const rootTxt = ctx.root.textContent || "";
      if (/Pertanyaan\s+Umum|FAQ\s+Nation/i.test(rootTxt) && !/Sinkronisasi|Cadangkan|Akun/i.test(rootTxt)) {
        return;
      }

      // Cari kartu daftar rank lama di sub-tab Rank & Akun
      const divs = Array.from(ctx.root.querySelectorAll("div"));
      let targetAnchor = null;
      for (let i = 0; i < divs.length; i++) {
        const d = divs[i];
        if (d.offsetParent === null) continue;
        if (d.closest("#ns-rank-tiers-card, #ns-profil-merged-level-card, #ns-profil-hard-missions-card")) continue;
        if (d === ctx.subTabBar || d.contains(ctx.rankTabBtn)) continue;
        const txt = d.textContent || "";
        if (/Perintis|Pelajar|Cendekia|Tingkatan\s+Rank|Daftar\s+Rank|Sistem\s+Rank/i.test(txt) && !/Sinkronisasi|Cadangkan|Keluar|Reset/i.test(txt)) {
          if (d.getBoundingClientRect().height >= 80) {
            targetAnchor = d;
            break;
          }
        }
      }

      if (targetAnchor) {
        targetAnchor.style.display = "none";
      }

      const sig = `rank-tab-${st.level}`;
      let rankCard = document.getElementById("ns-rank-tiers-card");
      if (sig === lastRankTabSig && rankCard && rankCard.offsetParent !== null) return;
      lastRankTabSig = sig;

      if (!rankCard) {
        rankCard = document.createElement("div");
        rankCard.id = "ns-rank-tiers-card";
        rankCard.className = "w-full my-3 p-4 rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] shadow-2xs";
        if (targetAnchor && targetAnchor.parentElement) {
          targetAnchor.insertAdjacentElement("beforebegin", rankCard);
        } else if (ctx.subTabBar && ctx.subTabBar.parentElement) {
          ctx.subTabBar.insertAdjacentElement("afterend", rankCard);
        }
      }
      rankCard.style.display = "";
      rankCard.innerHTML = build25RankTiersListHTML(st, rankInfo);
    }

    function renderUnifiedProfileSections() {
      const ctx = getProfilPageContext();
      if (!ctx) return;

      const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}");
      const st = computeLevelStateFromXP(p.xp || 0);
      const rankInfo = getRankInfoForLevel(st.level);

      const identityCard = findProfileIdentityCard(ctx);
      let levelCard = document.getElementById("ns-profil-merged-level-card");
      let missionCard = document.getElementById("ns-profil-hard-missions-card");

      // Jika user sedang membuka sub-tab "Rank & Akun" atau "FAQ"
      if (!identityCard || !identityCard.parentNode || identityCard.offsetParent === null) {
        if (levelCard) levelCard.style.display = "none";
        if (missionCard) missionCard.style.display = "none";
        renderExpandedRankTab(ctx, st, rankInfo);
        return;
      }

      if (levelCard) levelCard.style.display = "";
      if (missionCard) missionCard.style.display = "";
      const rankCard = document.getElementById("ns-rank-tiers-card");
      if (rankCard) rankCard.style.display = "none";

      hideOldProfileLegacyCards(identityCard);
      patchIdentityCardRankBadge(identityCard, st, rankInfo);

      const claimedSet = getBackupClaimedSet();
      const cap = getDailyEarnState();
      const missionState = typeof window.__NS_GET_MISSION_STATE__ === "function"
        ? window.__NS_GET_MISSION_STATE__()
        : { progress: {}, claimed: {} };

      const sig = JSON.stringify({
        lvl: st.level,
        curXp: st.currentLevelXp,
        totalXp: p.xp || 0,
        coins: p.coins || 0,
        vip: p.vipUntil || "",
        page: roadmapPage,
        claims: claimedSet.size,
        capXp: cap.xp,
        capCoins: cap.coins,
        mProg: missionState.progress,
        mClaim: missionState.claimed,
      });

      if (sig === lastProfileRenderSig && levelCard && missionCard) return;
      lastProfileRenderSig = sig;

      if (!levelCard) {
        levelCard = document.createElement("div");
        levelCard.id = "ns-profil-merged-level-card";
        levelCard.className = "w-full my-3 p-4 rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] shadow-2xs";
        identityCard.insertAdjacentElement("afterend", levelCard);
      }
      levelCard.innerHTML = buildMergedLevelAndRoadmapHTML(p, st, rankInfo, claimedSet);

      if (!missionCard) {
        missionCard = document.createElement("div");
        missionCard.id = "ns-profil-hard-missions-card";
        missionCard.className = "w-full my-3 p-4 rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] shadow-2xs";
        levelCard.insertAdjacentElement("afterend", missionCard);
      }
      missionCard.innerHTML = buildHardMissionsCardHTML(missionState, cap);
    }

    function rebalanceVipShopUI() {
      const btns = document.querySelectorAll("button");
      for (let i = 0; i < btns.length; i++) {
        const b = btns[i];
        const txt = b.textContent || "";
        if (/VIP/i.test(txt) && /Koin/i.test(txt)) {
          b.textContent = txt
            .replace(/300\s*Koin/gi, "3.000 Koin")
            .replace(/600\s*Koin/gi, "6.500 Koin")
            .replace(/1\.?500\s*Koin/gi, "15.000 Koin")
            .replace(/2\.?000\s*Koin/gi, "25.000 Koin")
            .replace(/2\.?500\s*Koin/gi, "25.000 Koin");
        }
      }
    }

    function syncAllViews() {
      updateTopStatsUI();
      hideOld100LevelRoadmapEverywhere();
      renderUnifiedProfileSections();
      rebalanceVipShopUI();
    }

    window.__NS_SYNC_PROFILE_UI__ = () => {
      lastProfileRenderSig = "";
      lastRankTabSig = "";
      syncAllViews();
    };

    document.addEventListener("click", function (e) {
      if (e.target.closest("#ns-open-rank-modal-btn")) {
        e.preventDefault();
        open25RanksModal();
        return;
      }

      if (e.target.closest("#ns-close-rank-modal-btn") || e.target.id === "ns-rank-modal") {
        document.getElementById("ns-rank-modal")?.classList.add("hidden");
        return;
      }

      const claimBtn = e.target.closest("[data-claim-lvl500]");
      if (claimBtn) {
        e.preventDefault();
        e.stopPropagation();
        claimLevelReward500(Number(claimBtn.getAttribute("data-claim-lvl500")));
        return;
      }
      if (e.target.closest("#ns-rm-prev")) {
        roadmapPage = Math.max(1, (roadmapPage || 1) - 1);
        lastProfileRenderSig = "";
        renderUnifiedProfileSections();
        return;
      }
      if (e.target.closest("#ns-rm-next")) {
        roadmapPage = Math.min(Math.ceil(MAX_LEVEL / 5), (roadmapPage || 1) + 1);
        lastProfileRenderSig = "";
        renderUnifiedProfileSections();
        return;
      }
      const jumpBtn = e.target.closest("[data-jump-lvl]");
      if (jumpBtn) {
        const target = Number(jumpBtn.getAttribute("data-jump-lvl")) || 1;
        roadmapPage = Math.max(1, Math.min(Math.ceil(MAX_LEVEL / 5), Math.ceil(target / 5)));
        lastProfileRenderSig = "";
        renderUnifiedProfileSections();
        return;
      }

      if (e.target.closest("nav button, [data-nav-target], button")) {
        setTimeout(syncAllViews, 35);
        setTimeout(syncAllViews, 160);
      }
    });

    function bootUI() {
      syncAllViews();
      setInterval(syncAllViews, 450);
      if (document.body) {
        let timer = null;
        const obs = new MutationObserver(() => {
          clearTimeout(timer);
          timer = setTimeout(syncAllViews, 60);
        });
        obs.observe(document.body, { childList: true, subtree: true });
      }
    }

    if (document.readyState === "loading") {
      window.addEventListener("DOMContentLoaded", bootUI);
    } else {
      bootUI();
    }
  })();

  // =========================================================================
  // 0B. PELACAK PROGRES 6 MISI HARIAN TINGKAT SULIT (HARD MODE)
  // =========================================================================
  (function installHardDailyMissions() {
    const MISSION_DEFS = [
      { id: "quiz_20", title: "🎯 Maraton 20 Soal Kuis Akurat", desc: "Jawab & selesaikan minimal 20 soal kuis latihan hari ini", target: 20, xp: 60, coins: 20 },
      { id: "fc_30", title: "🗂️ Hafalan Intensif 30 Flashcard", desc: "Pelajari dan balik minimal 30 kartu flashcard", target: 30, xp: 50, coins: 18 },
      { id: "pomo_3", title: "🍅 Fokus Mendalam 3 Sesi (75 Menit)", desc: "Selesaikan minimal 3 sesi penuh timer fokus Pomodoro", target: 3, xp: 85, coins: 30 },
      { id: "tool_3", title: "📚 Produksi 3 Materi Belajar AI", desc: "Buat minimal 3 rangkuman/slide/infografik/kuis dari sumber PDF", target: 3, xp: 55, coins: 18 },
      { id: "chat_10", title: "💬 Diskusi Kritis 10x Tutor AI", desc: "Ajukan minimal 10 pertanyaan mendalam ke Tutor AI hari ini", target: 10, xp: 45, coins: 15 },
      { id: "folder_2", title: "📖 Eksplorasi 2 Folder Study Berbeda", desc: "Buka dan pelajari materi di minimal 2 Folder Study berbeda hari ini", target: 2, xp: 40, coins: 12 },
    ];
    window.__NS_HARD_MISSION_DEFS__ = MISSION_DEFS;

    function getMissionState() {
      const today = getTodayISO();
      try {
        const raw = JSON.parse(localStorage.getItem(HARD_MISSIONS_KEY) || "{}");
        if (raw.date === today) {
          return {
            date: today,
            progress: raw.progress || {},
            claimed: raw.claimed || {},
            visitedFolders: Array.isArray(raw.visitedFolders) ? raw.visitedFolders : [],
          };
        }
      } catch (_) {}
      return { date: today, progress: {}, claimed: {}, visitedFolders: [] };
    }

    function saveMissionState(st) {
      try {
        localStorage.setItem(HARD_MISSIONS_KEY, JSON.stringify(st));
      } catch (_) {}
    }

    function incrementMission(id, amount = 1) {
      const st = getMissionState();
      st.progress[id] = (Number(st.progress[id]) || 0) + amount;
      saveMissionState(st);
      if (typeof window.__NS_SYNC_PROFILE_UI__ === "function") {
        window.__NS_SYNC_PROFILE_UI__();
      }
    }

    function trackVisitedFolder(folderKey) {
      if (!folderKey) return;
      const st = getMissionState();
      if (!st.visitedFolders.includes(folderKey)) {
        st.visitedFolders.push(folderKey);
        st.progress["folder_2"] = st.visitedFolders.length;
        saveMissionState(st);
        if (typeof window.__NS_SYNC_PROFILE_UI__ === "function") {
          window.__NS_SYNC_PROFILE_UI__();
        }
      }
    }

    window.__NS_GET_MISSION_STATE__ = getMissionState;
    window.__NS_INC_MISSION__ = incrementMission;

    document.addEventListener("click", function (e) {
      const claimM = e.target.closest("[data-claim-hard-mission]");
      if (claimM) {
        const mId = claimM.getAttribute("data-claim-hard-mission");
        const def = MISSION_DEFS.find(x => x.id === mId);
        const st = getMissionState();
        if (!def || st.claimed[mId] || (Number(st.progress[mId]) || 0) < def.target) return;

        st.claimed[mId] = true;
        saveMissionState(st);

        const cap = getDailyEarnState();
        const addXp = Math.min(Math.max(0, DAILY_XP_CAP - cap.xp), def.xp);
        const addCoins = Math.min(Math.max(0, DAILY_COIN_CAP - cap.coins), def.coins);
        cap.xp += addXp;
        cap.coins += addCoins;
        saveDailyEarnState(cap);

        try {
          const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}");
          p.xp = (Number(p.xp) || 0) + addXp;
          p.coins = (Number(p.coins) || 0) + addCoins;
          localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
        } catch (_) {}

        toast(`🏆 Misi Sulit Selesai! +${addXp} XP & +${addCoins} Koin Study`);
        if (typeof window.__NS_SYNC_PROFILE_UI__ === "function") {
          window.__NS_SYNC_PROFILE_UI__();
        }
        return;
      }

      const btn = e.target.closest("button, [role='button'], div.cursor-pointer");
      if (btn) {
        const txt = (btn.textContent || "").trim();
        if (/^[A-D]\.\s+/.test(txt)) {
          incrementMission("quiz_20", 1);
        } else if (/Ketuk kartu untuk|Berikutnya\s*▶/i.test(txt)) {
          incrementMission("fc_30", 1);
        } else if (/Buka Folder/i.test(txt)) {
          const card = btn.closest("div.rounded-2xl, div.rounded-xl, div.border");
          const label = (card?.textContent || "").slice(0, 60).trim() || String(Date.now());
          trackVisitedFolder(label);
        }
      }
    });
  })();

  // =========================================================================
  // 0C. PENGUNCI TAMPILAN WORKSPACE (ANTI TERPENTAL KE RUANG BELAJAR SAAT KUIS)
  // =========================================================================
  (function installQuizWorkspaceStayGuard() {
    window.__NS_STAY_WS_UNTIL__ = 0;
    window.__NS_LOCKED_FOLDER_ID__ = null;
    window.__NS_LOCKED_FOLDER_NAME__ = "";
    window.__NS_LOCKED_TAB__ = "quiz";
    let isRestoring = false;

    function isFolderWorkspaceCurrentlyOpen() {
      const buttons = document.querySelectorAll("button");
      for (let i = 0; i < buttons.length; i++) {
        const b = buttons[i];
        if (b.offsetParent !== null && /Daftar Folder/i.test(b.textContent || "")) {
          return true;
        }
      }
      return Boolean(document.querySelector("[data-ws-tab]"));
    }

    function detectCurrentActiveTab() {
      const tabBtns = document.querySelectorAll("[data-ws-tab]");
      for (let i = 0; i < tabBtns.length; i++) {
        const btn = tabBtns[i];
        const cls = btn.className || "";
        if (cls.includes("1B4332") || cls.includes("text-white") || cls.includes("active") || btn.getAttribute("aria-selected") === "true") {
          return btn.getAttribute("data-ws-tab") || "quiz";
        }
      }
      const bodyText = document.body?.innerText || "";
      if (bodyText.includes("Kuis Latihan")) return "quiz";
      if (bodyText.includes("Flashcard Hafalan")) return "flashcards";
      if (bodyText.includes("Poster Infografik")) return "infographic";
      if (bodyText.includes("Rangkuman Materi")) return "summary";
      return "quiz";
    }

    function lockCurrentWorkspace(explicitTab) {
      const folder = getActiveFolder();
      if (!folder?.id) return;
      window.__NS_LOCKED_FOLDER_ID__ = String(folder.id);
      window.__NS_LOCKED_FOLDER_NAME__ = String(folder.name || "").trim();
      window.__NS_LOCKED_TAB__ = explicitTab || detectCurrentActiveTab();
      window.__NS_STAY_WS_UNTIL__ = Date.now() + 2800;
    }

    function clickTabButtonInDom(tabName) {
      const byAttr = document.querySelector(`[data-ws-tab="${tabName}"]`);
      if (byAttr) {
        byAttr.click();
        return;
      }
      const labelMap = {
        chat: /Chat AI/i,
        summary: /Rangkuman/i,
        slides: /Slide/i,
        infographic: /Infografik/i,
        flashcards: /Flashcard/i,
        quiz: /Kuis/i,
      };
      const pattern = labelMap[tabName];
      if (!pattern) return;
      const btns = document.querySelectorAll("button");
      for (let i = 0; i < btns.length; i++) {
        const b = btns[i];
        if (b.offsetParent !== null && pattern.test(b.textContent || "") && (b.textContent || "").trim().length < 22) {
          b.click();
          break;
        }
      }
    }

    function reopenFolderAndTab() {
      if (isRestoring) return;
      if (Date.now() > (window.__NS_STAY_WS_UNTIL__ || 0)) return;
      if (isFolderWorkspaceCurrentlyOpen()) return;

      const folderId = window.__NS_LOCKED_FOLDER_ID__;
      const folderName = window.__NS_LOCKED_FOLDER_NAME__;
      const tabName = window.__NS_LOCKED_TAB__ || "quiz";
      if (!folderId) return;

      isRestoring = true;
      try {
        let opened = false;

        if (window.NS_V2) {
          if (typeof window.NS_V2.openFolder === "function") {
            window.NS_V2.openFolder(folderId);
            opened = true;
          } else if (typeof window.NS_V2.openWorkspace === "function") {
            window.NS_V2.openWorkspace(folderId);
            opened = true;
          } else if (typeof window.NS_V2.selectFolder === "function") {
            window.NS_V2.selectFolder(folderId);
            opened = true;
          }
        }

        if (!opened) {
          const directBtn = document.querySelector(`[data-open-folder="${folderId}"], [data-folder-id="${folderId}"]`);
          if (directBtn) {
            directBtn.click();
            opened = true;
          } else {
            const allBtns = Array.from(document.querySelectorAll("button"));
            const openBtns = allBtns.filter(b => b.offsetParent !== null && /Buka Folder/i.test(b.textContent || ""));
            if (openBtns.length === 1) {
              openBtns[0].click();
              opened = true;
            } else if (openBtns.length > 1 && folderName) {
              const matchedBtn = openBtns.find(b => {
                const card = b.closest("div.rounded-2xl, div.rounded-xl, div.border, article, section");
                return card && (card.textContent || "").includes(folderName);
              });
              (matchedBtn || openBtns[0]).click();
              opened = true;
            }
          }
        }

        setTimeout(() => {
          if (typeof window.NS_V2?.switchWorkspaceTab === "function") {
            window.NS_V2.switchWorkspaceTab(tabName);
          }
          clickTabButtonInDom(tabName);
        }, 30);
      } finally {
        setTimeout(() => { isRestoring = false; }, 120);
      }
    }

    ["pointerdown", "touchstart", "click"].forEach(evtName => {
      document.addEventListener(evtName, function (e) {
        const t = e.target;
        const btn = t.closest("button, a");

        if (btn && /Daftar Folder/i.test(btn.textContent || "")) {
          window.__NS_STAY_WS_UNTIL__ = 0;
          window.__NS_LOCKED_FOLDER_ID__ = null;
          return;
        }

        if (isFolderWorkspaceCurrentlyOpen()) {
          if (btn && btn.tagName === "A" && (!btn.getAttribute("href") || btn.getAttribute("href") === "#")) {
            e.preventDefault();
          }
          if (btn && btn.tagName === "BUTTON" && !btn.getAttribute("type")) {
            btn.setAttribute("type", "button");
          }
          lockCurrentWorkspace();
          [20, 80, 180, 400].forEach(ms => setTimeout(reopenFolderAndTab, ms));
        }
      }, true);
    });

    const observer = new MutationObserver(() => {
      if (Date.now() <= (window.__NS_STAY_WS_UNTIL__ || 0) && !isFolderWorkspaceCurrentlyOpen()) {
        reopenFolderAndTab();
      }
    });
    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: true });
    } else {
      window.addEventListener("DOMContentLoaded", () => {
        if (document.body) observer.observe(document.body, { childList: true, subtree: true });
      });
    }
  })();

  // =========================================================================
  // 0D. PROTEKSI PENYIMPANAN FOLDER (ANTI HILANG SAAT REFRESH / CLOUD SYNC)
  // =========================================================================
  function compactFoldersForStorage(list) {
    if (!Array.isArray(list)) return [];
    return list.map(f => ({
      ...f,
      updatedAt: f.updatedAt || Date.now(),
      materials: Array.isArray(f.materials)
        ? f.materials.map(m => ({
            ...m,
            text: typeof m.text === "string" ? m.text.slice(0, 22000) : "",
          }))
        : [],
    }));
  }

  function mergeFolderLists(primaryList, backupList) {
    const map = new Map();
    [...(Array.isArray(backupList) ? backupList : []), ...(Array.isArray(primaryList) ? primaryList : [])].forEach(f => {
      if (!f || !f.id) return;
      const key = String(f.id);
      const existing = map.get(key);
      if (!existing) {
        map.set(key, f);
      } else {
        const tNew = Number(f.updatedAt) || 0;
        const tOld = Number(existing.updatedAt) || 0;
        const matNew = Array.isArray(f.materials) ? f.materials.length : 0;
        const matOld = Array.isArray(existing.materials) ? existing.materials.length : 0;
        if (tNew >= tOld || matNew > matOld) {
          map.set(key, {
            ...existing,
            ...f,
            materials: matNew >= matOld ? f.materials : existing.materials,
            learningData: { ...(existing.learningData || {}), ...(f.learningData || {}) },
          });
        }
      }
    });
    return Array.from(map.values());
  }

  function getFolders() {
    try {
      const main = JSON.parse(localStorage.getItem(FOLDERS_KEY) || "[]");
      const backup = JSON.parse(localStorage.getItem(FOLDERS_BACKUP_KEY) || "[]");
      if (backup.length > main.length) {
        const merged = mergeFolderLists(main, backup);
        saveFolders(merged);
        return merged;
      }
      return Array.isArray(main) ? main : [];
    } catch (_) {
      return [];
    }
  }

  function saveFolders(list) {
    const compacted = compactFoldersForStorage(list);
    const json = JSON.stringify(compacted);
    try {
      localStorage.setItem(FOLDERS_KEY, json);
      localStorage.setItem(FOLDERS_BACKUP_KEY, json);
    } catch (e) {
      const ultraCompact = compacted.map(f => ({
        ...f,
        materials: (f.materials || []).map(m => ({ ...m, text: (m.text || "").slice(0, 8000) })),
      }));
      const fallbackJson = JSON.stringify(ultraCompact);
      try {
        localStorage.setItem(FOLDERS_KEY, fallbackJson);
        localStorage.setItem(FOLDERS_BACKUP_KEY, fallbackJson);
      } catch (_) {}
    }
  }

  (function installFolderPersistenceGuard() {
    const origSetItem = localStorage.setItem.bind(localStorage);
    localStorage.setItem = function (key, value) {
      if (key === FOLDERS_KEY) {
        try {
          const incoming = JSON.parse(value || "[]");
          const backup = JSON.parse(localStorage.getItem(FOLDERS_BACKUP_KEY) || "[]");
          const isExplicitDelete = Boolean(window.__NS_ALLOW_FOLDER_DELETE__);
          if (!isExplicitDelete && Array.isArray(backup) && backup.length > incoming.length) {
            const merged = compactFoldersForStorage(mergeFolderLists(incoming, backup));
            const mergedStr = JSON.stringify(merged);
            origSetItem(FOLDERS_KEY, mergedStr);
            origSetItem(FOLDERS_BACKUP_KEY, mergedStr);
            return;
          }
          const compactedStr = JSON.stringify(compactFoldersForStorage(incoming));
          origSetItem(FOLDERS_KEY, compactedStr);
          origSetItem(FOLDERS_BACKUP_KEY, compactedStr);
          return;
        } catch (_) {}
      }
      return origSetItem(key, value);
    };

    document.addEventListener("click", function (e) {
      if (e.target.closest("[data-delete-folder], .delete-folder-btn, [title*='Hapus Folder']")) {
        window.__NS_ALLOW_FOLDER_DELETE__ = true;
        setTimeout(() => { window.__NS_ALLOW_FOLDER_DELETE__ = false; }, 1500);
      }
    }, true);

    getFolders();
  })();

  function getProfileSafe() {
    try {
      return JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}");
    } catch (_) {
      return {};
    }
  }

  function isVipUser() {
    const p = getProfileSafe();
    if (p.vipUntil && new Date(p.vipUntil).getTime() > Date.now()) {
      return true;
    }
    return false;
  }

  function getActiveModelId() {
    return isVipUser() ? MODEL_70B_ACTIVE : MODEL_8B_ACTIVE;
  }

  function getUserId() {
    const fbUid = window.firebase?.auth?.()?.currentUser?.uid;
    if (fbUid) return fbUid;
    const p = getProfileSafe();
    return p.uid || p.email || p.certSerial || "guest_local";
  }

  function getDailyLimits() {
    return isVipUser()
      ? { tutor: 60, generate: 30 }
      : { tutor: 15, generate: 10 };
  }

  function getLocalQuota() {
    const today = getTodayISO();
    try {
      const raw = JSON.parse(localStorage.getItem(QUOTA_KEY) || "{}");
      if (raw.date === today && raw.ver === QUOTA_SCHEMA_VER) {
        return {
          ver: QUOTA_SCHEMA_VER,
          date: today,
          tutor: Number(raw.tutor) || 0,
          generate: Number(raw.generate) || 0,
          rewardedChats: Number(raw.rewardedChats) || 0,
        };
      }
    } catch (_) {}
    const fresh = { ver: QUOTA_SCHEMA_VER, date: today, tutor: 0, generate: 0, rewardedChats: 0 };
    localStorage.setItem(QUOTA_KEY, JSON.stringify(fresh));
    return fresh;
  }

  function saveLocalQuota(q) {
    localStorage.setItem(QUOTA_KEY, JSON.stringify({ ...q, ver: QUOTA_SCHEMA_VER }));
  }

  function giveStudyRewards(xpAmount, coinAmount, reason) {
    const cap = getDailyEarnState();
    const remXp = Math.max(0, DAILY_XP_CAP - cap.xp);
    const remCoins = Math.max(0, DAILY_COIN_CAP - cap.coins);
    const finalXp = Math.min(remXp, Math.max(0, Number(xpAmount) || 0));
    const finalCoins = Math.min(remCoins, Math.max(0, Number(coinAmount) || 0));

    if (finalXp <= 0 && finalCoins <= 0) return;

    cap.xp += finalXp;
    cap.coins += finalCoins;
    saveDailyEarnState(cap);

    try {
      const p = getProfileSafe();
      p.xp = (Number(p.xp) || 0) + finalXp;
      p.coins = (Number(p.coins) || 0) + finalCoins;
      localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
      const st = computeLevelStateFromXP(p.xp);
      const hx = document.getElementById("home-xp");
      const hl = document.getElementById("home-level");
      if (hx) hx.textContent = `${p.xp.toLocaleString("id-ID")} XP`;
      if (hl) hl.textContent = `Lv. ${st.level}`;
      if (reason) toast(`+${finalXp} XP & +${finalCoins} Koin: ${reason}`);
    } catch (_) {}
  }

  function getCFSettings() {
    try {
      const raw = localStorage.getItem(CF_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return {
        mode: parsed.mode || "server",
        accountId: parsed.accountId || "",
        apiToken: parsed.apiToken || "",
        model: getActiveModelId(),
      };
    } catch (_) {
      return {
        mode: "server",
        accountId: "",
        apiToken: "",
        model: getActiveModelId(),
      };
    }
  }

  function saveCFSettings(cfg) {
    localStorage.setItem(CF_KEY, JSON.stringify({
      mode: cfg.mode || "server",
      accountId: cfg.accountId || "",
      apiToken: cfg.apiToken || "",
      model: getActiveModelId(),
    }));
  }

  function getActiveFolder() {
    if (window.NS_V2?.getActiveFolder) {
      const f = window.NS_V2.getActiveFolder();
      if (f) return f;
    }
    const folders = getFolders();
    if (window.__NS_LOCKED_FOLDER_ID__) {
      const found = folders.find(f => String(f.id) === String(window.__NS_LOCKED_FOLDER_ID__));
      if (found) return found;
    }
    return folders[0] || null;
  }

  function collectFolderContext(folder) {
    if (!folder || !Array.isArray(folder.materials) || !folder.materials.length) {
      return "";
    }
    return folder.materials
      .map((m, i) => `=== SUMBER ${i + 1}: ${m.title} ===\n${(m.text || "").trim().slice(0, 3500)}`)
      .join("\n\n")
      .slice(0, 7000);
  }

  // =========================================================================
  // 1. INISIALISASI PANEL CHAT DI DALAM FOLDER (RIWAYAT + TOOLBAR + KUOTA)
  // =========================================================================
  function initChatPane(folder) {
    const msgBox = document.getElementById("v2-chat-messages");
    const slot = document.getElementById("v2-ai-quickbar-slot");
    if (!msgBox || !slot) return;

    const cfg = getCFSettings();
    const vip = isVipUser();
    const q = getLocalQuota();
    const lim = getDailyLimits();
    const remTutor = Math.max(0, lim.tutor - q.tutor);
    const remGen = Math.max(0, lim.generate - q.generate);

    const statusBadge = cfg.mode === "sim"
      ? `<span class="font-extrabold text-amber-600">🧠 Mode Simulasi Lokal</span>`
      : vip
      ? `<span class="font-extrabold text-amber-500">⭐ Scholar VIP • AI Llama 3.3 70B</span>`
      : `<span class="font-extrabold text-emerald-600 dark:text-emerald-400">☁️ Cloudflare AI (8B FP8)</span>`;

    slot.innerHTML = `
      <div class="p-2.5 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200 dark:border-[#263A32] space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-1 text-[11px]">
          ${statusBadge}
          <span class="font-bold opacity-75">Sisa Hari Ini: 💬 ${remTutor}/${lim.tutor} • 📚 ${remGen}/${lim.generate}</span>
        </div>
        <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button type="button" data-ai-tool="summary" class="px-2.5 py-1 rounded-lg bg-[#1B4332] text-white text-[11px] font-bold whitespace-nowrap shrink-0">📝 Buat Rangkuman</button>
          <button type="button" data-ai-tool="slides" class="px-2.5 py-1 rounded-lg bg-[#1B4332] text-white text-[11px] font-bold whitespace-nowrap shrink-0">🎞️ Buat Slide</button>
          <button type="button" data-ai-tool="infographic" class="px-2.5 py-1 rounded-lg bg-[#1B4332] text-white text-[11px] font-bold whitespace-nowrap shrink-0">📊 Buat Infografik</button>
          <button type="button" data-ai-tool="flashcards" class="px-2.5 py-1 rounded-lg bg-[#1B4332] text-white text-[11px] font-bold whitespace-nowrap shrink-0">🗂️ Buat Flashcard</button>
          <button type="button" data-ai-tool="quiz" class="px-2.5 py-1 rounded-lg bg-[#1B4332] text-white text-[11px] font-bold whitespace-nowrap shrink-0">❓ Buat Kuis</button>
          <button type="button" data-ai-prompt="Jelaskan isi materi dari sumber PDF di folder ini secara runtut dengan contoh nyata." class="px-2.5 py-1 rounded-lg border border-gray-300 dark:border-[#263A32] text-[11px] font-bold whitespace-nowrap shrink-0">💡 Jelaskan Santai</button>
          <button type="button" data-ai-prompt="Buatkan 3 contoh soal latihan beserta pembahasan langkah demi langkah berdasarkan isi teks di folder ini." class="px-2.5 py-1 rounded-lg border border-gray-300 dark:border-[#263A32] text-[11px] font-bold whitespace-nowrap shrink-0">🧮 Contoh Soal</button>
        </div>
      </div>
    `;

    const history = folder?.chatHistory || [];
    if (!history.length) {
      msgBox.innerHTML = `
        <div class="p-3.5 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200/70 dark:border-[#263A32] text-xs leading-relaxed">
          <div class="font-extrabold text-[#1B4332] dark:text-emerald-400 mb-1">🌿 Tutor Nation Study</div>
          Halo! Saya sudah membaca isi materi pada folder <strong>${esc(folder.name)}</strong>. Tanyakan apa saja atau pilih tombol alat belajar di bawah ini.
        </div>
      `;
    } else {
      msgBox.innerHTML = "";
      history.forEach(item => {
        appendChatBubble(item.role, esc(item.text), "", item.jumpTab || "");
      });
    }
  }

  function appendChatBubble(role, htmlContent, id = "", jumpTab = "") {
    const box = document.getElementById("v2-chat-messages");
    if (!box) return null;

    const tabNames = {
      summary: "📖 Buka Tab Rangkuman →",
      slides: "🎞️ Buka Tab Slide →",
      infographic: "📊 Buka Tab Infografik →",
      flashcards: "🗂️ Buka Tab Flashcard →",
      quiz: "❓ Buka Tab Kuis →",
    };

    const wrap = document.createElement("div");
    if (id) wrap.id = id;
    wrap.className = role === "user"
      ? "w-full flex justify-end my-1.5"
      : "w-full flex justify-start my-1.5";

    const jumpBtnHtml = jumpTab && tabNames[jumpTab]
      ? `<div class="mt-2.5 pt-2 border-t border-gray-200/70 dark:border-[#263A32]">
           <button type="button" data-jump-ws-tab="${esc(jumpTab)}" class="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-extrabold shadow-2xs">
             ${tabNames[jumpTab]}
           </button>
         </div>`
      : "";

    wrap.innerHTML =
      role === "user"
        ? `<div class="max-w-[82%] rounded-2xl rounded-br-sm px-3.5 py-2.5 text-xs sm:text-sm text-white shadow-xs break-words" style="background-color:#1B4332;">${htmlContent}</div>`
        : `<div class="max-w-[90%] rounded-2xl rounded-bl-sm px-3.5 py-2.5 text-xs sm:text-sm bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200 dark:border-[#263A32] leading-relaxed break-words">
             <div class="text-[11px] font-extrabold text-[#1B4332] dark:text-emerald-400 mb-1">🌿 Tutor Nation Study</div>
             <div class="whitespace-pre-wrap">${htmlContent}</div>
             ${jumpBtnHtml}
           </div>`;

    box.appendChild(wrap);
    box.scrollTop = box.scrollHeight;
    return wrap;
  }

  // =========================================================================
  // 2. ANIMASI TUNGGU CHAT AI
  // =========================================================================
  function showWaitingIndicator(customStatus = "AI sedang membaca materi PDF & menyusun jawaban") {
    aiState.busy = true;
    aiState.waitSeconds = 0;

    const submitBtn = document.getElementById("v2-chat-submit");
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "⏳...";
      submitBtn.classList.add("opacity-60");
    }

    const waitHtml = `
      <div class="flex items-center gap-2.5 py-1 text-xs font-bold text-[#1B4332] dark:text-emerald-400">
        <span class="inline-flex items-center gap-1 shrink-0">
          <span class="w-2 h-2 rounded-full bg-amber-500 animate-bounce" style="animation-delay:0ms"></span>
          <span class="w-2 h-2 rounded-full bg-amber-500 animate-bounce" style="animation-delay:150ms"></span>
          <span class="w-2 h-2 rounded-full bg-amber-500 animate-bounce" style="animation-delay:300ms"></span>
        </span>
        <span id="v2-ai-wait-text">⏳ ${esc(customStatus)}... (0d)</span>
      </div>
    `;
    appendChatBubble("ai", waitHtml, "v2-ai-waiting-bubble");

    clearInterval(aiState.waitTimerId);
    aiState.waitTimerId = setInterval(() => {
      aiState.waitSeconds += 1;
      const lbl = document.getElementById("v2-ai-wait-text");
      if (lbl) {
        lbl.textContent = `⏳ ${customStatus}... (${aiState.waitSeconds}d)`;
      }
    }, 1000);
  }

  function hideWaitingIndicator() {
    aiState.busy = false;
    clearInterval(aiState.waitTimerId);
    aiState.waitTimerId = null;

    const bubble = document.getElementById("v2-ai-waiting-bubble");
    if (bubble) bubble.remove();

    const submitBtn = document.getElementById("v2-chat-submit");
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = "Kirim";
      submitBtn.classList.remove("opacity-60");
    }
  }

  // =========================================================================
  // 3. PENGATURAN PEMBATAS KUOTA AI & STATUS SCHOLAR VIP
  // =========================================================================
  function upgradeSettingsModal() {
    const modal = document.getElementById("settings-modal");
    if (!modal) return;

    const oldSelect = document.getElementById("ai-mode-select");
    const targetContainer = document.getElementById("v2-cf-settings-box")?.parentElement || oldSelect?.parentElement?.parentElement;
    if (!targetContainer) return;

    const cfg = getCFSettings();
    const vip = isVipUser();
    const q = getLocalQuota();
    const lim = getDailyLimits();
    const p = getProfileSafe();

    const tutorPct = Math.min(100, Math.round((q.tutor / lim.tutor) * 100));
    const genPct = Math.min(100, Math.round((q.generate / lim.generate) * 100));

    targetContainer.innerHTML = `
      <div id="v2-cf-settings-box" class="space-y-3.5">
        <div class="p-3.5 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200 dark:border-[#263A32] space-y-3">
          <div class="flex items-center justify-between gap-2">
            <div>
              <div class="text-xs font-extrabold">📊 Pembatas Kuota AI Harian</div>
              <div class="text-[11px] opacity-70">Reset otomatis setiap hari pukul 00.00</div>
            </div>
            <span class="px-2.5 py-1 rounded-full text-[11px] font-extrabold ${
              vip ? "bg-amber-500 text-white" : "bg-[#1B4332] text-white"
            }">
              ${vip ? "⭐ Scholar VIP (70B)" : "Standar (8B FP8)"}
            </span>
          </div>

          <div class="space-y-2 text-xs">
            <div>
              <div class="flex justify-between font-bold mb-1">
                <span>💬 Tanya Tutor AI</span>
                <span>${q.tutor} / ${lim.tutor} kali</span>
              </div>
              <div class="w-full h-2 rounded-full bg-gray-200 dark:bg-gray-800 overflow-hidden">
                <div class="h-full bg-[#1B4332] transition-all" style="width:${tutorPct}%"></div>
              </div>
            </div>

            <div>
              <div class="flex justify-between font-bold mb-1">
                <span>📚 Buat Materi (Rangkuman / Kuis / Slide)</span>
                <span>${q.generate} / ${lim.generate} sesi</span>
              </div>
              <div class="w-full h-2 rounded-full bg-gray-200 dark:bg-gray-800 overflow-hidden">
                <div class="h-full bg-amber-500 transition-all" style="width:${genPct}%"></div>
              </div>
            </div>
          </div>

          <div class="pt-1 border-t border-gray-200 dark:border-[#263A32] flex items-center justify-between gap-2">
            <span class="text-[11px] font-bold opacity-80">Saldo: 🪙 ${(p.coins || 0).toLocaleString("id-ID")} Koin</span>
            <button type="button" id="v2-goto-vip-shop" class="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-extrabold shadow-2xs">
              ${vip ? "⭐ Perpanjang VIP di Profil" : "🚀 Buka AI 70B & Kuota VIP (Profil)"}
            </button>
          </div>
        </div>

        <div>
          <label class="block text-xs font-bold uppercase tracking-wider opacity-70 mb-1">Mode Mesin AI</label>
          <select id="v2-cf-mode" class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-white dark:bg-[#0D1512] px-3 py-2 text-sm font-semibold">
            <option value="server" ${cfg.mode === "server" ? "selected" : ""}>☁️ Server Cloudflare AI (${vip ? "Llama 3.3 70B VIP" : "Llama 3.1 8B FP8"})</option>
            <option value="sim" ${cfg.mode === "sim" ? "selected" : ""}>🧠 Mode Simulasi Lokal (Hemat 0 Kuota)</option>
            <option value="cloudflare" ${cfg.mode === "cloudflare" ? "selected" : ""}>🔑 Token Cloudflare Pribadi (Opsional)</option>
          </select>
        </div>

        <div id="v2-cf-credentials" class="${cfg.mode === "cloudflare" ? "" : "hidden"} space-y-2.5 p-3 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200 dark:border-[#263A32]">
          <div>
            <label class="block text-[11px] font-bold uppercase opacity-75 mb-1">Cloudflare Account ID</label>
            <input type="text" id="v2-cf-account" value="${esc(cfg.accountId)}" placeholder="Contoh: 8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d" class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-white dark:bg-[#16221D] px-3 py-2 text-xs font-mono" />
          </div>
          <div>
            <label class="block text-[11px] font-bold uppercase opacity-75 mb-1">Cloudflare API Token (Workers AI)</label>
            <input type="password" id="v2-cf-token" value="${esc(cfg.apiToken)}" placeholder="Tempel API Token Cloudflare..." class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-white dark:bg-[#16221D] px-3 py-2 text-xs font-mono" />
          </div>
          <div class="flex items-center justify-between pt-1">
            <span id="v2-cf-test-status" class="text-[11px] opacity-75">Tersimpan lokal di perangkatmu.</span>
            <button type="button" id="v2-cf-test-btn" class="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold">
              🧪 Tes Koneksi
            </button>
          </div>
        </div>
      </div>
    `;
  }

  async function callCloudflareAI(messages, options = {}) {
    const cfg = getCFSettings();
    const vip = isVipUser();
    const selectedModel = getActiveModelId();

    const res = await fetch("/api/ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: options.action || "chat",
        actionType: options.actionType || "tutor",
        userId: getUserId(),
        isVip: vip,
        queryText: options.queryText || "",
        hasFolderContext: Boolean(options.hasFolderContext),
        skipQuota: Boolean(options.skipQuota),
        accountId: cfg.mode === "cloudflare" ? cfg.accountId : "",
        apiToken: cfg.mode === "cloudflare" ? cfg.apiToken : "",
        model: selectedModel,
        messages,
      }),
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      const err = new Error(data.error || "Gagal terhubung ke server AI.");
      err.quotaExceeded = Boolean(data.quotaExceeded);
      throw err;
    }

    return data;
  }

  // =========================================================================
  // 4. PARSER DELIMITER TERSTRUKTUR + JSON (ANTI GAGAL PADA LLAMA 8B)
  // =========================================================================
  function cleanFieldText(str) {
    return String(str || "")
      .replace(/^\*+|\*+$/g, "")
      .replace(/^["']+|["']+$/g, "")
      .trim();
  }

  function extractLineValue(block, prefixes) {
    const lines = block.split("\n");
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim().replace(/^\*+|\*+$/g, "");
      for (const p of prefixes) {
        const re = new RegExp(`^${p}\\s*[:\\-\\.]\\s*(.+)$`, "i");
        const m = line.match(re);
        if (m) return cleanFieldText(m[1]);
      }
    }
    return "";
  }

  function parseDelimiterQuiz(rawText) {
    if (!rawText) return null;
    const text = String(rawText).replace(/\r/g, "");
    let blocks = text.split(/===\s*SOAL\s*===/i).map(b => b.trim()).filter(Boolean);
    if (blocks.length < 2) {
      blocks = text.split(/\n\s*(?=(?:\*\*)?\d+[\.\)]\s+)/).map(b => b.trim()).filter(Boolean);
    }

    const letterMap = { A: 0, B: 1, C: 2, D: 3 };
    const results = [];

    for (const blk of blocks) {
      let question = extractLineValue(blk, ["TANYA", "PERTANYAAN", "SOAL", "QUESTION"]);
      if (!question) {
        const firstLine = blk.split("\n")[0]?.trim().replace(/^\*+|\*+$/g, "");
        if (firstLine && /^\d+[\.\)]\s+/.test(firstLine)) {
          question = firstLine.replace(/^\d+[\.\)]\s+/, "").trim();
        }
      }

      const optA = extractLineValue(blk, ["A", "OPSI A", "PILIHAN A"]);
      const optB = extractLineValue(blk, ["B", "OPSI B", "PILIHAN B"]);
      const optC = extractLineValue(blk, ["C", "OPSI C", "PILIHAN C"]);
      const optD = extractLineValue(blk, ["D", "OPSI D", "PILIHAN D"]);
      const kunciRaw = extractLineValue(blk, ["KUNCI", "JAWABAN", "ANSWER", "BENAR"]);
      const bahas = extractLineValue(blk, ["BAHAS", "PEMBAHASAN", "PENJELASAN", "EXPLANATION"]);

      if (question && optA && optB && optC && optD) {
        const letter = (kunciRaw || "A").toUpperCase().replace(/[^A-D]/g, "").charAt(0);
        const ansIdx = letterMap[letter] !== undefined ? letterMap[letter] : 0;
        results.push({
          question,
          options: [optA, optB, optC, optD],
          answer: ansIdx,
          explanation: bahas || `Jawaban yang benar adalah ${["A", "B", "C", "D"][ansIdx]} sesuai materi pada PDF.`,
        });
      }
    }
    return results.length >= 2 ? results : null;
  }

  function parseDelimiterFlashcards(rawText) {
    if (!rawText) return null;
    const text = String(rawText).replace(/\r/g, "");
    let blocks = text.split(/===\s*KARTU\s*===/i).map(b => b.trim()).filter(Boolean);
    if (blocks.length < 2) {
      blocks = text.split(/\n\s*(?=(?:\*\*)?(?:Kartu\s*)?\d+[\.\):]\s*)/i).map(b => b.trim()).filter(Boolean);
    }

    const cards = [];
    for (const blk of blocks) {
      const front = extractLineValue(blk, ["DEPAN", "PERTANYAAN", "TANYA", "FRONT", "ISTILAH", "KONSEP"]);
      const back = extractLineValue(blk, ["BELAKANG", "JAWABAN", "JAWAB", "BACK", "DEFINISI", "PENJELASAN"]);
      if (front && back) {
        cards.push({ front, back });
      }
    }
    return cards.length >= 2 ? cards : null;
  }

  function parseDelimiterSlides(rawText) {
    if (!rawText) return null;
    const text = String(rawText).replace(/\r/g, "");
    const blocks = text.split(/===\s*SLIDE\s*===/i).map(b => b.trim()).filter(Boolean);
    const slides = [];
    for (let i = 0; i < blocks.length; i++) {
      const blk = blocks[i];
      const title = extractLineValue(blk, ["JUDUL", "TITLE", "TOPIK"]);
      const p1 = extractLineValue(blk, ["POIN1", "POIN 1", "ISI1", "BULLET1"]);
      const p2 = extractLineValue(blk, ["POIN2", "POIN 2", "ISI2", "BULLET2"]);
      const p3 = extractLineValue(blk, ["POIN3", "POIN 3", "ISI3", "BULLET3"]);
      const note = extractLineValue(blk, ["CATATAN", "NOTE"]);
      const bullets = [p1, p2, p3].filter(Boolean);
      if (title && bullets.length) {
        slides.push({
          title,
          bullets,
          note: note || `Slide ${slides.length + 1}`,
        });
      }
    }
    return slides.length >= 2 ? slides : null;
  }

  function parseDelimiterInfographic(rawText, folder) {
    if (!rawText) return null;
    const text = String(rawText).replace(/\r/g, "");
    const topic = folder?.subject || folder?.name || "Materi Pelajaran";
    const headline = extractLineValue(text, ["JUDUL_UTAMA", "JUDUL", "TITLE"]) || `Infografik: ${folder?.name || topic}`;
    const subtitle = extractLineValue(text, ["SUBJUDUL", "SUBTITLE"]) || `Ringkasan Visual ${topic}`;
    const conclusion = extractLineValue(text, ["KESIMPULAN", "CONCLUSION"]);

    const blocks = text.split(/===\s*POIN\s*===/i).slice(1);
    const pts = [];
    for (const blk of blocks) {
      const title = extractLineValue(blk, ["NAMA", "JUDUL", "TITLE"]);
      const desc = extractLineValue(blk, ["ISI", "DESKRIPSI", "DESC", "PENJELASAN"]);
      if (title && desc) {
        pts.push({ title, desc });
      }
    }
    if (pts.length >= 2) {
      return {
        title: headline,
        headline,
        subtitle,
        points: pts,
        items: pts,
        conclusion: conclusion || `Inti utama ${topic}: ${pts[0].desc}`,
      };
    }
    return null;
  }

  function extractJSONObjectsFallback(text) {
    if (!text) return null;
    try {
      const cleaned = String(text).replace(/```json/gi, "").replace(/```/g, "").trim();
      try {
        return JSON.parse(cleaned);
      } catch (_) {}

      const objMatches = cleaned.match(/\{[^{}]*\}/g);
      if (objMatches && objMatches.length >= 2) {
        const parsedObjs = [];
        for (const m of objMatches) {
          try {
            parsedObjs.push(JSON.parse(m.replace(/,\s*}/g, "}")));
          } catch (_) {}
        }
        if (parsedObjs.length >= 2) return parsedObjs;
      }
    } catch (_) {}
    return null;
  }

  function normalizeGeneratedToolData(toolType, rawReply, folder) {
    if (!rawReply) return null;

    if (toolType === "quiz") {
      const fromDelim = parseDelimiterQuiz(rawReply);
      if (fromDelim) return fromDelim;

      const parsed = extractJSONObjectsFallback(rawReply);
      const arr = Array.isArray(parsed) ? parsed : parsed?.quiz || parsed?.questions;
      if (Array.isArray(arr) && arr.length) {
        const letterMap = { A: 0, B: 1, C: 2, D: 3 };
        const clean = arr
          .map(q => {
            const question = cleanFieldText(q.question || q.soal || q.pertanyaan || "");
            const opts = Array.isArray(q.options) ? q.options.map(cleanFieldText).filter(Boolean) : [];
            if (!question || opts.length < 4) return null;
            let ans = q.answer ?? 0;
            if (typeof ans === "string") {
              ans = letterMap[ans.trim().toUpperCase().charAt(0)] ?? 0;
            }
            return {
              question,
              options: opts.slice(0, 4),
              answer: Math.max(0, Math.min(3, Number(ans) || 0)),
              explanation: cleanFieldText(q.explanation || q.pembahasan || "Sesuai dengan isi dokumen PDF."),
            };
          })
          .filter(Boolean);
        if (clean.length) return clean;
      }
      return null;
    }

    if (toolType === "flashcards") {
      const fromDelim = parseDelimiterFlashcards(rawReply);
      if (fromDelim) return fromDelim;

      const parsed = extractJSONObjectsFallback(rawReply);
      const arr = Array.isArray(parsed) ? parsed : parsed?.flashcards || parsed?.cards;
      if (Array.isArray(arr) && arr.length) {
        const clean = arr
          .map(c => ({
            front: cleanFieldText(c.front || c.pertanyaan || c.question || ""),
            back: cleanFieldText(c.back || c.jawaban || c.answer || ""),
          }))
          .filter(c => c.front && c.back);
        if (clean.length) return clean;
      }
      return null;
    }

    if (toolType === "slides") {
      const fromDelim = parseDelimiterSlides(rawReply);
      if (fromDelim) return fromDelim;

      const parsed = extractJSONObjectsFallback(rawReply);
      if (Array.isArray(parsed) && parsed.length) {
        return parsed.map((s, i) => ({
          title: cleanFieldText(s.title || `Slide ${i + 1}`),
          bullets: Array.isArray(s.bullets) ? s.bullets.map(cleanFieldText).filter(Boolean) : ["Poin materi"],
          note: cleanFieldText(s.note || `Slide ${i + 1}`),
        }));
      }
      return null;
    }

    if (toolType === "infographic") {
      const fromDelim = parseDelimiterInfographic(rawReply, folder);
      if (fromDelim) return fromDelim;
      return null;
    }

    return null;
  }

  // =========================================================================
  // 5. CADANGAN LOKAL CERDAS (JIKA SERVER AI OFFLINE TOTAL)
  // =========================================================================
  function getCleanSummarizedSentences(folder) {
    const context = collectFolderContext(folder);
    const cleanedText = context
      .replace(/=== SUMBER \d+:[^=]+===/g, " ")
      .replace(/BAB\s+\d+\s*\|?\s*[A-Z0-9\s]+KELAS\s*\d+\s*[A-Z]?\.?/gi, " ")
      .replace(/\s+/g, " ")
      .trim();

    return cleanedText
      .split(/(?<=[.!?])\s+/)
      .map(s => s.trim())
      .filter(s => s.length >= 30 && s.length <= 210);
  }

  function buildFallbackToolData(toolType, folder) {
    const sentences = getCleanSummarizedSentences(folder);
    const topic = folder?.subject || folder?.name || "Materi Pelajaran";
    if (!sentences.length) return null;

    if (toolType === "summary") {
      return `📌 RANGKUMAN MATERI (${topic.toUpperCase()}):\n\n` +
        sentences.slice(0, 5).map(s => `• ${s}`).join("\n");
    }

    if (toolType === "slides") {
      return sentences.slice(0, 4).map((s, i) => ({
        title: `Poin Utama #${i + 1}`,
        bullets: [s],
        note: `Slide ${i + 1}`,
      }));
    }

    if (toolType === "infographic") {
      const pts = sentences.slice(0, 4).map((s, i) => ({
        title: `Konsep Inti #${i + 1}`,
        desc: s,
      }));
      return {
        title: `Infografik: ${folder?.name || topic}`,
        headline: `Infografik: ${folder?.name || topic}`,
        subtitle: `Peta Konsep ${topic}`,
        points: pts,
        items: pts,
        conclusion: sentences[0],
      };
    }

    if (toolType === "flashcards") {
      return sentences.slice(0, 4).map(s => {
        const words = s.split(" ");
        const clue = words.slice(0, Math.min(5, words.length)).join(" ");
        return {
          front: `Lengkapi & jelaskan konsep berikut: "${clue}..."`,
          back: s,
        };
      });
    }

    if (toolType === "quiz") {
      return sentences.slice(0, 4).map((sent, idx) => {
        const matchDef = sent.match(/^([A-Z][a-zA-Z\s]{3,35})\s+(?:adalah|merupakan|menjadi|berfungsi)\s+(.+)$/);
        if (matchDef) {
          const term = matchDef[1].trim();
          const def = matchDef[2].trim();
          const opts = [
            def,
            "Proses menghapus seluruh data sistem tanpa analisis",
            "Metode menghafal tanpa memahami pola permasalahan",
            "Perangkat keras untuk menyimpan cadangan listrik",
          ];
          const pos = idx % 4;
          [opts[0], opts[pos]] = [opts[pos], opts[0]];
          return {
            question: `${idx + 1}. Berdasarkan teks materi, apakah yang dimaksud dengan ${term}?`,
            options: opts,
            answer: pos,
            explanation: `Sesuai isi dokumen: "${sent}"`,
          };
        }
        const opts = [
          sent,
          "Menghindari perencanaan langkah kerja dalam menyelesaikan masalah",
          "Mengabaikan ketelitian dan logika saat mengambil keputusan",
          "Tidak relevan dengan penerapan teknologi era digital",
        ];
        const pos = idx % 4;
        [opts[0], opts[pos]] = [opts[pos], opts[0]];
        return {
          question: `${idx + 1}. Manakah pernyataan yang sesuai dengan isi teks pada dokumen "${folder?.name || topic}"?`,
          options: opts,
          answer: pos,
          explanation: `Terdapat langsung dalam dokumen: "${sent}"`,
        };
      });
    }
    return null;
  }

  // =========================================================================
  // 6. GENERATOR ALAT BELAJAR UTAMA
  // =========================================================================
  async function generateLearningTool(toolType, openTabDirectly = false) {
    if (aiState.busy) return;
    const folder = getActiveFolder();
    if (!folder) {
      toast("Buka salah satu folder Study terlebih dahulu.");
      return;
    }

    const context = collectFolderContext(folder);
    if (!context || context.length < 20) {
      toast("⚠️ Folder ini belum berisi teks materi. Klik '+ Tambah Sumber' untuk unggah PDF/teks dulu!");
      return;
    }

    const toolNames = {
      summary: "Rangkuman",
      slides: "Slide Presentasi",
      infographic: "Infografik",
      flashcards: "Flashcard",
      quiz: "Kuis Latihan",
    };
    const label = toolNames[toolType] || "Materi Belajar";

    const cfg = getCFSettings();
    const q = getLocalQuota();
    const lim = getDailyLimits();

    if (cfg.mode !== "sim" && q.generate >= lim.generate) {
      const warnMsg = `⚠️ Kuota harian Buat Materi (${lim.generate} sesi/hari) sudah habis! Buka Pengaturan (⚙️) atau raih Level 250 untuk Scholar VIP.`;
      if (!openTabDirectly && document.getElementById("v2-chat-messages")) {
        appendChatBubble("ai", esc(warnMsg));
      } else {
        toast(warnMsg);
      }
      return;
    }

    if (!openTabDirectly && document.getElementById("v2-chat-messages")) {
      appendChatBubble("user", esc(`Buatkan ${label} otomatis dari semua sumber materi di folder ini.`));
      showWaitingIndicator(`AI sedang membaca PDF & menyusun ${label}`);
    } else {
      toast(`⏳ AI sedang membaca isi PDF untuk menyusun ${label}...`);
    }

    let generated = null;
    let usedServerAI = false;

    try {
      if (cfg.mode !== "sim") {
        const prompts = {
          summary:
            `Bacalah teks materi berikut dengan teliti, lalu buat RANGKUMAN TERSTRUKTUR dalam Bahasa Indonesia yang merangkum seluruh isi dan subtopik penting dari teks tersebut (bukan hanya paragraf pertama). Gunakan poin-poin rapi dan cetak tebal istilah penting:\n\n${context}`,

          slides:
            `Sarikan seluruh isi teks materi berikut menjadi 4 slide presentasi yang mencakup bagian awal, tengah, dan akhir teks.\n` +
            `Tulis jawabanmu PERSIS mengikuti format blok di bawah ini (4 blok ===SLIDE===):\n\n` +
            `===SLIDE===\nJUDUL: Judul Slide 1\nPOIN1: Poin ringkas pertama dari teks\nPOIN2: Poin ringkas kedua dari teks\nPOIN3: Poin ringkas ketiga dari teks\nCATATAN: Ringkasan singkat\n\n` +
            `Teks Materi:\n${context}`,

          infographic:
            `Sarikan seluruh isi teks materi berikut menjadi 4 konsep utama yang padat dan jelas (JANGAN menyalin mentah paragraf dari PDF, ringkas setiap poin menjadi 1-2 kalimat singkat).\n` +
            `Tulis jawabanmu PERSIS mengikuti format di bawah ini:\n\n` +
            `JUDUL_UTAMA: Judul Topik Utama dari Teks\n` +
            `SUBJUDUL: Ringkasan 1 kalimat tentang keseluruhan materi\n` +
            `===POIN===\nNAMA: Judul Konsep 1\nISI: Penjelasan singkat 1-2 kalimat dari teks\n` +
            `===POIN===\nNAMA: Judul Konsep 2\nISI: Penjelasan singkat 1-2 kalimat dari teks\n` +
            `===POIN===\nNAMA: Judul Konsep 3\nISI: Penjelasan singkat 1-2 kalimat dari teks\n` +
            `===POIN===\nNAMA: Judul Konsep 4\nISI: Penjelasan singkat 1-2 kalimat dari teks\n` +
            `KESIMPULAN: Kesimpulan utama 1 kalimat\n\n` +
            `Teks Materi:\n${context}`,

          flashcards:
            `Bacalah teks materi berikut, lalu buatlah 5 kartu flashcard tanya-jawab yang membahas konsep, definisi, komponen, dan contoh yang ADA DI DALAM TEKS tersebut.\n` +
            `Tulis jawabanmu PERSIS mengikuti format di bawah ini untuk setiap kartu (5 blok ===KARTU===):\n\n` +
            `===KARTU===\nDEPAN: Pertanyaan spesifik tentang istilah/konsep dari dalam teks?\nBELAKANG: Jawaban ringkas dan jelas berdasarkan isi teks\n\n` +
            `Teks Materi:\n${context}`,

          quiz:
            `Bacalah teks materi berikut dengan teliti! Buatlah 4 soal kuis pilihan ganda yang MENGUJI PEMAHAMAN ISI TEKS MATERI TERSEBUT (ambil istilah, konsep, langkah, tujuan, atau contoh yang tertulis di dalam teks, JANGAN membuat soal umum di luar teks!).\n` +
            `Pastikan hanya ada 1 jawaban yang benar dan 3 pengecoh yang masuk akal.\n` +
            `Tulis jawabanmu PERSIS mengikuti format di bawah ini untuk setiap soal (4 blok ===SOAL===):\n\n` +
            `===SOAL===\nTANYA: Tulis pertanyaan spesifik berdasarkan isi teks?\nA: Pilihan jawaban A\nB: Pilihan jawaban B\nC: Pilihan jawaban C\nD: Pilihan jawaban D\nKUNCI: A\nBAHAS: Penjelasan singkat berdasarkan teks\n\n` +
            `Teks Materi:\n${context}`,
        };

        const aiData = await callCloudflareAI(
          [
            {
              role: "system",
              content:
                "Kamu adalah guru dan pembuat soal ujian Nation Study. Kamu WAJIB 100% berpatokan pada teks sumber PDF yang diberikan pengguna dan mengikuti format label baris (===SOAL===, ===KARTU===, dll.) secara persis tanpa pembuka atau penutup.",
            },
            { role: "user", content: prompts[toolType] },
          ],
          { actionType: "generate", hasFolderContext: true }
        );

        const rawReply = aiData.reply || "";
        if (toolType === "summary") {
          generated = rawReply.trim();
        } else {
          generated = normalizeGeneratedToolData(toolType, rawReply, folder);
        }

        if (generated) {
          usedServerAI = true;
        }
      }
    } catch (err) {
      if (err.quotaExceeded) {
        hideWaitingIndicator();
        appendChatBubble("ai", esc("⚠️ " + err.message));
        return;
      }
      toast("Server sibuk, memakai penyusun lokal: " + err.message);
    }

    if (!generated) {
      await new Promise(r => setTimeout(r, 400));
      generated = buildFallbackToolData(toolType, folder);
    } else if (usedServerAI) {
      const updatedQ = getLocalQuota();
      updatedQ.generate = q.generate + 1;
      saveLocalQuota(updatedQ);
    }

    if (!generated) {
      hideWaitingIndicator();
      toast("⚠️ Gagal menyusun materi. Pastikan sumber PDF memiliki teks yang dapat dibaca.");
      return;
    }

    const folders = getFolders();
    const idx = folders.findIndex(f => String(f.id) === String(folder.id));
    if (idx !== -1) {
      folders[idx].updatedAt = Date.now();
      folders[idx].learningData = folders[idx].learningData || {};
      folders[idx].learningData[toolType] = generated;
      folders[idx].chatHistory = folders[idx].chatHistory || [];
      const confirmMsg = `✅ ${label} berhasil dibuat dari isi materi PDF dan otomatis tersimpan ke tab ${label}!`;
      folders[idx].chatHistory.push(
        { role: "user", text: `Buatkan ${label} otomatis.` },
        { role: "ai", text: confirmMsg, jumpTab: toolType }
      );
      saveFolders(folders);
    }

    hideWaitingIndicator();
    if (typeof window.__NS_INC_MISSION__ === "function") {
      window.__NS_INC_MISSION__("tool_3", 1);
    }

    const cap = getDailyEarnState();
    if (cap.toolRewards < 5) {
      cap.toolRewards += 1;
      saveDailyEarnState(cap);
      giveStudyRewards(8, 2, `Membuat ${label}`);
    }
    initChatPane(getActiveFolder());

    if (openTabDirectly && window.NS_V2?.switchWorkspaceTab) {
      window.NS_V2.switchWorkspaceTab(toolType);
    } else if (document.getElementById("v2-chat-messages")) {
      appendChatBubble(
        "ai",
        esc(`✅ ${label} berhasil dibuat dan otomatis tersimpan ke tab ${label}! Ketuk tombol di bawah untuk langsung membuka hasilnya:`),
        "",
        toolType
      );
    }
  }

  // =========================================================================
  // 7. DETEKSI PERINTAH CHAT ALAMI -> OTOMATIS SIMPAN KE TAB
  // =========================================================================
  function detectToolCommandFromChat(userText) {
    const lower = userText.toLowerCase().trim();
    const isShortCommand = lower.length <= 80;

    if (
      lower === "rangkuman" ||
      (isShortCommand && /(buat|buatkan|buatlah|bikin|tolong|coba)?\s*(rangkum|rangkuman|ringkas|ringkasan)/i.test(lower))
    ) {
      return "summary";
    }
    if (
      lower === "slide" ||
      (isShortCommand && /(buat|buatkan|buatlah|bikin|tolong)?\s*(slide|presentasi|ppt)/i.test(lower))
    ) {
      return "slides";
    }
    if (
      lower === "infografik" ||
      (isShortCommand && /(buat|buatkan|buatlah|bikin|tolong)?\s*(infografik|infografis|peta konsep|poster)/i.test(lower))
    ) {
      return "infographic";
    }
    if (
      lower === "flashcard" ||
      (isShortCommand && /(buat|buatkan|buatlah|bikin|tolong)?\s*(flashcard|flash card|kartu belajar|kartu tanya)/i.test(lower))
    ) {
      return "flashcards";
    }
    if (
      lower === "kuis" ||
      lower === "quiz" ||
      (isShortCommand && /(buat|buatkan|buatlah|bikin|tolong)?\s*(kuis|quiz|latihan soal|soal pilihan ganda|soal baru)/i.test(lower))
    ) {
      return "quiz";
    }
    return null;
  }

  async function handleChatQuestion(userText) {
    if (!userText || aiState.busy) return;

    const detectedTool = detectToolCommandFromChat(userText);
    if (detectedTool) {
      return generateLearningTool(detectedTool, false);
    }

    const cfg = getCFSettings();
    const q = getLocalQuota();
    const lim = getDailyLimits();

    if (cfg.mode !== "sim" && q.tutor >= lim.tutor) {
      appendChatBubble("user", esc(userText));
      appendChatBubble(
        "ai",
        esc(`⚠️ Kuota harian Tanya Tutor AI (${lim.tutor}x/hari) sudah habis.\n\nCapai Level 250 untuk membuka Scholar VIP 3 Bulan gratis atau kumpulkan Koin Study!`)
      );
      return;
    }

    const folder = getActiveFolder();
    appendChatBubble("user", esc(userText));
    showWaitingIndicator(isVipUser() ? "AI 70B sedang menganalisis materi" : "AI 8B sedang menyusun jawaban");

    const context = collectFolderContext(folder);
    const hasMaterials = Boolean(folder?.materials?.length);
    let replyText = "";
    let usedServerAI = false;

    try {
      if (cfg.mode !== "sim") {
        const history = (folder?.chatHistory || []).slice(-4).map(m => ({
          role: m.role === "user" ? "user" : "assistant",
          content: m.text,
        }));

        const aiData = await callCloudflareAI(
          [
            {
              role: "system",
              content:
                `Kamu adalah Tutor AI resmi "Nation Study" untuk pelajar Indonesia.\n` +
                `ATURAN WAJIB:\n` +
                `1. Jawab berdasarkan [CATATAN FOLDER] di bawah ini secara akurat dan runtut.\n` +
                `2. Gunakan Bahasa Indonesia yang jelas, ramah pelajar, dan poin-poin singkat dengan cetak tebal (**kata kunci**).\n` +
                `3. Untuk soal hitungan, wajib tuliskan langkah penyelesaian berurutan.\n\n` +
                `[CATATAN FOLDER]\n${context || "Belum ada catatan materi."}`,
            },
            ...history,
            { role: "user", content: userText },
          ],
          {
            actionType: "tutor",
            queryText: userText,
            hasFolderContext: hasMaterials,
          }
        );

        replyText = aiData.reply || "";
        if (replyText.trim()) {
          usedServerAI = true;
        }
      }
    } catch (err) {
      if (err.quotaExceeded) {
        hideWaitingIndicator();
        appendChatBubble("ai", esc("⚠️ " + err.message));
        return;
      }
      replyText =
        `⚠️ Server AI sedang sibuk (${err.message}).\n\nBerikut ringkasan dari catatan materimu:\n` +
        (buildFallbackToolData("summary", folder) || "Belum ada teks materi di folder ini.");
    }

    if (!replyText) {
      await new Promise(r => setTimeout(r, 450));
      replyText =
        (buildFallbackToolData("summary", folder) || "Silakan tambahkan sumber materi terlebih dahulu.") +
        `\n\n💡 Tips: Pastikan mode Server Cloudflare AI aktif di Pengaturan (⚙️).`;
    }

    if (usedServerAI) {
      const updatedQ = getLocalQuota();
      updatedQ.tutor = q.tutor + 1;
      if (typeof window.__NS_INC_MISSION__ === "function") {
        window.__NS_INC_MISSION__("chat_10", 1);
      }
      if (updatedQ.rewardedChats < 5) {
        updatedQ.rewardedChats += 1;
        giveStudyRewards(3, 1, "Diskusi Tutor AI");
      }
      saveLocalQuota(updatedQ);
    }

    if (folder) {
      const folders = getFolders();
      const idx = folders.findIndex(f => String(f.id) === String(folder.id));
      if (idx !== -1) {
        folders[idx].updatedAt = Date.now();
        folders[idx].chatHistory = folders[idx].chatHistory || [];
        folders[idx].chatHistory.push(
          { role: "user", text: userText },
          { role: "ai", text: replyText }
        );
        saveFolders(folders);
      }
    }

    hideWaitingIndicator();
    initChatPane(getActiveFolder());
  }

  window.NS_V2_AI = {
    initChatPane,
    generateLearningTool,
    handleChatQuestion,
  };

  // =========================================================================
  // 8. EVENT LISTENERS
  // =========================================================================
  document.addEventListener("click", async function (e) {
    const t = e.target;

    if (t.closest("#open-settings-btn")) {
      setTimeout(upgradeSettingsModal, 15);
    }

    if (t.closest("#v2-goto-vip-shop")) {
      document.getElementById("settings-modal")?.classList.add("hidden");
      document.querySelector('[data-nav-target="profil"]')?.click();
      toast("Capai Level 250 untuk VIP 3 Bulan atau Level 500 untuk VIP 6 Bulan!");
      return;
    }

    if (t.closest("#save-settings-btn")) {
      const modeEl = document.getElementById("v2-cf-mode");
      if (modeEl) {
        saveCFSettings({
          mode: modeEl.value,
          accountId: document.getElementById("v2-cf-account")?.value.trim() || "",
          apiToken: document.getElementById("v2-cf-token")?.value.trim() || "",
          model: getActiveModelId(),
        });
        const folder = getActiveFolder();
        if (folder && document.getElementById("v2-chat-messages")) {
          initChatPane(folder);
        }
        toast("Pengaturan AI disimpan!");
      }
    }

    if (t.closest("#v2-cf-test-btn")) {
      const statusEl = document.getElementById("v2-cf-test-status");
      const acc = document.getElementById("v2-cf-account")?.value.trim() || "";
      const tok = document.getElementById("v2-cf-token")?.value.trim() || "";

      if (!acc || !tok) {
        if (statusEl) statusEl.textContent = "❌ Isi Account ID & API Token dulu.";
        return;
      }

      saveCFSettings({ mode: "cloudflare", accountId: acc, apiToken: tok, model: getActiveModelId() });
      if (statusEl) statusEl.textContent = "⏳ Menghubungi Cloudflare AI...";

      try {
        const resData = await callCloudflareAI(
          [{ role: "user", content: "Balas singkat 1 kalimat: Halo Nation Study!" }],
          { skipQuota: true }
        );
        if (statusEl) statusEl.textContent = "✅ Terhubung! AI: " + (resData.reply || "").slice(0, 40);
      } catch (err) {
        if (statusEl) statusEl.textContent = "❌ " + err.message;
      }
      return;
    }

    const toolBtn = t.closest("[data-ai-tool]");
    if (toolBtn) {
      generateLearningTool(toolBtn.getAttribute("data-ai-tool"), false);
      return;
    }

    const promptBtn = t.closest("[data-ai-prompt]");
    if (promptBtn) {
      handleChatQuestion(promptBtn.getAttribute("data-ai-prompt"));
      return;
    }

    if (t.closest("#v2-transcribe-audio-btn")) {
      const st = document.getElementById("v2-audio-status");
      const out = document.getElementById("v2-audio-text");
      if (!aiState.lastAudioFile) {
        toast("Pilih file audio MP3 terlebih dahulu.");
        return;
      }
      if (aiState.lastAudioFile.size > 4 * 1024 * 1024) {
        if (st) st.textContent = "⚠️ Ukuran audio > 4MB. Potong durasi atau ketik ringkasannya manual.";
        return;
      }
      if (st) st.textContent = "⏳ Mentranskripsi suara via Cloudflare Whisper AI...";
      try {
        const buf = await aiState.lastAudioFile.arrayBuffer();
        const bytes = Array.from(new Uint8Array(buf));
        const cfg = getCFSettings();
        const res = await fetch("/api/ai", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "transcribe",
            userId: getUserId(),
            accountId: cfg.mode === "cloudflare" ? cfg.accountId : "",
            apiToken: cfg.mode === "cloudflare" ? cfg.apiToken : "",
            audioBytes: bytes,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json.error || "Gagal transkrip.");
        if (out) out.value = json.text;
        if (st) st.textContent = "✅ Suara berhasil diubah menjadi teks!";
      } catch (err) {
        if (st) st.textContent = "❌ " + err.message;
      }
    }
  });

  document.addEventListener("submit", function (e) {
    if (e.target && e.target.id === "v2-chat-form") {
      e.preventDefault();
      e.stopImmediatePropagation();
      const input = document.getElementById("v2-chat-input");
      if (!input) return;
      const msg = input.value.trim();
      if (!msg) return;
      input.value = "";
      handleChatQuestion(msg);
    }
  }, true);

  document.addEventListener("change", function (e) {
    if (e.target?.id === "v2-cf-mode") {
      document.getElementById("v2-cf-credentials")?.classList.toggle("hidden", e.target.value !== "cloudflare");
    }

    if (e.target?.id === "v2-audio-file" && e.target.files?.[0]) {
      aiState.lastAudioFile = e.target.files[0];
      const cfg = getCFSettings();
      const st = document.getElementById("v2-audio-status");
      if (cfg.mode !== "sim" && st && !document.getElementById("v2-transcribe-audio-btn")) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.id = "v2-transcribe-audio-btn";
        btn.className = "mt-1.5 px-3 py-1.5 rounded-xl bg-amber-500 text-white text-xs font-bold block";
        btn.textContent = "🎙️ Transkrip Otomatis via Cloudflare AI";
        st.parentNode.insertBefore(btn, st.nextSibling);
      }
    }
  });
})();
