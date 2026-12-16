/**
 * Nation Study V.5.0 — Batas Level 1–100 (VIP 1 Bulan di Lv. 100), Hadiah Level Dikurangi, & 6 Misi Sulit
 */
(function () {
  const PROFILE_KEY = "nationStudy_profile";
  const CLAIMS_KEY = "nationStudy_claimedLevels_v5";
  const LEGACY_CLAIMS_KEY = "nationStudy_claimedLevels_backup";
  const DAILY_CAP_KEY = "nationStudy_dailyEarnCap";
  const HARD_MISSIONS_KEY = "nationStudy_hardMissions_v5";

  const MAX_LEVEL = 100;
  const PER_PAGE = 5;
  const DAILY_XP_CAP = 300;
  const DAILY_COIN_CAP = 90;

  const RANK_TIERS = [
    { minLvl: 1,  maxLvl: 9,   icon: "🌱", title: "Perintis Belajar",    subtitle: "Novice Learner",     perk: "Awal perjalanan belajar mandiri",           bonusCoins: 15,  bonusShields: 0, vipDays: 0 },
    { minLvl: 10, maxLvl: 19,  icon: "📖", title: "Pelajar Pemula",      subtitle: "Junior Scholar",     perk: "+25 Koin",                                bonusCoins: 25,  bonusShields: 0, vipDays: 0 },
    { minLvl: 20, maxLvl: 29,  icon: "✏️", title: "Pencatat Tekun",      subtitle: "Diligent Note-Taker",perk: "+35 Koin",                                bonusCoins: 35,  bonusShields: 0, vipDays: 0 },
    { minLvl: 30, maxLvl: 49,  icon: "🧩", title: "Penjelajah Konsep",   subtitle: "Concept Explorer",   perk: "+50 Koin & +1 Perisai Streak",            bonusCoins: 50,  bonusShields: 1, vipDays: 0 },
    { minLvl: 50, maxLvl: 74,  icon: "🎯", title: "Pemburu Akurasi",     subtitle: "Precision Learner",  perk: "+75 Koin & +1 Perisai Streak",            bonusCoins: 75,  bonusShields: 1, vipDays: 0 },
    { minLvl: 75, maxLvl: 99,  icon: "🏅", title: "Kandidat Cendekia",   subtitle: "Scholar Candidate",  perk: "+100 Koin & +1 Perisai Streak",           bonusCoins: 100, bonusShields: 1, vipDays: 0 },
    { minLvl: 100,maxLvl: 100, icon: "👑", title: "Grandmaster Lv.100",  subtitle: "Supreme Scholar",    perk: "Scholar VIP 1 Bulan (30 Hari) + 250 Koin",bonusCoins: 250, bonusShields: 1, vipDays: 30 },
  ];

  // Misi harian dibuat lebih sulit (target tinggi & imbalan terukur)
  const MISSION_DEFS = [
    { id: "quiz_30",   title: "🎯 Maraton 30 Soal Kuis Tanpa Lewat", desc: "Jawab minimal 30 soal kuis latihan hari ini", target: 30, xp: 45, coins: 12 },
    { id: "fc_45",     title: "🗂️ Hafalan Ketat 45 Kartu Flashcard", desc: "Balik & pelajari minimal 45 kartu flashcard hari ini", target: 45, xp: 40, coins: 10 },
    { id: "pomo_4",    title: "🍅 Fokus Berat 4 Sesi Pomodoro", desc: "Selesaikan minimal 4 sesi penuh timer fokus hari ini", target: 4, xp: 60, coins: 18 },
    { id: "tool_4",    title: "📚 Produksi 4 Materi Belajar AI", desc: "Buat minimal 4 rangkuman/slide/infografik/kuis dari materi", target: 4, xp: 40, coins: 12 },
    { id: "chat_15",   title: "💬 Diskusi Mendalam 15x Tutor AI", desc: "Ajukan minimal 15 pertanyaan ke Tutor AI hari ini", target: 15, xp: 35, coins: 10 },
    { id: "folder_3",  title: "📖 Jelajah 3 Folder Mapel Berbeda", desc: "Buka materi di minimal 3 folder berbeda hari ini", target: 3, xp: 30, coins: 8 },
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
    el._t = setTimeout(() => { el.style.opacity = "0"; }, 3000);
  }

  // Kurva XP dibuat sedikit lebih berat agar naik level butuh konsistensi
  function getXpNeededForNextLevel(level) {
    const lvl = Math.max(1, Math.min(MAX_LEVEL, Number(level) || 1));
    return Math.round(160 + lvl * 4);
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
    [CLAIMS_KEY, LEGACY_CLAIMS_KEY].forEach(k => {
      try {
        const arr = JSON.parse(localStorage.getItem(k) || "[]");
        if (Array.isArray(arr)) {
          arr.forEach(n => {
            const num = Number(n);
            if (num >= 1 && num <= MAX_LEVEL) set.add(num);
          });
        }
      } catch (_) {}
    });
    try {
      const p = getProfileSafe();
      if (Array.isArray(p.claimedLevels)) {
        p.claimedLevels.forEach(n => {
          const num = Number(n);
          if (num >= 1 && num <= MAX_LEVEL) set.add(num);
        });
      }
    } catch (_) {}
    return set;
  }

  function saveClaimedSet(set) {
    const sorted = Array.from(set).filter(n => n >= 1 && n <= MAX_LEVEL).sort((a, b) => a - b);
    const json = JSON.stringify(sorted);
    try {
      localStorage.setItem(CLAIMS_KEY, json);
      localStorage.setItem(LEGACY_CLAIMS_KEY, json);
    } catch (_) {}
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

  // Hadiah per level dikurangi; puncak Lv. 100 memberikan VIP 1 Bulan (30 Hari)
  function getLevelRewardDefinition(lvl) {
    const levelNum = Math.max(1, Math.min(MAX_LEVEL, Number(lvl) || 1));
    if (levelNum === 100) {
      return {
        level: 100,
        isMega: true,
        badge: "👑 HADIAH PUNCAK LV.100: SCHOLAR VIP 1 BULAN (30 HARI) + 250 KOIN",
        desc: "Akses VIP 30 Hari penuh + 250 Koin Study",
        coins: 250,
        vipDays: 30,
        shields: 1,
        title: "Grandmaster Lv.100",
      };
    }

    const coins = 8 + Math.floor(levelNum * 0.4);
    if (levelNum % 20 === 0) {
      return {
        level: levelNum,
        isMega: false,
        badge: `+${coins} Koin Study + 1x Perisai Streak 🛡️`,
        desc: `Hadiah kecil Level ${levelNum} + perlindungan streak`,
        coins,
        vipDays: 0,
        shields: 1,
        title: "",
      };
    }

    return {
      level: levelNum,
      isMega: false,
      badge: `+${coins} Koin Study`,
      desc: `Hadiah kenaikan Level ${levelNum}`,
      coins,
      vipDays: 0,
      shields: 0,
      title: "",
    };
  }

  function claimLevelReward100(lvl) {
    const p = getProfileSafe();
    const st = computeLevelStateFromXP(p.xp || 0);
    if (lvl > st.level) {
      toast(`🔒 Capai Level ${lvl} terlebih dahulu untuk mengklaim hadiah ini!`);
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
        ? `🎉 Hadiah Lv.100 diklaim: Scholar VIP 1 Bulan (30 Hari) + ${def.coins} Koin!`
        : `🎁 Hadiah Lv.${lvl} diklaim: +${def.coins} Koin${def.shields ? ` & +${def.shields} Perisai Streak` : ""}!`
    );
    renderLevelCard(true);
  }

  function findSmallCardByText(root, regex) {
    if (!root) return null;
    const els = root.querySelectorAll("h1, h2, h3, h4, p, span, div");
    for (const el of els) {
      if (el.offsetParent === null) continue;
      if (el.closest("#ns-level-100-card, #ns-hard-missions-card")) continue;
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
    const streakDays = Number(p.streak) || Number(p.streakDays) || 1;
    const shields = Number(p.streakShields) || Number(p.shields) || 0;

    const nextRankHtml = rankInfo.next
      ? `Rank Berikutnya: <strong>${rankInfo.next.icon} ${esc(rankInfo.next.title)}</strong> di <strong>Lv. ${rankInfo.next.minLvl}</strong>`
      : `👑 Batas Maksimal Level 100 Tercapai!`;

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
        ? `<button type="button" data-claim-lvl100="${lvl}" class="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold shrink-0">Klaim Hadiah</button>`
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
              <span class="text-base sm:text-lg font-extrabold text-[#1B4332] dark:text-emerald-400">🎖️ Level ${st.level} / 100</span>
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
          <div class="text-[11px] opacity-80">${nextRankHtml}</div>
        </div>

        <div class="pt-3 border-t border-gray-200 dark:border-[#263A32] space-y-2.5">
          <div>
            <h4 class="text-xs sm:text-sm font-extrabold">🏆 Jalur 100 Level & Hadiah Akhir VIP 1 Bulan</h4>
            <p class="text-[11px] opacity-75">Hadiah tiap level kecil • Puncak Lv. 100 = <strong>VIP 1 Bulan (30 Hari)</strong></p>
          </div>

          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" id="ns-rm-prev" class="px-2.5 py-1 rounded-lg border border-gray-300 dark:border-[#263A32] text-xs font-bold">←</button>
            <span class="px-2.5 py-1 rounded-lg bg-[#F4F7F4] dark:bg-[#0D1512] text-xs font-extrabold">Hal. ${roadmapPage}/${totalPages}</span>
            <button type="button" id="ns-rm-next" class="px-2.5 py-1 rounded-lg border border-gray-300 dark:border-[#263A32] text-xs font-bold">→</button>
            <button type="button" data-jump-lvl="${st.level}" class="px-2.5 py-1 rounded-lg bg-[#1B4332] text-white text-[11px] font-bold">📍 Lv.${st.level}</button>
            <button type="button" data-jump-lvl="100" class="px-2.5 py-1 rounded-lg bg-amber-500 text-white text-[11px] font-extrabold">Lv.100 (VIP 1 Bln) ⏭️</button>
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
              <div class="text-[10px] font-bold text-amber-600 dark:text-amber-400 mt-0.5">Imbalan: +${m.xp} XP & +${m.coins} Koin</div>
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
            <h3 class="text-sm font-extrabold">🔥 Misi & Tantangan Harian (Mode Sulit)</h3>
            <span class="px-2 py-0.5 rounded-md bg-red-600 text-white text-[10px] font-extrabold">HARD</span>
          </div>
          <p class="text-[11px] opacity-75 mt-0.5">Batas Harian: <strong>${cap.xp}/${DAILY_XP_CAP} XP</strong> • <strong>${cap.coins}/${DAILY_COIN_CAP} Koin</strong></p>
        </div>
        <div class="space-y-2.5">${rows}</div>
      </div>
    `;
  }

  function renderLevelCard(force = false) {
    const levelCard = document.getElementById("ns-level-100-card");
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
    const cap = getDailyCap();
    const mState = getMissionState();

    const hx = document.getElementById("home-xp");
    const hl = document.getElementById("home-level");
    if (hx) hx.textContent = `${(p.xp || 0).toLocaleString("id-ID")} XP`;
    if (hl) hl.textContent = `Lv. ${st.level}/100`;

    const oldChallenge = findSmallCardByText(document.body, /^Tantangan\s+Belajar|^Level\s+\d+\s*\/\s*100/i);
    const oldRoadmap = findSmallCardByText(document.body, /^Jalur\s+100\s+Level/i);
    const oldMissions = findSmallCardByText(document.body, /^Misi\s*&\s*Tantangan\s+Harian|^Misi\s+Harian/i);

    let levelCard = document.getElementById("ns-level-100-card");
    if (oldChallenge && oldChallenge.parentElement) {
      if (oldRoadmap) oldRoadmap.style.display = "none";
      if (!levelCard) {
        levelCard = document.createElement("div");
        levelCard.id = "ns-level-100-card";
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
  }

  document.addEventListener("click", function (e) {
    const claimLvlBtn = e.target.closest("[data-claim-lvl100]");
    if (claimLvlBtn) {
      e.preventDefault();
      claimLevelReward100(Number(claimLvlBtn.getAttribute("data-claim-lvl100")));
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
        stM.progress.quiz_30 = (Number(stM.progress.quiz_30) || 0) + 1;
        saveMissionState(stM);
      } else if (/Ketuk kartu untuk|Berikutnya\s*▶/i.test(txt)) {
        stM.progress.fc_45 = (Number(stM.progress.fc_45) || 0) + 1;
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
