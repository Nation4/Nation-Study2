/**
 * Nation Study V.2 — Sistem Login Asli (Google & Email), Gerbang Klik Pertama, Cloud Sync, & Rank
 */

(function () {
  // =========================================================================
  // TEMPELKAN KONFIGURASI FIREBASE ASLI DARI CONSOLE.FIREBASE.GOOGLE.COM DI SINI:
  // =========================================================================
  const FIREBASE_CONFIG = {
  apiKey: "AIzaSyAYSjmKVHOwiLEdl94UMSzC5xPSMgyQqqs",
  authDomain: "nation-study.firebaseapp.com",
  projectId: "nation-study",
  storageBucket: "nation-study.firebasestorage.app",
  messagingSenderId: "171189880774",
  appId: "1:171189880774:web:104967e6247b6a605714c7"
  };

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
    currentUser: null,
    authReady: false,
    authMode: "login", // "login" | "register"
    leaderboard: [],
    cloudStatus: "checking",
    syncing: false,
    lastSyncTime: "",
  };

  function isFirebaseConfigured() {
    return (
      FIREBASE_CONFIG.apiKey &&
      !FIREBASE_CONFIG.apiKey.startsWith("TEMPEL_") &&
      FIREBASE_CONFIG.projectId &&
      !FIREBASE_CONFIG.projectId.startsWith("TEMPEL_")
    );
  }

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
      el.className = "fixed top-20 right-4 z-[70] px-4 py-2.5 rounded-xl shadow-lg text-xs sm:text-sm font-bold text-white transition-opacity duration-300";
      el.style.backgroundColor = "#1B4332";
      el.style.borderLeft = "4px solid #D97706";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.opacity = "1";
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.style.opacity = "0"; }, 3200);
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

  function packCloudData() {
    const data = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("nationStudy_")) {
        let val = localStorage.getItem(k);
        if (k === "nationStudy_folders" && val) {
          try {
            const folders = JSON.parse(val).map(f => ({
              ...f,
              materials: (f.materials || []).map(m => ({ ...m, audioUrl: "" })),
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
    if (!cloudData || typeof cloudData !== "object") return false;
    let restored = false;
    Object.keys(cloudData).forEach(k => {
      if (k.startsWith("nationStudy_") && cloudData[k] !== null) {
        localStorage.setItem(k, cloudData[k]);
        restored = true;
      }
    });
    return restored;
  }

  // =========================================================================
  // 1. HALAMAN LOGIN PENUH (GOOGLE & EMAIL ASLI) + GERBANG KLIK PERTAMA
  // =========================================================================
  function createAuthGateScreen() {
    if (document.getElementById("v2-auth-gate-screen")) return;

    const screen = document.createElement("div");
    screen.id = "v2-auth-gate-screen";
    screen.className = "hidden fixed inset-0 z-[60] overflow-y-auto bg-[#F4F7F4] dark:bg-[#0D1512] text-[#1F2937] dark:text-[#E5ECE8] flex flex-col justify-between p-4 sm:p-6";
    document.body.appendChild(screen);
  }

  function openAuthGateScreen() {
    createAuthGateScreen();
    renderAuthGateScreen();
    const screen = document.getElementById("v2-auth-gate-screen");
    screen?.classList.remove("hidden");
  }

  function closeAuthGateScreen() {
    document.getElementById("v2-auth-gate-screen")?.classList.add("hidden");
  }

  function renderAuthGateScreen() {
    const screen = document.getElementById("v2-auth-gate-screen");
    if (!screen) return;

    const isReg = socialState.authMode === "register";
    const configured = isFirebaseConfigured();

    screen.innerHTML = `
      <div class="max-w-md w-full mx-auto my-auto space-y-5 py-4">
        <div class="flex items-center justify-between">
          <button type="button" id="v2-auth-back-btn" class="text-xs font-extrabold text-[#1B4332] dark:text-emerald-400 hover:underline">
            ← Kembali ke Beranda
          </button>
          <span class="px-2.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-extrabold uppercase">
            Nation Study V.2
          </span>
        </div>

        <!-- Header Akademik -->
        <div class="rounded-2xl p-5 text-white shadow-md text-center space-y-2" style="background: linear-gradient(135deg, #1B4332 0%, #2D6A4F 100%);">
          <div class="w-12 h-12 rounded-2xl bg-white/15 border border-white/25 mx-auto flex items-center justify-center text-2xl">
            🎓
          </div>
          <h1 class="text-xl font-extrabold">Masuk ke Ruang Belajar</h1>
          <p class="text-xs text-emerald-100 leading-relaxed">
            Simpan folder materi, rangkuman AI, & poin Rank secara otomatis di Cloud menggunakan akun Google atau Email.
          </p>
        </div>

        <!-- Kartu Pilihan Login Asli -->
        <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-5 shadow-lg space-y-4">
          ${!configured ? `
            <div class="p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
              ⚠️ <strong>Konfigurasi Firebase Belum Diisi:</strong> Tempelkan <code>FIREBASE_CONFIG</code> dari <em>console.firebase.google.com</em> ke baris atas file <code>v2-social.js</code> agar login Google & Email aktif.
            </div>
          ` : ""}

          <!-- Tombol Google Sign-In Resmi -->
          <button type="button" id="v2-google-signin-btn" class="w-full py-3 px-4 rounded-xl border-2 border-gray-300 dark:border-[#263A32] bg-white dark:bg-[#0D1512] hover:bg-gray-50 dark:hover:bg-[#1b2b24] flex items-center justify-center gap-3 text-sm font-extrabold shadow-2xs active:scale-[0.99] transition">
            <svg class="w-5 h-5 shrink-0" viewBox="0 0 24 24">
              <path fill="#EA4335" d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.7 14.8 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.7 2.8C6.2 7.2 8.9 5 12 5z"/>
              <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.7-.2-2.5H12v4.8h6.5c-.3 1.5-1.1 2.8-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.8z"/>
              <path fill="#FBBC05" d="M5.3 14.8c-.2-.8-.4-1.6-.4-2.5s.2-1.7.4-2.5L1.6 7C.6 8.9 0 11.1 0 13.5s.6 4.6 1.6 6.5l3.7-2.8z"/>
              <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.1 0-5.8-2.1-6.7-5l-3.7 2.8C3.5 21.4 7.4 24 12 24z"/>
            </svg>
            <span>Lanjutkan dengan Google</span>
          </button>

          <div class="relative flex items-center py-1">
            <div class="flex-grow border-t border-gray-200 dark:border-[#263A32]"></div>
            <span class="shrink mx-3 text-[11px] font-bold uppercase opacity-55">atau gunakan Email</span>
            <div class="flex-grow border-t border-gray-200 dark:border-[#263A32]"></div>
          </div>

          <!-- Tab Masuk / Daftar Email -->
          <div class="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512]">
            <button type="button" data-auth-mode="login" class="py-2 rounded-lg text-xs font-extrabold transition ${!isReg ? "bg-[#1B4332] text-white" : "opacity-75"}">
              Masuk dengan Email
            </button>
            <button type="button" data-auth-mode="register" class="py-2 rounded-lg text-xs font-extrabold transition ${isReg ? "bg-[#1B4332] text-white" : "opacity-75"}">
              Daftar Akun Email
            </button>
          </div>

          <!-- Form Email & Password Asli -->
          <form id="v2-email-auth-form" class="space-y-3">
            ${isReg ? `
              <div>
                <label class="block text-[11px] font-bold uppercase opacity-70 mb-1">Nama Lengkap / Panggilan</label>
                <input type="text" id="v2-email-name" required placeholder="Contoh: Raka Pratama" class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-transparent px-3.5 py-2.5 text-sm" />
              </div>
            ` : ""}

            <div>
              <label class="block text-[11px] font-bold uppercase opacity-70 mb-1">Alamat Email</label>
              <input type="email" id="v2-email-addr" required placeholder="nama@email.com" class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-transparent px-3.5 py-2.5 text-sm" />
            </div>

            <div>
              <div class="flex items-center justify-between mb-1">
                <label class="block text-[11px] font-bold uppercase opacity-70">Kata Sandi (Password)</label>
                ${!isReg ? `<button type="button" id="v2-forgot-pass-btn" class="text-[11px] font-bold text-amber-600 hover:underline">Lupa Password?</button>` : ""}
              </div>
              <input type="password" id="v2-email-pass" required minlength="6" placeholder="Minimal 6 karakter" class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-transparent px-3.5 py-2.5 text-sm" />
            </div>

            <div id="v2-auth-status" class="text-xs font-semibold text-center min-h-[18px] text-amber-600"></div>

            <button type="submit" id="v2-email-submit-btn" class="w-full py-3 rounded-xl bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-sm font-extrabold shadow-sm active:scale-[0.99] transition">
              ${isReg ? "✨ Daftar & Masuk Sekarang" : "🔓 Masuk Sekarang"}
            </button>
          </form>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // 2. INISIALISASI FIREBASE AUTH (GOOGLE & EMAIL ASLI)
  // =========================================================================
  function initFirebaseAuth() {
    createAuthGateScreen();

    if (!isFirebaseConfigured() || typeof firebase === "undefined") {
      socialState.authReady = true;
      fetchLeaderboardFromCloud();
      return;
    }

    if (!firebase.apps.length) {
      firebase.initializeApp(FIREBASE_CONFIG);
    }

    const auth = firebase.auth();

    // Tangani kembalian dari Google Redirect (khusus browser HP)
    auth.getRedirectResult().catch(err => {
      if (err?.message) toast("Login Google: " + err.message);
    });

    auth.onAuthStateChanged(async user => {
      socialState.authReady = true;
      socialState.currentUser = user || null;

      if (user) {
        closeAuthGateScreen();

        // Perbarui nama profil lokal dengan nama asli Google/Email jika masih default
        try {
          const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}");
          if ((!p.name || p.name === "Pelajar Nation") && user.displayName) {
            p.name = user.displayName;
            localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
          }
        } catch (_) {}

        await syncUserWithCloud(true);
        updateHomeAuthBanner();
        if (document.getElementById("rank-account-view")) {
          renderRankAndAccountPage();
        }
      } else {
        updateHomeAuthBanner();
        fetchLeaderboardFromCloud();
      }
    });
  }

  async function handleGoogleLogin() {
    const statusEl = document.getElementById("v2-auth-status");
    if (!isFirebaseConfigured() || typeof firebase === "undefined") {
      if (statusEl) statusEl.textContent = "❌ Isi FIREBASE_CONFIG di v2-social.js terlebih dahulu.";
      return;
    }

    const auth = firebase.auth();
    const provider = new firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });

    if (statusEl) statusEl.textContent = "⏳ Membuka jendela masuk Google...";

    try {
      await auth.signInWithPopup(provider);
      toast("✅ Berhasil masuk dengan akun Google!");
    } catch (err) {
      // Jika popup diblokir browser HP, otomatis gunakan redirect resmi Google
      if (
        err?.code === "auth/popup-blocked" ||
        err?.code === "auth/operation-not-supported-in-this-environment" ||
        err?.code === "auth/cancelled-popup-request"
      ) {
        if (statusEl) statusEl.textContent = "⏳ Mengalihkan ke halaman Google...";
        await auth.signInWithRedirect(provider);
      } else if (err?.code === "auth/unauthorized-domain") {
        if (statusEl) {
          statusEl.textContent = "❌ Tambahkan 'nation-study2.pages.dev' ke Authorized domains di Firebase Console.";
        }
      } else {
        if (statusEl) statusEl.textContent = "❌ " + (err?.message || "Gagal login Google.");
      }
    }
  }

  async function handleEmailLoginOrRegister() {
    const statusEl = document.getElementById("v2-auth-status");
    const submitBtn = document.getElementById("v2-email-submit-btn");

    if (!isFirebaseConfigured() || typeof firebase === "undefined") {
      if (statusEl) statusEl.textContent = "❌ Isi FIREBASE_CONFIG di v2-social.js terlebih dahulu.";
      return;
    }

    const email = document.getElementById("v2-email-addr")?.value.trim() || "";
    const password = document.getElementById("v2-email-pass")?.value || "";
    const name = document.getElementById("v2-email-name")?.value.trim() || "";

    if (!email || !password) {
      if (statusEl) statusEl.textContent = "❌ Email dan password wajib diisi.";
      return;
    }

    const auth = firebase.auth();
    if (submitBtn) submitBtn.disabled = true;
    if (statusEl) statusEl.textContent = "⏳ Memverifikasi akun...";

    try {
      if (socialState.authMode === "register") {
        const cred = await auth.createUserWithEmailAndPassword(email, password);
        if (name && cred.user) {
          await cred.user.updateProfile({ displayName: name });
        }
        toast("✅ Akun Email berhasil dibuat & masuk!");
      } else {
        await auth.signInWithEmailAndPassword(email, password);
        toast("✅ Berhasil masuk dengan Email!");
      }
    } catch (err) {
      const code = err?.code || "";
      let msg = err?.message || "Gagal memproses akun.";
      if (code === "auth/email-already-in-use") msg = "Email ini sudah terdaftar. Silakan pindah ke tab Masuk.";
      else if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") {
        msg = "Email atau kata sandi salah. Periksa kembali.";
      } else if (code === "auth/weak-password") {
        msg = "Kata sandi terlalu lemah (minimal 6 karakter).";
      }
      if (statusEl) statusEl.textContent = "❌ " + msg;
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  }

  async function handleForgotPassword() {
    const statusEl = document.getElementById("v2-auth-status");
    if (!isFirebaseConfigured() || typeof firebase === "undefined") return;

    const email = document.getElementById("v2-email-addr")?.value.trim() || "";
    if (!email) {
      if (statusEl) statusEl.textContent = "⚠️ Ketik alamat emailmu di atas terlebih dahulu, lalu klik Lupa Password.";
      return;
    }

    try {
      await firebase.auth().sendPasswordResetEmail(email);
      if (statusEl) statusEl.textContent = "✅ Link reset password sudah dikirim ke kotak masuk emailmu!";
    } catch (err) {
      if (statusEl) statusEl.textContent = "❌ " + (err?.message || "Gagal mengirim email reset.");
    }
  }

  // =========================================================================
  // 3. SINKRONISASI CLOUDFLARE KV (/api/social)
  // =========================================================================
  async function syncUserWithCloud(preferCloudOnFirstLoad = false, showToast = false) {
    const user = socialState.currentUser;
    if (!user || socialState.syncing) return;

    socialState.syncing = true;
    const p = getLocalProfile();
    const providerId = user.providerData?.[0]?.providerId || "password";

    try {
      const res = await fetch("/api/social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          uid: user.uid,
          email: user.email || "",
          displayName: user.displayName || p.name || "Pelajar Nation",
          photoURL: user.photoURL || "",
          provider: providerId,
          xp: p.xp,
          streak: p.streak,
          preferCloud: preferCloudOnFirstLoad,
          cloudData: packCloudData(),
        }),
      });

      const json = await res.json();
      if (json.success) {
        socialState.cloudStatus = "online";
        socialState.lastSyncTime = new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
        if (Array.isArray(json.leaderboard)) {
          socialState.leaderboard = json.leaderboard;
        }

        if (preferCloudOnFirstLoad && json.isReturningUser && json.cloudData) {
          const prevFolders = localStorage.getItem("nationStudy_folders") || "[]";
          restoreCloudData(json.cloudData);
          const nowFolders = localStorage.getItem("nationStudy_folders") || "[]";
          if (prevFolders === "[]" && nowFolders !== "[]") {
            toast("☁️ Data belajar dari akunmu berhasil dipulihkan!");
          }
        }
        if (showToast) toast("☁️ Seluruh folder & XP berhasil disinkronkan ke Cloud!");
      } else {
        socialState.cloudStatus = "local";
      }
    } catch (_) {
      socialState.cloudStatus = "local";
    } finally {
      socialState.syncing = false;
      if (document.getElementById("rank-account-view") && !document.getElementById("rank-account-view").classList.contains("hidden")) {
        renderRankAndAccountPage();
      }
    }
  }

  async function fetchLeaderboardFromCloud() {
    try {
      const res = await fetch("/api/social");
      const json = await res.json();
      if (json.success && Array.isArray(json.leaderboard)) {
        socialState.cloudStatus = "online";
        socialState.leaderboard = json.leaderboard;
      } else {
        socialState.cloudStatus = "local";
      }
    } catch (_) {
      socialState.cloudStatus = "local";
    }
  }

  // =========================================================================
  // 4. UI BERANDA, PROFIL (RANK & AKUN), & ADU POIN HARIAN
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

  function updateHomeAuthBanner() {
    const beranda = document.getElementById("beranda-view");
    if (!beranda) return;

    let card = document.getElementById("v2-home-rank-card");
    if (!card) {
      card = document.createElement("div");
      card.id = "v2-home-rank-card";
      beranda.appendChild(card);
    }

    const p = getLocalProfile();
    const tier = getRankTier(p.xp);
    const u = socialState.currentUser;

    card.className = "rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-4 shadow-xs flex items-center justify-between gap-3";
    card.innerHTML = `
      <div class="flex items-center gap-3 min-w-0">
        ${u?.photoURL
          ? `<img src="${esc(u.photoURL)}" class="h-11 w-11 rounded-2xl object-cover border-2 border-amber-500 shrink-0" />`
          : `<div class="h-11 w-11 rounded-2xl ${tier.color} flex items-center justify-center text-xl shadow-xs shrink-0">${tier.icon}</div>`}
        <div class="min-w-0">
          <div class="flex items-center gap-1.5">
            <span class="text-xs sm:text-sm font-extrabold truncate">${u ? esc(u.displayName || u.email) : `Rank: ${esc(tier.name)}`}</span>
            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${u ? "bg-emerald-600/15 text-emerald-600" : "bg-amber-500/15 text-amber-600"}">
              ${u ? "● Terhubung" : "Belum Masuk"}
            </span>
          </div>
          <p class="text-[11px] opacity-75 truncate mt-0.5">
            ${u ? `${tier.icon} ${esc(tier.name)} • ${esc(u.email)}` : "Masuk dengan Google atau Email untuk simpan data & adu poin"}
          </p>
        </div>
      </div>
      <button type="button" id="v2-home-open-rank-btn" class="px-3.5 py-2 rounded-xl bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-xs font-bold shrink-0">
        ${u ? "🏆 Lihat Rank" : "🔐 Masuk"}
      </button>
    `;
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

  function getTodayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function getActiveDuel() {
    try {
      const d = JSON.parse(localStorage.getItem(DUEL_KEY) || "null");
      return d && d.date === getTodayISO() ? d : null;
    } catch (_) {
      return null;
    }
  }

  function renderRankAndAccountPage() {
    const view = document.getElementById("rank-account-view");
    if (!view) return;

    const p = getLocalProfile();
    const tier = getRankTier(p.xp);
    const u = socialState.currentUser;
    const duel = getActiveDuel();

    const board = socialState.leaderboard.length
      ? socialState.leaderboard
      : [
          {
            uid: u?.uid || "me",
            displayName: u?.displayName || p.name,
            email: u?.email || "",
            photoURL: u?.photoURL || "",
            xp: p.xp,
            streak: p.streak,
            isMe: true,
          },
          { uid: "p1", displayName: "Raihan Pratama", xp: 640, streak: 9 },
          { uid: "p2", displayName: "Nadia Putri", xp: 480, streak: 7 },
          { uid: "p3", displayName: "Dimas Saputra", xp: 310, streak: 5 },
          { uid: "p4", displayName: "Aisyah Zahra", xp: 195, streak: 4 },
        ].sort((a, b) => (b.xp || 0) - (a.xp || 0));

    const nextTier = [...RANK_TIERS].reverse().find(t => t.min > p.xp);
    const nextPercent = nextTier ? Math.min(100, Math.round((p.xp / nextTier.min) * 100)) : 100;

    view.innerHTML = `
      <!-- Banner Rank -->
      <div class="rounded-2xl p-5 text-white shadow-md space-y-3" style="background: linear-gradient(135deg, #1B4332 0%, #24553F 60%, #163829 100%);">
        <div class="flex items-center justify-between gap-2">
          <span class="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider px-3 py-1 rounded-full bg-amber-500 text-white">
            ${tier.icon} Rank ${esc(tier.name)}
          </span>
          <span class="text-xs font-extrabold text-amber-300">${p.xp} XP • 🔥 ${p.streak} Hari</span>
        </div>

        <div class="flex items-center gap-3">
          ${u?.photoURL ? `<img src="${esc(u.photoURL)}" class="w-11 h-11 rounded-full border-2 border-amber-400 object-cover" />` : ""}
          <div>
            <h2 class="text-lg font-extrabold">${esc(u?.displayName || p.name)}</h2>
            <p class="text-xs text-emerald-100/90">
              ${nextTier
                ? `Butuh <strong>${nextTier.min - p.xp} XP</strong> lagi menuju Rank <strong>${esc(nextTier.name)}</strong>`
                : "Rank Tertinggi Tercapai!"}
            </p>
          </div>
        </div>

        <div class="w-full h-2.5 rounded-full bg-black/25 overflow-hidden">
          <div class="h-full rounded-full bg-amber-400 transition-all duration-500" style="width: ${nextPercent}%;"></div>
        </div>
      </div>

      <!-- Status Akun Google / Email -->
      <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-4 sm:p-5 shadow-xs space-y-3">
        <div class="flex items-center justify-between">
          <h3 class="text-sm sm:text-base font-extrabold">🔐 Akun & Sinkronisasi Cloud</h3>
          <span class="px-2.5 py-1 rounded-full text-[10px] font-extrabold ${
            u ? "bg-emerald-600/15 text-emerald-600" : "bg-amber-500/15 text-amber-600"
          }">
            ${u ? "● Akun Terverifikasi" : "● Belum Masuk"}
          </span>
        </div>

        ${u ? `
          <div class="p-3.5 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200 dark:border-[#263A32] flex flex-wrap items-center justify-between gap-3">
            <div class="min-w-0">
              <div class="text-xs font-extrabold truncate">${esc(u.displayName || "Pelajar Nation")}</div>
              <div class="text-[11px] opacity-75 truncate">${esc(u.email)}</div>
              ${socialState.lastSyncTime ? `<div class="text-[10px] text-emerald-600 mt-0.5">Sinkron terakhir: ${esc(socialState.lastSyncTime)}</div>` : ""}
            </div>
            <div class="flex items-center gap-2">
              <button type="button" id="v2-cloud-sync-btn" class="px-3.5 py-2 rounded-xl bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-xs font-bold">
                🔄 Sinkron Cloud
              </button>
              <button type="button" id="v2-firebase-logout-btn" class="px-3 py-2 rounded-xl border border-red-300 text-red-600 text-xs font-bold">
                Keluar
              </button>
            </div>
          </div>
        ` : `
          <div class="p-4 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-dashed border-gray-300 dark:border-[#263A32] text-center space-y-2.5">
            <p class="text-xs opacity-80">Masuk dengan akun <strong>Google</strong> atau <strong>Email</strong> agar progres belajar & Rank tersimpan di server Cloud.</p>
            <button type="button" id="v2-open-auth-btn" class="px-5 py-2.5 rounded-xl bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-xs font-extrabold">
              🔐 Masuk dengan Google / Email
            </button>
          </div>
        `}
      </div>

      <!-- Arena Adu Poin Harian -->
      <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-4 sm:p-5 shadow-xs space-y-3">
        <div class="flex items-center justify-between">
          <div>
            <h3 class="text-sm sm:text-base font-extrabold">⚔️ Adu Poin Belajar Harian</h3>
            <p class="text-[11px] opacity-70">Kumpulkan +30 XP hari ini untuk mengalahkan lawanmu</p>
          </div>
          <span class="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-600 text-[11px] font-extrabold">+50 XP</span>
        </div>

        ${duel ? (() => {
          const gained = Math.max(0, p.xp - duel.startXP);
          const pct = Math.min(100, Math.round((gained / 30) * 100));
          const won = p.xp >= duel.targetXP;
          return `
            <div class="p-3.5 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200 dark:border-[#263A32] space-y-2">
              <div class="flex items-center justify-between text-xs font-extrabold">
                <span>Lawan: ${esc(duel.rivalName)}</span>
                <span class="text-[#1B4332] dark:text-emerald-400">${gained} / 30 XP</span>
              </div>
              <div class="w-full h-2.5 rounded-full bg-gray-200 dark:bg-gray-800 overflow-hidden">
                <div class="h-full rounded-full bg-[#1B4332]" style="width: ${pct}%;"></div>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-[11px] opacity-75">Dapatkan XP dari kuis, check-in, & timer</span>
                ${won
                  ? (duel.claimed
                      ? `<span class="text-xs font-extrabold text-emerald-600">✅ Diklaim</span>`
                      : `<button type="button" id="v2-claim-duel-btn" class="px-3.5 py-1.5 rounded-xl bg-amber-500 text-white text-xs font-extrabold">🎁 Klaim +50 XP</button>`)
                  : `<span class="text-[11px] font-bold text-amber-600">Berlangsung</span>`}
              </div>
            </div>
          `;
        })() : `
          <div class="p-3.5 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] text-xs opacity-80">
            Ketuk tombol <strong>⚔️ Tantang</strong> pada salah satu pelajar di papan peringkat di bawah!
          </div>
        `}
      </div>

      <!-- Papan Peringkat Nasional -->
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
            const isMe = (u && item.uid === u.uid) || item.isMe;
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
                      <span class="text-xs sm:text-sm font-extrabold truncate">${esc(item.displayName)}</span>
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
                    <button type="button" data-duel-uid="${esc(item.uid)}" data-duel-name="${esc(item.displayName)}" class="px-2.5 py-1 rounded-lg bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-[11px] font-bold">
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
  // 5. GERBANG KLIK PERTAMA (INTERCEPT KLIK PERTAMA JIKA BELUM LOGIN)
  // =========================================================================
  document.addEventListener("click", function (e) {
    const t = e.target;

    // Izinkan interaksi di dalam layar login itu sendiri & tombol ganti tema gelap/terang
    if (t.closest("#v2-auth-gate-screen") || t.closest("#theme-toggle-btn")) {
      return;
    }

    // Jika status autentikasi sudah dicek dan pengunjung BELUM login -> klik apa saja langsung masuk ke halaman login!
    if (socialState.authReady && !socialState.currentUser) {
      e.preventDefault();
      e.stopImmediatePropagation();
      openAuthGateScreen();
    }
  }, true);

  // =========================================================================
  // 6. EVENT LISTENERS AKSI LOGIN, LOGOUT, SYNC, & RANK
  // =========================================================================
  document.addEventListener("click", async function (e) {
    const t = e.target;

    if (t.closest("#v2-auth-back-btn")) {
      closeAuthGateScreen();
      return;
    }

    if (t.closest("#v2-open-auth-btn")) {
      openAuthGateScreen();
      return;
    }

    if (t.closest("#v2-google-signin-btn")) {
      handleGoogleLogin();
      return;
    }

    if (t.closest("#v2-forgot-pass-btn")) {
      handleForgotPassword();
      return;
    }

    const authModeBtn = t.closest("[data-auth-mode]");
    if (authModeBtn) {
      socialState.authMode = authModeBtn.getAttribute("data-auth-mode");
      renderAuthGateScreen();
      return;
    }

    if (t.closest("#v2-firebase-logout-btn")) {
      if (confirm("Keluar dari akun ini?") && typeof firebase !== "undefined") {
        await firebase.auth().signOut();
        toast("Berhasil keluar dari akun.");
        renderRankAndAccountPage();
      }
      return;
    }

    if (t.closest("#v2-cloud-sync-btn")) {
      syncUserWithCloud(false, true);
      return;
    }

    if (t.closest("#v2-home-open-rank-btn")) {
      if (!socialState.currentUser) {
        openAuthGateScreen();
        return;
      }
      const profNav = document.querySelector('.nav-btn[data-nav-target="profil"]');
      if (profNav) profNav.click();
      setTimeout(() => {
        injectRankSubtabInProfile();
        switchProfilTabAll("rank");
      }, 20);
      return;
    }

    const navBtn = t.closest("[data-nav-target]");
    if (navBtn && navBtn.getAttribute("data-nav-target") === "profil") {
      injectRankSubtabInProfile();
      switchProfilTabAll("main");
    }

    const profSubBtn = t.closest("[data-profil-subtab]");
    if (profSubBtn) {
      e.stopImmediatePropagation();
      switchProfilTabAll(profSubBtn.getAttribute("data-profil-subtab"));
      return;
    }

    if (t.closest("#v2-refresh-board-btn")) {
      toast("Memperbarui papan peringkat...");
      await fetchLeaderboardFromCloud();
      renderRankAndAccountPage();
      return;
    }

    const duelBtn = t.closest("[data-duel-uid]");
    if (duelBtn) {
      const p = getLocalProfile();
      const rivalName = duelBtn.getAttribute("data-duel-name");
      localStorage.setItem(DUEL_KEY, JSON.stringify({
        date: getTodayISO(),
        rivalUid: duelBtn.getAttribute("data-duel-uid"),
        rivalName,
        startXP: p.xp,
        targetXP: p.xp + 30,
        claimed: false,
      }));
      toast(`⚔️ Tantangan dimulai! Kumpulkan +30 XP hari ini melawan ${rivalName}!`);
      renderRankAndAccountPage();
      return;
    }

    if (t.closest("#v2-claim-duel-btn")) {
      const duel = getActiveDuel();
      const p = getLocalProfile();
      if (duel && !duel.claimed && p.xp >= duel.targetXP) {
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
        toast("🏆 Hadiah Adu Poin +50 XP berhasil diklaim!");
        syncUserWithCloud(false, false);
        renderRankAndAccountPage();
      }
    }
  }, true);

  document.addEventListener("submit", function (e) {
    if (e.target && e.target.id === "v2-email-auth-form") {
      e.preventDefault();
      handleEmailLoginOrRegister();
    }
  });

  window.addEventListener("DOMContentLoaded", () => {
    injectRankSubtabInProfile();
    updateHomeAuthBanner();
    initFirebaseAuth();
  });
})();
