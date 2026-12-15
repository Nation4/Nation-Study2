/**
 * Nation Study V.2 — Gamifikasi, Toko, Sub-Halaman Profil & Perbaikan Sync/Auth (v2-profile.js)
 * - Auto-Mount Observer: Otomatis memasang fitur baru begitu v2-core.js / app.js selesai merender
 * - Anti-Reset Misi & Progress: Mengunci centang misi & melindungi data koin/level dari timpaan sync lama
 * - Anti-Flicker Login: Menahan tampilan akun saat refresh selama Firebase memverifikasi sesi
 * - Reset Misi Harian pukul 00:00, Navigasi Level 2-20, Toko Hadiah (Maks 1.000 Koin), & Hub Beranda
 */

(function () {
  const PROFILE_KEY = "nationStudy_profile";
  const FOLDERS_KEY = "nationStudy_folders";
  const QUOTA_KEY = "nationStudy_aiQuota";
  const CHECKED_QUESTS_KEY = "nationStudy_checkedQuests";
  const AUTH_HINT_KEY = "nationStudy_authHint";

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
    levelPage: 0,
    lastDateStr: "",
    countdownTimer: null,
    isRenderingProfile: false,
  };

  function esc(str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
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
  // 0. PERLINDUNGAN DATA LOKAL & PENGUNCI CENTANG MISI SAAT REFRESH
  // =========================================================================
  function getCheckedQuestsMap() {
    try {
      const raw = JSON.parse(localStorage.getItem(CHECKED_QUESTS_KEY) || "{}");
      if (raw.date === getTodayISO() && raw.items) return raw.items;
    } catch (_) {}
    return {};
  }

  function setCheckedQuestState(questKey, isChecked) {
    const today = getTodayISO();
    const current = getCheckedQuestsMap();
    if (isChecked) current[questKey] = true;
    else delete current[questKey];
    localStorage.setItem(CHECKED_QUESTS_KEY, JSON.stringify({ date: today, items: current }));
  }

  function restoreLegacyCheckboxes() {
    const map = getCheckedQuestsMap();
    document.querySelectorAll('input[type="checkbox"]').forEach((cb, idx) => {
      if (cb.closest("#settings-modal") || cb.closest("#ns-crop-modal")) return;
      const labelText = (cb.closest("label, div, li")?.textContent || "").trim().slice(0, 50);
      const qKey = cb.id || `cb_${idx}_${labelText}`;
      cb.dataset.v2QuestKey = qKey;
      if (map[qKey] && !cb.checked) {
        cb.checked = true;
        const row = cb.closest("label, div, li");
        if (row) row.classList.add("opacity-75");
      }
    });
  }

  // Cegah v2-social.js menimpa progres gamifikasi terbaru dengan data cloud yang lebih lama
  function mergeProfileSafely(localP, incomingP) {
    if (!localP || typeof localP !== "object") return incomingP;
    if (!incomingP || typeof incomingP !== "object") return localP;

    const merged = { ...localP, ...incomingP };
    merged.xp = Math.max(Number(localP.xp) || 0, Number(incomingP.xp) || 0);
    merged.lifetimeXp = Math.max(Number(localP.lifetimeXp) || 0, Number(incomingP.lifetimeXp) || 0, merged.xp);
    merged.coins = Math.max(Number(localP.coins) || 0, Number(incomingP.coins) || 0);
    merged.streak = Math.max(Number(localP.streak) || 1, Number(incomingP.streak) || 1);
    merged.streakShields = Math.max(Number(localP.streakShields) || 0, Number(incomingP.streakShields) || 0);

    merged.checkInDates = Array.from(new Set([...(localP.checkInDates || []), ...(incomingP.checkInDates || [])]));
    merged.claimedMilestones = Array.from(new Set([...(localP.claimedMilestones || []), ...(incomingP.claimedMilestones || [])]));
    merged.claimedLevels = Array.from(new Set([...(localP.claimedLevels || []), ...(incomingP.claimedLevels || [])]));
    merged.ownedFrames = Array.from(new Set(["none", ...(localP.ownedFrames || []), ...(incomingP.ownedFrames || [])]));
    merged.ownedTitles = Array.from(new Set(["default", ...(localP.ownedTitles || []), ...(incomingP.ownedTitles || [])]));

    if (localP.dailyDate === getTodayISO()) {
      merged.dailyDate = localP.dailyDate;
      merged.dailyClaimed = Array.from(new Set([...(localP.dailyClaimed || []), ...(incomingP.dailyClaimed || [])]));
    }

    if (localP.vipUntil && (!incomingP.vipUntil || new Date(localP.vipUntil) > new Date(incomingP.vipUntil))) {
      merged.vipUntil = localP.vipUntil;
    }
    if (localP.activeFrame && localP.activeFrame !== "none") merged.activeFrame = localP.activeFrame;
    if (localP.activeTitle && localP.activeTitle !== "default") merged.activeTitle = localP.activeTitle;
    if (localP.avatar && localP.avatar.startsWith("data:")) merged.avatar = localP.avatar;

    return merged;
  }

  function ensureDailyReset(p) {
    const today = getTodayISO();
    if (p.dailyDate !== today) {
      p.dailyDate = today;
      p.dailyClaimed = [];
      p.dailyStats = {
        checkedIn: (p.checkInDates || []).includes(today),
        foldersCreatedToday: 0,
        aiUsedToday: 0,
      };
      return true;
    }
    if (!Array.isArray(p.dailyClaimed)) p.dailyClaimed = [];
    if (!p.dailyStats) p.dailyStats = { checkedIn: false, foldersCreatedToday: 0, aiUsedToday: 0 };
    return false;
  }

  function getProfile() {
    try {
      const raw = localStorage.getItem(PROFILE_KEY);
      const p = raw ? JSON.parse(raw) : {};
      if (!Array.isArray(p.checkInDates)) p.checkInDates = [];
      if (!Array.isArray(p.claimedMilestones)) p.claimedMilestones = [];
      if (!Array.isArray(p.claimedLevels)) p.claimedLevels = [];
      if (!Array.isArray(p.ownedFrames)) p.ownedFrames = ["none"];
      if (!Array.isArray(p.ownedTitles)) p.ownedTitles = ["default"];
      if (!p.activeFrame) p.activeFrame = "none";
      if (!p.activeTitle) p.activeTitle = "default";
      if (typeof p.bio !== "string") p.bio = "Pelajar aktif yang terus bertumbuh setiap hari di Nation Study.";
      if (typeof p.xp !== "number") p.xp = 0;
      if (typeof p.lifetimeXp !== "number") p.lifetimeXp = p.xp;
      if (typeof p.coins !== "number") p.coins = 30;
      if (typeof p.streakShields !== "number") p.streakShields = 0;

      const didReset = ensureDailyReset(p);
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
        xp: 0,
        lifetimeXp: 0,
        coins: 30,
        streak: 1,
        streakShields: 0,
        checkInDates: [],
        claimedMilestones: [],
        claimedLevels: [],
        ownedFrames: ["none"],
        activeFrame: "none",
        ownedTitles: ["default"],
        activeTitle: "default",
        dailyDate: getTodayISO(),
        dailyClaimed: [],
        dailyStats: { checkedIn: false, foldersCreatedToday: 0, aiUsedToday: 0 },
        certSerial: "NS-2026-100001",
      };
    }
  }

  function triggerCloudSyncIfAvailable() {
    try {
      if (typeof window.NS_V2_SOCIAL?.pushProfileToCloud === "function") {
        window.NS_V2_SOCIAL.pushProfileToCloud();
      } else {
        const syncBtn = document.getElementById("v2-cloud-sync-btn");
        if (syncBtn) syncBtn.click();
      }
    } catch (_) {}
  }

  function saveProfile(p) {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
    syncStatsHeader(p);
    renderHomeHub();
    triggerCloudSyncIfAvailable();
  }

  // =========================================================================
  // 0B. ANTI-KEDIP LOGIN SAAT REFRESH (AUTH FLICKER GUARD)
  // =========================================================================
  function preventLoginFlickerOnBoot() {
    try {
      const hintRaw = localStorage.getItem(AUTH_HINT_KEY);
      const p = getProfile();
      const hint = hintRaw ? JSON.parse(hintRaw) : null;
      const displayName = hint?.name || (p.email ? p.name : "");
      if (!displayName) return;

      // Selama 1.8 detik pertama saat Firebase memeriksa IndexedDB, tahan tombol "Masuk / Login"
      const applyGuard = () => {
        document.querySelectorAll("button, a, span").forEach(el => {
          if (el.children.length > 0) return;
          const txt = (el.textContent || "").trim();
          if (/^(masuk\s*\/\s*login|masuk|login)$/i.test(txt)) {
            el.dataset.v2AuthGuarded = "1";
            el.textContent = `👤 ${displayName.split(" ")[0]}`;
          }
        });
      };

      applyGuard();
      const guardInterval = setInterval(applyGuard, 80);
      setTimeout(() => clearInterval(guardInterval), 1800);
    } catch (_) {}
  }

  function setupAuthHintWatcher() {
    const checkFirebaseAuth = () => {
      const auth = window.firebase?.auth?.();
      if (!auth || auth._v2HintAttached) return;
      auth._v2HintAttached = true;
      auth.onAuthStateChanged(user => {
        if (user) {
          const p = getProfile();
          const name = user.displayName || p.name || user.email?.split("@")[0] || "Pelajar";
          localStorage.setItem(AUTH_HINT_KEY, JSON.stringify({ uid: user.uid, name, email: user.email || "" }));
          if (!p.email && user.email) {
            p.email = user.email;
            p.uid = user.uid;
            if (p.name === "Pelajar Nusantara" && user.displayName) p.name = user.displayName;
            localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
          }
        } else {
          localStorage.removeItem(AUTH_HINT_KEY);
        }
      });
    };
    checkFirebaseAuth();
    setTimeout(checkFirebaseAuth, 1000);
    setTimeout(checkFirebaseAuth, 2500);
  }

  // =========================================================================
  // 1. GELAR, BINGKAI & SINKRONISASI HEADER
  // =========================================================================
  function getTitleLabel(titleId, lv) {
    const map = {
      default: getRankTitle(lv),
      seeker: "🔍 Pejuang Ilmu",
      scholar_young: "🎓 Cendekiawan Muda",
      night_owl: "🦉 Penjelajah Malam",
      legend_nusantara: "🏆 Legenda Nusantara",
    };
    return map[titleId] || getRankTitle(lv);
  }

  function getRankTitle(lv) {
    if (lv <= 2) return "Pelajar Pemula";
    if (lv <= 5) return "Penjelajah Ilmu";
    if (lv <= 9) return "Pembelajar Tekun";
    if (lv <= 14) return "Cendekia Utama";
    if (lv <= 19) return "Master Akademik";
    return "Grandmaster Nusantara";
  }

  function applyAvatarFrame(frameId) {
    const targets = [
      document.getElementById("profile-avatar-img"),
      document.getElementById("v2-summary-avatar"),
      document.getElementById("v2-edit-preview-avatar"),
    ];
    targets.forEach(imgEl => {
      if (!imgEl) return;
      if (frameId === "gold") {
        imgEl.style.boxShadow = "0 0 0 3px #D97706, 0 0 16px rgba(217, 119, 6, 0.7)";
      } else if (frameId === "diamond") {
        imgEl.style.boxShadow = "0 0 0 3px #38BDF8, 0 0 18px rgba(56, 189, 248, 0.8)";
      } else if (frameId === "fire") {
        imgEl.style.boxShadow = "0 0 0 3px #EF4444, 0 0 20px rgba(239, 68, 68, 0.85)";
      } else {
        imgEl.style.boxShadow = "";
      }
    });
  }

  function syncStatsHeader(p) {
    const baseXp = Math.max(p.lifetimeXp || 0, p.xp || 0);
    const lv = Math.floor(baseXp / 100) + 1;
    const modXp = baseXp % 100;
    const vip = isVipActive(p);

    const hx = document.getElementById("home-xp");
    const hl = document.getElementById("home-level");
    const hs = document.getElementById("home-streak");
    if (hx) hx.textContent = `${p.xp || 0} XP`;
    if (hl) hl.textContent = `Lv. ${lv}`;
    if (hs) hs.textContent = `${p.streak || 1} Hari`;

    const lvTitle = document.getElementById("profile-level-title");
    const xpTxt = document.getElementById("profile-xp-text");
    const xpBar = document.getElementById("profile-xp-bar");
    const badge = document.getElementById("profile-streak-badge");
    if (lvTitle) {
      lvTitle.textContent = `Level ${lv} — ${getTitleLabel(p.activeTitle, lv)}${vip ? " ⭐ VIP" : ""}`;
    }
    if (xpTxt) xpTxt.textContent = `${modXp} / 100 XP • ✨ ${p.xp || 0} XP Tukar • 🪙 ${p.coins || 0} Koin`;
    if (xpBar) xpBar.style.width = `${modXp}%`;
    if (badge) badge.textContent = `🔥 ${p.streak || 1} Hari Streak${p.streakShields > 0 ? ` • 🛡️ ${p.streakShields}` : ""}`;

    applyAvatarFrame(p.activeFrame);
  }

  window.NationStudyRewards = {
    isVip: () => isVipActive(getProfile()),
    getCoins: () => getProfile().coins || 0,
    mergeProfileSafely,
    addRewards: (xpAdd = 0, coinAdd = 0, reason = "") => {
      const p = getProfile();
      p.xp = (p.xp || 0) + xpAdd;
      p.lifetimeXp = Math.max(p.lifetimeXp || 0, p.xp) + xpAdd;
      p.coins = (p.coins || 0) + coinAdd;
      if (reason.toLowerCase().includes("ai") || reason.toLowerCase().includes("rangkuman") || reason.toLowerCase().includes("kuis")) {
        p.dailyStats.aiUsedToday = (p.dailyStats.aiUsedToday || 0) + 1;
      }
      saveProfile(p);
      renderProfileExtras(true);
      if (reason) toast(`+${xpAdd} XP & +${coinAdd} Koin: ${reason}`);
    },
  };

  // =========================================================================
  // 2. PANGKAS & SELARASKAN FOTO PROFIL (CROPPER CANVAS)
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
  // 3. DATA LEVEL (LV 2 - LV 20), MISI HARIAN (RESET 00:00), PENCAPAIAN & TOKO
  // =========================================================================
  function getAllLevelRewards(currentLv) {
    const list = [
      { level: 2, title: "+40 Koin Study", desc: "Modal awal belanja di Toko Hadiah", coins: 40 },
      { level: 3, title: "1x Perisai Streak 🛡️", desc: "Menjaga streak harian tetap aman 1 hari", shield: 1 },
      { level: 4, title: "+60 Koin Study", desc: "Tabungan koin untuk membuka bingkai & item", coins: 60 },
      { level: 5, title: "Gelar: Pejuang Ilmu 🔍 + 50 Koin", desc: "Gelar profil baru & tambahan 50 Koin", titleUnlock: "seeker", coins: 50 },
      { level: 6, title: "+80 Koin Study", desc: "Hadiah konsistensi belajar tingkat menengah", coins: 80 },
      { level: 7, title: "Bingkai Avatar Emas 👑", desc: "Lingkaran cahaya emas untuk foto profilmu", frame: "gold" },
      { level: 8, title: "2x Perisai Streak 🛡️", desc: "Perlindungan ganda saat sibuk ujian", shield: 2 },
      { level: 9, title: "+120 Koin Study", desc: "Bonus besar menuju level tinggi", coins: 120 },
      { level: 10, title: "Gelar: Cendekiawan Muda 🎓 + 150 Koin", desc: "Gelar akademik bergengsi & +150 Koin", titleUnlock: "scholar_young", coins: 150 },
      { level: 11, title: "+160 Koin Study", desc: "Tabungan koin level lanjutan", coins: 160 },
      { level: 12, title: "Bingkai Avatar Berlian 💎", desc: "Bingkai kristal biru berkilau di profil", frame: "diamond" },
      { level: 13, title: "+200 Koin Study", desc: "Bonus koin besar untuk pelajar tekun", coins: 200 },
      { level: 14, title: "3x Perisai Streak 🛡️ + 150 Koin", desc: "Paket perlindungan penuh & bonus koin", shield: 3, coins: 150 },
      { level: 15, title: "⭐ HADIAH BESAR: Scholar VIP (7 Hari)", desc: "Buka AI Llama 3.3 70B & Kuota AI 6x lipat selama 7 hari!", vipDays: 7, major: true },
      { level: 16, title: "+250 Koin Study", desc: "Hadiah eksklusif pelajar tingkat atas", coins: 250 },
      { level: 17, title: "Bingkai Api Legendaris 🔥", desc: "Efek bingkai merah menyala paling langka", frame: "fire" },
      { level: 18, title: "+300 Koin Study", desc: "Modal besar untuk menukar item toko", coins: 300 },
      { level: 19, title: "Gelar: Legenda Nusantara 🏆 + 350 Koin", desc: "Gelar tertinggi kehormatan Nation Study", titleUnlock: "legend_nusantara", coins: 350 },
      { level: 20, title: "👑 HADIAH UTAMA: Scholar VIP (30 Hari) + 500 Koin", desc: "Akses AI 70B penuh 1 bulan + 500 Koin Study!", vipDays: 30, coins: 500, major: true },
    ];
    return list.map(item => ({ ...item, unlocked: currentLv >= item.level }));
  }

  function getDailyQuestsData(profile) {
    const today = getTodayISO();
    const checkedToday = (profile.checkInDates || []).includes(today);
    let folderCount = 0;
    try {
      const f = JSON.parse(localStorage.getItem(FOLDERS_KEY) || "[]");
      folderCount = Array.isArray(f) ? f.length : 0;
    } catch (_) {}

    let aiChatsToday = profile.dailyStats?.aiUsedToday || 0;
    try {
      const q = JSON.parse(localStorage.getItem(QUOTA_KEY) || "{}");
      if (q.date === today) {
        aiChatsToday = Math.max(aiChatsToday, (q.tutor || 0) + (q.generate || 0));
      }
    } catch (_) {}

    return [
      { id: "dq_checkin", title: "Check-In Kehadiran Harian", desc: "Klik tombol Check-In di kalender belajar hari ini", xp: 15, coins: 15, done: checkedToday },
      { id: "dq_ai_ask", title: "Gunakan Tutor AI / Alat Belajar 1x", desc: "Tanya Tutor AI atau buat rangkuman/kuis hari ini", xp: 20, coins: 20, done: aiChatsToday >= 1 },
      { id: "dq_ai_3x", title: "Sesi Belajar Aktif (3x Interaksi AI)", desc: "Gunakan fitur AI minimal 3 kali dalam sehari", xp: 35, coins: 35, done: aiChatsToday >= 3 },
      { id: "dq_folder_ready", title: "Siapkan Materi di Folder Study", desc: "Miliki minimal 1 folder materi aktif untuk diulas", xp: 15, coins: 15, done: folderCount >= 1 },
    ];
  }

  function getPermanentMilestones(profile) {
    let folderCount = 0;
    try {
      const f = JSON.parse(localStorage.getItem(FOLDERS_KEY) || "[]");
      folderCount = Array.isArray(f) ? f.length : 0;
    } catch (_) {}

    const baseXp = Math.max(profile.lifetimeXp || 0, profile.xp || 0);
    const checkIns = (profile.checkInDates || []).length;

    return [
      { id: "ms_folder1", title: "Buat 1 Folder Study Pertama", xp: 25, coins: 20, unlocked: folderCount >= 1 },
      { id: "ms_folder5", title: "Koleksi 5 Folder Mata Pelajaran", xp: 75, coins: 60, unlocked: folderCount >= 5 },
      { id: "ms_checkin3", title: "Total 3 Hari Kehadiran Belajar", xp: 40, coins: 35, unlocked: checkIns >= 3 },
      { id: "ms_checkin14", title: "Total 14 Hari Disiplin Belajar", xp: 120, coins: 100, unlocked: checkIns >= 14 },
      { id: "ms_xp500", title: "Raih 500 Total XP (Level 6)", xp: 100, coins: 80, unlocked: baseXp >= 500 },
      { id: "ms_xp1500", title: "Raih 1.500 Total XP (Level 16)", xp: 250, coins: 200, unlocked: baseXp >= 1500 },
    ];
  }

  function getXpExchangePackages() {
    return [
      { id: "xp_to_coin_1", xpCost: 50, coinGain: 25, label: "Paket Hemat: 50 XP → 25 Koin" },
      { id: "xp_to_coin_2", xpCost: 120, coinGain: 65, label: "Paket Pelajar: 120 XP → 65 Koin (+Bonus)" },
      { id: "xp_to_coin_3", xpCost: 250, coinGain: 150, label: "Paket Borongan: 250 XP → 150 Koin (+Bonus)" },
    ];
  }

  function getShopCatalog() {
    return [
      {
        id: "shop_vip_14",
        name: "⭐ PAKET SCHOLAR VIP (14 Hari)",
        desc: "HADIAH UTAMA! Buka model AI kelas atas Llama 3.3 70B + Kuota Tanya AI 30x/hari & Buat Materi 10x/hari.",
        cost: 1000,
        category: "Hadiah Besar",
        highlight: true,
      },
      {
        id: "shop_vip_5",
        name: "🌟 Paket Scholar VIP Mini (5 Hari)",
        desc: "Coba kecerdasan AI Llama 3.3 70B & kuota 6x lipat selama 5 hari.",
        cost: 400,
        category: "Hadiah Besar",
      },
      {
        id: "shop_frame_fire",
        name: "🔥 Bingkai Avatar Api Legendaris",
        desc: "Efek cahaya api merah menyala di sekeliling foto profilmu.",
        cost: 750,
        category: "Kosmetik Profil",
      },
      {
        id: "shop_frame_diamond",
        name: "💎 Bingkai Avatar Berlian",
        desc: "Bingkai kristal biru berkilau eksklusif untuk pelajar top.",
        cost: 500,
        category: "Kosmetik Profil",
      },
      {
        id: "shop_title_owl",
        name: "🦉 Gelar Khusus: Penjelajah Malam",
        desc: "Pasang gelar unik 'Penjelajah Malam' di kartu profilmu.",
        cost: 300,
        category: "Gelar & Identitas",
      },
      {
        id: "shop_frame_gold",
        name: "👑 Bingkai Avatar Emas",
        desc: "Hiasi foto profilmu dengan lingkaran cahaya emas.",
        cost: 250,
        category: "Kosmetik Profil",
      },
      {
        id: "shop_title_seeker",
        name: "🔍 Gelar Khusus: Pejuang Ilmu",
        desc: "Tampilkan gelar 'Pejuang Ilmu' di bawah nama profilmu.",
        cost: 150,
        category: "Gelar & Identitas",
      },
      {
        id: "shop_shield_2",
        name: "🛡️ Paket 2x Perisai Streak",
        desc: "Melindungi hitungan streak harianmu hingga 2 hari bolos.",
        cost: 140,
        category: "Item Pelindung",
      },
      {
        id: "shop_shield_1",
        name: "🛡️ 1x Perisai Streak",
        desc: "Penyelamat otomatis agar streak harian tidak kembali ke 0.",
        cost: 80,
        category: "Item Pelindung",
      },
      {
        id: "shop_xp_boost",
        name: "⚡ Kapsul +60 XP Instan",
        desc: "Langsung menambah +60 XP untuk mempercepat kenaikan level.",
        cost: 50,
        category: "Booster Level",
      },
    ];
  }

  // =========================================================================
  // 4. WIDGET BERANDA (AGAR BERANDA HIDUP & TIDAK SEPI)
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
            <div class="text-xs opacity-70 mt-0.5">Selesai: <strong>${completedCount}/${quests.length} Misi</strong> • Saldo: <strong>🪙 ${p.coins || 0} Koin</strong></div>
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
                ? "🌟 Semua misi harian hari ini sudah tuntas!"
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
                     Lihat Misi & Toko →
                   </button>`
            }
          </div>
        </div>

        <div class="p-3 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200/70 dark:border-[#263A32] flex flex-wrap items-center justify-between gap-2 text-xs">
          <span class="italic opacity-80">💡 "${esc(getDailyQuote())}"</span>
          <span class="font-extrabold ${vip ? "text-amber-500" : "text-[#1B4332] dark:text-emerald-400"}">
            ${vip ? "⭐ Scholar VIP (AI 70B Aktif)" : "☁️ AI Standar (8B)"}
          </span>
        </div>
      </div>
    `;
  }

  function isolateLegacyProfileForm() {
    ["profile-name-input", "profile-bio-input", "save-profile-btn"].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      const card = el.closest(".rounded-2xl") || el.parentElement;
      if (card && card.id !== "v2-profile-extras" && !card.contains(document.getElementById("v2-profile-extras"))) {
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

  // =========================================================================
  // 5. RENDER HALAMAN PROFIL UTAMA, SUB-HALAMAN TOKO & SUB-HALAMAN EDIT PROFIL
  // =========================================================================
  function renderProfileExtras(force = false) {
    const container = document.getElementById("v2-profile-extras");
    if (!container || uiState.isRenderingProfile) return;
    if (!force && container.querySelector("#v2-profile-v2-root")) return;

    uiState.isRenderingProfile = true;
    try {
      const p = getProfile();
      syncStatsHeader(p);
      isolateLegacyProfileForm();

      const baseXp = Math.max(p.lifetimeXp || 0, p.xp || 0);
      const lv = Math.floor(baseXp / 100) + 1;
      const vip = isVipActive(p);
      const vipExpiryStr = vip
        ? new Date(p.vipUntil).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })
        : "";
      const avatarSrc =
        p.avatar ||
        document.getElementById("profile-avatar-img")?.src ||
        "https://ui-avatars.com/api/?name=" + encodeURIComponent(p.name || "Pelajar") + "&background=1B4332&color=fff";

      if (uiState.activeSubPage === "edit") {
        container.innerHTML = `
          <div id="v2-profile-v2-root" class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-5 shadow-xs space-y-5">
            <div class="flex items-center justify-between border-b border-gray-200 dark:border-[#263A32] pb-3">
              <button type="button" id="v2-back-to-profile" class="px-3 py-1.5 rounded-xl border border-gray-300 dark:border-[#263A32] text-xs font-extrabold">
                ← Kembali ke Profil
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
                  const labels = { none: "Polos", gold: "👑 Emas", diamond: "💎 Berlian", fire: "🔥 Api Legendaris" };
                  const active = p.activeFrame === fr;
                  return `<button type="button" data-equip-frame="${esc(fr)}" class="px-3 py-1.5 rounded-xl font-bold border ${
                    active ? "bg-[#1B4332] text-white border-[#1B4332]" : "border-gray-300 dark:border-[#263A32]"
                  }">${labels[fr] || fr}</button>`;
                }).join("")}
              </div>
            </div>

            <div class="space-y-2 text-xs">
              <div class="font-extrabold uppercase tracking-wider opacity-75">🏷️ Gelar Akademik Aktif</div>
              <div class="flex flex-wrap gap-2">
                ${p.ownedTitles.map(tid => {
                  const active = p.activeTitle === tid;
                  return `<button type="button" data-equip-title="${esc(tid)}" class="px-3 py-1.5 rounded-xl font-bold border ${
                    active ? "bg-amber-500 text-white border-amber-500" : "border-gray-300 dark:border-[#263A32]"
                  }">${esc(getTitleLabel(tid, lv))}</button>`;
                }).join("")}
              </div>
            </div>

            <div class="pt-2 border-t border-gray-200 dark:border-[#263A32] flex justify-end gap-2">
              <button type="button" id="v2-save-edit-profile" class="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs sm:text-sm font-extrabold shadow-xs">
                💾 Simpan Perubahan Profil
              </button>
            </div>
          </div>
        `;
        applyAvatarFrame(p.activeFrame);
        return;
      }

      if (uiState.activeSubPage === "shop") {
        const xpPackages = getXpExchangePackages();
        const catalog = getShopCatalog();

        container.innerHTML = `
          <div id="v2-profile-v2-root" class="space-y-4">
            <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-4 shadow-xs flex flex-wrap items-center justify-between gap-2">
              <button type="button" id="v2-back-to-profile" class="px-3 py-1.5 rounded-xl border border-gray-300 dark:border-[#263A32] text-xs font-extrabold">
                ← Kembali ke Profil
              </button>
              <div class="flex items-center gap-2 text-xs font-extrabold">
                <span class="px-3 py-1.5 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200 dark:border-[#263A32]">✨ ${p.xp || 0} XP</span>
                <span class="px-3 py-1.5 rounded-xl bg-amber-500/15 text-amber-600 border border-amber-500/40">🪙 ${p.coins || 0} Koin</span>
              </div>
            </div>

            <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-5 shadow-xs space-y-3">
              <div>
                <h2 class="text-base font-extrabold">🔄 Tukar XP Menjadi Koin Study</h2>
                <p class="text-xs opacity-70">Levelmu tetap aman! Gunakan sisa XP belajar untuk menambah saldo Koin.</p>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                ${xpPackages.map(pkg => {
                  const enoughXp = (p.xp || 0) >= pkg.xpCost;
                  return `
                    <div class="p-3 rounded-xl border border-gray-200 dark:border-[#263A32] bg-[#F4F7F4] dark:bg-[#0D1512] flex flex-col justify-between gap-2">
                      <div class="text-xs font-extrabold">${esc(pkg.label)}</div>
                      <button
                        type="button"
                        data-exchange-xp="${esc(pkg.id)}"
                        ${enoughXp ? "" : "disabled"}
                        class="w-full py-2 rounded-lg text-xs font-extrabold ${
                          enoughXp
                            ? "bg-[#1B4332] hover:bg-[#2D6A4F] text-white"
                            : "bg-gray-200 dark:bg-gray-800 opacity-50"
                        }"
                      >
                        ${enoughXp ? `Tukar ${pkg.xpCost} XP` : `Kurang ${pkg.xpCost - (p.xp || 0)} XP`}
                      </button>
                    </div>
                  `;
                }).join("")}
              </div>
            </div>

            <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-5 shadow-xs space-y-3">
              <div>
                <h2 class="text-base sm:text-lg font-extrabold">🏪 Katalog Hadiah Nation Study</h2>
                <p class="text-xs opacity-70">Tukarkan Koin Study untuk membuka Paket Scholar VIP (Maks. 1.000 Koin), bingkai, gelar, & booster</p>
              </div>

              <div class="space-y-2.5">
                ${catalog.map(item => {
                  const owned =
                    (item.id === "shop_frame_gold" && p.ownedFrames.includes("gold")) ||
                    (item.id === "shop_frame_diamond" && p.ownedFrames.includes("diamond")) ||
                    (item.id === "shop_frame_fire" && p.ownedFrames.includes("fire")) ||
                    (item.id === "shop_title_seeker" && p.ownedTitles.includes("seeker")) ||
                    (item.id === "shop_title_owl" && p.ownedTitles.includes("night_owl"));
                  const canAfford = (p.coins || 0) >= item.cost;

                  return `
                    <div class="flex items-center justify-between gap-3 p-3.5 rounded-xl border ${
                      item.highlight
                        ? "border-amber-500 bg-amber-500/10"
                        : "border-gray-200 dark:border-[#263A32] bg-[#F4F7F4] dark:bg-[#0D1512]"
                    }">
                      <div class="space-y-0.5">
                        <div class="flex flex-wrap items-center gap-1.5">
                          <span class="px-2 py-0.5 rounded bg-[#1B4332]/15 text-[#1B4332] dark:text-emerald-400 text-[10px] font-extrabold">${esc(item.category)}</span>
                          <span class="text-xs sm:text-sm font-extrabold">${esc(item.name)}</span>
                        </div>
                        <div class="text-[11px] opacity-75">${esc(item.desc)}</div>
                      </div>
                      <button
                        type="button"
                        data-buy-shop="${esc(item.id)}"
                        ${owned || !canAfford ? "disabled" : ""}
                        class="px-3.5 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 ${
                          owned
                            ? "bg-emerald-600/15 text-emerald-600"
                            : canAfford
                            ? "bg-amber-500 hover:bg-amber-600 text-white shadow-xs"
                            : "bg-gray-200 dark:bg-gray-800 opacity-50"
                        }"
                      >
                        ${owned ? "✓ Dimiliki" : `🪙 ${item.cost} Koin`}
                      </button>
                    </div>
                  `;
                }).join("")}
              </div>
            </div>
          </div>
        `;
        return;
      }

      // HALAMAN UTAMA PROFIL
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

      const milestones = getPermanentMilestones(p);
      const claimedSet = new Set(p.claimedMilestones || []);

      const issueDate = new Date().toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
      });

      container.innerHTML = `
        <div id="v2-profile-v2-root" class="space-y-4">
          <!-- 1. KARTU IDENTITAS PROFIL RINGKAS (KLIK UNTUK KE HALAMAN EDIT PROFIL) -->
          <div
            id="v2-open-edit-profile"
            role="button"
            tabindex="0"
            class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-4 sm:p-5 shadow-xs hover:border-[#1B4332] transition cursor-pointer flex items-center justify-between gap-3"
          >
            <div class="flex items-center gap-3.5 min-w-0">
              <img id="v2-summary-avatar" src="${esc(avatarSrc)}" alt="Foto Profil" class="w-14 h-14 sm:w-16 sm:h-16 rounded-full object-cover shrink-0 border-2 border-[#1B4332]" />
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-1.5">
                  <h2 class="text-sm sm:text-base font-extrabold truncate">${esc(p.name || "Pelajar Nusantara")}</h2>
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
              ✏️ Edit →
            </span>
          </div>

          <!-- 2. PINTU MASUK TOKO HADIAH -->
          <div
            id="v2-open-shop-page"
            role="button"
            tabindex="0"
            class="rounded-2xl bg-gradient-to-r from-[#1B4332] to-[#2D6A4F] text-white p-4 sm:p-5 shadow-sm hover:opacity-95 transition cursor-pointer flex items-center justify-between gap-3"
          >
            <div>
              <div class="text-base sm:text-lg font-extrabold flex items-center gap-2">
                <span>🏪 Toko Hadiah & Penukaran Koin</span>
              </div>
              <div class="text-xs text-white/85 mt-0.5">
                Saldo: <strong>🪙 ${p.coins || 0} Koin</strong> • <strong>✨ ${p.xp || 0} XP</strong> (Tukar Paket Scholar VIP & Item)
              </div>
            </div>
            <span class="px-3.5 py-2 rounded-xl bg-amber-500 text-white text-xs font-extrabold whitespace-nowrap shrink-0 shadow-xs">
              Buka Toko →
            </span>
          </div>

          <!-- 3. JALUR HADIAH LEVEL DENGAN PANAH NAVIGASI (LV. 2 - LV. 20) -->
          <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-5 shadow-xs space-y-3">
            <div class="flex items-center justify-between gap-2">
              <div>
                <h2 class="text-base sm:text-lg font-extrabold">🎖️ Hadiah Kenaikan Level</h2>
                <p class="text-xs opacity-70">Levelmu saat ini: <strong>Level ${lv}</strong> • Geser panah untuk lihat level tinggi</p>
              </div>
              <div class="flex items-center gap-1.5">
                <button
                  type="button"
                  id="v2-lv-prev"
                  ${uiState.levelPage === 0 ? "disabled" : ""}
                  class="px-3 py-1.5 rounded-xl border border-gray-300 dark:border-[#263A32] text-xs font-extrabold ${uiState.levelPage === 0 ? "opacity-40" : "hover:bg-gray-100 dark:hover:bg-[#0D1512]"}"
                >
                  ←
                </button>
                <span class="text-[11px] font-extrabold px-1.5">Hal. ${uiState.levelPage + 1}/${maxPage + 1}</span>
                <button
                  type="button"
                  id="v2-lv-next"
                  ${uiState.levelPage >= maxPage ? "disabled" : ""}
                  class="px-3 py-1.5 rounded-xl border border-gray-300 dark:border-[#263A32] text-xs font-extrabold ${uiState.levelPage >= maxPage ? "opacity-40" : "hover:bg-gray-100 dark:hover:bg-[#0D1512]"}"
                >
                  →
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

          <!-- 4. TANTANGAN & MISI HARIAN (RESET OTOMATIS JAM 00:00) -->
          <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-5 shadow-xs space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 class="text-base sm:text-lg font-extrabold">⚡ Misi & Tantangan Harian</h2>
                <p class="text-xs opacity-70">Otomatis di-reset setiap pukul <strong>00:00</strong></p>
              </div>
              <span class="v2-midnight-timer px-3 py-1 rounded-xl bg-amber-500/15 text-amber-600 text-xs font-mono font-extrabold">
                🕛 Reset: ${getTimeUntilMidnightText()}
              </span>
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

          <!-- 5. CHECK-IN HARIAN & KALENDER BELAJAR -->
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
                ${alreadyCheckedIn ? "✓ Sudah Check-In Hari Ini" : "🎁 Check-In (+15 XP & +15 Koin)"}
              </button>
            </div>

            ${buildCalendarHTML(p)}
          </div>

          <!-- 6. PENCAPAIAN JANGKA PANJANG (MILESTONES) -->
          <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-5 shadow-xs space-y-3">
            <div>
              <h2 class="text-base sm:text-lg font-extrabold">🏅 Pencapaian Jangka Panjang</h2>
              <p class="text-xs opacity-70">Target besar sepanjang perjalanan belajarmu di Nation Study</p>
            </div>
            <div class="space-y-2">
              ${milestones.map(m => {
                const isClaimed = claimedSet.has(m.id);
                return `
                  <div class="flex items-center justify-between gap-3 p-3 rounded-xl border border-gray-200 dark:border-[#263A32] bg-[#F4F7F4] dark:bg-[#0D1512]">
                    <div>
                      <div class="text-xs sm:text-sm font-bold">${esc(m.title)}</div>
                      <div class="text-[11px] opacity-70">Hadiah: +${m.xp} XP & +${m.coins} Koin</div>
                    </div>
                    <button
                      type="button"
                      data-claim-milestone="${esc(m.id)}"
                      ${isClaimed || !m.unlocked ? "disabled" : ""}
                      class="px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 ${
                        isClaimed
                          ? "bg-emerald-600/15 text-emerald-600"
                          : m.unlocked
                          ? "bg-[#1B4332] text-white hover:bg-[#2D6A4F]"
                          : "bg-gray-200 dark:bg-gray-800 opacity-50"
                      }"
                    >
                      ${isClaimed ? "✓ Diklaim" : m.unlocked ? "Klaim Hadiah" : "Terkunci"}
                    </button>
                  </div>
                `;
              }).join("")}
            </div>
          </div>

          <!-- 7. PEMBUATAN SERTIFIKAT ASLI -->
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
                  Atas dedikasi dan konsistensi dalam pembelajaran mandiri pada platform <strong>Nation Study</strong> dengan capaian predikat <strong>${esc(getTitleLabel(p.activeTitle, lv))} (Level ${lv})</strong>, total <strong>${baseXp} XP</strong>, serta rekor <strong>${totalCheckIns} Hari Kehadiran Belajar</strong>.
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
      uiState.isRenderingProfile = false;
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
  // 7. EVENT LISTENERS & AUTO-MOUNT OBSERVER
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

    // Simpan otomatis setiap kotak centang misi agar tidak hilang saat refresh
    if (e.target && e.target.type === "checkbox" && !e.target.closest("#settings-modal")) {
      const qKey = e.target.dataset.v2QuestKey || e.target.id;
      if (qKey) {
        setCheckedQuestState(qKey, e.target.checked);
      }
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

    if (t.closest("#v2-open-shop-page")) {
      uiState.activeSubPage = "shop";
      renderProfileExtras(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (t.closest("#v2-open-edit-profile")) {
      uiState.activeSubPage = "edit";
      renderProfileExtras(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (t.closest("#v2-back-to-profile")) {
      uiState.activeSubPage = "main";
      renderProfileExtras(true);
      return;
    }

    if (t.closest("#v2-home-goto-missions")) {
      uiState.activeSubPage = "main";
      const navBtn =
        document.querySelector('[data-nav-target="profil"]') ||
        document.querySelector('[data-tab="profil"]') ||
        document.getElementById("nav-profil");
      if (navBtn) navBtn.click();
      setTimeout(() => renderProfileExtras(true), 60);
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
      renderProfileExtras(true);
      toast("✅ Profil berhasil diperbarui!");
      return;
    }

    if (t.closest("#v2-lv-prev")) {
      uiState.levelPage = Math.max(0, uiState.levelPage - 1);
      renderProfileExtras(true);
      return;
    }
    if (t.closest("#v2-lv-next")) {
      uiState.levelPage += 1;
      renderProfileExtras(true);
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
        ["profile-avatar-img", "v2-summary-avatar", "v2-edit-preview-avatar"].forEach(id => {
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
        renderProfileExtras(true);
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
        renderProfileExtras(true);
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
        p.lifetimeXp = Math.max(p.lifetimeXp || 0, p.xp) + 15;
        p.coins = (p.coins || 0) + 15;
        p.dailyStats.checkedIn = true;
        saveProfile(p);
        renderProfileExtras(true);
        toast("+15 XP & +15 Koin: Check-In harian berhasil!");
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
        p.lifetimeXp = Math.max(p.lifetimeXp || 0, p.xp) + q.xp;
        p.coins = (p.coins || 0) + q.coins;
        saveProfile(p);
        renderProfileExtras(true);
        renderHomeHub(true);
        toast(`+${q.xp} XP & +${q.coins} Koin: Misi harian diklaim!`);
      }
      return;
    }

    if (t.closest("#v2-cal-prev")) {
      calState.month -= 1;
      if (calState.month < 0) { calState.month = 11; calState.year -= 1; }
      renderProfileExtras(true);
      return;
    }
    if (t.closest("#v2-cal-next")) {
      calState.month += 1;
      if (calState.month > 11) { calState.month = 0; calState.year += 1; }
      renderProfileExtras(true);
      return;
    }

    const lvBtn = t.closest("[data-claim-level]");
    if (lvBtn) {
      const targetLv = Number(lvBtn.getAttribute("data-claim-level"));
      const p = getProfile();
      const baseXp = Math.max(p.lifetimeXp || 0, p.xp || 0);
      const currentLv = Math.floor(baseXp / 100) + 1;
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
        renderProfileExtras(true);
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
        saveProfile(p);
        renderProfileExtras(true);
        toast(`🔄 Berhasil menukar ${pkg.xpCost} XP menjadi +${pkg.coinGain} Koin!`);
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
        if (itemId === "shop_vip_14") {
          const baseTime = isVipActive(p) ? new Date(p.vipUntil).getTime() : Date.now();
          p.vipUntil = new Date(baseTime + 14 * 86400000).toISOString();
          toast("⭐ Selamat! Paket Scholar VIP (14 Hari) aktif — AI Llama 3.3 70B terbuka!");
        } else if (itemId === "shop_vip_5") {
          const baseTime = isVipActive(p) ? new Date(p.vipUntil).getTime() : Date.now();
          p.vipUntil = new Date(baseTime + 5 * 86400000).toISOString();
          toast("🌟 Paket Scholar VIP Mini (5 Hari) aktif!");
        } else if (itemId === "shop_shield_2") {
          p.streakShields = (p.streakShields || 0) + 2;
          toast("🛡️ +2 Perisai Streak ditambahkan!");
        } else if (itemId === "shop_shield_1") {
          p.streakShields = (p.streakShields || 0) + 1;
          toast("🛡️ +1 Perisai Streak ditambahkan!");
        } else if (itemId === "shop_xp_boost") {
          p.xp = (p.xp || 0) + 60;
          p.lifetimeXp = Math.max(p.lifetimeXp || 0, p.xp) + 60;
          toast("⚡ +60 XP Instan ditambahkan!");
        } else if (itemId === "shop_frame_gold") {
          if (!p.ownedFrames.includes("gold")) p.ownedFrames.push("gold");
          p.activeFrame = "gold";
          toast("👑 Bingkai Avatar Emas terpasang!");
        } else if (itemId === "shop_frame_diamond") {
          if (!p.ownedFrames.includes("diamond")) p.ownedFrames.push("diamond");
          p.activeFrame = "diamond";
          toast("💎 Bingkai Avatar Berlian terpasang!");
        } else if (itemId === "shop_frame_fire") {
          if (!p.ownedFrames.includes("fire")) p.ownedFrames.push("fire");
          p.activeFrame = "fire";
          toast("🔥 Bingkai Api Legendaris terpasang!");
        } else if (itemId === "shop_title_seeker") {
          if (!p.ownedTitles.includes("seeker")) p.ownedTitles.push("seeker");
          p.activeTitle = "seeker";
          toast("🔍 Gelar 'Pejuang Ilmu' terpasang!");
        } else if (itemId === "shop_title_owl") {
          if (!p.ownedTitles.includes("night_owl")) p.ownedTitles.push("night_owl");
          p.activeTitle = "night_owl";
          toast("🦉 Gelar 'Penjelajah Malam' terpasang!");
        }
        saveProfile(p);
        renderProfileExtras(true);
      }
      return;
    }

    const claimBtn = t.closest("[data-claim-milestone]");
    if (claimBtn) {
      const mid = claimBtn.getAttribute("data-claim-milestone");
      const p = getProfile();
      const ms = getPermanentMilestones(p).find(x => x.id === mid);
      if (ms && ms.unlocked && !p.claimedMilestones.includes(mid)) {
        p.claimedMilestones.push(mid);
        p.xp = (p.xp || 0) + ms.xp;
        p.lifetimeXp = Math.max(p.lifetimeXp || 0, p.xp) + ms.xp;
        p.coins = (p.coins || 0) + (ms.coins || 0);
        saveProfile(p);
        renderProfileExtras(true);
        toast(`+${ms.xp} XP & +${ms.coins} Koin diklaim!`);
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

    // Jika tombol navigasi apa pun diklik, pastikan tampilan V2 terpasang
    if (t.closest("nav button, [data-nav-target], [data-tab]")) {
      setTimeout(() => {
        renderProfileExtras(false);
        renderHomeHub(false);
        restoreLegacyCheckboxes();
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
        getProfile();
        renderProfileExtras(true);
        renderHomeHub(true);
        toast("🕛 Pukul 00:00! Misi & tantangan harian telah di-reset!");
        return;
      }

      const timerText = getTimeUntilMidnightText();
      document.querySelectorAll(".v2-midnight-timer").forEach(el => {
        el.textContent = `🕛 Reset: ${timerText}`;
      });
    }, 1000);
  }

  function bootAll() {
    preventLoginFlickerOnBoot();
    setupAuthHintWatcher();
    renderProfileExtras(false);
    renderHomeHub(false);
    restoreLegacyCheckboxes();
    startMidnightWatcher();

    // Pengamat DOM otomatis: jika v2-core.js baru menyuntikkan wadah profil/beranda belakangan, langsung pasang UI baru
    const observer = new MutationObserver(() => {
      const profContainer = document.getElementById("v2-profile-extras");
      if (profContainer && !profContainer.querySelector("#v2-profile-v2-root")) {
        renderProfileExtras(true);
      }
      if (document.getElementById("home-xp") && !document.getElementById("v2-home-daily-hub")) {
        renderHomeHub(true);
      }
      restoreLegacyCheckboxes();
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
