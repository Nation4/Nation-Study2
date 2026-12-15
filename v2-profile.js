/**
 * Nation Study V.2 — Fase 2 Upgrade (v2-profile.js)
 * 1. Pangkas & Selaraskan Foto Profil + Bingkai Avatar (Emas / Berlian)
 * 2. Kalender Belajar Bulanan & Check-In Harian (+15 XP & +10 Koin)
 * 3. Misi Pencapaian (Milestone XP & Koin)
 * 4. Hadiah Kenaikan Level (Klaim Otomatis di Profil)
 * 5. Toko Penukaran Koin -> Hadiah Besar: Tiket Scholar VIP (Model AI 70B & Kuota 6x)
 * 6. Pembuat Sertifikat ASLI (Preview + Download PNG & PDF)
 */

(function () {
  const PROFILE_KEY = "nationStudy_profile";
  const FOLDERS_KEY = "nationStudy_folders";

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
    el._t = setTimeout(() => { el.style.opacity = "0"; }, 3000);
  }

  function getTodayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function isVipActive(p) {
    if (!p || !p.vipUntil) return false;
    return new Date(p.vipUntil).getTime() > Date.now();
  }

  function getProfile() {
    try {
      const raw = localStorage.getItem(PROFILE_KEY);
      const p = raw ? JSON.parse(raw) : {};
      if (!Array.isArray(p.checkInDates)) p.checkInDates = [];
      if (!Array.isArray(p.claimedMilestones)) p.claimedMilestones = [];
      if (!Array.isArray(p.claimedLevels)) p.claimedLevels = [];
      if (!Array.isArray(p.ownedFrames)) p.ownedFrames = ["none"];
      if (!p.activeFrame) p.activeFrame = "none";
      if (typeof p.coins !== "number") p.coins = 20; // Bonus awal pengguna baru
      if (typeof p.streakShields !== "number") p.streakShields = 0;
      if (!p.certSerial) {
        p.certSerial = "NS-" + new Date().getFullYear() + "-" + Math.floor(100000 + Math.random() * 900000);
        localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
      }
      return p;
    } catch (_) {
      return {
        name: "Pelajar Nusantara",
        xp: 0,
        coins: 20,
        streak: 1,
        streakShields: 0,
        checkInDates: [],
        claimedMilestones: [],
        claimedLevels: [],
        ownedFrames: ["none"],
        activeFrame: "none",
        certSerial: "NS-2026-100001",
      };
    }
  }

  function saveProfile(p) {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
    syncStatsHeader(p);
  }

  function applyAvatarFrame(frameId) {
    const imgEl = document.getElementById("profile-avatar-img");
    if (!imgEl) return;
    if (frameId === "gold") {
      imgEl.style.boxShadow = "0 0 0 3px #D97706, 0 0 16px rgba(217, 119, 6, 0.65)";
    } else if (frameId === "diamond") {
      imgEl.style.boxShadow = "0 0 0 3px #38BDF8, 0 0 18px rgba(56, 189, 248, 0.75)";
    } else {
      imgEl.style.boxShadow = "";
    }
  }

  function syncStatsHeader(p) {
    const lv = Math.floor((p.xp || 0) / 100) + 1;
    const modXp = (p.xp || 0) % 100;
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
      lvTitle.textContent = `Level ${lv} — ${getRankTitle(lv)}${vip ? " ⭐ VIP" : ""}`;
    }
    if (xpTxt) xpTxt.textContent = `${modXp} / 100 XP (Total: ${p.xp || 0} • 🪙 ${p.coins || 0} Koin)`;
    if (xpBar) xpBar.style.width = `${modXp}%`;
    if (badge) badge.textContent = `🔥 ${p.streak || 1} Hari Streak${p.streakShields > 0 ? ` • 🛡️ ${p.streakShields}` : ""}`;

    applyAvatarFrame(p.activeFrame);
  }

  function getRankTitle(lv) {
    if (lv <= 1) return "Pelajar Pemula";
    if (lv === 2) return "Penjelajah Ilmu";
    if (lv === 3) return "Pembelajar Tekun";
    if (lv === 4) return "Cendekia Muda";
    if (lv <= 6) return "Master Akademik";
    return "Grandmaster Nusantara";
  }

  // Expose helper global agar v2-ai.js & fitur lain bisa mengecek status VIP dan memberi Koin/XP
  window.NationStudyRewards = {
    isVip: () => isVipActive(getProfile()),
    getCoins: () => getProfile().coins || 0,
    addRewards: (xpAdd = 0, coinAdd = 0, reason = "") => {
      const p = getProfile();
      p.xp = (p.xp || 0) + xpAdd;
      p.coins = (p.coins || 0) + coinAdd;
      saveProfile(p);
      renderProfileExtras();
      if (reason) toast(`+${xpAdd} XP & +${coinAdd} Koin: ${reason}`);
    },
  };

  // =========================================================================
  // 1. PANGKAS & SELARASKAN FOTO PROFIL (CROPPER CANVAS)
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

        const modal = document.getElementById("ns-crop-modal");
        const body = document.getElementById("ns-crop-modal-body");
        if (!modal || !body) return;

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
  // 2. DATA HADIAH LEVEL, MISI PENCAPAIAN & TOKO PENUKARAN KOIN
  // =========================================================================
  function getLevelRewardsData(currentLv) {
    return [
      { level: 2, title: "Bonus +50 Koin Study", desc: "Modal awal menukar item di Toko Hadiah", unlocked: currentLv >= 2, coins: 50 },
      { level: 3, title: "1x Perisai Streak 🛡️", desc: "Melindungi streak harian jika lupa membuka web 1 hari", unlocked: currentLv >= 3, shield: 1 },
      { level: 4, title: "Bonus +80 Koin Study", desc: "Tambahan koin untuk membuka tiket AI kelas atas", unlocked: currentLv >= 4, coins: 80 },
      { level: 5, title: "Bingkai Avatar Emas 👑", desc: "Bingkai emas eksklusif pada foto profilmu", unlocked: currentLv >= 5, frame: "gold" },
      { level: 7, title: "Bingkai Berlian 💎 + 120 Koin", desc: "Bingkai berlian biru & bonus 120 Koin Study", unlocked: currentLv >= 7, frame: "diamond", coins: 120 },
      { level: 10, title: "HADIAH BESAR: Scholar VIP (30 Hari) ⭐", desc: "Buka model AI Llama 3.3 70B & batas tanya 6x lebih banyak", unlocked: currentLv >= 10, vipDays: 30 },
    ];
  }

  function getMilestonesData(profile) {
    let folderCount = 0;
    try {
      const f = JSON.parse(localStorage.getItem(FOLDERS_KEY) || "[]");
      folderCount = Array.isArray(f) ? f.length : 0;
    } catch (_) {}

    const xp = profile.xp || 0;
    const checkIns = (profile.checkInDates || []).length;

    return [
      { id: "ms_folder1", title: "Buat 1 Folder Study Pertama", xp: 25, coins: 15, unlocked: folderCount >= 1 },
      { id: "ms_folder3", title: "Koleksi 3 Folder Materi Belajar", xp: 50, coins: 30, unlocked: folderCount >= 3 },
      { id: "ms_checkin3", title: "Lakukan Check-In Belajar 3 Hari", xp: 40, coins: 25, unlocked: checkIns >= 3 },
      { id: "ms_checkin7", title: "Disiplin Check-In 7 Hari", xp: 80, coins: 50, unlocked: checkIns >= 7 },
      { id: "ms_xp100", title: "Kumpulkan 100 Poin XP (Level 2)", xp: 50, coins: 35, unlocked: xp >= 100 },
      { id: "ms_xp300", title: "Kumpulkan 300 Poin XP (Level 4)", xp: 100, coins: 75, unlocked: xp >= 300 },
    ];
  }

  function getShopItems() {
    return [
      {
        id: "shop_vip_14",
        name: "⭐ Tiket Scholar VIP (14 Hari)",
        desc: "Hadiah Besar! Akses model AI Llama 3.3 70B + Kuota Tanya AI 30x/hari & Buat Materi 10x/hari.",
        cost: 350,
        highlight: true,
      },
      {
        id: "shop_shield",
        name: "🛡️ 1x Perisai Streak",
        desc: "Menjaga streak harianmu tetap aman saat berhalangan belajar 1 hari.",
        cost: 80,
      },
      {
        id: "shop_frame_gold",
        name: "👑 Bingkai Avatar Emas",
        desc: "Hiasi foto profil dengan bingkai cahaya emas.",
        cost: 120,
      },
      {
        id: "shop_frame_diamond",
        name: "💎 Bingkai Avatar Berlian",
        desc: "Bingkai kristal biru berkilau untuk foto profil.",
        cost: 220,
      },
    ];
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

  function renderProfileExtras() {
    const container = document.getElementById("v2-profile-extras");
    if (!container) return;

    const p = getProfile();
    syncStatsHeader(p);

    const today = getTodayISO();
    const alreadyCheckedIn = (p.checkInDates || []).includes(today);
    const totalCheckIns = (p.checkInDates || []).length;
    const lv = Math.floor((p.xp || 0) / 100) + 1;
    const rankTitle = getRankTitle(lv);
    const vip = isVipActive(p);
    const vipExpiryStr = vip
      ? new Date(p.vipUntil).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })
      : "";

    const levelRewards = getLevelRewardsData(lv);
    const claimedLvSet = new Set(p.claimedLevels || []);

    const milestones = getMilestonesData(p);
    const claimedSet = new Set(p.claimedMilestones || []);

    const shopItems = getShopItems();

    const issueDate = new Date().toLocaleDateString("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });

    container.innerHTML = `
      <!-- 0. STATUS DOMPET KOIN, PERISAI & TIKET SCHOLAR VIP -->
      <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-5 shadow-xs space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-base sm:text-lg font-extrabold">🎒 Inventaris & Status AI</h2>
            <p class="text-xs opacity-70">Kumpulkan Koin & naikkan Level untuk membuka AI kelas atas</p>
          </div>
          <span class="px-3 py-1 rounded-full text-xs font-extrabold ${
            vip ? "bg-amber-500 text-white" : "bg-gray-200 dark:bg-[#0D1512] opacity-80"
          }">
            ${vip ? `⭐ Scholar VIP (s.d. ${esc(vipExpiryStr)})` : "Akun Standar (AI 8B)"}
          </span>
        </div>

        <div class="grid grid-cols-3 gap-2.5 text-center">
          <div class="p-3 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200 dark:border-[#263A32]">
            <div class="text-[11px] opacity-70 font-bold">Koin Study</div>
            <div class="text-base sm:text-lg font-extrabold text-amber-600">🪙 ${p.coins || 0}</div>
          </div>
          <div class="p-3 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200 dark:border-[#263A32]">
            <div class="text-[11px] opacity-70 font-bold">Perisai Streak</div>
            <div class="text-base sm:text-lg font-extrabold">🛡️ ${p.streakShields || 0}</div>
          </div>
          <div class="p-3 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200 dark:border-[#263A32]">
            <div class="text-[11px] opacity-70 font-bold">Kuota Tanya AI</div>
            <div class="text-base sm:text-lg font-extrabold text-emerald-600">${vip ? "30x / hari" : "5x / hari"}</div>
          </div>
        </div>

        ${p.ownedFrames.length > 1 ? `
          <div class="flex flex-wrap items-center gap-2 pt-1 text-xs">
            <span class="font-bold opacity-75">Bingkai Foto:</span>
            ${p.ownedFrames.map(fr => {
              const label = fr === "gold" ? "👑 Emas" : fr === "diamond" ? "💎 Berlian" : "Polos";
              const active = p.activeFrame === fr;
              return `<button type="button" data-equip-frame="${esc(fr)}" class="px-3 py-1 rounded-lg font-bold border ${
                active ? "bg-[#1B4332] text-white border-[#1B4332]" : "border-gray-300 dark:border-[#263A32]"
              }">${label}</button>`;
            }).join("")}
          </div>
        ` : ""}
      </div>

      <!-- 1. HADIAH KENAIKAN LEVEL -->
      <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-5 shadow-xs space-y-3">
        <div>
          <h2 class="text-base sm:text-lg font-extrabold">🎁 Hadiah Kenaikan Level</h2>
          <p class="text-xs opacity-70">Setiap naik level, klaim hadiah eksklusif langsung di sini (Levelmu: <strong>Lv. ${lv}</strong>)</p>
        </div>
        <div class="space-y-2">
          ${levelRewards.map(lr => {
            const isClaimed = claimedLvSet.has(lr.level);
            return `
              <div class="flex items-center justify-between gap-3 p-3 rounded-xl border border-gray-200 dark:border-[#263A32] bg-[#F4F7F4] dark:bg-[#0D1512]">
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
                  class="px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap ${
                    isClaimed
                      ? "bg-emerald-600/15 text-emerald-600"
                      : lr.unlocked
                      ? "bg-amber-500 hover:bg-amber-600 text-white shadow-xs"
                      : "bg-gray-200 dark:bg-gray-800 opacity-50"
                  }"
                >
                  ${isClaimed ? "✓ Diklaim" : lr.unlocked ? "Klaim Hadiah" : `Butuh Lv. ${lr.level}`}
                </button>
              </div>
            `;
          }).join("")}
        </div>
      </div>

      <!-- 2. TOKO PENUKARAN KOIN (HADIAH BESAR SCHOLAR VIP) -->
      <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-5 shadow-xs space-y-3">
        <div class="flex items-center justify-between">
          <div>
            <h2 class="text-base sm:text-lg font-extrabold">🏪 Toko Penukaran Koin Study</h2>
            <p class="text-xs opacity-70">Tukarkan koin hasil belajar dengan Tiket AI VIP atau item profil</p>
          </div>
          <span class="text-xs font-extrabold text-amber-600">🪙 ${p.coins || 0} Koin</span>
        </div>
        <div class="space-y-2.5">
          ${shopItems.map(item => {
            const alreadyOwnedFrame =
              (item.id === "shop_frame_gold" && p.ownedFrames.includes("gold")) ||
              (item.id === "shop_frame_diamond" && p.ownedFrames.includes("diamond"));
            const canAfford = (p.coins || 0) >= item.cost;

            return `
              <div class="flex items-center justify-between gap-3 p-3.5 rounded-xl border ${
                item.highlight
                  ? "border-amber-500/60 bg-amber-500/5"
                  : "border-gray-200 dark:border-[#263A32] bg-[#F4F7F4] dark:bg-[#0D1512]"
              }">
                <div>
                  <div class="text-xs sm:text-sm font-extrabold">${esc(item.name)}</div>
                  <div class="text-[11px] opacity-75 mt-0.5">${esc(item.desc)}</div>
                </div>
                <button
                  type="button"
                  data-buy-shop="${esc(item.id)}"
                  ${alreadyOwnedFrame || !canAfford ? "disabled" : ""}
                  class="px-3.5 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap ${
                    alreadyOwnedFrame
                      ? "bg-emerald-600/15 text-emerald-600"
                      : canAfford
                      ? "bg-[#1B4332] hover:bg-[#2D6A4F] text-white shadow-xs"
                      : "bg-gray-200 dark:bg-gray-800 opacity-50"
                  }"
                >
                  ${alreadyOwnedFrame ? "✓ Dimiliki" : `🪙 ${item.cost} Koin`}
                </button>
              </div>
            `;
          }).join("")}
        </div>
      </div>

      <!-- 3. CHECK-IN HARIAN & KALENDER BELAJAR -->
      <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-5 shadow-xs space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-base sm:text-lg font-extrabold">📅 Kalender & Check-In Harian</h2>
            <p class="text-xs opacity-70">Total kehadiran belajar: <strong>${totalCheckIns} Hari</strong></p>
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
            ${alreadyCheckedIn ? "✓ Sudah Check-In Hari Ini" : "🎁 Check-In (+15 XP & +10 Koin)"}
          </button>
        </div>

        ${buildCalendarHTML(p)}
      </div>

      <!-- 4. MISI PENCAPAIAN (MILESTONE XP & KOIN) -->
      <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-5 shadow-xs space-y-3">
        <div>
          <h2 class="text-base sm:text-lg font-extrabold">🏅 Misi Pencapaian & Tantangan</h2>
          <p class="text-xs opacity-70">Selesaikan target belajar untuk memperoleh XP dan Koin Study</p>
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
                  class="px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap ${
                    isClaimed
                      ? "bg-emerald-600/15 text-emerald-600"
                      : m.unlocked
                      ? "bg-[#1B4332] text-white hover:bg-[#2D6A4F]"
                      : "bg-gray-200 dark:bg-gray-800 opacity-50"
                  }"
                >
                  ${isClaimed ? "✓ Diklaim" : m.unlocked ? "Klaim Hadiah" : "Belum Tercapai"}
                </button>
              </div>
            `;
          }).join("")}
        </div>
      </div>

      <!-- 5. PEMBUATAN SERTIFIKAT ASLI (PENCAPAIAN BELAJAR) -->
      <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-5 shadow-xs space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-base sm:text-lg font-extrabold">🎓 Sertifikat Pencapaian Resmi</h2>
            <p class="text-xs opacity-70">Sertifikat asli otomatis berdasarkan nama, level, dan total XP belajarmu</p>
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
              Atas dedikasi dan konsistensi dalam pembelajaran mandiri pada platform <strong>Nation Study</strong> dengan capaian predikat <strong>${esc(rankTitle)} (Level ${lv})</strong>, total perolehan <strong>${p.xp || 0} Poin XP</strong>, serta rekor <strong>${totalCheckIns} Hari Kehadiran Belajar</strong>.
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
    `;
  }

  // =========================================================================
  // 3. DOWNLOAD SERTIFIKAT (PNG & PDF)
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
  // 4. EVENT LISTENERS
  // =========================================================================
  document.addEventListener("change", function (e) {
    if (e.target && e.target.id === "profile-photo-input" && e.target.files?.[0]) {
      e.stopImmediatePropagation();
      const file = e.target.files[0];
      e.target.value = "";
      openCropModal(file);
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

    // Tutup / Simpan Hasil Pangkas Foto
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
        const imgEl = document.getElementById("profile-avatar-img");
        if (imgEl) imgEl.src = dataUrl;
        document.getElementById("ns-crop-modal")?.classList.add("hidden");
        toast("Foto profil berhasil dipangkas & disimpan!");
      }
      return;
    }

    // Ganti Bingkai Foto Aktif
    const equipBtn = t.closest("[data-equip-frame]");
    if (equipBtn) {
      const fr = equipBtn.getAttribute("data-equip-frame");
      const p = getProfile();
      if (p.ownedFrames.includes(fr)) {
        p.activeFrame = fr;
        saveProfile(p);
        renderProfileExtras();
        toast("Bingkai foto profil diperbarui!");
      }
      return;
    }

    // Check-In Harian (+15 XP & +10 Koin)
    if (t.closest("#v2-daily-checkin-btn")) {
      const p = getProfile();
      const today = getTodayISO();
      if (!p.checkInDates.includes(today)) {
        p.checkInDates.push(today);
        p.xp = (p.xp || 0) + 15;
        p.coins = (p.coins || 0) + 10;
        saveProfile(p);
        renderProfileExtras();
        toast("+15 XP & +10 Koin: Check-In harian berhasil!");
      }
      return;
    }

    // Navigasi Bulan Kalender
    if (t.closest("#v2-cal-prev")) {
      calState.month -= 1;
      if (calState.month < 0) { calState.month = 11; calState.year -= 1; }
      renderProfileExtras();
      return;
    }
    if (t.closest("#v2-cal-next")) {
      calState.month += 1;
      if (calState.month > 11) { calState.month = 0; calState.year += 1; }
      renderProfileExtras();
      return;
    }

    // Klaim Hadiah Kenaikan Level
    const lvBtn = t.closest("[data-claim-level]");
    if (lvBtn) {
      const targetLv = Number(lvBtn.getAttribute("data-claim-level"));
      const p = getProfile();
      const currentLv = Math.floor((p.xp || 0) / 100) + 1;
      const lr = getLevelRewardsData(currentLv).find(x => x.level === targetLv);

      if (lr && lr.unlocked && !p.claimedLevels.includes(targetLv)) {
        p.claimedLevels.push(targetLv);
        if (lr.coins) p.coins = (p.coins || 0) + lr.coins;
        if (lr.shield) p.streakShields = (p.streakShields || 0) + lr.shield;
        if (lr.frame && !p.ownedFrames.includes(lr.frame)) {
          p.ownedFrames.push(lr.frame);
          p.activeFrame = lr.frame;
        }
        if (lr.vipDays) {
          const baseTime = isVipActive(p) ? new Date(p.vipUntil).getTime() : Date.now();
          p.vipUntil = new Date(baseTime + lr.vipDays * 86400000).toISOString();
        }
        saveProfile(p);
        renderProfileExtras();
        toast(`Hadiah Level ${targetLv} berhasil diklaim!`);
      }
      return;
    }

    // Tukar Koin di Toko Hadiah
    const buyBtn = t.closest("[data-buy-shop]");
    if (buyBtn) {
      const itemId = buyBtn.getAttribute("data-buy-shop");
      const p = getProfile();
      const item = getShopItems().find(x => x.id === itemId);
      if (item && (p.coins || 0) >= item.cost) {
        p.coins -= item.cost;
        if (itemId === "shop_vip_14") {
          const baseTime = isVipActive(p) ? new Date(p.vipUntil).getTime() : Date.now();
          p.vipUntil = new Date(baseTime + 14 * 86400000).toISOString();
          toast("⭐ Selamat! Tiket Scholar VIP aktif 14 hari (AI 70B terbuka)!");
        } else if (itemId === "shop_shield") {
          p.streakShields = (p.streakShields || 0) + 1;
          toast("🛡️ 1x Perisai Streak ditambahkan!");
        } else if (itemId === "shop_frame_gold") {
          if (!p.ownedFrames.includes("gold")) p.ownedFrames.push("gold");
          p.activeFrame = "gold";
          toast("👑 Bingkai Avatar Emas terpasang!");
        } else if (itemId === "shop_frame_diamond") {
          if (!p.ownedFrames.includes("diamond")) p.ownedFrames.push("diamond");
          p.activeFrame = "diamond";
          toast("💎 Bingkai Avatar Berlian terpasang!");
        }
        saveProfile(p);
        renderProfileExtras();
      }
      return;
    }

    // Klaim Misi Pencapaian
    const claimBtn = t.closest("[data-claim-milestone]");
    if (claimBtn) {
      const mid = claimBtn.getAttribute("data-claim-milestone");
      const p = getProfile();
      const ms = getMilestonesData(p).find(x => x.id === mid);
      if (ms && ms.unlocked && !p.claimedMilestones.includes(mid)) {
        p.claimedMilestones.push(mid);
        p.xp = (p.xp || 0) + ms.xp;
        p.coins = (p.coins || 0) + (ms.coins || 0);
        saveProfile(p);
        renderProfileExtras();
        toast(`+${ms.xp} XP & +${ms.coins} Koin diklaim!`);
      }
      return;
    }

    // Download Sertifikat
    if (t.closest("#v2-dl-cert-png")) {
      downloadCertificate("png");
      return;
    }
    if (t.closest("#v2-dl-cert-pdf")) {
      downloadCertificate("pdf");
      return;
    }

    // Segarkan tampilan Profil Extras saat tab Profil dibuka atau Simpan Profil diklik
    if (t.closest('[data-nav-target="profil"]') || t.closest("#save-profile-btn")) {
      setTimeout(renderProfileExtras, 40);
    }
  });

  window.addEventListener("DOMContentLoaded", () => {
    renderProfileExtras();
  });
})();
