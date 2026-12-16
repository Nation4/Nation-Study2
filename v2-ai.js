/**
 * Nation Study V.3.0 — Sistem AI Terhubung, Pelindung Klaim Level, & Pengunci Halaman Kuis (v2-ai.js)
 * - Pelindung Permanen Klaim Hadiah Level (Anti-Reset saat Sinkronisasi Cloud / Naik Level)
 * - Pemulihan Otomatis Klaim Lv. 17-40 + Penyembunyian Kartu Lama yang Sudah Diklaim
 * - Pengunci Tampilan Workspace agar tidak terpental ke Ruang Belajar saat menjawab Kuis
 * - Proteksi Folder Anti-Hilang saat Refresh & Parser PDF Akurat (Llama 3.1 8B FP8 / 70B)
 */

(function () {
  const FOLDERS_KEY = "nationStudy_folders";
  const FOLDERS_BACKUP_KEY = "nationStudy_folders_backup";
  const PROFILE_KEY = "nationStudy_profile";
  const CLAIMS_BACKUP_KEY = "nationStudy_claimedLevels_backup";
  const CF_KEY = "nationStudy_cfSettings";
  const QUOTA_KEY = "nationStudy_aiQuota";
  const QUOTA_SCHEMA_VER = "2.9";

  const MODEL_8B_ACTIVE = "@cf/meta/llama-3.1-8b-instruct-fp8";
  const MODEL_70B_ACTIVE = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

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
    el._t = setTimeout(() => { el.style.opacity = "0"; }, 3400);
  }

  // =========================================================================
  // 0. PELINDUNG PERMANEN KLAIM HADIAH LEVEL (ANTI RESET SAAT SYNC / NAIK LEVEL)
  // =========================================================================
  (function installLevelClaimGuard() {
    const CLAIM_FIELDS = [
      "claimedLevels",
      "claimedRewards",
      "levelClaims",
      "claimedLevelRewards",
      "rewardsClaimed",
    ];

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

    function mergeClaimsIntoProfileObj(profileObj, origSetFn) {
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

      const xp = Number(profileObj.xp) || 0;
      const currentLevel = Number(profileObj.level) || (Math.floor(xp / 100) + 1);

      // Pemulihan otomatis 1x untuk akun Lv. 41+ yang klaim Lv. 25-40-nya ter-reset oleh cloud sync
      const hasMidClaims = [17, 18, 19, 20, 21, 22, 23, 24].some(l => set.has(l));
      if (currentLevel >= 41 && hasMidClaims && !localStorage.getItem("ns_claims_recovered_40")) {
        for (let l = 17; l <= 40; l++) {
          set.add(l);
        }
        try {
          (origSetFn || localStorage.setItem.bind(localStorage))("ns_claims_recovered_40", "1");
        } catch (_) {}
      }

      const mergedArr = saveBackupClaimedSet(set, origSetFn);
      profileObj.claimedLevels = mergedArr;
      CLAIM_FIELDS.forEach(field => {
        if (Array.isArray(profileObj[field])) {
          profileObj[field] = mergedArr;
        }
      });

      return profileObj;
    }

    // Pulihkan segera sebelum script UI membaca localStorage
    try {
      const rawProfile = localStorage.getItem(PROFILE_KEY);
      if (rawProfile) {
        const parsed = JSON.parse(rawProfile);
        const healed = mergeClaimsIntoProfileObj(parsed);
        localStorage.setItem(PROFILE_KEY, JSON.stringify(healed));
      }
    } catch (_) {}

    // Cegat setiap penyimpanan profil (termasuk dari Firebase sync) agar tidak menghapus riwayat klaim
    const origSetItem = localStorage.setItem.bind(localStorage);
    localStorage.setItem = function (key, value) {
      if (key === PROFILE_KEY) {
        try {
          const parsed = JSON.parse(value || "{}");
          const healed = mergeClaimsIntoProfileObj(parsed, origSetItem);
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

    // Rekam level segera saat tombol "Klaim Hadiah" diklik
    document.addEventListener("click", function (e) {
      const btn = e.target.closest("button");
      if (!btn) return;
      if (/Klaim Hadiah/i.test(btn.textContent || "")) {
        const card = btn.closest("div.rounded-2xl, div.rounded-xl, div.border, li, article");
        const match = (card?.textContent || "").match(/Lv\.\s*(\d+)/i);
        if (match) {
          const lvl = Number(match[1]);
          if (lvl > 0) {
            const set = getBackupClaimedSet();
            set.add(lvl);
            saveBackupClaimedSet(set, origSetItem);
            try {
              const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}");
              const healed = mergeClaimsIntoProfileObj(p, origSetItem);
              origSetItem(PROFILE_KEY, JSON.stringify(healed));
            } catch (_) {}
          }
        }
      }
    }, true);

    // Rapikan tampilan daftar hadiah level: pastikan level diklaim terkunci & sembunyikan riwayat lama
    function enforceClaimedLevelCardsUI() {
      const claimedSet = getBackupClaimedSet();
      if (!claimedSet.size) return;

      const allBtns = Array.from(document.querySelectorAll("button"));
      const levelCards = [];

      allBtns.forEach(btn => {
        const txt = (btn.textContent || "").trim();
        if (!/^(Klaim Hadiah|✓\s*Diklaim|Diklaim)$/i.test(txt)) return;
        const card = btn.closest("div.rounded-2xl, div.rounded-xl, div.border");
        if (!card) return;
        const match = (card.textContent || "").match(/Lv\.\s*(\d+)/i);
        if (!match) return;

        const lvl = Number(match[1]);
        levelCards.push({ lvl, card, btn });

        if (claimedSet.has(lvl) && /Klaim Hadiah/i.test(txt)) {
          btn.textContent = "✓ Diklaim";
          btn.disabled = true;
          btn.className = "px-3.5 py-1.5 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold cursor-default";
        }
      });

      // Sembunyikan kartu lama yang sudah diklaim (sisakan 2 terakhir) agar hadiah Lv. 41+ langsung terlihat
      const claimedCards = levelCards.filter(item => claimedSet.has(item.lvl)).sort((a, b) => a.lvl - b.lvl);
      if (claimedCards.length > 3) {
        const toHide = claimedCards.slice(0, claimedCards.length - 2);
        toHide.forEach(item => {
          item.card.style.display = "none";
        });
      }
    }

    window.addEventListener("DOMContentLoaded", () => {
      enforceClaimedLevelCardsUI();
      if (document.body) {
        const claimObserver = new MutationObserver(() => {
          enforceClaimedLevelCardsUI();
        });
        claimObserver.observe(document.body, { childList: true, subtree: true });
      }
    });
  })();

  // =========================================================================
  // 0A. PENGUNCI TAMPILAN WORKSPACE (ANTI TERPENTAL KE RUANG BELAJAR SAAT KUIS)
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
    window.addEventListener("DOMContentLoaded", () => {
      if (document.body) {
        observer.observe(document.body, { childList: true, subtree: true });
      }
    });

    const hookRewardsInterval = setInterval(() => {
      if (window.NationStudyRewards && typeof window.NationStudyRewards.addRewards === "function" && !window.NationStudyRewards.__nsHooked) {
        const origAddRewards = window.NationStudyRewards.addRewards.bind(window.NationStudyRewards);
        window.NationStudyRewards.addRewards = function (...args) {
          if (isFolderWorkspaceCurrentlyOpen()) {
            lockCurrentWorkspace();
          }
          const res = origAddRewards(...args);
          if (Date.now() <= (window.__NS_STAY_WS_UNTIL__ || 0)) {
            setTimeout(reopenFolderAndTab, 10);
            setTimeout(reopenFolderAndTab, 80);
          }
          return res;
        };
        window.NationStudyRewards.__nsHooked = true;
        clearInterval(hookRewardsInterval);
      }
    }, 300);
  })();

  // =========================================================================
  // 0B. PROTEKSI PENYIMPANAN FOLDER (ANTI HILANG SAAT REFRESH / CLOUD SYNC)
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

    window.addEventListener("DOMContentLoaded", () => {
      getFolders();
    });
  })();

  function getTodayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function getProfileSafe() {
    try {
      return JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}");
    } catch (_) {
      return {};
    }
  }

  function isVipUser() {
    if (window.NationStudyRewards?.isVip) {
      return Boolean(window.NationStudyRewards.isVip());
    }
    const p = getProfileSafe();
    return Boolean(p.vipUntil && new Date(p.vipUntil).getTime() > Date.now());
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
    if (window.NationStudyRewards?.addRewards) {
      window.NationStudyRewards.addRewards(xpAmount, coinAmount, reason);
      return;
    }
    try {
      const p = getProfileSafe();
      p.xp = (p.xp || 0) + xpAmount;
      p.coins = (p.coins || 0) + coinAmount;
      localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
      const hx = document.getElementById("home-xp");
      const hl = document.getElementById("home-level");
      if (hx) hx.textContent = `${p.xp} XP`;
      if (hl) hl.textContent = `Lv. ${Math.floor(p.xp / 100) + 1}`;
      if (reason) toast(`+${xpAmount} XP & +${coinAmount} Koin: ${reason}`);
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
            <span class="text-[11px] font-bold opacity-80">Saldo: 🪙 ${p.coins || 0} Koin</span>
            <button type="button" id="v2-goto-vip-shop" class="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-extrabold shadow-2xs">
              ${vip ? "⭐ Perpanjang VIP di Profil" : "🚀 Buka AI 70B & Kuota VIP (Toko Koin)"}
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
      const warnMsg = `⚠️ Kuota harian Buat Materi (${lim.generate} sesi/hari) sudah habis! Buka Pengaturan (⚙️) atau tukarkan Koin ke Scholar VIP di Profil.`;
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
    giveStudyRewards(15, 5, `Membuat ${label}`);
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
        esc(`⚠️ Kuota harian Tanya Tutor AI (${lim.tutor}x/hari) sudah habis.\n\nTukarkan Koin Study kamu ke Tiket Scholar VIP di halaman Profil → Toko Penukaran Koin untuk membuka kuota lebih besar!`)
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
      if (updatedQ.rewardedChats < 5) {
        updatedQ.rewardedChats += 1;
        giveStudyRewards(5, 2, "Aktif bertanya ke Tutor AI");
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
      toast("Gulir ke bagian Toko Penukaran Koin Study untuk membuka Scholar VIP!");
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
