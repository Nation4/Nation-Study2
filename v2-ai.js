/**
 * Nation Study V.9.1 (Anti-Freeze Fix)
 * - Hapus MutationObserver infinite loop -> diganti throttled interval 1 detik + event click
 * - Guard innerHTML & display agar DOM tidak di-render ulang sia-sia
 * - Isolasi deteksi tab Profil & folder Belajar agar tidak menyembunyikan kontainer utama
 * - Toast memakai pointer-events-none agar tidak menghalangi klik
 * - Sinkronisasi Firebase Firestore (SDK + REST fallback tanpa spam polling IndexedDB)
 * - Level 0–500 (VIP 1 Bln Lv.250, VIP 3 Bln Lv.500), Misi/Tantangan/Check-In/Pencapaian Sulit, Kuota AI
 */
(function () {
  if (window.__nsV91Loaded) return;
  window.__nsV91Loaded = true;

  const FIREBASE_PROJECT_ID = "nation-study";
  const PROFILE_KEY = "nationStudy_profile";
  const FOLDERS_KEY = "nationStudy_folders";
  const FOLDERS_VAULT_KEY = "nationStudy_folders_vault_v9";
  const DELETED_FOLDERS_KEY = "nationStudy_deletedFolderIds_v9";
  const FOLDER_CHATS_KEY = "nationStudy_folderChats_v9";
  const AI_QUOTA_KEY = "nationStudy_aiQuota_v9";

  const PERSISTENT_CLAIMS_KEY = "nationStudy_persistentClaims_v9";
  const LEGACY_CLAIMS_KEYS = [
    "nationStudy_persistentClaims_v8",
    "nationStudy_persistentClaims_v7",
    "nationStudy_claimedLevels_v6",
    "nationStudy_claimedLevels_v5",
    "nationStudy_claimedLevels_backup",
  ];
  const DAILY_CAP_KEY = "nationStudy_dailyEarnCap_v9";
  const HARD_MISSIONS_KEY = "nationStudy_hardMissions_v9";

  const MAX_LEVEL = 500;
  const PER_PAGE = 5;
  const DAILY_XP_CAP = 250;
  const DAILY_COIN_CAP = 75;
  const REGULAR_DAILY_AI_QUOTA = 25;
  const VIP_DAILY_AI_QUOTA = 100;

  let roadmapPage = null;
  let activeFolderTab = "chat";
  let activeSlideIndex = 0;
  let cloudSyncTimer = null;
  let hasPulledCloudOnce = false;
  let cachedSession = null;
  let isSyncing = false;
  let syncTimer = null;
  let idbPollCount = 0;
  let idbPollTimer = null;

  // =========================================================================
  // 1. UTILITAS DASAR & PENYIMPANAN KLAIM PERMANEN
  // =========================================================================
  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function normalizeText(str) {
    return String(str ?? "")
      .replace(/^[^\p{L}\p{N}]+/u, "")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  function getTodayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function setDisplayIfChanged(el, val) {
    if (el && el.style.display !== val) {
      el.style.display = val;
    }
  }

  function toast(msg) {
    let el = document.getElementById("ns-v2-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "ns-v2-toast";
      el.className = "fixed top-20 right-4 z-[10000] pointer-events-none px-4 py-2.5 rounded-xl shadow-lg text-xs sm:text-sm font-bold text-white transition-opacity duration-300";
      el.style.backgroundColor = "#1B4332";
      el.style.borderLeft = "4px solid #D97706";
      el.style.opacity = "0";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.opacity = "1";
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.style.opacity = "0"; }, 3200);
  }

  function scheduleSync(delay = 80) {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      syncAllUI();
    }, delay);
  }

  function getPersistentClaims() {
    const base = {
      levels: [],
      achievements: [],
      checkInDates: [],
      dailyMissions: {},
      dailyTasks: {},
    };

    try {
      const raw = JSON.parse(localStorage.getItem(PERSISTENT_CLAIMS_KEY) || "{}");
      if (Array.isArray(raw.levels)) base.levels = raw.levels.map(Number).filter(n => n >= 0 && n <= MAX_LEVEL);
      if (Array.isArray(raw.achievements)) base.achievements = raw.achievements.map(String);
      if (Array.isArray(raw.checkInDates)) base.checkInDates = raw.checkInDates.map(String);
      if (raw.dailyMissions && typeof raw.dailyMissions === "object") base.dailyMissions = raw.dailyMissions;
      if (raw.dailyTasks && typeof raw.dailyTasks === "object") base.dailyTasks = raw.dailyTasks;
    } catch (_) {}

    const lvlSet = new Set(base.levels);
    const achSet = new Set(base.achievements);
    const ciSet = new Set(base.checkInDates);

    LEGACY_CLAIMS_KEYS.forEach(k => {
      try {
        const parsed = JSON.parse(localStorage.getItem(k) || "null");
        if (Array.isArray(parsed)) {
          parsed.forEach(n => { const v = Number(n); if (v >= 0 && v <= MAX_LEVEL) lvlSet.add(v); });
        } else if (parsed && typeof parsed === "object") {
          if (Array.isArray(parsed.levels)) parsed.levels.forEach(n => { const v = Number(n); if (v >= 0 && v <= MAX_LEVEL) lvlSet.add(v); });
          if (Array.isArray(parsed.achievements)) parsed.achievements.forEach(a => achSet.add(String(a)));
          if (Array.isArray(parsed.checkInDates)) parsed.checkInDates.forEach(d => ciSet.add(String(d)));
          if (parsed.dailyMissions) Object.assign(base.dailyMissions, parsed.dailyMissions);
          if (parsed.dailyTasks) Object.assign(base.dailyTasks, parsed.dailyTasks);
        }
      } catch (_) {}
    });

    try {
      const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}");
      if (Array.isArray(p.claimedLevels)) {
        p.claimedLevels.forEach(n => { const v = Number(n); if (v >= 0 && v <= MAX_LEVEL) lvlSet.add(v); });
      }
      if (p.lastCheckIn) {
        const dStr = String(p.lastCheckIn).slice(0, 10);
        if (dStr) ciSet.add(dStr);
      }
    } catch (_) {}

    base.levels = Array.from(lvlSet).sort((a, b) => a - b);
    base.achievements = Array.from(achSet);
    base.checkInDates = Array.from(ciSet);
    return base;
  }

  function savePersistentClaims(claims) {
    try {
      localStorage.setItem(PERSISTENT_CLAIMS_KEY, JSON.stringify(claims));
      localStorage.setItem("nationStudy_claimedLevels_backup", JSON.stringify(claims.levels || []));
    } catch (_) {}
    scheduleCloudPush();
  }

  // =========================================================================
  // 2. PELINDUNG FOLDER ANTI-HILANG SAAT REFRESH
  // =========================================================================
  function getDeletedFolderIds() {
    try {
      const arr = JSON.parse(localStorage.getItem(DELETED_FOLDERS_KEY) || "[]");
      return new Set(Array.isArray(arr) ? arr.map(String) : []);
    } catch (_) {
      return new Set();
    }
  }

  function markFolderDeleted(id) {
    if (!id) return;
    const set = getDeletedFolderIds();
    set.add(String(id));
    try {
      localStorage.setItem(DELETED_FOLDERS_KEY, JSON.stringify(Array.from(set)));
    } catch (_) {}
  }

  function parseFolderArray(raw) {
    try {
      const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
      return Array.isArray(parsed) ? parsed.filter(f => f && typeof f === "object") : [];
    } catch (_) {
      return [];
    }
  }

  function getFolderKeyId(f, idx) {
    const cleanName = normalizeText(f.name || "");
    return String(f.id || f.folderId || (cleanName ? `name:${cleanName}` : `folder_${idx}`));
  }

  function mergeFolderLists(primaryList, vaultList) {
    const deleted = getDeletedFolderIds();
    const map = new Map();

    [vaultList, primaryList].forEach(list => {
      list.forEach((item, idx) => {
        const key = getFolderKeyId(item, idx);
        if (deleted.has(key)) return;
        const existing = map.get(key);
        if (!existing) {
          map.set(key, item);
        } else {
          const oldMats = Array.isArray(existing.materials) ? existing.materials.length : (Array.isArray(existing.sources) ? existing.sources.length : 0);
          const newMats = Array.isArray(item.materials) ? item.materials.length : (Array.isArray(item.sources) ? item.sources.length : 0);
          const oldTime = Number(existing.updatedAt || existing.createdAt || 0);
          const newTime = Number(item.updatedAt || item.createdAt || 0);
          if (newMats >= oldMats || newTime >= oldTime) {
            map.set(key, Object.assign({}, existing, item));
          }
        }
      });
    });

    return Array.from(map.values());
  }

  const origSetItem = Storage.prototype.setItem;
  const origRemoveItem = Storage.prototype.removeItem;

    function isFolderLikeKey(k) {
    return (
      k === FOLDERS_KEY ||
      (/folder|notebook|materi/i.test(String(k || "")) &&
        !/vault|deleted|chat|quota|claim|backup/i.test(String(k || "")))
    );
  }

  if (!window.__nsV91StoragePatched) {
    window.__nsV91StoragePatched = true;

    Storage.prototype.setItem = function (key, value) {
      if (this === window.localStorage && isFolderLikeKey(key)) {
        let parsed = null;
        try { parsed = JSON.parse(value); } catch (_) {}
        if (Array.isArray(parsed)) {
          const vaultKey = key === FOLDERS_KEY ? FOLDERS_VAULT_KEY : `__ns_vault_${key}`;
          const incoming = parseFolderArray(parsed);
          const vault = parseFolderArray(localStorage.getItem(vaultKey));
          const allowDelete = Number(window.__nsAllowFolderDeleteUntil || 0) > Date.now();

          if (allowDelete) {
            const incomingIds = new Set(incoming.map((f, idx) => getFolderKeyId(f, idx)));
            vault.forEach((f, idx) => {
              const id = getFolderKeyId(f, idx);
              if (!incomingIds.has(id)) markFolderDeleted(id);
            });
            const cleanJson = JSON.stringify(incoming);
            origSetItem.call(this, vaultKey, cleanJson);
            const res = origSetItem.call(this, key, cleanJson);
            scheduleCloudPush();
            return res;
          } else {
            const merged = mergeFolderLists(incoming, vault);
            const mergedJson = JSON.stringify(merged);
            origSetItem.call(this, vaultKey, mergedJson);
            const res = origSetItem.call(this, key, mergedJson);
            scheduleCloudPush();
            return res;
          }
        }
      }
      return origSetItem.call(this, key, value);
    };

    Storage.prototype.removeItem = function (key) {
      const allowDelete = Number(window.__nsAllowFolderDeleteUntil || 0) > Date.now();
      if (
        this === window.localStorage &&
        !allowDelete &&
        (isFolderLikeKey(key) || String(key).startsWith("__ns_vault_") || key === FOLDERS_VAULT_KEY || key === PERSISTENT_CLAIMS_KEY)
      ) {
        return;
      }
      return origRemoveItem.call(this, key);
    };
  }

  (function bootRestoreFolders() {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k === FOLDERS_VAULT_KEY || (k && k.startsWith("__ns_vault_"))) {
        const targetKey = k === FOLDERS_VAULT_KEY ? FOLDERS_KEY : k.replace("__ns_vault_", "");
        const current = parseFolderArray(localStorage.getItem(targetKey));
        const vault = parseFolderArray(localStorage.getItem(k));
        const merged = mergeFolderLists(current, vault);
        if (merged.length > 0) {
          const json = JSON.stringify(merged);
          origSetItem.call(localStorage, targetKey, json);
          origSetItem.call(localStorage, k, json);
        }
      }
    }
  })();


  // =========================================================================
  // 3. FIREBASE AUTH ANTI-STUCK + FIRESTORE DUAL-BRIDGE (AMAN & RINGAN)
  // =========================================================================
  function getFirebaseInstances() {
    try {
      if (window.__NS_FIREBASE__ && window.__NS_FIREBASE__.auth) {
        return window.__NS_FIREBASE__;
      }
      if (typeof window.firebase !== "undefined" && window.firebase.apps && window.firebase.apps.length > 0) {
        const auth = window.firebase.auth ? window.firebase.auth() : null;
        const db = window.firebase.firestore ? window.firebase.firestore() : null;
        return { auth, db };
      }
    } catch (_) {}
    return { auth: null, db: null };
  }

  function readFirebaseSessionFromIndexedDB() {
    return new Promise(resolve => {
      try {
        if (!window.indexedDB) return resolve(null);
        const req = indexedDB.open("firebaseLocalStorageDb");
        req.onerror = () => resolve(null);
        req.onsuccess = () => {
          try {
            const db = req.result;
            if (!db.objectStoreNames.contains("firebaseLocalStorage")) {
              db.close();
              return resolve(null);
            }
            const tx = db.transaction("firebaseLocalStorage", "readonly");
            const store = tx.objectStore("firebaseLocalStorage");
            const allReq = store.getAll();
            allReq.onsuccess = () => {
              db.close();
              const list = allReq.result || [];
              for (const item of list) {
                const val = item && item.value ? item.value : item;
                if (val && val.uid && val.stsTokenManager && val.stsTokenManager.accessToken) {
                  return resolve({
                    uid: val.uid,
                    email: val.email || "",
                    displayName: val.displayName || "",
                    photoURL: val.photoURL || "",
                    accessToken: val.stsTokenManager.accessToken,
                  });
                }
              }
              resolve(null);
            };
            allReq.onerror = () => { db.close(); resolve(null); };
          } catch (_) {
            resolve(null);
          }
        };
      } catch (_) {
        resolve(null);
      }
    });
  }

  async function getActiveGoogleSession() {
    const { auth } = getFirebaseInstances();
    if (auth && auth.currentUser) {
      let token = "";
      try { token = await auth.currentUser.getIdToken(); } catch (_) {}
      cachedSession = {
        uid: auth.currentUser.uid,
        email: auth.currentUser.email || "",
        displayName: auth.currentUser.displayName || "",
        photoURL: auth.currentUser.photoURL || "",
        accessToken: token,
      };
      return cachedSession;
    }
    if (cachedSession && cachedSession.uid) return cachedSession;
    const idbSess = await readFirebaseSessionFromIndexedDB();
    if (idbSess && idbSess.uid) cachedSession = idbSess;
    return cachedSession;
  }

  function unlockStuckLoginScreens() {
    const explicitSelectors = [
      "#auth-overlay",
      "#login-overlay",
      "#auth-modal",
      "#login-modal",
      "#login-screen",
      "#auth-screen",
      "[data-auth-modal]",
    ];
    explicitSelectors.forEach(sel => {
      document.querySelectorAll(sel).forEach(el => {
        if (!el.classList.contains("hidden")) el.classList.add("hidden");
        setDisplayIfChanged(el, "none");
      });
    });

    // Hanya sembunyikan overlay login pendek yang tidak memuat konten utama aplikasi
    document.querySelectorAll("div.fixed.inset-0").forEach(el => {
      if (el.id === "settings-modal" || el.id === "ns-rank-modal") return;
      if (el.querySelector("main, nav, #belajar-view, #home-view, #profile-view, #profil-view, #settings-modal")) return;
      const txt = (el.textContent || "").trim();
      if (txt.length > 0 && txt.length < 320 && /Masuk\s+dengan\s+Google|Login\s+dengan\s+Google|Memuat\s+akun|Sinkronisasi\s+akun/i.test(txt)) {
        if (!el.classList.contains("hidden")) el.classList.add("hidden");
        setDisplayIfChanged(el, "none");
      }
    });
  }

  function applyCloudPayloadToLocal(session, cloud) {
    if (!cloud || typeof cloud !== "object") return;

    const localP = getProfileSafe();
    const cloudP = cloud.profile && typeof cloud.profile === "object" ? cloud.profile : cloud;
    const mergedXp = Math.max(Number(localP.xp) || 0, Number(cloudP.xp) || 0);
    const mergedCoins = Math.max(Number(localP.coins) || 0, Number(cloudP.coins) || 0);
    const mergedStreak = Math.max(Number(localP.streak) || 1, Number(cloudP.streak) || 1);
    const mergedShields = Math.max(Number(localP.streakShields) || 0, Number(cloudP.streakShields) || 0);

    const vipA = localP.vipUntil ? new Date(localP.vipUntil).getTime() : 0;
    const vipB = cloudP.vipUntil ? new Date(cloudP.vipUntil).getTime() : 0;
    const bestVip = Math.max(vipA, vipB) > 0 ? new Date(Math.max(vipA, vipB)).toISOString() : null;

    const mergedProfile = Object.assign({}, cloudP, localP, {
      name: session.displayName || localP.name || cloudP.name || "Pelajar Nation Study",
      email: session.email || localP.email || cloudP.email || "",
      photoURL: session.photoURL || localP.photoURL || cloudP.photoURL || "",
      xp: mergedXp,
      level: computeLevelStateFromXP(mergedXp).level,
      coins: mergedCoins,
      streak: mergedStreak,
      streakShields: mergedShields,
      vipUntil: bestVip,
    });
    saveProfileSafe(mergedProfile, true);

    const localClaims = getPersistentClaims();
    const cloudClaims = cloud.persistentClaims || {};
    const mergedClaims = {
      levels: Array.from(new Set([...localClaims.levels, ...(Array.isArray(cloudClaims.levels) ? cloudClaims.levels.map(Number) : [])])).sort((a, b) => a - b),
      achievements: Array.from(new Set([...localClaims.achievements, ...(Array.isArray(cloudClaims.achievements) ? cloudClaims.achievements : [])])),
      checkInDates: Array.from(new Set([...localClaims.checkInDates, ...(Array.isArray(cloudClaims.checkInDates) ? cloudClaims.checkInDates : [])])),
      dailyMissions: Object.assign({}, cloudClaims.dailyMissions || {}, localClaims.dailyMissions || {}),
      dailyTasks: Object.assign({}, cloudClaims.dailyTasks || {}, localClaims.dailyTasks || {}),
    };
    try {
      localStorage.setItem(PERSISTENT_CLAIMS_KEY, JSON.stringify(mergedClaims));
    } catch (_) {}

    const cloudFolders = Array.isArray(cloud.folders) ? cloud.folders : [];
    const vaultFolders = parseFolderArray(localStorage.getItem(FOLDERS_VAULT_KEY));
    const mergedFolders = mergeFolderLists(cloudFolders, vaultFolders);
    const fJson = JSON.stringify(mergedFolders);
    origSetItem.call(localStorage, FOLDERS_KEY, fJson);
    origSetItem.call(localStorage, FOLDERS_VAULT_KEY, fJson);

    if (cloud.folderChats && typeof cloud.folderChats === "object") {
      try {
        const localChats = JSON.parse(localStorage.getItem(FOLDER_CHATS_KEY) || "{}");
        localStorage.setItem(FOLDER_CHATS_KEY, JSON.stringify(Object.assign({}, cloud.folderChats, localChats)));
      } catch (_) {}
    }

    if (cloud.aiQuota && cloud.aiQuota.date === getTodayISO()) {
      try {
        const localQ = JSON.parse(localStorage.getItem(AI_QUOTA_KEY) || "{}");
        const maxUsed = Math.max(Number(localQ.used) || 0, Number(cloud.aiQuota.used) || 0);
        localStorage.setItem(AI_QUOTA_KEY, JSON.stringify({ date: getTodayISO(), used: maxUsed }));
      } catch (_) {}
    }
  }

  async function pullUserDataFromFirestore(session) {
    if (!session || !session.uid) return;
    unlockStuckLoginScreens();

    const { db } = getFirebaseInstances();
    if (db) {
      try {
        const snap = await db.collection("users").doc(session.uid).get();
        if (snap && snap.exists) applyCloudPayloadToLocal(session, snap.data());
        await pushUserDataToFirestore();
        scheduleSync(100);
        return;
      } catch (_) {}
    }

    if (session.accessToken) {
      try {
        const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/users/${encodeURIComponent(session.uid)}`;
        const res = await fetch(url, {
          headers: { Authorization: `Bearer ${session.accessToken}` },
        });
        if (res.ok) {
          const doc = await res.json();
          const rawJson = doc?.fields?.payloadJson?.stringValue;
          if (rawJson) applyCloudPayloadToLocal(session, JSON.parse(rawJson));
        }
        await pushUserDataToFirestore();
        scheduleSync(100);
      } catch (_) {}
    }
  }

  async function pushUserDataToFirestore() {
    const session = await getActiveGoogleSession();
    if (!session || !session.uid) return;

    const profile = getProfileSafe();
    const claims = getPersistentClaims();
    const folders = getAllFolders();
    let folderChats = {};
    let aiQuota = {};
    try { folderChats = JSON.parse(localStorage.getItem(FOLDER_CHATS_KEY) || "{}"); } catch (_) {}
    try { aiQuota = JSON.parse(localStorage.getItem(AI_QUOTA_KEY) || "{}"); } catch (_) {}

    const payloadObj = {
      uid: session.uid,
      email: session.email || profile.email || "",
      displayName: session.displayName || profile.name || "",
      profile,
      persistentClaims: claims,
      folders,
      folderChats,
      aiQuota,
      updatedAt: Date.now(),
    };

    const { db } = getFirebaseInstances();
    if (db) {
      try {
        await db.collection("users").doc(session.uid).set(payloadObj, { merge: true });
        return;
      } catch (_) {}
    }

    if (session.accessToken) {
      try {
        const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/users/${encodeURIComponent(session.uid)}`;
        await fetch(url, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.accessToken}`,
          },
          body: JSON.stringify({
            fields: {
              uid: { stringValue: String(session.uid) },
              email: { stringValue: String(payloadObj.email) },
              displayName: { stringValue: String(payloadObj.displayName) },
              xp: { integerValue: String(Number(profile.xp) || 0) },
              level: { integerValue: String(Number(profile.level) || 0) },
              coins: { integerValue: String(Number(profile.coins) || 0) },
              folderCount: { integerValue: String(folders.length) },
              updatedAt: { integerValue: String(Date.now()) },
              payloadJson: { stringValue: JSON.stringify(payloadObj) },
            },
          }),
        });
      } catch (_) {}
    }
  }

  function scheduleCloudPush() {
    clearTimeout(cloudSyncTimer);
    cloudSyncTimer = setTimeout(() => {
      pushUserDataToFirestore();
    }, 600);
  }

  function handleAuthUserObject(user) {
    if (!user || !user.uid) return;
    unlockStuckLoginScreens();
    const buildSess = async () => {
      let token = "";
      try {
        if (typeof user.getIdToken === "function") token = await user.getIdToken();
      } catch (_) {}
      cachedSession = {
        uid: user.uid,
        email: user.email || "",
        displayName: user.displayName || "",
        photoURL: user.photoURL || "",
        accessToken: token,
      };
      if (!hasPulledCloudOnce) {
        hasPulledCloudOnce = true;
        pullUserDataFromFirestore(cachedSession);
      }
    };
    buildSess();
  }

  function initFirebaseBridge() {
    const { auth } = getFirebaseInstances();
    if (auth) {
      try {
        if (typeof auth.getRedirectResult === "function") {
          auth.getRedirectResult()
            .then(res => { if (res && res.user) handleAuthUserObject(res.user); })
            .catch(() => unlockStuckLoginScreens());
        }
      } catch (_) {}

      try {
        auth.onAuthStateChanged(user => {
          if (user) handleAuthUserObject(user);
        });
      } catch (_) {}
    }

    // Cek sesi IndexedDB maksimal 6x (berhenti otomatis begitu ditemukan)
    const pollSession = async () => {
      idbPollCount += 1;
      const session = await readFirebaseSessionFromIndexedDB();
      if (session && session.uid) {
        cachedSession = session;
        unlockStuckLoginScreens();
        if (!hasPulledCloudOnce) {
          hasPulledCloudOnce = true;
          pullUserDataFromFirestore(session);
        }
        clearInterval(idbPollTimer);
      } else if (idbPollCount >= 6) {
        clearInterval(idbPollTimer);
      }
    };
    pollSession();
    idbPollTimer = setInterval(pollSession, 3000);
  }

  try {
    if (window.location.search === "?") {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  } catch (_) {}

  // =========================================================================
  // 4. SISA KUOTA AI HARIAN DI PENGATURAN
  // =========================================================================
  function getProfileSafe() {
    try { return JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}"); } catch (_) { return {}; }
  }

  function saveProfileSafe(p, skipCloud = false) {
    const claims = getPersistentClaims();
    p.claimedLevels = claims.levels;
    if (claims.checkInDates.includes(getTodayISO())) {
      p.lastCheckIn = getTodayISO();
    }
    try { localStorage.setItem(PROFILE_KEY, JSON.stringify(p)); } catch (_) {}
    if (!skipCloud) scheduleCloudPush();
  }

  function isVipActive(p = getProfileSafe()) {
    return Boolean(p.vipUntil && new Date(p.vipUntil).getTime() > Date.now());
  }

  function getAiConfig() {
    const mode = localStorage.getItem("nationStudy_aiMode") || document.getElementById("ai-mode-select")?.value || "sim";
    const apiKey = localStorage.getItem("nationStudy_geminiApiKey") || localStorage.getItem("nationStudy_apiKey") || document.getElementById("gemini-api-input")?.value || "";
    return { mode, apiKey: apiKey.trim() };
  }

  function getAiQuotaState() {
    const today = getTodayISO();
    const vip = isVipActive();
    const cfg = getAiConfig();
    const unlimited = cfg.mode === "api" && cfg.apiKey.length > 8;
    const limit = vip ? VIP_DAILY_AI_QUOTA : REGULAR_DAILY_AI_QUOTA;

    let used = 0;
    try {
      const raw = JSON.parse(localStorage.getItem(AI_QUOTA_KEY) || "{}");
      if (raw.date === today) used = Math.max(0, Number(raw.used) || 0);
    } catch (_) {}

    const remaining = unlimited ? 9999 : Math.max(0, limit - used);
    return { date: today, used, limit, remaining, vip, unlimited };
  }

  function consumeAiQuota(amount = 1) {
    const st = getAiQuotaState();
    if (st.unlimited) return true;
    if (st.remaining < amount) {
      toast("⚠️ Kuota AI harianmu habis! Reset pukul 00.00 atau masukkan API Key di Pengaturan.");
      return false;
    }
    try {
      localStorage.setItem(AI_QUOTA_KEY, JSON.stringify({ date: st.date, used: st.used + amount }));
    } catch (_) {}
    scheduleCloudPush();
    syncSettingsQuotaBox();
    return true;
  }

  function syncSettingsQuotaBox() {
    const modal = document.getElementById("settings-modal");
    if (!modal || modal.classList.contains("hidden") || modal.offsetParent === null) return;
    const apiKeyBox = document.getElementById("api-key-box");
    const targetAnchor = apiKeyBox || modal.querySelector("select")?.parentElement;
    if (!targetAnchor || !targetAnchor.parentElement) return;

    let box = document.getElementById("ns-settings-quota-box");
    if (!box) {
      box = document.createElement("div");
      box.id = "ns-settings-quota-box";
      box.className = "p-3.5 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200 dark:border-[#263A32] space-y-2";
      targetAnchor.insertAdjacentElement("afterend", box);
    }

    const q = getAiQuotaState();
    const pct = q.unlimited ? 100 : Math.max(0, Math.min(100, Math.round((q.remaining / q.limit) * 100)));
    const barColor = q.unlimited ? "#10B981" : pct > 40 ? "#1B4332" : pct > 15 ? "#D97706" : "#DC2626";
    const badge = q.unlimited
      ? `<span class="px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-extrabold">API KEY • UNLIMITED</span>`
      : q.vip
      ? `<span class="px-2 py-0.5 rounded-md bg-amber-500 text-white text-[10px] font-extrabold">VIP • 100/HARI</span>`
      : `<span class="px-2 py-0.5 rounded-md bg-[#1B4332] text-white text-[10px] font-extrabold">REGULER • 25/HARI</span>`;

    const html = `
      <div class="flex flex-wrap items-center justify-between gap-1.5">
        <span class="text-xs font-extrabold text-[#1B4332] dark:text-emerald-400">⚡ Sisa Kuota AI Harian</span>
        ${badge}
      </div>
      <div class="flex items-center justify-between text-xs font-bold">
        <span>Sisa Kuota Hari Ini:</span>
        <span class="text-[#1B4332] dark:text-emerald-300 font-extrabold">
          ${q.unlimited ? "∞ Tanpa Batas" : `${q.remaining} / ${q.limit} Permintaan`}
        </span>
      </div>
      <div class="w-full h-2 rounded-full bg-gray-200 dark:bg-[#1E2E27] overflow-hidden">
        <div class="h-full transition-all duration-300" style="width:${pct}%; background-color:${barColor};"></div>
      </div>
      <p class="text-[11px] opacity-75">Terpakai hari ini: <strong>${q.used}x</strong> • Tersimpan ke Firebase Cloud & reset pukul <strong>00.00 WIB</strong>.</p>
    `;

    if (box.dataset.rendered !== html) {
      box.dataset.rendered = html;
      box.innerHTML = html;
    }
  }

  // =========================================================================
  // 5. WORKSPACE FOLDER TERISOLASI: CHAT AI, RANGKUMAN, SLIDE & INFOGRAFIK
  // =========================================================================
  function getAllFolders() {
    const current = parseFolderArray(localStorage.getItem(FOLDERS_KEY));
    const vault = parseFolderArray(localStorage.getItem(FOLDERS_VAULT_KEY));
    return mergeFolderLists(current, vault);
  }

  function getFolderMaterialsText(folder) {
    if (!folder) return { count: 0, titles: [], combinedText: "" };

    let rawList = Array.isArray(folder.materials)
      ? folder.materials
      : Array.isArray(folder.sources)
      ? folder.sources
      : Array.isArray(folder.files)
      ? folder.files
      : [];

    if (rawList.length === 0 && folder.id) {
      ["nationStudy_materials", "nationStudy_sources"].forEach(k => {
        try {
          const all = JSON.parse(localStorage.getItem(k) || "[]");
          if (Array.isArray(all)) {
            const matched = all.filter(item => item && String(item.folderId) === String(folder.id));
            if (matched.length > 0) rawList = matched;
          }
        } catch (_) {}
      });
    }

    const titles = [];
    const chunks = [];
    rawList.forEach((m, idx) => {
      if (typeof m === "string") {
        titles.push(`Materi ${idx + 1}`);
        chunks.push(m);
      } else if (m && typeof m === "object") {
        const title = m.title || m.name || m.fileName || `Sumber ${idx + 1}`;
        const body = m.content || m.text || m.extractedText || m.summary || m.body || "";
        titles.push(title);
        if (body) chunks.push(`[${title}]\n${body}`);
      }
    });

    if (chunks.length === 0 && (folder.content || folder.notes || folder.description)) {
      chunks.push(String(folder.content || folder.notes || folder.description));
    }

    return {
      count: rawList.length || (chunks.length > 0 ? 1 : 0),
      titles,
      combinedText: chunks.join("\n\n").trim(),
    };
  }

  function extractKeySentences(text, maxSentences = 6) {
    const clean = String(text || "").replace(/\s+/g, " ").trim();
    if (!clean) return [];
    const sentences = clean
      .split(/(?<=[.!?])\s+/)
      .map(s => s.trim())
      .filter(s => s.length >= 22 && s.length <= 280);

    if (sentences.length <= maxSentences) return sentences;
    const step = Math.max(1, Math.floor(sentences.length / maxSentences));
    const picked = [];
    for (let i = 0; i < sentences.length && picked.length < maxSentences; i += step) {
      picked.push(sentences[i]);
    }
    return picked;
  }

  function generateContextualAiReply(folder, promptText) {
    const folderName = folder?.name || "Materi Belajar";
    const subject = folder?.subject || folder?.mapel || "Umum";
    const mat = getFolderMaterialsText(folder);
    const keyPoints = extractKeySentences(mat.combinedText, 5);
    const qLower = promptText.toLowerCase();

    if (!mat.combinedText) {
      return `Folder **${folderName}** (${subject}) belum memiliki teks sumber yang terbaca.\n\n• Klik **+ Tambah Sumber** di pojok kanan atas untuk mengunggah PDF, Word (.docx), foto catatan, atau tempel teks materi.\n• Setelah sumber ditambahkan, saya akan membahas isi folder **${folderName}** ini secara spesifik.`;
    }

    const keywords = qLower
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter(w => w.length >= 4 && !["apa", "yang", "dari", "untuk", "jelaskan", "buatkan", "tolong", "materi", "tentang", "bagaimana", "mengapa"].includes(w));

    const allSentences = mat.combinedText.split(/(?<=[.!?])\s+/).map(s => s.trim()).filter(s => s.length > 20);
    const matched = keywords.length > 0
      ? allSentences.filter(s => keywords.some(kw => s.toLowerCase().includes(kw))).slice(0, 4)
      : [];

    const bullets = (matched.length > 0 ? matched : keyPoints).map(p => `• ${p}`).join("\n");

    if (/soal|kuis|latihan|ujian|tes/.test(qLower)) {
      const p1 = keyPoints[0] || `Konsep dasar dalam ${folderName}`;
      const p2 = keyPoints[1] || `Penerapan utama materi ${folderName}`;
      return `Berikut **3 Latihan Soal Pemahaman** dari sumber **${mat.titles.join(", ") || folderName}**:\n\n` +
        `1. **Analisis Konsep:** Berdasarkan materi *"${p1.slice(0, 110)}..."*, jelaskan prinsip utamanya!\n` +
        `2. **Penerapan:** Bagaimana keterkaitan konsep tersebut dengan *"${p2.slice(0, 110)}..."*?\n` +
        `3. **Evaluasi:** Sebutkan 2 kesimpulan kunci dari **${folderName}** yang wajib dikuasai!`;
    }

    return `Berdasarkan sumber materi **${mat.titles.join(", ") || folderName}** (${subject}):\n\n${bullets}\n\n💡 *Gunakan tab **Rangkuman**, **Slide**, atau **Infografik** di atas untuk mengubah materi ini menjadi ringkasan visual.*`;
  }

  function buildSummaryOutput(folder) {
    const folderName = folder?.name || "Materi Belajar";
    const subject = folder?.subject || folder?.mapel || "Umum";
    const mat = getFolderMaterialsText(folder);
    const points = extractKeySentences(mat.combinedText, 6);

    if (points.length === 0) {
      return {
        title: `Rangkuman: ${folderName}`,
        overview: `Belum ada teks materi di folder ${folderName}. Tambahkan sumber terlebih dahulu.`,
        points: ["Klik tombol + Tambah Sumber di pojok kanan atas folder."],
      };
    }

    return {
      title: `Rangkuman Terstruktur: ${folderName} (${subject})`,
      overview: `Disarikan dari ${mat.count} sumber materi (${mat.titles.join(", ") || folderName}).`,
      points,
    };
  }

  function buildSlidesOutput(folder) {
    const folderName = folder?.name || "Materi Belajar";
    const subject = folder?.subject || folder?.mapel || "Umum";
    const mat = getFolderMaterialsText(folder);
    const points = extractKeySentences(mat.combinedText, 8);

    const slides = [
      {
        heading: `Slide 1: Pengantar ${folderName}`,
        sub: `Mata Pelajaran: ${subject} • ${mat.count} Sumber Materi`,
        bullets: [
          `Topik utama pembahasan: ${folderName}`,
          points[0] || "Memahami kerangka dasar dan tujuan pembelajaran.",
          points[1] || "Mengidentifikasi konsep kunci dari sumber belajar.",
        ],
      },
    ];

    for (let i = 2; i < points.length; i += 2) {
      slides.push({
        heading: `Slide ${slides.length + 1}: Pembahasan Inti #${slides.length}`,
        sub: mat.titles[0] || folderName,
        bullets: [
          points[i],
          points[i + 1] || "Penerapan konsep dalam studi kasus dan latihan soal.",
        ],
      });
    }

    slides.push({
      heading: `Slide ${slides.length + 1}: Kesimpulan & Poin Ujian`,
      sub: `Ringkasan Akhir ${folderName}`,
      bullets: [
        "Kuasai definisi dan hubungan antarkonsep utama.",
        "Latih pemahaman melalui kuis dan flashcard secara berkala.",
      ],
    });

    return slides;
  }

  function getFolderChats(folderId) {
    try {
      const all = JSON.parse(localStorage.getItem(FOLDER_CHATS_KEY) || "{}");
      return Array.isArray(all[folderId]) ? all[folderId] : [];
    } catch (_) {
      return [];
    }
  }

  function saveFolderChats(folderId, messages) {
    try {
      const all = JSON.parse(localStorage.getItem(FOLDER_CHATS_KEY) || "{}");
      all[folderId] = messages.slice(-40);
      localStorage.setItem(FOLDER_CHATS_KEY, JSON.stringify(all));
    } catch (_) {}
    scheduleCloudPush();
  }

    function isElementVisible(el) {
    if (!el) return false;
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  function findFolderPromptInput(container) {
    if (!container) return null;
    const inputs = container.querySelectorAll("input[type='text'], input:not([type]), textarea");
    for (const inp of inputs) {
      if (!isElementVisible(inp)) continue;
      const ph = (inp.getAttribute("placeholder") || "").toLowerCase();
      if (ph.includes("tanya materi") || ph.includes("rangkuman") || ph.includes("chat") || ph.includes("pertanyaan")) {
        return inp;
      }
    }
    return null;
  }

  function findFolderTabBar(container) {
    if (!container) return null;
    const btns = Array.from(container.querySelectorAll("button")).filter(b => isElementVisible(b));
    const chatBtn = btns.find(b => /Chat\s*AI/i.test((b.textContent || "").trim()));
    if (!chatBtn) return null;
    let cur = chatBtn.parentElement;
    for (let i = 0; i < 3 && cur && cur !== container; i++) {
      const txt = cur.textContent || "";
      if (/Rangkuman/i.test(txt) && /Slide/i.test(txt) && /Infografik/i.test(txt)) return cur;
      cur = cur.parentElement;
    }
    return chatBtn.parentElement;
  }

  function getActiveFolderContainer() {
    const candidates = [];
    const bv = document.getElementById("belajar-view");
    if (bv && isElementVisible(bv)) candidates.push(bv);
    document.querySelectorAll("div.fixed, section.fixed, main, section").forEach(el => {
      if (el.id === "settings-modal" || el.id === "ns-v2-toast") return;
      if (!isElementVisible(el)) return;
      const t = el.textContent || "";
      if (/Daftar\s+Folder|Semua\s+Folder/i.test(t) && /Chat\s*AI/i.test(t) && /Rangkuman/i.test(t)) {
        candidates.push(el);
      }
    });
    candidates.sort((a, b) => a.querySelectorAll("*").length - b.querySelectorAll("*").length);
    return candidates.find(c => findFolderPromptInput(c)) || null;
  }

  function detectOpenFolderInBelajarView(container) {
    const root = container || getActiveFolderContainer();
    if (!root) return null;
    const folders = getAllFolders();
    const promptInput = findFolderPromptInput(root);
    const headerCandidates = root.querySelectorAll("h1, h2, h3, strong, span");
    for (const el of headerCandidates) {
      if (!isElementVisible(el)) continue;
      if (el.closest("#ns-folder-ai-workspace, #ns-folder-bottom-dock")) continue;
      if (promptInput && (el.compareDocumentPosition(promptInput) & Node.DOCUMENT_POSITION_PRECEDING)) continue;
      if (el.children.length > 2) continue;
      const normEl = normalizeText((el.textContent || "").replace(/\bEdit\b/gi, "").trim());
      if (!normEl || normEl.length > 80) continue;
      const exact = folders.find(f => normalizeText(f.name) === normEl);
      if (exact) {
        window.__nsActiveFolderId = getFolderKeyId(exact, 0);
        return exact;
      }
    }
    if (window.__nsActiveFolderId) {
      const byId = folders.find((f, idx) => getFolderKeyId(f, idx) === String(window.__nsActiveFolderId));
      if (byId) return byId;
    }
    return folders[0] || { id: "default", name: "Materi Belajar", subject: "Umum", materials: [] };
  }

  functionfindfullWidthPromptBar(promptInput, belajarView) {
    if (!promptInput) return null;
    let curr = promptInput.parentElement;
    while (curr && curr !== belajarView && curr !== document.body) {
      if (curr.querySelector("nav, [data-nav-target]")) break;
      const style = window.getComputedStyle(curr);
      const cls = curr.className || "";
      const isRowFlex = style.display === "flex" && !style.flexDirection.startsWith("column") && !/\bflex-col\b/.test(cls);
      if (!isRowFlex && curr.offsetWidth >= 240) {
        return curr;
      }
      curr = curr.parentElement;
    }
    return promptInput.parentElement;
  }

  function sendFolderChatMessage(promptRaw) {
  const belajarView = document.getElementById("belajar-view");
  const folder = detectOpenFolderInBelajarView(belajarView);
  if (!folder) return;

  const inp = findFolderPromptInput(belajarView);

    const text = (promptRaw !== undefined ? String(promptRaw) : (inp ? inp.value : "")).trim();
    if (!text) {
      toast("✏️ Ketik pertanyaanmu terlebih dahulu.");
      return;
    }

    if (!consumeAiQuota(1)) return;

    const folderId = getFolderKeyId(folder, 0);
    const history = getFolderChats(folderId);
    history.push({ role: "user", text, ts: Date.now() });

    const reply = generateContextualAiReply(folder, text);
    history.push({ role: "ai", text: reply, ts: Date.now() + 1 });
    saveFolderChats(folderId, history);

    if (inp) inp.value = "";
    activeFolderTab = "chat";
    incrementMissionProgress("chat_20", 1);
    renderFolderWorkspace(true);
  }

   function renderFolderWorkspace(force = false) {
    const container = getActiveFolderContainer();
    if (!container) {
      const oldWs = document.getElementById("ns-folder-ai-workspace");
      if (oldWs) oldWs.remove();
      return;
    }

    const folder = detectOpenFolderInBelajarView(container);
    if (!folder) return;

    const folderId = getFolderKeyId(folder, 0);
    trackVisitedFolder(folderId);

    const promptInput = findFolderPromptInput(container);
    const promptBar = findFullWidthPromptBar(promptInput, container);
    const tabBar = findFolderTabBar(container);
    if (!promptBar || !promptBar.parentElement) return;

    let dock = document.getElementById("ns-folder-bottom-dock");
    if (dock && !container.contains(dock)) {
      dock.remove();
      dock = null;
    }
    if (!dock) {
      let sib = promptBar.nextElementSibling;
      while (sib) {
        const nextSib = sib.nextElementSibling;
        if (sib.id !== "ns-folder-ai-workspace" && sib.tagName !== "NAV" && !sib.querySelector("nav, [data-nav-target]")) {
          setDisplayIfChanged(sib, "none");
        }
        sib = nextSib;
      }

      const mountAnchor = (tabBar && tabBar.parentElement === promptBar.parentElement) ? tabBar : promptBar;
      const mountParent = mountAnchor.parentElement;

      dock = document.createElement("div");
      dock.id = "ns-folder-bottom-dock";
      dock.className = "sticky bottom-0 z-20 w-full mt-3 pt-2.5 pb-2 px-2 bg-white/95 dark:bg-[#16221D]/95 backdrop-blur-sm border-t border-gray-200 dark:border-[#263A32] rounded-b-2xl space-y-2";
      mountParent.appendChild(dock);

      if (tabBar && !tabBar.contains(promptBar) && !promptBar.contains(tabBar)) {
        dock.appendChild(tabBar);
      }
      dock.appendChild(promptBar);

      if (mountParent !== document.body && mountParent.tagName !== "MAIN") {
        mountParent.style.display = "flex";
        mountParent.style.flexDirection = "column";
      }
    }

    let ws = document.getElementById("ns-folder-ai-workspace");
    if (!ws) {
      ws = document.createElement("div");
      ws.id = "ns-folder-ai-workspace";
      ws.className = "w-full block mt-2 rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-4 shadow-xs space-y-3 overflow-y-auto";
      ws.style.minHeight = "48vh";
      ws.style.maxHeight = "calc(100vh - 250px)";
    }
    if (ws.nextElementSibling !== dock && dock.parentElement) {
      dock.parentElement.insertBefore(ws, dock);
    }

    const mat = getFolderMaterialsText(folder);
    const q = getAiQuotaState();
    const chats = activeFolderTab === "chat" ? getFolderChats(folderId) : [];
    const renderSig = `${folderId}|${activeFolderTab}|${activeSlideIndex}|${mat.count}|${q.remaining}|${q.unlimited}|${chats.length}`;
    if (!force && ws.dataset.sig === renderSig) return;
    ws.dataset.sig = renderSig;

    const quotaPill = q.unlimited
      ? `<span class="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 text-[10px] font-extrabold">⚡ API Key Unlimited</span>`
      : `<span class="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 text-[10px] font-extrabold">⚡ Sisa Kuota: ${q.remaining}/${q.limit}</span>`;

    if (activeFolderTab === "summary") {
      const sum = buildSummaryOutput(folder);
      ws.innerHTML = `<div class="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-gray-200 dark:border-[#263A32]"><div><h4 class="text-xs sm:text-sm font-extrabold text-[#1B4332] dark:text-emerald-400">📝 ${esc(sum.title)}</h4><p class="text-[11px] opacity-75">${esc(sum.overview)}</p></div><div class="flex items-center gap-1.5">${quotaPill}<button type="button" id="ns-copy-summary-btn" class="px-2.5 py-1 rounded-lg bg-[#1B4332] text-white text-[11px] font-bold">📋 Salin</button></div></div><div id="ns-summary-body" class="space-y-2">${sum.points.map((pt, i) => `<div class="p-3 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200/80 dark:border-[#263A32] text-xs leading-relaxed break-words"><span class="font-extrabold text-[#1B4332] dark:text-emerald-400 mr-1">${i + 1}.</span> ${esc(pt)}</div>`).join("")}</div>`;
      return;
    }

    if (activeFolderTab === "slide") {
      const slides = buildSlidesOutput(folder);
      activeSlideIndex = Math.max(0, Math.min(slides.length - 1, activeSlideIndex));
      const cur = slides[activeSlideIndex];
      ws.innerHTML = `<div class="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-gray-200 dark:border-[#263A32]"><span class="text-xs sm:text-sm font-extrabold text-[#1B4332] dark:text-emerald-400">🎞️ Studio Slide Presentasi</span><div class="flex items-center gap-1.5">${quotaPill}<button type="button" id="ns-slide-prev" class="px-2.5 py-1 rounded-lg border border-gray-300 dark:border-[#263A32] text-xs font-bold">◀</button><span class="text-xs font-extrabold px-2">${activeSlideIndex + 1} / ${slides.length}</span><button type="button" id="ns-slide-next" class="px-2.5 py-1 rounded-lg border border-gray-300 dark:border-[#263A32] text-xs font-bold">▶</button></div></div><div class="p-4 sm:p-5 rounded-2xl text-white space-y-3" style="background: linear-gradient(135deg, #1B4332 0%, #24553F 100%);"><div class="text-[10px] uppercase tracking-wider font-extrabold text-amber-300">${esc(cur.sub)}</div><h4 class="text-base sm:text-lg font-extrabold">${esc(cur.heading)}</h4><ul class="space-y-2 text-xs sm:text-sm text-emerald-50">${cur.bullets.map(b => `<li class="flex items-start gap-2"><span class="text-amber-400 font-bold">•</span><span class="break-words">${esc(b)}</span></li>`).join("")}</ul></div>`;
      return;
    }

    if (activeFolderTab === "infographic") {
      const points = extractKeySentences(mat.combinedText, 4);
      ws.innerHTML = `<div class="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-gray-200 dark:border-[#263A32]"><span class="text-xs sm:text-sm font-extrabold text-[#1B4332] dark:text-emerald-400">📊 Infografik Visual Materi</span>${quotaPill}</div><div class="rounded-2xl border border-amber-300/70 dark:border-amber-700/50 overflow-hidden"><div class="p-4 bg-[#1B4332] text-white"><div class="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">INFOGRAFIK RINGKAS • ${esc(folder.subject || "MATA PELAJARAN")}</div><h4 class="text-base font-extrabold mt-0.5">${esc(folder.name || "Materi Belajar")}</h4><p class="text-[11px] text-emerald-100 mt-0.5">Total Sumber Dianalisis: ${mat.count} Dokumen</p></div><div class="p-3.5 bg-[#F8FAF8] dark:bg-[#0D1512] grid grid-cols-1 sm:grid-cols-2 gap-2.5">${(points.length > 0 ? points : ["Tambahkan sumber PDF/Word/Catatan untuk memvisualisasikan poin utama."]).map((pt, i) => `<div class="p-3 rounded-xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] space-y-1"><span class="inline-block px-2 py-0.5 rounded-md bg-amber-500 text-white text-[10px] font-extrabold">POIN #${i + 1}</span><p class="text-xs leading-relaxed break-words">${esc(pt)}</p></div>`).join("")}</div></div>`;
      return;
    }

    const chatBubbles = chats.length === 0
      ? `<div class="p-3.5 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200/80 dark:border-[#263A32] space-y-2.5"><div class="text-xs font-extrabold text-[#1B4332] dark:text-emerald-400">🤖 Tutor AI Siap Membantu (${esc(folder.name || "Folder")})</div><p class="text-xs opacity-80 leading-relaxed break-words">${mat.count > 0 ? `Saya sudah membaca <strong>${mat.count} sumber materi</strong> khusus di folder <strong>${esc(folder.name)}</strong> (${esc(mat.titles.join(", "))}). Ketik pertanyaan di bawah atau pilih topik cepat:` : `Folder <strong>${esc(folder.name)}</strong> belum memiliki sumber materi. Klik <strong>+ Tambah Sumber</strong> di atas untuk mengunggah PDF, Word, foto catatan, atau teks.`}</p><div class="flex flex-wrap gap-1.5"><button type="button" data-quick-chat="Jelaskan inti materi utama di folder ini" class="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#16221D] border border-gray-300 dark:border-[#263A32] text-[11px] font-bold hover:border-amber-500">✨ Jelaskan inti materi</button><button type="button" data-quick-chat="Buatkan 3 soal latihan beserta pembahasannya" class="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#16221D] border border-gray-300 dark:border-[#263A32] text-[11px] font-bold hover:border-amber-500">📝 Buat 3 soal latihan</button><button type="button" data-quick-chat="Apa poin paling penting untuk ujian?" class="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#16221D] border border-gray-300 dark:border-[#263A32] text-[11px] font-bold hover:border-amber-500">🎯 Poin penting ujian</button></div></div>`
      : chats.map(msg => msg.role === "user"
        ? `<div class="flex justify-end"><div class="max-w-[85%] px-3.5 py-2.5 rounded-2xl rounded-br-sm bg-[#1B4332] text-white text-xs leading-relaxed break-words shadow-2xs">${esc(msg.text)}</div></div>`
        : `<div class="flex justify-start"><div class="max-w-[95%] px-3.5 py-2.5 rounded-2xl rounded-bl-sm bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200 dark:border-[#263A32] text-xs leading-relaxed break-words space-y-1"><div class="text-[10px] font-extrabold text-amber-600 dark:text-amber-400">🤖 Tutor AI Nation Study</div><div>${esc(msg.text).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\n/g, "<br>")}</div></div></div>`
      ).join("");

    ws.innerHTML = `<div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-gray-200 dark:border-[#263A32]"><div class="flex items-center gap-1.5"><span class="text-xs font-extrabold text-[#1B4332] dark:text-emerald-400">💬 Ruang Diskusi Tutor AI</span><span class="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-[10px] font-bold text-[#1B4332] dark:text-emerald-300">${mat.count} Sumber</span></div><div class="flex items-center gap-1.5">${quotaPill}${chats.length > 0 ? `<button type="button" id="ns-clear-folder-chat" class="px-2 py-0.5 rounded-md text-[10px] font-bold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30">Bersihkan</button>` : ""}</div></div><div id="ns-chat-messages-scroll" class="space-y-2.5">${chatBubbles}</div>`;
    ws.scrollTop = ws.scrollHeight;
  }


  
  ============================================================================
  // 6. LEVEL 0–500 (VIP 3 BULAN), MISI, TANTANGAN & PENCAPAIAN MODE SULIT
  // =========================================================================
  const RANK_TIERS = [
    { minLvl: 0,   maxLvl: 19,  icon: "🌱", title: "Perintis Belajar",         subtitle: "Novice Learner",         perk: "Awal perjalanan belajar mandiri",                        bonusCoins: 25,    bonusShields: 0, vipDays: 0 },
    { minLvl: 20,  maxLvl: 39,  icon: "📖", title: "Pelajar Pemula",           subtitle: "Junior Scholar",         perk: "+60 Koin & +1 Perisai Streak",                           bonusCoins: 60,    bonusShields: 1, vipDays: 0 },
    { minLvl: 40,  maxLvl: 59,  icon: "✏️", title: "Pencatat Tekun",           subtitle: "Diligent Note-Taker",    perk: "+100 Koin & +1 Perisai Streak",                          bonusCoins: 100,   bonusShields: 1, vipDays: 0 },
    { minLvl: 60,  maxLvl: 89,  icon: "🧩", title: "Penjelajah Konsep",        subtitle: "Concept Explorer",       perk: "+150 Koin & +1 Perisai Streak",                          bonusCoins: 150,   bonusShields: 1, vipDays: 0 },
    { minLvl: 90,  maxLvl: 119, icon: "📝", title: "Ahli Rangkuman",           subtitle: "Summary Specialist",     perk: "+220 Koin & +1 Perisai Streak",                          bonusCoins: 220,   bonusShields: 1, vipDays: 0 },
    { minLvl: 120, maxLvl: 149, icon: "🎯", title: "Pemburu Akurasi",          subtitle: "Precision Learner",      perk: "+300 Koin & +1 Perisai Streak",                          bonusCoins: 300,   bonusShields: 1, vipDays: 0 },
    { minLvl: 150, maxLvl: 189, icon: "🧠", title: "Analis Muda",              subtitle: "Young Analyst",          perk: "+400 Koin & +2 Perisai Streak",                          bonusCoins: 400,   bonusShields: 2, vipDays: 0 },
    { minLvl: 190, maxLvl: 229, icon: "🏅", title: "Kandidat Cendekia",        subtitle: "Scholar Candidate",      perk: "+550 Koin & +2 Perisai Streak",                          bonusCoins: 550,   bonusShields: 2, vipDays: 0 },
    { minLvl: 230, maxLvl: 249, icon: "🎖️", title: "Peraih Kehormatan",        subtitle: "Honors Fellow",          perk: "+700 Koin & +2 Perisai Streak",                          bonusCoins: 700,   bonusShields: 2, vipDays: 0 },
    { minLvl: 250, maxLvl: 299, icon: "🏆", title: "Mahaguru Madya",           subtitle: "Associate Grand Scholar",perk: "Scholar VIP 1 Bulan (30 Hari) + 1.500 Koin + 2 Perisai", bonusCoins: 1500,  bonusShields: 2, vipDays: 30 },
    { minLvl: 300, maxLvl: 349, icon: "⚡", title: "Pemikir Kritis",           subtitle: "Critical Thinker",       perk: "+1.800 Koin & +2 Perisai Streak",                        bonusCoins: 1800,  bonusShields: 2, vipDays: 0 },
    { minLvl: 350, maxLvl: 399, icon: "🏛️", title: "Arsitek Pengetahuan",      subtitle: "Knowledge Architect",    perk: "+2.300 Koin & +3 Perisai Streak",                        bonusCoins: 2300,  bonusShields: 3, vipDays: 0 },
    { minLvl: 400, maxLvl: 449, icon: "🔥", title: "Master Analis",            subtitle: "Master Analyst",         perk: "+3.000 Koin & +3 Perisai Streak",                        bonusCoins: 3000,  bonusShields: 3, vipDays: 0 },
    { minLvl: 450, maxLvl: 499, icon: "🎓", title: "Sarjana Utama",            subtitle: "Senior Fellow",          perk: "+4.200 Koin & +4 Perisai Streak",                        bonusCoins: 4200,  bonusShields: 4, vipDays: 0 },
    { minLvl: 500, maxLvl: 500, icon: "👑", title: "Grandmaster Nation Study", subtitle: "Supreme Grandmaster",    perk: "Scholar VIP 3 Bulan (90 Hari) + 10.000 Koin + 5 Perisai",bonusCoins: 10000, bonusShields: 5, vipDays: 90 },
  ];

  const MISSION_DEFS = [
    { id: "quiz_45",  title: "🎯 Maraton 45 Soal Kuis Akurat",        desc: "Jawab minimal 45 soal kuis latihan hari ini",                 target: 45, xp: 45, coins: 12 },
    { id: "fc_60",    title: "🗂️ Hafalan Ketat 60 Kartu Flashcard",    desc: "Balik & pelajari minimal 60 kartu flashcard hari ini",        target: 60, xp: 40, coins: 10 },
    { id: "pomo_4",   title: "🍅 Fokus Berat 4 Sesi (100 Menit)",      desc: "Selesaikan minimal 4 sesi penuh timer fokus Pomodoro",        target: 4,  xp: 60, coins: 16 },
    { id: "tool_5",   title: "📚 Produksi 5 Materi Belajar AI",        desc: "Buat minimal 5 rangkuman/slide/infografik dari sumber",       target: 5,  xp: 40, coins: 12 },
    { id: "chat_20",  title: "💬 Diskusi Kritis 20x Tutor AI",         desc: "Ajukan minimal 20 pertanyaan mendalam ke Tutor AI hari ini",   target: 20, xp: 35, coins: 10 },
    { id: "folder_3", title: "📖 Jelajah 3 Folder Mapel Berbeda",      desc: "Buka dan pelajari materi di minimal 3 folder berbeda",        target: 3,  xp: 30, coins: 10 },
  ];

  const DAILY_CHALLENGE_TASKS = [
    { id: "task_1", title: "Selesaikan 25 Soal Kuis Tanpa Berhenti", metric: "quiz_45", target: 25, xp: 20, coins: 10 },
    { id: "task_2", title: "Pelajari 30 Kartu Flashcard Hari Ini",   metric: "fc_60",   target: 30, xp: 20, coins: 10 },
    { id: "task_3", title: "Berdiskusi 10x dengan Tutor AI",         metric: "chat_20", target: 10, xp: 25, coins: 12 },
    { id: "task_4", title: "Buat 3 Rangkuman / Slide / Infografik",  metric: "tool_5",  target: 3,  xp: 25, coins: 12 },
  ];

  const HARD_ACHIEVEMENTS = [
    { id: "ach_folders_12", title: "🏛️ Arsitek Pustaka (12 Folder)",        desc: "Miliki minimal 12 folder mata pelajaran",    metric: "folders", target: 12,    xp: 150, coins: 220 },
    { id: "ach_streak_30",  title: "🔥 Disiplin Baja (30 Hari Streak)",     desc: "Capai total kehadiran belajar 30 hari",     metric: "streak",  target: 30,    xp: 250, coins: 350 },
    { id: "ach_xp_30k",     title: "⚡ Akumulasi Ilmu (30.000 Total XP)",   desc: "Kumpulkan total 30.000 XP belajar",         metric: "xp",      target: 30000, xp: 350, coins: 500 },
    { id: "ach_lvl_100",    title: "🎯 Cendekiawan Seratus (Capai Lv. 100)",desc: "Tembus Level 100 di Jalur Level 0–500",     metric: "level",   target: 100,   xp: 500, coins: 750 },
    { id: "ach_lvl_300",    title: "👑 Kandidat Mahaguru (Capai Lv. 300)",  desc: "Tembus Level 300 di Jalur Level 0–500",     metric: "level",   target: 300,   xp: 900, coins: 1500 },
  ];

  function getXpNeededForNextLevel(level) {
    const lvl = Math.max(0, Math.min(MAX_LEVEL, Number(level) || 0));
    return Math.round(350 + lvl * 25);
  }

  function computeLevelStateFromXP(totalXp) {
    let remaining = Math.max(0, Math.floor(Number(totalXp) || 0));
    let level = 0;
    while (level < MAX_LEVEL) {
      const needed = getXpNeededForNextLevel(level);
      if (remaining >= needed) {
        remaining -= needed;
        level += 1;
      } else {
        break;
      }
    }
    const nextLevelXp = getXpNeededForNextLevel(level);
    const pct = level >= MAX_LEVEL ? 100 : Math.min(100, Math.round((remaining / nextLevelXp) * 100));
    return { level, currentLevelXp: remaining, nextLevelXp, pct };
  }

  function getRankInfoForLevel(level) {
    const lvl = Math.max(0, Math.min(MAX_LEVEL, Number(level) || 0));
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
    const claims = getPersistentClaims();
    const claimedForToday = claims.dailyMissions[today] || {};
    const claimedTasksToday = claims.dailyTasks[today] || {};
    try {
      const raw = JSON.parse(localStorage.getItem(HARD_MISSIONS_KEY) || "{}");
      if (raw.date === today) {
        return {
          date: today,
          progress: raw.progress || {},
          claimed: Object.assign({}, raw.claimed || {}, claimedForToday),
          claimedTasks: Object.assign({}, raw.claimedTasks || {}, claimedTasksToday),
          visitedFolders: Array.isArray(raw.visitedFolders) ? raw.visitedFolders : [],
        };
      }
    } catch (_) {}
    return { date: today, progress: {}, claimed: claimedForToday, claimedTasks: claimedTasksToday, visitedFolders: [] };
  }

  function saveMissionState(st) {
    try { localStorage.setItem(HARD_MISSIONS_KEY, JSON.stringify(st)); } catch (_) {}
    const claims = getPersistentClaims();
    claims.dailyMissions[st.date] = st.claimed || {};
    claims.dailyTasks[st.date] = st.claimedTasks || {};
    savePersistentClaims(claims);
  }

  function incrementMissionProgress(missionId, delta = 1) {
    const st = getMissionState();
    st.progress[missionId] = (Number(st.progress[missionId]) || 0) + delta;
    saveMissionState(st);
  }

  function trackVisitedFolder(folderId) {
    if (!folderId) return;
    const st = getMissionState();
    if (!st.visitedFolders.includes(folderId)) {
      st.visitedFolders.push(folderId);
      st.progress.folder_3 = st.visitedFolders.length;
      saveMissionState(st);
    }
  }

  function getLevelRewardDefinition(lvl) {
      const levelNum = Math.max(0, Math.min(MAX_LEVEL, Number(lvl) || 0));
  if (levelNum === 0) {
    return {
      level: 0,
      isMega: false,
      badge: "🌱 Perintis Belajar (Level Awal 0)",
      desc: "Titik awal Jalur Level 0–500 • Kumpulkan XP untuk naik hingga Lv. 500!",
      coins: 0,
      vipDays: 0,
      shields: 0,
      title: "Perintis Belajar",
    };
  }


    if (levelNum === 500) {
      return {
        level: 500,
        isMega: true,
        badge: "👑 HADIAH AKHIR LV.500: SCHOLAR VIP 3 BULAN (90 HARI) + 10.000 KOIN",
        desc: "Puncak Tertinggi Level 500! Akses VIP 90 Hari penuh + Gelar Grandmaster Nation Study + 10.000 Koin + 5 Perisai",
        coins: 10000,
        vipDays: 90,
        shields: 5,
        title: "Grandmaster Nation Study",
      };
    }

    const milestone = RANK_TIERS.find(r => r.minLvl === levelNum && r.minLvl > 0);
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

    const coins = 15 + Math.floor(levelNum * 0.5);
    if (levelNum % 10 === 0) {
      return {
        level: levelNum,
        isMega: false,
        badge: `+${coins.toLocaleString("id-ID")} Koin Study + 1x Perisai Streak 🛡️`,
        desc: `Hadiah kelipatan 10 Level ${levelNum} + perlindungan streak`,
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

  function claimLevelReward500(lvl) {
    const p = getProfileSafe();
    const st = computeLevelStateFromXP(p.xp || 0);
    if (lvl > st.level) {
      toast(`🔒 Capai Level ${lvl} terlebih dahulu untuk mengklaim hadiah ini!`);
      return;
    }
    const claims = getPersistentClaims();
    if (claims.levels.includes(lvl)) return;

    const def = getLevelRewardDefinition(lvl);
    claims.levels.push(lvl);
    claims.levels = Array.from(new Set(claims.levels)).sort((a, b) => a - b);
    savePersistentClaims(claims);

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
    scheduleSync(30);
  }

  function handleDailyCheckInClick() {
    const today = getTodayISO();
    const claims = getPersistentClaims();
    if (claims.checkInDates.includes(today)) {
      toast("✓ Kamu sudah Check-In hari ini!");
      return;
    }
    claims.checkInDates.push(today);
    savePersistentClaims(claims);

    const p = getProfileSafe();
    p.streak = (Number(p.streak) || 1) + 1;
    p.lastCheckIn = today;
    p.xp = (Number(p.xp) || 0) + 15;
    p.coins = (Number(p.coins) || 0) + 20;
    p.level = computeLevelStateFromXP(p.xp).level;
    saveProfileSafe(p);

    toast("📅 Check-In Harian Berhasil! +15 XP & +20 Koin");
    scheduleSync(30);
  }

  function claimHardAchievement(achId) {
    const ach = HARD_ACHIEVEMENTS.find(a => a.id === achId);
    if (!ach) return;
    const claims = getPersistentClaims();
    if (claims.achievements.includes(achId)) return;

    const p = getProfileSafe();
    const st = computeLevelStateFromXP(p.xp || 0);
    const foldersCount = getAllFolders().length;
    const streak = Number(p.streak) || 1;
    const val = ach.metric === "folders" ? foldersCount
      : ach.metric === "streak" ? streak
      : ach.metric === "xp" ? (Number(p.xp) || 0)
      : st.level;

    if (val < ach.target) {
      toast(`🔒 Target belum tercapai (${val}/${ach.target})`);
      return;
    }

    claims.achievements.push(achId);
    savePersistentClaims(claims);

    p.xp = (Number(p.xp) || 0) + ach.xp;
    p.coins = (Number(p.coins) || 0) + ach.coins;
    p.level = computeLevelStateFromXP(p.xp).level;
    saveProfileSafe(p);

    toast(`🏆 Pencapaian Diklaim: +${ach.xp} XP & +${ach.coins} Koin!`);
    scheduleSync(30);
  }

  // Deteksi kontainer Profil secara ketat agar tidak salah menyembunyikan tab lain
    function getVisibleProfileRoot() {
    for (const id of ["profile-view", "profil-view", "akun-view", "rank-view"]) {
      const el = document.getElementById(id);
      if (el && isElementVisible(el)) return el;
    }
    const headers = document.querySelectorAll("h1, h2, h3, h4, span, div");
    for (const el of headers) {
      if (!isElementVisible(el) || el.children.length > 3) continue;
      if (el.closest("#settings-modal, #ns-folder-ai-workspace, #ns-folder-bottom-dock, nav")) continue;
      const t = (el.textContent || "").trim();
      if (t.length <= 95 && /Toko\s+Hadiah|Jalur\s+(100|500)\s+Level/i.test(t)) {
        let p = el.parentElement;
        for (let i = 0; i < 6 && p && p !== document.body; i++) {
          if (p.tagName === "MAIN" || (p.id && /view|tab|profile|profil|akun|rank/i.test(p.id))) return p;
          p = p.parentElement;
        }
        return document.querySelector("main") || document.body;
      }
    }
    return null;
  }

  function findProfileSectionCard(root, regex) {
    if (!root) return null;
    const forbiddenIds = new Set(["profile-view", "profil-view", "akun-view", "rank-view", "home-view", "belajar-view", "app", "root", "settings-modal"]);
    const els = root.querySelectorAll("h1, h2, h3, h4, p, span, div");
    for (const el of els) {
      if (!isElementVisible(el)) continue;
      if (el.closest("#ns-level-status-card, #ns-roadmap-500-card, #ns-hard-missions-card, #ns-hard-achievements-card, #ns-folder-ai-workspace, #ns-folder-bottom-dock, #settings-modal, nav")) continue;
      if (el.children.length > 3) continue;
      const t = (el.textContent || "").trim();
      if (!t || t.length > 100 || !regex.test(t)) continue;

      let curr = el;
      for (let d = 0; d < 6 && curr && curr !== root && curr !== document.body; d++) {
        if (forbiddenIds.has(curr.id) || curr.tagName === "MAIN") break;
        if (curr.querySelector("nav, #ns-level-status-card, #ns-roadmap-500-card, #ns-hard-missions-card, #ns-hard-achievements-card")) break;
        const boxText = curr.textContent || "";
        if (!regex.test("Toko Hadiah") && /Toko\s+Hadiah/i.test(boxText) && /Jalur\s+(100|500)\s+Level/i.test(boxText)) break;
        if ((curr.tagName === "DIV" || curr.tagName === "SECTION") && /rounded|border|shadow/i.test(curr.className || "") && boxText.length > 25) {
          return curr;
        }
        curr = curr.parentElement;
      }
    }
    return null;
  }

    function buildLevelStatusCardHTML(p, st, rankInfo, mState) {
    const vipActive = isVipActive(p);
    const streakDays = Number(p.streak) || 1;
    const shields = Number(p.streakShields) || 0;
    const nextRankHtml = rankInfo.next
      ? `Rank Berikutnya: <strong>${rankInfo.next.icon} ${esc(rankInfo.next.title)}</strong> di <strong>Lv. ${rankInfo.next.minLvl}</strong>`
      : `👑 Puncak Tertinggi Level 500 Tercapai!`;

    const tasksHtml = DAILY_CHALLENGE_TASKS.map(t => {
      const cur = Math.min(t.target, Number(mState.progress[t.metric]) || 0);
      const isDone = cur >= t.target;
      const isClaimed = Boolean(mState.claimedTasks[t.id]);
      const badge = isClaimed
        ? `<span class="px-2.5 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-extrabold">✓ Diklaim</span>`
        : isDone
        ? `<button type="button" data-claim-daily-task="${t.id}" class="px-2.5 py-1 rounded-lg bg-amber-500 text-white text-[10px] font-extrabold">Klaim +${t.xp} XP</button>`
        : `<span class="text-[11px] font-bold opacity-70">${cur}/${t.target}</span>`;

      return `
        <div class="p-2.5 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200/80 dark:border-[#263A32] flex items-center justify-between gap-2">
          <div class="min-w-0">
            <div class="text-xs font-bold truncate">${esc(t.title)}</div>
            <div class="text-[10px] text-amber-600 dark:text-amber-400 font-bold">+${t.xp} XP & +${t.coins} Koin</div>
          </div>
          ${badge}
        </div>
      `;
    }).join("");

    return `
      <div class="space-y-3">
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
              ${st.currentLevelXp.toLocaleString("id-ID")} / ${st.nextLevelXp.toLocaleString("id-ID")} XP
            </span>
          </div>
        </div>

        <div class="space-y-1">
          <div class="w-full h-2.5 rounded-full bg-gray-200 dark:bg-[#0D1512] overflow-hidden">
            <div class="h-full bg-gradient-to-r from-[#1B4332] to-amber-500 transition-all duration-300" style="width:${st.pct}%"></div>
          </div>
          <div class="text-[11px] opacity-80">${nextRankHtml}</div>
        </div>

        <div class="pt-2.5 border-t border-gray-200 dark:border-[#263A32] space-y-2">
          <div class="text-xs font-extrabold">⚡ Tantangan Belajar Harian (Mode Sulit)</div>
          <div class="space-y-1.5">${tasksHtml}</div>
        </div>
      </div>
    `;
  }

    function buildRoadmap500HTML(st, claims) {
    const totalPages = Math.ceil((MAX_LEVEL + 1) / PER_PAGE);
    if (roadmapPage === null) {
      roadmapPage = Math.max(1, Math.min(totalPages, Math.floor(Math.max(0, st.level) / PER_PAGE) + 1));
    }
    roadmapPage = Math.max(1, Math.min(totalPages, Number(roadmapPage) || 1));

    const startLvl = (roadmapPage - 1) * PER_PAGE;
    const endLvl = Math.min(MAX_LEVEL, startLvl + PER_PAGE - 1);
    let listHtml = "";

    for (let lvl = startLvl; lvl <= endLvl; lvl++) {
      const def = getLevelRewardDefinition(lvl);
      const isClaimed = lvl > 0 && claims.levels.includes(lvl);
      const isUnlocked = st.level >= lvl;

      const btnHtml = lvl === 0
        ? `<span class="px-3 py-1.5 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold shrink-0">✓ Aktif</span>`
        : isClaimed
        ? `<button type="button" disabled class="px-3 py-1.5 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold shrink-0">✓ Diklaim</button>`
        : isUnlocked
        ? `<button type="button" data-claim-lvl500="${lvl}" class="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold shrink-0">Klaim Hadiah</button>`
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
      <div class="space-y-3">
        <div>
          <h4 class="text-xs sm:text-sm font-extrabold">🏆 Jalur Level 0–500 & Hadiah Akhir VIP 3 Bulan</h4>
          <p class="text-[11px] opacity-75">Levelmu: <strong>Lv. ${st.level}/500</strong> (${totalPages} Halaman) • Lv. 250 = <strong>VIP 1 Bulan</strong> • Lv. 500 = <strong>VIP 3 Bulan (90 Hari)</strong></p>
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          <button type="button" id="ns-rm-prev" class="px-2.5 py-1 rounded-lg border border-gray-300 dark:border-[#263A32] text-xs font-bold">←</button>
          <span class="px-2.5 py-1 rounded-lg bg-[#F4F7F4] dark:bg-[#0D1512] text-xs font-extrabold">Hal. ${roadmapPage}/${totalPages}</span>
          <button type="button" id="ns-rm-next" class="px-2.5 py-1 rounded-lg border border-gray-300 dark:border-[#263A32] text-xs font-bold">→</button>
          <button type="button" data-jump-lvl="0" class="px-2.5 py-1 rounded-lg border border-gray-300 dark:border-[#263A32] text-[11px] font-bold">Lv.0</button>
          <button type="button" data-jump-lvl="${Math.max(0, st.level)}" class="px-2.5 py-1 rounded-lg bg-[#1B4332] text-white text-[11px] font-bold">📍 Lv.${st.level}</button>
          <button type="button" data-jump-lvl="250" class="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 text-[11px] font-extrabold">Lv.250</button>
          <button type="button" data-jump-lvl="500" class="px-2.5 py-1 rounded-lg bg-amber-500 text-white text-[11px] font-extrabold">Lv.500 (VIP 3 Bln) ⏭️</button>
        </div>
        <div class="space-y-2">${listHtml}</div>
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
        ? `<span class="px-3 py-1 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold shrink-0">✓ Diklaim</span>`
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
            <span class="px-2 py-0.5 rounded-md bg-red-600 text-white text-[10px] font-extrabold">HARD MODE</span>
          </div>
          <p class="text-[11px] opacity-75 mt-0.5">Batas Harian: <strong>${cap.xp}/${DAILY_XP_CAP} XP</strong> • <strong>${cap.coins}/${DAILY_COIN_CAP} Koin</strong></p>
        </div>
        <div class="space-y-2.5">${rows}</div>
      </div>
    `;
  }

  function buildHardAchievementsHTML(p, st, claims) {
    const foldersCount = getAllFolders().length;
    const streak = Number(p.streak) || 1;
    const totalXp = Number(p.xp) || 0;

    const rows = HARD_ACHIEVEMENTS.map(ach => {
      const curVal = ach.metric === "folders" ? foldersCount
        : ach.metric === "streak" ? streak
        : ach.metric === "xp" ? totalXp
        : st.level;
      const isClaimed = claims.achievements.includes(ach.id);
      const isReady = curVal >= ach.target;

      const btn = isClaimed
        ? `<span class="px-3 py-1 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold shrink-0">✓ Diklaim</span>`
        : isReady
        ? `<button type="button" data-claim-hard-ach="${ach.id}" class="px-3 py-1.5 rounded-xl bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-[11px] font-extrabold shrink-0">Klaim Hadiah</button>`
        : `<span class="px-2.5 py-1 rounded-xl bg-gray-100 dark:bg-[#16221D] text-gray-500 text-[11px] font-bold shrink-0">Terkunci</span>`;

      return `
        <div class="p-3 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] border border-gray-200/80 dark:border-[#263A32] flex items-center justify-between gap-2.5">
          <div class="min-w-0">
            <div class="text-xs font-extrabold">${esc(ach.title)}</div>
            <div class="text-[11px] opacity-75">${esc(ach.desc)} • Progres: <strong>${Math.min(curVal, ach.target).toLocaleString("id-ID")}/${ach.target.toLocaleString("id-ID")}</strong></div>
            <div class="text-[10px] font-bold text-amber-600 dark:text-amber-400 mt-0.5">Hadiah: +${ach.xp} XP & +${ach.coins} Koin</div>
          </div>
          ${btn}
        </div>
      `;
    }).join("");

    return `
      <div class="space-y-3">
        <div>
          <h3 class="text-sm font-extrabold">🏆 Pencapaian & Rekor Belajar (Mode Sulit)</h3>
          <p class="text-[11px] opacity-75">Tersimpan ke Firebase Cloud — status klaim tidak akan muncul ulang setelah refresh.</p>
        </div>
        <div class="space-y-2">${rows}</div>
      </div>
    `;
  }

    const MONTH_MAP_ID = {
    januari: "01", februari: "02", maret: "03", april: "04", mei: "05", juni: "06",
    juli: "07", agustus: "08", september: "09", oktober: "10", november: "11", desember: "12",
  };

  function syncCheckInButtonPersistence() {
    const today = getTodayISO();
    const claims = getPersistentClaims();
    let claimsChanged = false;

    if (claims.checkInDates.includes(today)) {
      document.querySelectorAll("button").forEach(btn => {
        if (btn.disabled || !isElementVisible(btn)) return;
        const txt = (btn.textContent || "").trim();
        if (/^🎁?\s*Check-In\s*\(/i.test(txt)) {
          btn.disabled = true;
          btn.className = "w-full py-2.5 px-4 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold cursor-default";
          btn.textContent = "✓ Sudah Check-In Hari Ini";
        }
      });
    }

    const calHeading = Array.from(document.querySelectorAll("h1, h2, h3, h4, div, span")).find(
      el => isElementVisible(el) && el.children.length <= 2 && /Kalender\s*&\s*Check-In\s*Harian/i.test((el.textContent || "").trim())
    );
    const calCard = calHeading ? calHeading.closest("div.rounded-2xl, div.rounded-xl, section") : null;
    if (calCard) {
      const mMatch = (calCard.textContent || "").match(/\b(Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember)\s+(20\d{2})\b/i);
      if (mMatch) {
        const yyyy = mMatch[2];
        const mm = MONTH_MAP_ID[mMatch[1].toLowerCase()];
        const cells = Array.from(calCard.querySelectorAll("button, div")).filter(c => {
          if (!isElementVisible(c) || c.children.length > 2) return false;
          const r = c.getBoundingClientRect();
          if (r.width > 72 || r.height > 72 || r.width < 22) return false;
          return /^\d{1,2}✓?$/.test((c.textContent || "").replace(/\s+/g, ""));
        });

        cells.forEach(cell => {
          const clean = (cell.textContent || "").replace(/\s+/g, "");
          const dayNum = clean.replace("✓", "");
          if (Number(dayNum) < 1 || Number(dayNum) > 31) return;
          const iso = `${yyyy}-${mm}-${String(dayNum).padStart(2, "0")}`;
          const alreadyGreen = clean.includes("✓");

          if (alreadyGreen && !claims.checkInDates.includes(iso)) {
            claims.checkInDates.push(iso);
            claimsChanged = true;
          }
          if (claims.checkInDates.includes(iso) && !alreadyGreen) {
            cell.style.backgroundColor = "#1B4332";
            cell.style.borderColor = "#1B4332";
            cell.style.color = "#FFFFFF";
            cell.innerHTML = `<div class="leading-none font-extrabold">${dayNum}</div><div class="text-[10px] leading-none text-emerald-200 mt-0.5">✓</div>`;
          }
        });
      }

      if (claimsChanged) {
        claims.checkInDates = Array.from(new Set(claims.checkInDates)).sort();
        savePersistentClaims(claims);
      }

      const totalDays = claims.checkInDates.length;
      if (totalDays > 0) {
        const p = getProfileSafe();
        if ((Number(p.streak) || 0) < totalDays) {
          p.streak = totalDays;
          saveProfileSafe(p);
        }
        calCard.querySelectorAll("p, div, span").forEach(node => {
          if (/Total\s+kehadiran\s+belajar:/i.test(node.textContent || "") && node.children.length <= 3) {
            node.childNodes.forEach(ch => {
              if (ch.nodeType === 3 && /\d+\s*Hari/i.test(ch.nodeValue)) {
                ch.nodeValue = ch.nodeValue.replace(/\d+\s*Hari/i, `${totalDays} Hari`);
              } else if (ch.nodeType === 1 && /^\d+\s*Hari$/i.test((ch.textContent || "").trim())) {
                if (ch.textContent !== `${totalDays} Hari`) ch.textContent = `${totalDays} Hari`;
              }
            });
          }
        });
      }
    }
  }

  function hideProfileInjectedCards() {
    ["ns-level-status-card", "ns-roadmap-500-card", "ns-hard-missions-card", "ns-hard-achievements-card"].forEach(id => {
      const el = document.getElementById(id);
      if (el) setDisplayIfChanged(el, "none");
    });
  }

  function syncAllUI() {
    if (isSyncing) return;
    isSyncing = true;
    try {
      const p = getProfileSafe();
      const st = computeLevelStateFromXP(p.xp || 0);
      const rankInfo = getRankInfoForLevel(st.level);
      const cap = getDailyCap();
      const mState = getMissionState();
      const claims = getPersistentClaims();

      const hx = document.getElementById("home-xp");
      const hl = document.getElementById("home-level");
      if (hx) {
        const nextXpTxt = `${(p.xp || 0).toLocaleString("id-ID")} XP`;
        if (hx.textContent !== nextXpTxt) hx.textContent = nextXpTxt;
      }
      if (hl) {
        const nextLvlTxt = `Lv. ${st.level}/500`;
        if (hl.textContent !== nextLvlTxt) hl.textContent = nextLvlTxt;
      }

      const profileRoot = getVisibleProfileRoot();
      if (!profileRoot) {
        hideProfileInjectedCards();
      } else {
        // 1. Kartu Level 0–500 + Tantangan Belajar tepat di ATAS Toko Hadiah (di bawah Profil)
        const tokoCard = findProfileSectionCard(profileRoot, /Toko\s+Hadiah/i);
        const oldChallenge = findProfileSectionCard(profileRoot, /Tantangan\s+Belajar|^Level\s+\d+\s*\/\s*(100|500)/i);
        let levelStatusCard = document.getElementById("ns-level-status-card");

        if (tokoCard || oldChallenge) {
          if (!levelStatusCard) {
            levelStatusCard = document.createElement("div");
            levelStatusCard.id = "ns-level-status-card";
            levelStatusCard.className = "w-full my-3 p-4 rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] shadow-2xs";
          }
          if (tokoCard && tokoCard.parentElement) {
            if (levelStatusCard.nextElementSibling !== tokoCard) {
              tokoCard.insertAdjacentElement("beforebegin", levelStatusCard);
            }
            if (oldChallenge && oldChallenge !== tokoCard && !oldChallenge.contains(tokoCard)) {
              setDisplayIfChanged(oldChallenge, "none");
            }
          } else if (oldChallenge && oldChallenge.parentElement) {
            if (levelStatusCard.previousElementSibling !== oldChallenge) {
              oldChallenge.insertAdjacentElement("afterend", levelStatusCard);
            }
            setDisplayIfChanged(oldChallenge, "none");
          }
          setDisplayIfChanged(levelStatusCard, "");
          const nextStatusHtml = buildLevelStatusCardHTML(p, st, rankInfo, mState);
          if (levelStatusCard.dataset.rendered !== nextStatusHtml) {
            levelStatusCard.dataset.rendered = nextStatusHtml;
            levelStatusCard.innerHTML = nextStatusHtml;
          }
        }

        // 2. Jalur Level 0–500 (100 Halaman × 5 Level)
        const oldRoadmap = findProfileSectionCard(profileRoot, /Jalur\s+(100|500)\s+Level/i);
        let roadmapCard = document.getElementById("ns-roadmap-500-card");
        if (oldRoadmap && oldRoadmap.parentElement) {
          if (!roadmapCard) {
            roadmapCard = document.createElement("div");
            roadmapCard.id = "ns-roadmap-500-card";
            roadmapCard.className = "w-full my-3 p-4 rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] shadow-2xs";
          }
          if (roadmapCard.previousElementSibling !== oldRoadmap) {
            oldRoadmap.insertAdjacentElement("afterend", roadmapCard);
          }
          setDisplayIfChanged(oldRoadmap, "none");
          setDisplayIfChanged(roadmapCard, "");
          const nextRmHtml = buildRoadmap500HTML(st, claims);
          if (roadmapCard.dataset.rendered !== nextRmHtml) {
            roadmapCard.dataset.rendered = nextRmHtml;
            roadmapCard.innerHTML = nextRmHtml;
          }
        } else if (roadmapCard) {
          setDisplayIfChanged(roadmapCard, "none");
        }

        // 3. Misi & Tantangan Harian (Mode Sulit)
        const oldMissions = findProfileSectionCard(profileRoot, /Misi\s*&\s*Tantangan\s+Harian|Misi\s+Harian/i);
        let missionCard = document.getElementById("ns-hard-missions-card");
        const mAnchor = oldMissions || roadmapCard || levelStatusCard;
        if (mAnchor && mAnchor.parentElement) {
          if (!missionCard) {
            missionCard = document.createElement("div");
            missionCard.id = "ns-hard-missions-card";
            missionCard.className = "w-full my-3 p-4 rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] shadow-2xs";
          }
          if (missionCard.previousElementSibling !== mAnchor) {
            mAnchor.insertAdjacentElement("afterend", missionCard);
          }
          if (oldMissions && oldMissions !== missionCard) {
            setDisplayIfChanged(oldMissions, "none");
          }
          setDisplayIfChanged(missionCard, "");
          const nextMHtml = buildHardMissionsHTML(mState, cap);
          if (missionCard.dataset.rendered !== nextMHtml) {
            missionCard.dataset.rendered = nextMHtml;
            missionCard.innerHTML = nextMHtml;
          }
        } else if (missionCard) {
          setDisplayIfChanged(missionCard, "none");
        }

        // 4. Pencapaian & Rekor Belajar (Mode Sulit & Klaim Permanen)
        const oldAchievements = findProfileSectionCard(profileRoot, /Pencapaian\s*&\s*Rekor\s+Belajar|Pencapaian\s+Karier/i);
        let achCard = document.getElementById("ns-hard-achievements-card");
        const aAnchor = oldAchievements || missionCard || roadmapCard || levelStatusCard;
        if (aAnchor && aAnchor.parentElement) {
          if (!achCard) {
            achCard = document.createElement("div");
            achCard.id = "ns-hard-achievements-card";
            achCard.className = "w-full my-3 p-4 rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] shadow-2xs";
          }
          if (achCard.previousElementSibling !== aAnchor) {
            aAnchor.insertAdjacentElement("afterend", achCard);
          }
          if (oldAchievements && oldAchievements !== achCard) {
            setDisplayIfChanged(oldAchievements, "none");
          }
          setDisplayIfChanged(achCard, "");
          const nextAHtml = buildHardAchievementsHTML(p, st, claims);
          if (achCard.dataset.rendered !== nextAHtml) {
            achCard.dataset.rendered = nextAHtml;
            achCard.innerHTML = nextAHtml;
          }
        } else if (achCard) {
          setDisplayIfChanged(achCard, "none");
        }

      syncCheckInButtonPersistence();
      renderFolderWorkspace(false);
      syncSettingsQuotaBox();
    } catch (err) {
      if (window.console && console.warn) console.warn("[NationStudy V9.1]", err);
    } finally {
      isSyncing = false;
    }
  }

  // =========================================================================
  // 7. EVENT LISTENERS (AMAN & TERISOLASI, TANPA MUTATIONOBSERVER)
  // =========================================================================
  document.addEventListener("submit", function (e) {
    const belajarView = document.getElementById("belajar-view");
    if (belajarView && belajarView.contains(e.target) && detectOpenFolderInBelajarView(belajarView)) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);


    document.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey) {
      const belajarView = getActiveFolderContainer();
      if (belajarView && belajarView.contains(e.target)) {
        if (e.target.matches("input, textarea") && detectOpenFolderInBelajarView(belajarView)) {
          e.preventDefault();
          e.stopPropagation();
          sendFolderChatMessage();
        }
      }
    }
  }, true);

    document.addEventListener("click", function (e) {
    const btn = e.target.closest("button, [role='button'], div.cursor-pointer");

    // Check-In Harian Permanen //
    if (btn && /^🎁?\s*Check-In\s*\(/i.test((btn.textContent || "").trim())) {
      const today = getTodayISO();
      const claims = getPersistentClaims();
      if (claims.checkInDates.includes(today)) {
        e.preventDefault();
        e.stopPropagation();
        toast("✓ Kamu sudah Check-In hari ini!");
        return;
      }
      setTimeout(() => {
        const c = getPersistentClaims();
        if (!c.checkInDates.includes(today)) {
          c.checkInDates.push(today);
          c.checkInDates = Array.from(new Set(c.checkInDates)).sort();
          savePersistentClaims(c);
        }
        syncCheckInButtonPersistence();
        scheduleSync(120);
      }, 150);
      return;
    }

      const activeFolderBox = getActiveFolderContainer();
    if (btn && (btn.closest("#belajar-view") || (activeFolderBox && activeFolderBox.contains(btn)))) {
      const belajarView = activeFolderBox || document.getElementById("belajar-view");
      const btnText = (btn.textContent || "").trim();
      const titleAttr = (btn.getAttribute("title") || btn.getAttribute("aria-label") || "").toLowerCase();

      if (/hapus|delete/i.test(btnText) || /hapus|delete/i.test(titleAttr) || (btnText === "" && btn.querySelector("svg") && String(btn.className || "").includes("text-"))) {
        const card = btn.closest(".rounded-2xl, .rounded-xl");
        if (card && /buka\s+folder/i.test(card.textContent || "")) {
          window.__nsAllowFolderDeleteUntil = Date.now() + 2000;
        }
      }

      if (/buka\s+folder/i.test(btnText)) {
        const card = btn.closest(".rounded-2xl, .rounded-xl");
        const folders = getAllFolders();
        const cardTextNorm = normalizeText(card?.textContent || "");
        const matched = folders.find(f => f.name && cardTextNorm.includes(normalizeText(f.name)));
        if (matched) window.__nsActiveFolderId = getFolderKeyId(matched, 0);
        activeFolderTab = "chat";
        setTimeout(() => renderFolderWorkspace(true), 100);
        return;
      }

      if (detectOpenFolderInBelajarView(belajarView)) {
        if (/^(💬\s*)?Chat\s*AI$/i.test(btnText)) {
          e.preventDefault();
          activeFolderTab = "chat";
          renderFolderWorkspace(true);
          return;
        }
        if (/^(📝\s*)?Rangkuman$/i.test(btnText)) {
          e.preventDefault();
          if (activeFolderTab !== "summary") {
            if (!consumeAiQuota(1)) return;
            incrementMissionProgress("tool_5", 1);
          }
          activeFolderTab = "summary";
          renderFolderWorkspace(true);
          return;
        }
        if (/^(🎞️\s*)?Slide$/i.test(btnText)) {
          e.preventDefault();
          if (activeFolderTab !== "slide") {
            if (!consumeAiQuota(1)) return;
            incrementMissionProgress("tool_5", 1);
          }
          activeFolderTab = "slide";
          activeSlideIndex = 0;
          renderFolderWorkspace(true);
          return;
        }
        if (/^(📊\s*)?Infografik$/i.test(btnText)) {
          e.preventDefault();
          if (activeFolderTab !== "infographic") {
            if (!consumeAiQuota(1)) return;
            incrementMissionProgress("tool_5", 1);
          }
          activeFolderTab = "infographic";
          renderFolderWorkspace(true);
          return;
        }
        if (/^Kirim$/i.test(btnText)) {
          e.preventDefault();
          e.stopPropagation();
          sendFolderChatMessage();
          return;
        }
      }
    }

    const quickChat = e.target.closest("[data-quick-chat]");
    if (quickChat) {
      e.preventDefault();
      sendFolderChatMessage(quickChat.getAttribute("data-quick-chat"));
      return;
    }
    if (e.target.closest("#ns-clear-folder-chat")) {
      const folder = detectOpenFolderInBelajarView(getActiveFolderContainer());
      if (folder) {
        saveFolderChats(getFolderKeyId(folder, 0), []);
        renderFolderWorkspace(true);
      }
      return;
    }
    if (e.target.closest("#ns-copy-summary-btn")) {
      const body = document.getElementById("ns-summary-body");
      if (body && navigator.clipboard) {
        navigator.clipboard.writeText(body.innerText).then(() => toast("📋 Rangkuman disalin!"));
      }
      return;
    }
    if (e.target.closest("#ns-slide-prev")) {
      activeSlideIndex = Math.max(0, activeSlideIndex - 1);
      renderFolderWorkspace(true);
      return;
    }
    if (e.target.closest("#ns-slide-next")) {
      activeSlideIndex += 1;
      renderFolderWorkspace(true);
      return;
    }

    const claimLvlBtn = e.target.closest("[data-claim-lvl500]");
    if (claimLvlBtn) {
      e.preventDefault();
      claimLevelReward500(Number(claimLvlBtn.getAttribute("data-claim-lvl500")));
      return;
    }
    if (e.target.closest("#ns-rm-prev")) {
      roadmapPage = Math.max(1, (roadmapPage || 1) - 1);
      const rm = document.getElementById("ns-roadmap-500-card");
      if (rm) rm.dataset.rendered = "";
      scheduleSync(20);
      return;
    }
    if (e.target.closest("#ns-rm-next")) {
      roadmapPage = Math.min(Math.ceil((MAX_LEVEL + 1) / PER_PAGE), (roadmapPage || 1) + 1);
      const rm = document.getElementById("ns-roadmap-500-card");
      if (rm) rm.dataset.rendered = "";
      scheduleSync(20);
      return;
    }
    const jumpBtn = e.target.closest("[data-jump-lvl]");
    if (jumpBtn) {
      const target = Number(jumpBtn.getAttribute("data-jump-lvl")) || 0;
      roadmapPage = Math.max(1, Math.min(Math.ceil((MAX_LEVEL + 1) / PER_PAGE), Math.floor(target / PER_PAGE) + 1));
      const rm = document.getElementById("ns-roadmap-500-card");
      if (rm) rm.dataset.rendered = "";
      scheduleSync(20);
      return;
    }

    const claimTaskBtn = e.target.closest("[data-claim-daily-task]");
    if (claimTaskBtn) {
      const tId = claimTaskBtn.getAttribute("data-claim-daily-task");
      const def = DAILY_CHALLENGE_TASKS.find(x => x.id === tId);
      const stM = getMissionState();
      if (!def || stM.claimedTasks[tId] || (Number(stM.progress[def.metric]) || 0) < def.target) return;

      stM.claimedTasks[tId] = true;
      saveMissionState(stM);

      const p = getProfileSafe();
      p.xp = (Number(p.xp) || 0) + def.xp;
      p.coins = (Number(p.coins) || 0) + def.coins;
      p.level = computeLevelStateFromXP(p.xp).level;
      saveProfileSafe(p);

      toast(`⚡ Tantangan Harian Diklaim! +${def.xp} XP & +${def.coins} Koin`);
      scheduleSync(20);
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
      p.level = computeLevelStateFromXP(p.xp).level;
      saveProfileSafe(p);

      toast(`🏆 Misi Sulit Diklaim! +${addXp} XP & +${addCoins} Koin`);
      scheduleSync(20);
      return;
    }

    const claimAch = e.target.closest("[data-claim-hard-ach]");
    if (claimAch) {
      e.preventDefault();
      claimHardAchievement(claimAch.getAttribute("data-claim-hard-ach"));
      return;
    }

    if (btn) {
      const txt = (btn.textContent || "").trim();
      if (/^[A-D]\.\s+/.test(txt)) {
        incrementMissionProgress("quiz_45", 1);
      } else if (/Ketuk kartu untuk|Berikutnya\s*▶/i.test(txt)) {
        incrementMissionProgress("fc_60", 1);
      }
    }

    if (e.target.closest("#open-settings-btn, #save-settings-btn, #ai-mode-select")) {
      setTimeout(syncSettingsQuotaBox, 80);
    }

    if (e.target.closest("button, [data-nav-target], nav a")) {
      scheduleSync(100);
    }
  }, true);

  function startApp() {
    initFirebaseBridge();
    syncAllUI();
    setInterval(syncAllUI, 1000);
  }

  if (document.readyState === "loading") {
    window.addEventListener("DOMContentLoaded", startApp);
  } else {
    startApp();
  }
})();
