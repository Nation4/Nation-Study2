/**
 * Nation Study V.4.9 — Hadiah Lengkap Level 1–1.000 & Persisten Setelah Refresh
 */
(function () {
  const PROFILE_KEY = "nationStudy_profile";
  const CLAIMS_KEY = "nationStudy_claimedLevels_backup";
  const DAILY_CAP_KEY = "nationStudy_dailyEarnCap";
  const HARD_MISSIONS_KEY = "nationStudy_hardMissions_v4";

  const MAX_LEVEL = 1000;
  const PER_PAGE = 5;
  const DAILY_XP_CAP = 450;
  const DAILY_COIN_CAP = 150;

  const RANK_TIERS = [
    { minLvl: 1,    maxLvl: 19,   icon: "🌱", title: "Perintis Belajar",         subtitle: "Novice Learner",         perk: "Awal perjalanan membangun kebiasaan belajar mandiri",       bonusCoins: 100,   bonusShields: 0, vipDays: 0 },
    { minLvl: 20,   maxLvl: 39,   icon: "📖", title: "Pelajar Pemula",           subtitle: "Junior Scholar",         perk: "+300 Koin & +1 Perisai Streak",                             bonusCoins: 300,   bonusShields: 1, vipDays: 0 },
    { minLvl: 40,   maxLvl: 59,   icon: "✏️", title: "Pencatat Tekun",           subtitle: "Diligent Note-Taker",    perk: "+500 Koin & +1 Perisai Streak",                             bonusCoins: 500,   bonusShields: 1, vipDays: 0 },
    { minLvl: 60,   maxLvl: 79,   icon: "🧩", title: "Penjelajah Konsep",        subtitle: "Concept Explorer",       perk: "+750 Koin & +1 Perisai Streak",                             bonusCoins: 750,   bonusShields: 1, vipDays: 0 },
    { minLvl: 80,   maxLvl: 99,   icon: "📝", title: "Ahli Rangkuman",           subtitle: "Summary Specialist",     perk: "+1.000 Koin & +1 Perisai Streak",                           bonusCoins: 1000,  bonusShields: 1, vipDays: 0 },
    { minLvl: 100,  maxLvl: 129,  icon: "🎯", title: "Pemburu Akurasi",          subtitle: "Precision Learner",      perk: "+1.250 Koin & +1 Perisai Streak",                           bonusCoins: 1250,  bonusShields: 1, vipDays: 0 },
    { minLvl: 130,  maxLvl: 159,  icon: "🧠", title: "Analis Muda",              subtitle: "Young Analyst",          perk: "+1.500 Koin & +2 Perisai Streak",                           bonusCoins: 1500,  bonusShields: 2, vipDays: 0 },
    { minLvl: 160,  maxLvl: 189,  icon: "🏅", title: "Kandidat Cendekia",        subtitle: "Scholar Candidate",      perk: "+1.850 Koin & +2 Perisai Streak",                           bonusCoins: 1850,  bonusShields: 2, vipDays: 0 },
    { minLvl: 190,  maxLvl: 219,  icon: "🎖️", title: "Peraih Kehormatan",        subtitle: "Honors Fellow",          perk: "+2.150 Koin & +2 Perisai Streak",                           bonusCoins: 2150,  bonusShields: 2, vipDays: 0 },
    { minLvl: 220,  maxLvl: 259,  icon: "🌟", title: "Cendekiawan Muda",         subtitle: "Junior Laureate",        perk: "+2.500 Koin & +2 Perisai Streak",                           bonusCoins: 2500,  bonusShields: 2, vipDays: 0 },
    { minLvl: 260,  maxLvl: 299,  icon: "🔭", title: "Peneliti Mandiri",         subtitle: "Independent Researcher", perk: "+3.000 Koin & +2 Perisai Streak",                           bonusCoins: 3000,  bonusShields: 2, vipDays: 0 },
    { minLvl: 300,  maxLvl: 339,  icon: "⚡", title: "Pemikir Kritis",           subtitle: "Critical Thinker",       perk: "+3.500 Koin & +2 Perisai Streak",                           bonusCoins: 3500,  bonusShields: 2, vipDays: 0 },
    { minLvl: 340,  maxLvl: 379,  icon: "🏛️", title: "Arsitek Pengetahuan",      subtitle: "Knowledge Architect",    perk: "+4.200 Koin & +2 Perisai Streak",                           bonusCoins: 4200,  bonusShields: 2, vipDays: 0 },
    { minLvl: 380,  maxLvl: 419,  icon: "🔥", title: "Master Analis",            subtitle: "Master Analyst",         perk: "+5.000 Koin & +2 Perisai Streak",                           bonusCoins: 5000,  bonusShields: 2, vipDays: 0 },
    { minLvl: 420,  maxLvl: 459,  icon: "🛡️", title: "Ksatria Literasi",         subtitle: "Literacy Vanguard",      perk: "+6.000 Koin & +3 Perisai Streak",                           bonusCoins: 6000,  bonusShields: 3, vipDays: 0 },
    { minLvl: 460,  maxLvl: 499,  icon: "🎓", title: "Sarjana Utama",            subtitle: "Senior Fellow",          perk: "+7.000 Koin & +3 Perisai Streak",                           bonusCoins: 7000,  bonusShields: 3, vipDays: 0 },
    { minLvl: 500,  maxLvl: 549,  icon: "🏆", title: "Mahaguru Belajar",         subtitle: "Grand Scholar",          perk: "Scholar VIP 3 Bulan (90 Hari) + 8.000 Koin + 3 Perisai",    bonusCoins: 8000,  bonusShields: 3, vipDays: 90 },
    { minLvl: 550,  maxLvl: 599,  icon: "📜", title: "Pujangga Cendekia",        subtitle: "Master of Letters",      perk: "+8.800 Koin & +3 Perisai Streak",                           bonusCoins: 8800,  bonusShields: 3, vipDays: 0 },
    { minLvl: 600,  maxLvl: 659,  icon: "💎", title: "Profesor Muda",            subtitle: "Associate Professor",    perk: "+9.800 Koin & +3 Perisai Streak",                           bonusCoins: 9800,  bonusShields: 3, vipDays: 0 },
    { minLvl: 660,  maxLvl: 719,  icon: "🧭", title: "Navigator Ilmu",           subtitle: "Navigator of Wisdom",    perk: "+11.000 Koin & +3 Perisai Streak",                          bonusCoins: 11000, bonusShields: 3, vipDays: 0 },
    { minLvl: 720,  maxLvl: 789,  icon: "🌌", title: "Begawan Akademik",         subtitle: "Sage of Academia",       perk: "+12.500 Koin & +4 Perisai Streak",                          bonusCoins: 12500, bonusShields: 4, vipDays: 0 },
    { minLvl: 790,  maxLvl: 859,  icon: "⚜️", title: "Legenda Akademik",         subtitle: "Academic Legend",        perk: "+14.000 Koin & +4 Perisai Streak",                          bonusCoins: 14000, bonusShields: 4, vipDays: 0 },
    { minLvl: 860,  maxLvl: 929,  icon: "🐉", title: "Adipati Cendekia",         subtitle: "Archduke of Wisdom",     perk: "+16.000 Koin & +4 Perisai Streak",                          bonusCoins: 16000, bonusShields: 4, vipDays: 0 },
    { minLvl: 930,  maxLvl: 999,  icon: "🌠", title: "Maharaja Literasi",        subtitle: "Emperor of Knowledge",   perk: "+18.000 Koin & +4 Perisai Streak",                          bonusCoins: 18000, bonusShields: 4, vipDays: 0 },
    { minLvl: 1000, maxLvl: 1000, icon: "👑", title: "Grandmaster Nation Study", subtitle: "Supreme Grandmaster",    perk: "Scholar VIP 6 Bulan (180 Hari) + 20.000 Koin + 5 Perisai",  bonusCoins: 20000, bonusShields: 5, vipDays: 180 },
  ];

  const MISSION_DEFS = [
    { id: "quiz_20", title: "🎯 Maraton 20 Soal Kuis Akurat", desc: "Jawab & selesaikan minimal 20 soal kuis latihan hari ini", target: 20, xp: 60, coins: 20 },
    { id: "fc_30", title: "🗂️ Hafalan Intensif 30 Flashcard", desc: "Pelajari dan balik minimal 30 kartu flashcard", target: 30, xp: 50, coins: 18 },
    { id: "pomo_3", title: "🍅 Fokus Mendalam 3 Sesi (75 Menit)", desc: "Selesaikan minimal 3 sesi penuh timer fokus Pomodoro", target: 3, xp: 85, coins: 30 },
    { id: "tool_3", title: "📚 Produksi 3 Materi Belajar AI", desc: "Buat minimal 3 rangkuman/slide/infografik/kuis dari sumber PDF", target: 3, xp: 55, coins: 18 },
    { id: "chat_10", title: "💬 Diskusi Kritis 10x Tutor AI", desc: "Ajukan minimal 10 pertanyaan mendalam ke Tutor AI hari ini", target: 10, xp: 45, coins: 15 },
    { id: "folder_2", title: "📖 Eksplorasi 2 Folder Study Berbeda", desc: "Buka dan pelajari materi di minimal 2 Folder Study berbeda hari ini", target: 2, xp: 40, coins: 12 },
  ];

  let roadmapPage = null;

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function getTodayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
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
    el._t = setTimeout(() => { el.style.opacity = "0"; }, 3200);
  }

  function getXpNeededForNextLevel(level) {
    const lvl = Math.max(1, Math.min(MAX_LEVEL, Number(level) || 1));
    return Math.round(120 + lvl * 1.15);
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
    let idx = 0;
    for (let i = 0; i < RANK_TIERS.length; i++) {
      if (lvl >= RANK_TIERS[i].minLvl && lvl <= RANK_TIERS[i].maxLvl) {
        idx = i;
        break;
      }
    }
    return {
      current: RANK_TIERS[idx],
      next: idx + 1 < RANK_TIERS.length ? RANK_TIERS[idx + 1] : null,
      index: idx,
    };
  }

  function getProfileSafe() {
    try { return JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}"); } catch (_) { return {}; }
  }

  function saveProfileSafe(p) {
    try { localStorage.setItem(PROFILE_KEY, JSON.stringify(p)); } catch (_) {}
  }

  function getClaimedSet() {
    const set = new Set();
    try {
      const arr = JSON.parse(localStorage.getItem(CLAIMS_KEY) || "[]");
      if (Array.isArray(arr)) arr.forEach(n => { if (Number(n) > 0) set.add(Number(n)); });
    } catch (_) {}
    try {
      const p = getProfileSafe();
      if (Array.isArray(p.claimedLevels)) {
        p.claimedLevels.forEach(n => { if (Number(n) > 0) set.add(Number(n)); });
      }
    } catch (_) {}
    return set;
  }

  function saveClaimedSet(set) {
    const sorted = Array.from(set).filter(n => n > 0).sort((a, b) => a - b);
    try { localStorage.setItem(CLAIMS_KEY, JSON.stringify(sorted)); } catch (_) {}
    const p = getProfileSafe();
    p.claimedLevels = sorted;
    saveProfileSafe(p);
    return sorted;
  }

  function getDailyCap() {
    const today = getTodayISO();
    try {
      const raw = JSON.parse(localStorage.getItem(DAILY_CAP_KEY) || "{}");
      if (raw.date === today) {
        return { date: today, xp: Number(raw.xp) || 0, coins: Number(raw.coins) || 0 };
      }
    } catch (_) {}
    return { date: today, xp: 0, coins: 0 };
  }

  function saveDailyCap(cap) {
    try { localStorage.setItem(DAILY_CAP_KEY, JSON.stringify(cap)); } catch (_) {}
  }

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
    try { localStorage.setItem(HARD_MISSIONS_KEY, JSON.stringify(st)); } catch (_) {}
  }

  // Definisi hadiah eksplisit & lengkap untuk setiap level 1 sampai 1.000
  function getLevelRewardDefinition(lvl) {
    const levelNum = Math.max(1, Math.min(MAX_LEVEL, Number(lvl) || 1));
    const milestone = RANK_TIERS.find(r => r.minLvl === levelNum && r.minLvl > 1);
    if (milestone) {
      return {
        level: levelNum,
        isMega: true,
        badge: `${milestone.icon} PROMOSI RANK Lv.${levelNum}: ${milestone.title}`,
        desc: `Gelar "${milestone.title}" (${milestone.subtitle}) • ${milestone.perk}`,
        coins: milestone.bonusCoins,
        vipDays: milestone.vipDays,
        shields: milestone.bonusShields,
        title: milestone.title,
      };
    }

    const coins = 50 + levelNum * 5;
    if (levelNum % 25 === 0) {
      return {
        level: levelNum,
        isMega: false,
        badge: `+${coins.toLocaleString("id-ID")} Koin Study + 1x Perisai Streak 🛡️`,
        desc: `Hadiah kenaikan Level ${levelNum} + perlindungan streak`,
        coins,
        vipDays: 0,
        shields: 1,
        title: "",
      };
    }

    return {
      level: levelNum,
      isMega: false,
      badge: `+${coins.toLocaleString("id-ID")} Koin Study`,
      desc: `Hadiah kenaikan Level ${levelNum} untuk ditukar di Toko Hadiah`,
      coins,
      vipDays: 0,
      shields: 0,
      title: "",
    };
  }

  function claimLevelReward1000(lvl) {
    const p = getProfileSafe();
    const st = computeLevelStateFromXP(p.xp || 0);
    if (lvl > st.level) {
      toast(`🔒 Capai Level ${lvl} terlebih dahulu untuk membuka hadiah ini!`);
      return;
    }
    const set = getClaimedSet();
    if (set.has(lvl)) return;

    const def = getLevelRewardDefinition(lvl);
    set.add(lvl);
    saveClaimedSet(set);

    const rankInfo = getRankInfoForLevel(st.level);
    p.level = st.level;
    p.title = rankInfo.current.title;
    p.coins = (Number(p.coins) || 0) + def.coins;
    if (def.shields > 0) p.streakShields = (Number(p.streakShields) || 0) + def.shields;
    if (def.vipDays > 0) {
      const now = Date.now();
      const base = p.vipUntil && new Date(p.vipUntil).getTime() > now ? new Date(p.vipUntil).getTime() : now;
      p.vipUntil = new Date(base + def.vipDays * 86400000).toISOString();
    }
    saveProfileSafe(p);

    toast(
      def.vipDays > 0
        ? `🎉 Hadiah Lv.${lvl} diklaim: Scholar VIP ${def.vipDays} Hari + ${def.coins.toLocaleString("id-ID")} Koin!`
        : `🎁 Hadiah Lv.${lvl} diklaim: +${def.coins.toLocaleString("id-ID")} Koin${def.shields ? ` & +${def.shields} Perisai Streak` : ""}!`
    );
    renderLevelCard(true);
  }

  function replaceLeaf100With1000() {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent || parent.offsetParent === null) continue;
      if (parent.closest("#ns-level-1000-card, #ns-hard-missions-card, #ns-rank-25-card, #ns-rank-modal, script, style")) continue;
      const val = node.nodeValue || "";
      if (!/\b100\b/.test(val)) continue;
      if (/level|jalur|rank|vip|xp|hadiah|tantangan|progres|target/i.test(val) || /\/\s*100\b/.test(val)) {
        node.nodeValue = val.replace(/\b100\b/g, "1.000");
      }
    }
  }

  function findSmallCardByText(root, regex) {
    if (!root) return null;
    const els = root.querySelectorAll("h1, h2, h3, h4, p, span, div");
    for (const el of els) {
      if (el.offsetParent === null) continue;
      if (el.closest("#ns-level-1000-card, #ns-hard-missions-card, #ns-rank-25-card, #ns-rank-modal")) continue;
      if (el.children.length > 2) continue;
      const t = (el.textContent || "").trim();
      if (!t || t.length > 90 || !regex.test(t)) continue;

      let curr = el;
      for (let d = 0; d < 5 && curr && curr !== root && curr !== document.body; d++) {
        const boxText = curr.textContent || "";
        if (boxText.length > 1500) break;
        if (curr.querySelector("nav")) break;
        if (/Toko\s+Penukaran|Sertifikat|Sinkronisasi|Cadangkan|Keluar/i.test(boxText) && boxText.length > 500) break;

        if (curr.tagName === "DIV" && /rounded|border|shadow/i.test(curr.className || "")) {
          return curr;
        }
        curr = curr.parentElement;
      }
    }
    return null;
  }

  function buildLevelCardHTML(p, st, rankInfo, claimedSet) {
    const totalPages = Math.ceil(MAX_LEVEL / PER_PAGE);
    if (roadmapPage === null) {
      let target = st.level;
      for (let l = 1; l <= st.level; l++) {
        if (!claimedSet.has(l)) { target = l; break; }
      }
      roadmapPage = Math.max(1, Math.min(totalPages, Math.ceil(target / PER_PAGE)));
    }
    roadmapPage = Math.max(1, Math.min(totalPages, Number(roadmapPage) || 1));

    const vipActive = Boolean(p.vipUntil && new Date(p.vipUntil).getTime() > Date.now());
    const streakDays = Number(p.streak) || Number(p.streakDays) || 2;
    const shields = Number(p.streakShields) || Number(p.shields) || 6;

    const nextRankHtml = rankInfo.next
      ? `Rank Berikutnya: <strong>${rankInfo.next.icon} ${esc(rankInfo.next.title)}</strong> di <strong>Lv. ${rankInfo.next.minLvl}</strong> (kurang ${rankInfo.next.minLvl - st.level} level)`
      : `👑 Kamu telah mencapai <strong>Rank Tertinggi Level 1.000!</strong>`;

    const startLvl = (roadmapPage - 1) * PER_PAGE + 1;
    const endLvl = Math.min(MAX_LEVEL, startLvl + PER_PAGE - 1);
    let listHtml = "";

    for (let lvl = startLvl; lvl <= endLvl; lvl++) {
      const def = getLevelRewardDefinition(lvl);
      const isClaimed = claimedSet.has(lvl);
      const isUnlocked = st.level >= lvl;

      const btnHtml = isClaimed
        ? `<button type="button" disabled class="px-3 py-1.5 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold shrink-0">✓ Diklaim</button>`
        : isUnlocked
        ? `<button type="button" data-claim-lvl1000="${lvl}" class="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold shrink-0">Klaim Hadiah</button>`
        : `<span class="px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-[#16221D] text-gray-500 dark:text-gray-400 text-[11px] font-bold shrink-0">🔒 Lv.${lvl}</span>`;

      const rowCls = def.isMega
        ? "bg-amber-50/90 dark:bg-amber-950/25 border-amber-300 dark:border-amber-700/60"
        : "bg-[#F8FAF8] dark:bg-[#0D1512] border-gray-200 dark:border-[#263A32]";

      listHtml += `
        <div class="p-3 rounded-xl border ${rowCls} flex items-center justify-between gap-2.5">
          <div class="min-w-0 space-y-0.5">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="px-2 py-0.5 rounded-md text-[11px] font-extrabold ${def.isMega ? "bg-amber-500 text-white" : "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300"}">Lv. ${lvl}</span>
              <span class="text-xs font-extrabold">${esc(def.badge)}</span>
            </div>
            <p class="text-[11px] opacity-75">${esc(def.desc)}</p>
          </div>
          ${btnHtml}
        </div>
      `;
    }

    return `
      <div class="space-y-3.5">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="text-base sm:text-lg font-extrabold text-[#1B4332] dark:text-emerald-400">🎖️ Level ${st.level} / 1.000</span>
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

        <div class="space-y-1.5">
          <div class="w-full h-2.5 rounded-full bg-gray-200 dark:bg-[#0D1512] overflow-hidden">
            <div class="h-full bg-gradient-to-r from-[#1B4332] to-amber-500 transition-all duration-300" style="width:${st.pct}%"></div>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
            <span class="opacity-80">${nextRankHtml}</span>
            <button type="button" id="ns-open-rank-modal-btn" class="px-2.5 py-1 rounded-lg bg-[#1B4332] text-white text-[11px] font-extrabold">
              🏅 25 Rank & Gelar
            </button>
          </div>
        </div>

        <div class="pt-3 border-t border-gray-200 dark:border-[#263A32] space-y-2.5">
          <div>
            <h4 class="text-xs sm:text-sm font-extrabold">🏆 Jalur 1.000 Level & Hadiah Besar</h4>
            <p class="text-[11px] opacity-75">Hadiah tersedia di tiap level 1–1.000 (${totalPages} Halaman) • Lv. 500 = <strong>VIP 3 Bulan</strong> • Lv. 1.000 = <strong>VIP 6 Bulan</strong></p>
          </div>

          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" id="ns-rm-prev" class="px-2.5 py-1 rounded-lg border border-gray-300 dark:border-[#263A32] text-xs font-bold">←</button>
            <span class="px-2.5 py-1 rounded-lg bg-[#F4F7F4] dark:bg-[#0D1512] text-xs font-extrabold">Hal. ${roadmapPage}/${totalPages}</span>
            <button type="button" id="ns-rm-next" class="px-2.5 py-1 rounded-lg border border-gray-300 dark:border-[#263A32] text-xs font-bold">→</button>
            <button type="button" data-jump-lvl="${st.level}" class="px-2.5 py-1 rounded-lg bg-[#1B4332] text-white text-[11px] font-bold">📍 Lv.${st.level}</button>
            <button type="button" data-jump-lvl="500" class="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 text-[11px] font-extrabold">Lv.500</button>
            <button type="button" data-jump-lvl="1000" class="px-2.5 py-1 rounded-lg bg-amber-500 text-white text-[11px] font-extrabold">Lv.1.000 ⏭️</button>
          </div>

          <div class="space-y-2">${listHtml}</div>
        </div>
      </div>
    `;
  }

  function buildHardMissionsHTML(missionState, cap) {
    const rows = MISSION_DEFS.map(m => {
      const cur = Math.min(m.target, Number(missionState.progress[m.id]) || 0);
      const pct = Math.round((cur / m.target) * 100);
      const isDone = cur >= m.target;
      const isClaimed = Boolean(missionState.claimed[m.id]);

      const btn = isClaimed
        ? `<span class="px-3 py-1 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold shrink-0">✓ Selesai</span>`
        : isDone
        ? `<button type="button" data-claim-hard-mission="${m.id}" class="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-extrabold shrink-0">Klaim +${m.xp} XP</button>`
        : `<span class="px-2.5 py-1 rounded-xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] text-[11px] font-extrabold shrink-0">${cur}/${m.target}</span>`;

      return `
        <div class="p-3 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200/80 dark:border-[#263A32] space-y-2">
          <div class="flex items-start justify-between gap-2.5">
            <div class="min-w-0 flex-1">
              <div class="text-xs font-extrabold">${esc(m.title)}</div>
              <div class="text-[11px] opacity-75">${esc(m.desc)}</div>
              <div class="text-[10px] font-bold text-amber-600 dark:text-amber-400 mt-0.5">Hadiah: +${m.xp} XP & +${m.coins} Koin</div>
            </div>
            ${btn}
          </div>
          <div class="w-full h-1.5 rounded-full bg-gray-200 dark:bg-[#1E2E27] overflow-hidden">
            <div class="h-full bg-[#1B4332] dark:bg-emerald-500 transition-all" style="width:${pct}%"></div>
          </div>
        </div>
      `;
    }).join("");

    return `
      <div class="space-y-3">
        <div>
          <div class="flex items-center gap-1.5">
            <h3 class="text-sm font-extrabold">🔥 Misi & Tantangan Harian (6 Misi Sulit)</h3>
            <span class="px-2 py-0.5 rounded-md bg-red-600 text-white text-[10px] font-extrabold">HARD MODE</span>
          </div>
          <p class="text-[11px] opacity-75 mt-0.5">Batas Perolehan Hari Ini: <strong>${cap.xp}/${DAILY_XP_CAP} XP</strong> • <strong>${cap.coins}/${DAILY_COIN_CAP} Koin</strong></p>
        </div>
        <div class="space-y-2.5">${rows}</div>
      </div>
    `;
  }

  function build25RanksHTML(st, rankInfo, scrollable = false) {
    const items = RANK_TIERS.map(tier => {
      const isCur = st.level >= tier.minLvl && st.level <= tier.maxLvl;
      const isUnl = st.level >= tier.minLvl;
      const rangeStr = tier.minLvl === tier.maxLvl ? `Lv. ${tier.minLvl}` : `Lv. ${tier.minLvl} – ${tier.maxLvl}`;
      const badge = isCur
        ? `<span class="px-2.5 py-1 rounded-xl bg-amber-500 text-white text-[11px] font-extrabold shrink-0">⭐ Rank Aktif</span>`
        : isUnl
        ? `<span class="px-2.5 py-1 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold shrink-0">✓ Tercapai</span>`
        : `<span class="px-2.5 py-1 rounded-xl bg-gray-100 dark:bg-[#16221D] text-gray-500 dark:text-gray-400 text-[11px] font-bold shrink-0">🔒 Lv.${tier.minLvl}</span>`;

      const cls = isCur
        ? "bg-amber-50/90 dark:bg-amber-950/30 border-amber-400 dark:border-amber-600"
        : isUnl
        ? "bg-[#F4F7F4] dark:bg-[#0D1512] border-emerald-200 dark:border-emerald-900/50"
        : "bg-[#F8FAF8] dark:bg-[#0D1512] border-gray-200 dark:border-[#263A32]";

      return `
        <div class="p-3 rounded-xl border ${cls} flex items-center justify-between gap-2.5">
          <div class="min-w-0 space-y-0.5">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-[#1B4332] text-white">${rangeStr}</span>
              <span class="text-xs font-extrabold">${tier.icon} ${esc(tier.title)}</span>
              <span class="text-[10px] opacity-65 italic">(${esc(tier.subtitle)})</span>
            </div>
            <p class="text-[11px] opacity-80">${esc(tier.perk)}</p>
          </div>
          ${badge}
        </div>
      `;
    }).join("");

    return `
      <div class="space-y-3">
        <div>
          <h3 class="text-sm sm:text-base font-extrabold">🏅 25 Tingkatan Rank & Gelar Akademik (Lv. 1 – 1.000)</h3>
          <p class="text-[11px] opacity-75">Gelar Aktifmu: <strong>${rankInfo.current.icon} ${esc(rankInfo.current.title)} (Lv. ${st.level}/1.000)</strong></p>
        </div>
        <div class="space-y-2 ${scrollable ? "max-h-[62vh] overflow-y-auto pr-1" : ""}">${items}</div>
      </div>
    `;
  }

  function open25RanksModal() {
    const p = getProfileSafe();
    const st = computeLevelStateFromXP(p.xp || 0);
    const rankInfo = getRankInfoForLevel(st.level);
    let modal = document.getElementById("ns-rank-modal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "ns-rank-modal";
      modal.className = "fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-black/60";
      document.body.appendChild(modal);
    }
    modal.classList.remove("hidden");
    modal.innerHTML = `
      <div class="w-full max-w-lg rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-4 shadow-2xl space-y-3">
        ${build25RanksHTML(st, rankInfo, true)}
        <div class="pt-2 border-t border-gray-200 dark:border-[#263A32] flex justify-end">
          <button type="button" id="ns-close-rank-modal-btn" class="px-4 py-2 rounded-xl bg-[#1B4332] text-white text-xs font-extrabold">Tutup</button>
        </div>
      </div>
    `;
  }

  function renderLevelCard(force = false) {
    const levelCard = document.getElementById("ns-level-1000-card");
    if (!levelCard || levelCard.style.display === "none") return;
    const p = getProfileSafe();
    const st = computeLevelStateFromXP(p.xp || 0);
    const rankInfo = getRankInfoForLevel(st.level);
    const claimedSet = getClaimedSet();
    const html = buildLevelCardHTML(p, st, rankInfo, claimedSet);
    if (force || levelCard.dataset.rendered !== html) {
      levelCard.dataset.rendered = html;
      levelCard.innerHTML = html;
    }
  }

  function syncProfileUI() {
    const p = getProfileSafe();
    const st = computeLevelStateFromXP(p.xp || 0);
    const rankInfo = getRankInfoForLevel(st.level);
    const claimedSet = getClaimedSet();
    const cap = getDailyCap();
    const mState = getMissionState();

    const hx = document.getElementById("home-xp");
    const hl = document.getElementById("home-level");
    if (hx) hx.textContent = `${(p.xp || 0).toLocaleString("id-ID")} XP`;
    if (hl) hl.textContent = `Lv. ${st.level}/1.000`;

    const oldChallenge = findSmallCardByText(document.body, /^Tantangan\s+Belajar|^Level\s+\d+\s*\/\s*(100|500|1\.?000)/i);
    const oldRoadmap = findSmallCardByText(document.body, /^Jalur\s+(100|500|1\.?000)\s+Level/i);
    const oldMissions = findSmallCardByText(document.body, /^Misi\s*&\s*Tantangan\s+Harian|^Misi\s+Harian/i);
    const oldRankCard = findSmallCardByText(document.body, /^Tingkatan\s+Rank|^Daftar\s+Rank|^Sistem\s+Rank/i);

    let levelCard = document.getElementById("ns-level-1000-card");
    if (oldChallenge && oldChallenge.parentElement) {
      if (oldRoadmap) oldRoadmap.style.display = "none";
      if (!levelCard) {
        levelCard = document.createElement("div");
        levelCard.id = "ns-level-1000-card";
        levelCard.className = "w-full my-3 p-4 rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] shadow-2xs";
        oldChallenge.insertAdjacentElement("afterend", levelCard);
      }
      oldChallenge.style.display = "none";
      levelCard.style.display = "";
      renderLevelCard(false);
    } else if (levelCard) {
      levelCard.style.display = "none";
    }

    let missionCard = document.getElementById("ns-hard-missions-card");
    if (oldMissions && oldMissions.parentElement) {
      if (!missionCard) {
        missionCard = document.createElement("div");
        missionCard.id = "ns-hard-missions-card";
        missionCard.className = "w-full my-3 p-4 rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] shadow-2xs";
        oldMissions.insertAdjacentElement("afterend", missionCard);
      }
      oldMissions.style.display = "none";
      missionCard.style.display = "";
      const nextMHtml = buildHardMissionsHTML(mState, cap);
      if (missionCard.dataset.rendered !== nextMHtml) {
        missionCard.dataset.rendered = nextMHtml;
        missionCard.innerHTML = nextMHtml;
      }
    } else if (missionCard) {
      missionCard.style.display = "none";
    }

    let rankCard = document.getElementById("ns-rank-25-card");
    if (oldRankCard && oldRankCard.parentElement) {
      if (!rankCard) {
        rankCard = document.createElement("div");
        rankCard.id = "ns-rank-25-card";
        rankCard.className = "w-full my-3 p-4 rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] shadow-2xs";
        oldRankCard.insertAdjacentElement("afterend", rankCard);
      }
      oldRankCard.style.display = "none";
      rankCard.style.display = "";
      const nextRHtml = build25RanksHTML(st, rankInfo, false);
      if (rankCard.dataset.rendered !== nextRHtml) {
        rankCard.dataset.rendered = nextRHtml;
        rankCard.innerHTML = nextRHtml;
      }
    } else if (rankCard) {
      rankCard.style.display = "none";
    }

    replaceLeaf100With1000();
  }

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
    const claimLvlBtn = e.target.closest("[data-claim-lvl1000]");
    if (claimLvlBtn) {
      e.preventDefault();
      claimLevelReward1000(Number(claimLvlBtn.getAttribute("data-claim-lvl1000")));
      return;
    }
    if (e.target.closest("#ns-rm-prev")) {
      roadmapPage = Math.max(1, (roadmapPage || 1) - 1);
      renderLevelCard(true);
      return;
    }
    if (e.target.closest("#ns-rm-next")) {
      roadmapPage = Math.min(Math.ceil(MAX_LEVEL / PER_PAGE), (roadmapPage || 1) + 1);
      renderLevelCard(true);
      return;
    }
    const jumpBtn = e.target.closest("[data-jump-lvl]");
    if (jumpBtn) {
      const target = Number(jumpBtn.getAttribute("data-jump-lvl")) || 1;
      roadmapPage = Math.max(1, Math.min(Math.ceil(MAX_LEVEL / PER_PAGE), Math.ceil(target / PER_PAGE)));
      renderLevelCard(true);
      return;
    }
    const claimM = e.target.closest("[data-claim-hard-mission]");
    if (claimM) {
      const mId = claimM.getAttribute("data-claim-hard-mission");
      const def = MISSION_DEFS.find(x => x.id === mId);
      const stM = getMissionState();
      if (!def || stM.claimed[mId] || (Number(stM.progress[mId]) || 0) < def.target) return;
      stM.claimed[mId] = true;
      saveMissionState(stM);

      const cap = getDailyCap();
      const addXp = Math.min(Math.max(0, DAILY_XP_CAP - cap.xp), def.xp);
      const addCoins = Math.min(Math.max(0, DAILY_COIN_CAP - cap.coins), def.coins);
      cap.xp += addXp;
      cap.coins += addCoins;
      saveDailyCap(cap);

      const p = getProfileSafe();
      p.xp = (Number(p.xp) || 0) + addXp;
      p.coins = (Number(p.coins) || 0) + addCoins;
      saveProfileSafe(p);

      toast(`🏆 Misi Sulit Selesai! +${addXp} XP & +${addCoins} Koin`);
      syncProfileUI();
      return;
    }

    const optBtn = e.target.closest("button, [role='button'], div.cursor-pointer");
    if (optBtn) {
      const txt = (optBtn.textContent || "").trim();
      const stM = getMissionState();
      if (/^[A-D]\.\s+/.test(txt)) {
        stM.progress.quiz_20 = (Number(stM.progress.quiz_20) || 0) + 1;
        saveMissionState(stM);
      } else if (/Ketuk kartu untuk|Berikutnya\s*▶/i.test(txt)) {
        stM.progress.fc_30 = (Number(stM.progress.fc_30) || 0) + 1;
        saveMissionState(stM);
      }
    }

    if (e.target.closest("button, [data-nav-target], nav a")) {
      setTimeout(syncProfileUI, 60);
      setTimeout(syncProfileUI, 240);
    }
  });

  if (document.readyState === "loading") {
    window.addEventListener("DOMContentLoaded", () => {
      syncProfileUI();
      setInterval(syncProfileUI, 1200);
    });
  } else {
    syncProfileUI();
    setInterval(syncProfileUI, 1200);
  }
})();
