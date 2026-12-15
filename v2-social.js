/**
 * Nation Study V.2 — Fase 5 (v2-social.js)
 * 1. Sistem Login & Daftar Akun Pelajar (Username + PIN)
 * 2. Database Cloud Sync (Simpan & Muat seluruh Folder, Catatan, Jadwal, & XP ke Cloudflare KV)
 * 3. Sistem Rank Gelar Akademik, Papan Peringkat Nasional, & Adu Poin Harian (Duel XP)
 */

(function () {
  const AUTH_KEY = "nationStudy_cloudAccount";
  const PROFILE_KEY = "nationStudy_profile";
  const DUEL_KEY = "nationStudy_dailyDuel";

  const RANK_TIERS = [
    { min: 2000, name: "Grandmaster Study", icon: "👑", color: "bg-purple-600 text-white" },
    { min: 1000, name: "Berlian (Diamond)", icon: "💎", color: "bg-sky-500 text-white" },
    { min: 500, name: "Emas (Gold)", icon: "🥇", color: "bg-amber-500 text-white" },
    { min: 200, name: "Perak (Silver)", icon: "🥈", color: "bg-slate-400 text-white" },
    { min: 0, name: "Perunggu (Bronze)", icon: "🥉", color: "bg-orange-700 text-white" },
  ];

  const socialState = {
    authTab: "login", // "login" | "register"
    leaderboard: [],
    cloudStatus: "checking", // "checking" | "online" | "local"
    syncing: false,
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

  function getRankTier(xp) {
    const val = Number(xp || 0);
    return RANK_TIERS.find(t => val >= t.min) || RANK_TIERS[RANK_TIERS.length - 1];
  }

  function getLocalProfile() {
    try {
      const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}");
      return {
        name: p.name || "Pelajar Nation",
        bio: p.bio || "",
        xp: Number(p.xp || 0),
        streak: Number(p.streak || 1),
      };
    } catch (_) {
      return { name: "Pelajar Nation", bio: "", xp: 0, streak: 1 };
    }
  }

  function getSavedAccount() {
    try {
      const raw = localStorage.getItem(AUTH_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function saveAccount(acc) {
    if (acc) localStorage.setItem(AUTH_KEY, JSON.stringify(acc));
    else localStorage.removeItem(AUTH_KEY);
  }

  function packCloudData() {
    const data = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("nationStudy_") && k !== AUTH_KEY) {
        let val = localStorage.getItem(k);
        // Bersihkan blob URL sementara agar ringan disimpan di Cloud
        if (k === "nationStudy_folders" && val) {
          try {
            const folders = JSON.parse(val).map(f => ({
              ...f,
              materials: (f.materials || []).map(m => ({
                ...m,
                audioUrl: "",
              })),
            }));
            val = JSON.stringify(folders);
          } catch (_) {}
        }
        data[k] = val;
      }
    }
    return data;
  }

  function restoreCloudData(cloudData) {
    if (!cloudData || typeof cloudData !== "object") return;
    Object.keys(cloudData).forEach(k => {
      if (k.startsWith("nationStudy_") && k !== AUTH_KEY && cloudData[k] !== null) {
        localStorage.setItem(k, cloudData[k]);
      }
    });
  }

  function getFallbackLeaderboard() {
    const p = getLocalProfile();
    const acc = getSavedAccount();
    const me = {
      username: acc?.username || "kamu",
      displayName: acc?.displayName || p.name || "Kamu",
      xp: p.xp,
      streak: p.streak,
      isMe: true,
    };

    const peers = [
      { username: "raihan_ipa", displayName: "Raihan Pratama", xp: 640, streak: 9 },
      { username: "nadia_math", displayName: "Nadia Putri", xp: 480, streak: 7 },
      { username: "dimas_study", displayName: "Dimas Saputra", xp: 310, streak: 5 },
      { username: "aisyah_bio", displayName: "Aisyah Zahra", xp: 195, streak: 4 },
      { username: "bima_smp", displayName: "Bima Nugraha", xp: 90, streak: 2 },
    ];

    const list = [me, ...peers];
    list.sort((a, b) => (b.xp || 0) - (a.xp || 0));
    return list;
  }

  // =========================================================================
  // 1. SUNTIKKAN SUB-TAB "🏆 RANK & AKUN" KE HALAMAN PROFIL & KARTU BERANDA
  // =========================================================================
  function injectRankSubtabInProfile() {
    const profilView = document.getElementById("profil-view");
    if (!profilView || document.getElementById("rank-account-view")) return;

    const subnav = profilView.firstElementChild;
    if (subnav) {
      subnav.className = "p-1 rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] grid grid-cols-3 gap-1 shadow-xs";
      subnav.innerHTML = `
        <button type="button" data-profil-subtab="main" class="py-2 px-2 rounded-xl text-[11px] sm:text-xs font-extrabold bg-[#1B4332] text-white transition">
          👤 Profil
        </button>
        <button type="button" data-profil-subtab="rank" class="py-2 px-2 rounded-xl text-[11px] sm:text-xs font-extrabold text-gray-600 dark:text-gray-300 transition">
          🏆 Rank & Akun
        </button>
        <button type="button" data-profil-subtab="faq" class="py-2 px-2 rounded-xl text-[11px] sm:text-xs font-extrabold text-gray-600 dark:text-gray-300 transition">
          ❓ FAQ
        </button>
      `;
    }

    const rankPane = document.createElement("div");
    rankPane.id = "rank-account-view";
    rankPane.className = "hidden space-y-4";
    profilView.appendChild(rankPane);
  }

  function injectHomeRankWidget() {
    const beranda = document.getElementById("beranda-view");
    if (!beranda || document.getElementById("v2-home-rank-card")) return;

    const p = getLocalProfile();
    const tier = getRankTier(p.xp);
    const acc = getSavedAccount();

    const card = document.createElement("div");
    card.id = "v2-home-rank-card";
    card.className = "rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-4 shadow-xs flex items-center justify-between gap-3";
    card.innerHTML = `
      <div class="flex items-center gap-3">
        <div class="h-11 w-11 rounded-2xl ${tier.color} flex items-center justify-center text-xl shadow-xs shrink-0">
          ${tier.icon}
        </div>
        <div>
          <div class="flex items-center gap-1.5">
            <span class="text-xs sm:text-sm font-extrabold">Rank: ${esc(tier.name)}</span>
            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${acc ? "bg-emerald-600/15 text-emerald-600" : "bg-amber-500/15 text-amber-600"}">
              ${acc ? `☁️ @${esc(acc.username)}` : "Offline"}
            </span>
          </div>
          <p class="text-[11px] opacity-75 mt-0.5">Adu poin XP dengan pelajar lain & simpan data ke Cloud</p>
        </div>
      </div>
      <button type="button" id="v2-home-open-rank-btn" class="px-3.5 py-2 rounded-xl bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-xs font-bold shrink-0">
        🏆 Lihat Rank
      </button>
    `;

    beranda.appendChild(card);
  }

  function switchProfilTabAll(tab) {
    const mainPane = document.getElementById("v2-profil-main-pane");
    const rankPane = document.getElementById("rank-account-view");
    const faqPane = document.getElementById("faq-view");

    document.querySelectorAll("[data-profil-subtab]").forEach(btn => {
      const active = btn.getAttribute("data-profil-subtab") === tab;
      btn.className = active
        ? "py-2 px-2 rounded-xl text-[11px] sm:text-xs font-extrabold bg-[#1B4332] text-white transition"
        : "py-2 px-2 rounded-xl text-[11px] sm:text-xs font-extrabold text-gray-600 dark:text-gray-300 transition";
    });

    mainPane?.classList.toggle("hidden", tab !== "main");
    rankPane?.classList.toggle("hidden", tab !== "rank");
    faqPane?.classList.toggle("hidden", tab !== "faq");

    if (tab === "rank") {
      renderRankAndAccountPage();
      fetchLeaderboardFromCloud();
    }
  }

  // =========================================================================
  // 2. KONEKSI API CLOUD (/api/social)
  // =========================================================================
  async function fetchLeaderboardFromCloud() {
    try {
      const res = await fetch("/api/social");
      const json = await res.json();
      if (json.success && Array.isArray(json.leaderboard)) {
        socialState.cloudStatus = "online";
        socialState.leaderboard = json.leaderboard;
      } else {
        socialState.cloudStatus = "local";
        socialState.leaderboard = getFallbackLeaderboard();
      }
    } catch (_) {
      socialState.cloudStatus = "local";
      socialState.leaderboard = getFallbackLeaderboard();
    }
    renderRankAndAccountPage();
  }

  async function handleAuthSubmit(mode) {
    const username = document.getElementById("v2-auth-username")?.value.trim().toLowerCase() || "";
    const pin = document.getElementById("v2-auth-pin")?.value.trim() || "";
    const displayName = document.getElementById("v2-auth-display")?.value.trim() || username;
    const statusEl = document.getElementById("v2-auth-status");

    if (!username || !pin) {
      if (statusEl) statusEl.textContent = "❌ Isi Username dan PIN terlebih dahulu.";
      return;
    }

    const p = getLocalProfile();
    if (statusEl) statusEl.textContent = "⏳ Menghubungkan ke Database Cloud...";

    try {
      const res = await fetch("/api/social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: mode,
          username,
          pin,
          displayName,
          xp: p.xp,
          streak: p.streak,
          bio: p.bio,
          cloudData: packCloudData(),
        }),
      });

      const json = await res.json();

      // Jika Cloudflare KV belum di-bind, aktifkan mode Akun Lokal Hybrid agar fitur tetap berjalan lancar
      if (json.needsBinding) {
        socialState.cloudStatus = "local";
        saveAccount({
          username,
          pin,
          displayName: displayName || username,
          xp: p.xp,
          mode: "local",
          updatedAt: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
        });
        toast("Akun tersimpan di perangkat (Hubungkan KV 'DB' di Cloudflare untuk sinkron lintas HP).");
        renderRankAndAccountPage();
        return;
      }

      if (!res.ok || !json.success) {
        if (statusEl) statusEl.textContent = "❌ " + (json.error || "Gagal memproses akun.");
        return;
      }

      socialState.cloudStatus = "online";
      saveAccount({
        username: json.user.username,
        pin,
        displayName: json.user.displayName,
        xp: json.user.xp,
        mode: "cloud",
        updatedAt: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
      });

      if (mode === "login" && json.cloudData && Object.keys(json.cloudData).length) {
        restoreCloudData(json.cloudData);
        toast("Data dari Cloud berhasil dipulihkan! Memuat ulang...");
        setTimeout(() => location.reload(), 750);
        return;
      }

      toast(json.message || "Berhasil masuk!");
      await fetchLeaderboardFromCloud();
    } catch (err) {
      if (statusEl) statusEl.textContent = "❌ Koneksi gagal: " + err.message;
    }
  }

  async function syncNowToCloud(silent = false) {
    const acc = getSavedAccount();
    if (!acc || socialState.syncing) return;

    socialState.syncing = true;
    const p = getLocalProfile();

    try {
      const res = await fetch("/api/social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "sync",
          username: acc.username,
          pin: acc.pin,
          displayName: p.name || acc.displayName,
          xp: p.xp,
          streak: p.streak,
          bio: p.bio,
          cloudData: packCloudData(),
        }),
      });

      const json = await res.json();
      if (json.success) {
        socialState.cloudStatus = "online";
        acc.xp = p.xp;
        acc.displayName = p.name || acc.displayName;
        acc.updatedAt = new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
        saveAccount(acc);
        if (Array.isArray(json.leaderboard)) {
          socialState.leaderboard = json.leaderboard;
        }
        if (!silent) toast("☁️ Seluruh folder, catatan & XP tersimpan ke Cloud!");
      } else if (!silent) {
        toast(json.error || "Sinkronisasi lokal diperbarui.");
      }
    } catch (_) {
      if (!silent) toast("Gagal menghubungi server Cloud.");
    } finally {
      socialState.syncing = false;
      if (document.getElementById("rank-account-view") && !document.getElementById("rank-account-view").classList.contains("hidden")) {
        renderRankAndAccountPage();
      }
    }
  }

  // =========================================================================
  // 3. SISTEM ADU POIN HARIAN (DUEL XP)
  // =========================================================================
  function getTodayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function getActiveDuel() {
    try {
      const d = JSON.parse(localStorage.getItem(DUEL_KEY) || "null");
      if (d && d.date === getTodayISO()) return d;
      return null;
    } catch (_) {
      return null;
    }
  }

  function startDailyDuel(rivalUsername, rivalName, rivalXP) {
    const p = getLocalProfile();
    const targetXP = p.xp + 30; // Target kumpulkan +30 XP hari ini untuk menang duel
    const duel = {
      date: getTodayISO(),
      rivalUsername,
      rivalName,
      rivalXP,
      startXP: p.xp,
      targetXP,
      claimed: false,
    };
    localStorage.setItem(DUEL_KEY, JSON.stringify(duel));
    toast(`⚔️ Tantangan dimulai! Kumpulkan +30 XP hari ini untuk mengalahkan ${rivalName}!`);
    renderRankAndAccountPage();
  }

  function claimDuelReward() {
    const duel = getActiveDuel();
    const p = getLocalProfile();
    if (!duel || duel.claimed || p.xp < duel.targetXP) return;

    duel.claimed = true;
    localStorage.setItem(DUEL_KEY, JSON.stringify(duel));

    try {
      const raw = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}");
      raw.xp = (Number(raw.xp) || 0) + 50;
      localStorage.setItem(PROFILE_KEY, JSON.stringify(raw));
      const hx = document.getElementById("home-xp");
      const hl = document.getElementById("home-level");
      if (hx) hx.textContent = `${raw.xp} XP`;
      if (hl) hl.textContent = `Lv. ${Math.floor(raw.xp / 100) + 1}`;
    } catch (_) {}

    toast("🏆 Menang Adu Poin! +50 XP Bonus diklaim!");
    syncNowToCloud(true);
    renderRankAndAccountPage();
  }

  // =========================================================================
  // 4. RENDER HALAMAN RANK, LOGIN AKUN, & DATABASE CLOUD
  // =========================================================================
  function renderRankAndAccountPage() {
    const view = document.getElementById("rank-account-view");
    if (!view) return;

    const p = getLocalProfile();
    const tier = getRankTier(p.xp);
    const acc = getSavedAccount();
    const board = socialState.leaderboard.length ? socialState.leaderboard : getFallbackLeaderboard();
    const duel = getActiveDuel();

    // Hitung progress ke Rank berikutnya
    const nextTier = [...RANK_TIERS].reverse().find(t => t.min > p.xp);
    const nextPercent = nextTier ? Math.min(100, Math.round((p.xp / nextTier.min) * 100)) : 100;

    view.innerHTML = `
      <!-- Banner Status Rank Pelajar -->
      <div class="rounded-2xl p-5 text-white shadow-md space-y-3" style="background: linear-gradient(135deg, #1B4332 0%, #24553F 60%, #163829 100%);">
        <div class="flex items-center justify-between gap-2">
          <span class="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider px-3 py-1 rounded-full bg-amber-500 text-white">
            ${tier.icon} Rank ${esc(tier.name)}
          </span>
          <span class="text-xs font-extrabold text-amber-300">${p.xp} XP • 🔥 ${p.streak} Hari</span>
        </div>

        <div>
          <h2 class="text-lg sm:text-xl font-extrabold">${esc(acc?.displayName || p.name)}</h2>
          <p class="text-xs text-emerald-100/90 mt-0.5">
            ${nextTier
              ? `Kumpulkan <strong>${nextTier.min - p.xp} XP</strong> lagi untuk naik ke Rank <strong>${esc(nextTier.name)}</strong>!`
              : "Kamu sudah mencapai Rank tertinggi di Nation Study!"}
          </p>
        </div>

        <div class="w-full h-2.5 rounded-full bg-black/25 overflow-hidden">
          <div class="h-full rounded-full bg-amber-400 transition-all duration-500" style="width: ${nextPercent}%;"></div>
        </div>
      </div>

      <!-- Panel Akun & Database Cloud -->
      <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-4 sm:p-5 shadow-xs space-y-3.5">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h3 class="text-sm sm:text-base font-extrabold">☁️ Akun Pelajar & Database Cloud</h3>
            <p class="text-[11px] opacity-70">Simpan folder Study & skor XP agar aman saat ganti perangkat</p>
          </div>
          <span class="px-2.5 py-1 rounded-full text-[10px] font-extrabold ${
            socialState.cloudStatus === "online"
              ? "bg-emerald-600/15 text-emerald-600"
              : "bg-amber-500/15 text-amber-600"
          }">
            ${socialState.cloudStatus === "online" ? "● Cloud Aktif" : "● Mode Perangkat"}
          </span>
        </div>

        ${acc ? `
          <div class="p-3.5 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200 dark:border-[#263A32] flex flex-wrap items-center justify-between gap-3">
            <div>
              <div class="text-xs font-extrabold text-[#1B4332] dark:text-emerald-400">@${esc(acc.username)}</div>
              <div class="text-[11px] opacity-70">Sinkron terakhir: ${esc(acc.updatedAt || "Baru saja")}</div>
            </div>
            <div class="flex items-center gap-2">
              <button type="button" id="v2-cloud-sync-btn" class="px-3.5 py-2 rounded-xl bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-xs font-bold">
                🔄 Sinkronkan Cloud
              </button>
              <button type="button" id="v2-cloud-logout-btn" class="px-3 py-2 rounded-xl border border-red-300 text-red-600 text-xs font-bold">
                Keluar
              </button>
            </div>
          </div>
        ` : `
          <div class="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512]">
            <button type="button" data-auth-mode="login" class="py-1.5 rounded-lg text-xs font-extrabold ${socialState.authTab === "login" ? "bg-[#1B4332] text-white" : "opacity-75"}">
              Masuk Akun
            </button>
            <button type="button" data-auth-mode="register" class="py-1.5 rounded-lg text-xs font-extrabold ${socialState.authTab === "register" ? "bg-[#1B4332] text-white" : "opacity-75"}">
              Daftar Baru
            </button>
          </div>

          <form id="v2-cloud-auth-form" class="space-y-2.5">
            ${socialState.authTab === "register" ? `
              <div>
                <label class="block text-[11px] font-bold uppercase opacity-70 mb-1">Nama Tampilan di Leaderboard</label>
                <input type="text" id="v2-auth-display" value="${esc(p.name)}" placeholder="Contoh: Raka SMP 8" class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-transparent px-3 py-2 text-xs sm:text-sm" />
              </div>
            ` : ""}
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label class="block text-[11px] font-bold uppercase opacity-70 mb-1">Username Unik</label>
                <input type="text" id="v2-auth-username" placeholder="contoh: raka_study" class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-transparent px-3 py-2 text-xs sm:text-sm" />
              </div>
              <div>
                <label class="block text-[11px] font-bold uppercase opacity-70 mb-1">PIN Rahasia (4–6 Angka)</label>
                <input type="password" inputmode="numeric" maxlength="6" id="v2-auth-pin" placeholder="123456" class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-transparent px-3 py-2 text-xs sm:text-sm" />
              </div>
            </div>
            <div class="flex items-center justify-between gap-2 pt-1">
              <span id="v2-auth-status" class="text-[11px] opacity-75">Gratis tanpa email & verifikasi usia.</span>
              <button type="submit" class="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold shrink-0">
                ${socialState.authTab === "login" ? "Masuk & Muat Data" : "Daftar & Simpan Cloud"}
              </button>
            </div>
          </form>
        `}

        ${socialState.cloudStatus === "local" ? `
          <details class="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-[11px] space-y-1.5">
            <summary class="font-extrabold text-amber-700 dark:text-amber-300 cursor-pointer">
              ℹ️ Cara Aktifkan Sinkronisasi Lintas HP (Cloudflare KV Gratis)
            </summary>
            <ol class="list-decimal list-inside space-y-1 opacity-85 pt-1 leading-relaxed">
              <li>Buka dashboard <strong>Cloudflare</strong> → menu <strong>Storage & Databases</strong> → <strong>KV</strong> → ketuk <strong>Create a namespace</strong> (beri nama <code>NATION_STUDY_DB</code>).</li>
              <li>Buka proyek <strong>Workers & Pages</strong> → pilih <strong>nation-study2</strong> → <strong>Settings</strong> → <strong>Bindings</strong> → ketuk <strong>Add</strong> → pilih <strong>KV namespace</strong>.</li>
              <li>Isi Variable name: <code>DB</code> dan pilih namespace <code>NATION_STUDY_DB</code>, lalu <strong>Retry deployment</strong>.</li>
            </ol>
          </details>
        ` : ""}
      </div>

      <!-- Arena Adu Poin Harian (Duel XP) -->
      <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-4 sm:p-5 shadow-xs space-y-3">
        <div class="flex items-center justify-between">
          <div>
            <h3 class="text-sm sm:text-base font-extrabold">⚔️ Adu Poin Belajar Harian</h3>
            <p class="text-[11px] opacity-70">Tantang pelajar di papan peringkat & menangkan +50 XP bonus</p>
          </div>
          <span class="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-600 text-[11px] font-extrabold">+50 XP</span>
        </div>

        ${duel ? (() => {
          const gained = Math.max(0, p.xp - duel.startXP);
          const pct = Math.min(100, Math.round((gained / 30) * 100));
          const won = p.xp >= duel.targetXP;
          return `
            <div class="p-3.5 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200 dark:border-[#263A32] space-y-2.5">
              <div class="flex items-center justify-between text-xs font-extrabold">
                <span>Lawan: ${esc(duel.rivalName)}</span>
                <span class="text-[#1B4332] dark:text-emerald-400">Progres: ${gained} / 30 XP</span>
              </div>
              <div class="w-full h-2.5 rounded-full bg-gray-200 dark:bg-gray-800 overflow-hidden">
                <div class="h-full rounded-full bg-[#1B4332] transition-all" style="width: ${pct}%;"></div>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-[11px] opacity-75">Kumpulkan XP dari kuis, check-in, & timer fokus</span>
                ${won
                  ? (duel.claimed
                      ? `<span class="text-xs font-extrabold text-emerald-600">✅ Hadiah Diklaim</span>`
                      : `<button type="button" id="v2-claim-duel-btn" class="px-3.5 py-1.5 rounded-xl bg-amber-500 text-white text-xs font-extrabold animate-bounce">🎁 Klaim +50 XP</button>`)
                  : `<span class="text-[11px] font-bold text-amber-600">Sedang Berlangsung</span>`}
              </div>
            </div>
          `;
        })() : `
          <div class="p-3.5 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-dashed border-gray-300 dark:border-[#263A32] text-xs opacity-80">
            Pilih tombol <strong>⚔️ Tantang</strong> di samping nama pelajar pada papan peringkat di bawah untuk memulai duel hari ini!
          </div>
        `}
      </div>

      <!-- Papan Peringkat Nasional (Leaderboard) -->
      <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-4 sm:p-5 shadow-xs space-y-3">
        <div class="flex items-center justify-between">
          <h3 class="text-sm sm:text-base font-extrabold">🏆 Papan Peringkat Pelajar</h3>
          <button type="button" id="v2-refresh-board-btn" class="text-xs font-bold text-[#2D6A4F] dark:text-emerald-400 hover:underline">
            🔄 Segarkan
          </button>
        </div>

        <div class="space-y-2">
          ${board.map((item, idx) => {
            const rankNum = idx + 1;
            const itemTier = getRankTier(item.xp);
            const isMe = (acc && item.username === acc.username) || item.isMe;
            const medal = rankNum === 1 ? "🥇" : rankNum === 2 ? "🥈" : rankNum === 3 ? "🥉" : `#${rankNum}`;

            return `
              <div class="p-3 rounded-xl border flex items-center justify-between gap-2 ${
                isMe
                  ? "border-[#1B4332] bg-emerald-900/10"
                  : "border-gray-200 dark:border-[#263A32] bg-[#F4F7F4]/60 dark:bg-[#0D1512]"
              }">
                <div class="flex items-center gap-2.5 min-w-0">
                  <div class="w-7 text-center font-extrabold text-sm shrink-0">${medal}</div>
                  <div class="min-w-0">
                    <div class="flex items-center gap-1.5">
                      <span class="text-xs sm:text-sm font-extrabold truncate">${esc(item.displayName || item.username)}</span>
                      ${isMe ? `<span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-[#1B4332] text-white">Kamu</span>` : ""}
                    </div>
                    <div class="text-[11px] opacity-75">
                      ${itemTier.icon} ${esc(itemTier.name)} • 🔥 ${item.streak || 1} Hari
                    </div>
                  </div>
                </div>

                <div class="flex items-center gap-2 shrink-0">
                  <span class="text-xs sm:text-sm font-extrabold text-amber-600">${item.xp || 0} XP</span>
                  ${!isMe ? `
                    <button type="button" data-duel-user="${esc(item.username)}" data-duel-name="${esc(item.displayName || item.username)}" data-duel-xp="${item.xp || 0}" class="px-2.5 py-1 rounded-lg bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-[11px] font-bold">
                      ⚔️ Tantang
                    </button>
                  ` : ""}
                </div>
              </div>
            `;
          }).join("")}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // 5. EVENT LISTENERS
  // =========================================================================
  document.addEventListener("click", function (e) {
    const t = e.target;

    // Navigasi ke Profil -> pastikan sub-tab Rank & Akun terpasang
    const navBtn = t.closest("[data-nav-target]");
    if (navBtn && navBtn.getAttribute("data-nav-target") === "profil") {
      injectRankSubtabInProfile();
      switchProfilTabAll("main");
    }

    // Tombol pintasan "Lihat Rank" di Beranda
    if (t.closest("#v2-home-open-rank-btn")) {
      const profNav = document.querySelector('.nav-btn[data-nav-target="profil"]');
      if (profNav) profNav.click();
      setTimeout(() => {
        injectRankSubtabInProfile();
        switchProfilTabAll("rank");
      }, 20);
      return;
    }

    // Intercept perpindahan 3 sub-tab di Profil
    const profSubBtn = t.closest("[data-profil-subtab]");
    if (profSubBtn) {
      e.stopImmediatePropagation();
      const tab = profSubBtn.getAttribute("data-profil-subtab");
      switchProfilTabAll(tab);
      if (tab === "faq") {
        // Trigger render FAQ bawaan v2-core jika diperlukan
        const faqPane = document.getElementById("faq-view");
        if (faqPane && !faqPane.innerHTML.trim()) {
          faqPane.classList.remove("hidden");
        }
      }
      return;
    }

    // Switch Login / Daftar
    const authModeBtn = t.closest("[data-auth-mode]");
    if (authModeBtn) {
      socialState.authTab = authModeBtn.getAttribute("data-auth-mode");
      renderRankAndAccountPage();
      return;
    }

    // Sinkronkan Cloud / Keluar Akun
    if (t.closest("#v2-cloud-sync-btn")) {
      syncNowToCloud(false);
      return;
    }

    if (t.closest("#v2-cloud-logout-btn")) {
      if (confirm("Keluar dari akun Cloud di perangkat ini?")) {
        saveAccount(null);
        renderRankAndAccountPage();
        toast("Berhasil keluar dari akun Cloud.");
      }
      return;
    }

    // Segarkan Leaderboard
    if (t.closest("#v2-refresh-board-btn")) {
      toast("Memperbarui papan peringkat...");
      fetchLeaderboardFromCloud();
      return;
    }

    // Mulai Duel / Klaim Hadiah Duel
    const duelBtn = t.closest("[data-duel-user]");
    if (duelBtn) {
      startDailyDuel(
        duelBtn.getAttribute("data-duel-user"),
        duelBtn.getAttribute("data-duel-name"),
        Number(duelBtn.getAttribute("data-duel-xp") || 0)
      );
      return;
    }

    if (t.closest("#v2-claim-duel-btn")) {
      claimDuelReward();
      return;
    }

    // Simpan Profil -> otomatis ikut sinkron ke Cloud jika sudah login
    if (t.closest("#save-profile-btn")) {
      setTimeout(() => syncNowToCloud(true), 250);
    }
  }, true);

  document.addEventListener("submit", function (e) {
    if (e.target && e.target.id === "v2-cloud-auth-form") {
      e.preventDefault();
      handleAuthSubmit(socialState.authTab);
    }
  });

  window.addEventListener("DOMContentLoaded", () => {
    injectHomeRankWidget();
    injectRankSubtabInProfile();
    fetchLeaderboardFromCloud();
  });
})();
