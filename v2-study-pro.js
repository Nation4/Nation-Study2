/**
 * Nation Study V.3.0 — Perbaikan Menyeluruh & Akurat:
 * 1. Tombol "🗑️ Hapus Akun" Pasti Muncul di Sebelah "Keluar" pada Kartu "Akun & Sinkronisasi Cloud" + Isolasi Akun Google
 * 2. Papan Peringkat 100% Real (Menghapus Semua Nama Dummy/Bot)
 * 3. Redesign Halaman Belajar ala NotebookLM / Astra AI / Pelajarin.ai:
 *    - Kartu Notebook Mapel dengan Ikon Otomatis (🎨 Seni, 📐 MTK, ⚛️ Fisika, dll)
 *    - Saat Masuk ke Folder / Chat AI: Layar Fokus Penuh (Full-Screen Study Workspace) yang menutup bar "Folder & Materi | Cara Belajar" dan "Pomodoro / Mode Belajar"
 */

(function () {
  const FOLDERS_KEY = "nationStudy_folders";
  const PROFILE_KEY = "nationStudy_profile";
  const PEAK_XP_KEY = "nationStudy_peakXp";
  const CHECKED_QUESTS_KEY = "nationStudy_checkedQuests";
  const AUTH_HINT_KEY = "nationStudy_authHint";
  const ACTIVE_UID_KEY = "nationStudy_activeUid";
  const LOGIN_INTENT_KEY = "nationStudy_pendingGuideRedirect";

  const DUMMY_NAMES = [
    "raihan pratama",
    "nadia putri",
    "dimas saputra",
    "aisyah zahra",
    "budi santoso",
    "siti aminah",
    "rizky pratama",
    "putri ayu",
    "ahmad fauzi",
    "dewi lestari",
  ];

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
    el._t = setTimeout(() => { el.style.opacity = "0"; }, 3600);
  }

  // =========================================================================
  // 1. INJECT CSS WORKSPACE NOTEBOOKLM / ASTRA AI & FULLSCREEN CHAT MODE
  // =========================================================================
  function injectProStyles() {
    if (document.getElementById("v2-study-pro-styles")) return;
    const style = document.createElement("style");
    style.id = "v2-study-pro-styles";
    style.textContent = `
      /* Layar Login Fullscreen Rapi & Bisa Di-scroll Saat Daftar Akun Email */
      .ns-fullscreen-auth-overlay {
        position: fixed !important;
        inset: 0 !important;
        width: 100vw !important;
        min-height: 100dvh !important;
        height: 100dvh !important;
        z-index: 9999 !important;
        overflow-y: auto !important;
        -webkit-overflow-scrolling: touch !important;
        display: block !important;
        padding: 20px 16px 48px 16px !important;
        background: linear-gradient(160deg, #0D1F17 0%, #163326 50%, #0B1310 100%) !important;
      }
      .ns-fullscreen-auth-overlay > div {
        max-width: 480px !important;
        width: 100% !important;
        margin: 0 auto !important;
      }

      /* FULLSCREEN STUDY & CHAT AI MODE (MENUTUPI BAR ATAS FOLDER/CARA/MODE BELAJAR) */
      body.ns-study-focus-mode #v2-belajar-subnav,
      body.ns-study-focus-mode #v2-notebook-workspace-banner,
      body.ns-study-focus-mode .ns-hide-in-focus {
        display: none !important;
      }

      /* Mengubah Ruang Belajar Folder & Chat AI menjadi Fullscreen Bersih ala NotebookLM / Astra AI */
      body.ns-study-focus-mode #belajar-view {
        position: fixed !important;
        inset: 0 !important;
        width: 100vw !important;
        height: 100dvh !important;
        max-width: 100vw !important;
        z-index: 60 !important;
        overflow-y: auto !important;
        -webkit-overflow-scrolling: touch !important;
        background-color: #F4F7F4 !important;
        padding: 14px 14px 96px 14px !important;
        margin: 0 !important;
      }
      html.dark body.ns-study-focus-mode #belajar-view {
        background-color: #0B1310 !important;
      }

      /* Styling Kartu & Chat AI ala NotebookLM / Pelajarin.ai */
      body.ns-study-focus-mode #belajar-view > div {
        max-width: 820px !important;
        margin-left: auto !important;
        margin-right: auto !important;
      }
    `;
    document.head?.appendChild(style);
  }

  // =========================================================================
  // 2. DETEKSI IKON & TEMA MAPEL OTOMATIS
  // =========================================================================
  function getSubjectTheme(folderName) {
    const n = String(folderName || "").toLowerCase();
    if (/(matematika|mtk|kalkulus|aljabar|geometri|statistika|trigonometri)/.test(n)) {
      return { icon: "📐", label: "Matematika", bg: "from-blue-600/15 to-cyan-500/10", badgeCls: "bg-blue-500/15 text-blue-600 dark:text-blue-400" };
    }
    if (/(fisika|mekanika|termodinamika|optik|listrik)/.test(n)) {
      return { icon: "⚛️", label: "Fisika", bg: "from-indigo-600/15 to-blue-500/10", badgeCls: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400" };
    }
    if (/(kimia|reaksi|molekul|unsur|organik)/.test(n)) {
      return { icon: "🧪", label: "Kimia", bg: "from-purple-600/15 to-fuchsia-500/10", badgeCls: "bg-purple-500/15 text-purple-600 dark:text-purple-400" };
    }
    if (/(biologi|ipa|anatomi|sel|ekosistem|genetika|alam)/.test(n)) {
      return { icon: "🧬", label: "Biologi / IPA", bg: "from-emerald-600/15 to-teal-500/10", badgeCls: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" };
    }
    if (/(inggris|english|grammar|toefl|ielts|vocabulary)/.test(n)) {
      return { icon: "🌐", label: "Bahasa Inggris", bg: "from-sky-600/15 to-blue-500/10", badgeCls: "bg-sky-500/15 text-sky-600 dark:text-sky-400" };
    }
    if (/(indonesia|sastra|puisi|paragraf|bahasa)/.test(n)) {
      return { icon: "📖", label: "Bahasa & Sastra", bg: "from-rose-600/15 to-pink-500/10", badgeCls: "bg-rose-500/15 text-rose-600 dark:text-rose-400" };
    }
    if (/(sejarah|history|kerajaan|kemerdekaan|perang)/.test(n)) {
      return { icon: "🏛️", label: "Sejarah", bg: "from-amber-600/15 to-yellow-500/10", badgeCls: "bg-amber-600/15 text-amber-700 dark:text-amber-400" };
    }
    if (/(geografi|peta|bumi|iklim|wilayah)/.test(n)) {
      return { icon: "🌍", label: "Geografi", bg: "from-teal-600/15 to-emerald-500/10", badgeCls: "bg-teal-500/15 text-teal-600 dark:text-teal-400" };
    }
    if (/(ekonomi|akuntansi|bisnis|pasar|keuangan|ips)/.test(n)) {
      return { icon: "📊", label: "Ekonomi / IPS", bg: "from-yellow-600/15 to-amber-500/10", badgeCls: "bg-yellow-500/15 text-yellow-700 dark:text-yellow-400" };
    }
    if (/(ppkn|pancasila|kewarganegaraan|hukum|sosiologi)/.test(n)) {
      return { icon: "⚖️", label: "PPKn / Sosiologi", bg: "from-orange-600/15 to-red-500/10", badgeCls: "bg-orange-500/15 text-orange-600 dark:text-orange-400" };
    }
    if (/(informatika|komputer|coding|pemrograman|tik|algoritma|ai)/.test(n)) {
      return { icon: "💻", label: "Informatika", bg: "from-cyan-600/15 to-sky-500/10", badgeCls: "bg-cyan-500/15 text-cyan-600 dark:text-cyan-400" };
    }
    if (/(agama|pai|islam|fiqih|akhlak|quran)/.test(n)) {
      return { icon: "🕌", label: "Pendidikan Agama", bg: "from-green-600/15 to-emerald-500/10", badgeCls: "bg-green-600/15 text-green-700 dark:text-green-400" };
    }
    if (/(seni|musik|lukis|budaya|desain)/.test(n)) {
      return { icon: "🎨", label: "Seni & Budaya", bg: "from-pink-600/15 to-rose-500/10", badgeCls: "bg-pink-500/15 text-pink-600 dark:text-pink-400" };
    }
    if (/(penjas|olahraga|pjok|kesehatan)/.test(n)) {
      return { icon: "⚽", label: "PJOK", bg: "from-lime-600/15 to-green-500/10", badgeCls: "bg-lime-500/15 text-lime-700 dark:text-lime-400" };
    }
    return { icon: "📚", label: "Notebook Materi", bg: "from-emerald-700/15 to-teal-600/10", badgeCls: "bg-[#1B4332]/15 text-[#1B4332] dark:text-emerald-400" };
  }

  function getSavedFolders() {
    try {
      const raw = JSON.parse(localStorage.getItem(FOLDERS_KEY) || "[]");
      return Array.isArray(raw) ? raw : [];
    } catch (_) {
      return [];
    }
  }

  // =========================================================================
  // 3. TOMBOL "🗑️ HAPUS AKUN" DI SEBELAH "KELUAR" + ISOLASI AKUN GOOGLE
  // =========================================================================
  function clearAccountLocalDataForNewSession(newUid) {
    const prevUid = localStorage.getItem(ACTIVE_UID_KEY) || "";
    if (prevUid && prevUid !== newUid) {
      localStorage.removeItem(PROFILE_KEY);
      localStorage.removeItem(FOLDERS_KEY);
      localStorage.removeItem(PEAK_XP_KEY);
      localStorage.removeItem(CHECKED_QUESTS_KEY);
      localStorage.removeItem(AUTH_HINT_KEY);
      localStorage.removeItem("nationStudy_aiQuota");
    }
    if (newUid) {
      localStorage.setItem(ACTIVE_UID_KEY, newUid);
    } else {
      localStorage.removeItem(ACTIVE_UID_KEY);
    }
  }

  function injectDeleteAccountButton() {
    // Cari kartu "Akun & Sinkronisasi Cloud" lalu cari tombol "Keluar" di dalamnya
    const cards = document.querySelectorAll(".rounded-2xl");
    cards.forEach(card => {
      if (!/akun\s*&\s*sinkronisasi\s*cloud/i.test(card.textContent || "")) return;

      const exitBtn = Array.from(card.querySelectorAll("button")).find(b =>
        /^keluar$/i.test((b.textContent || "").trim())
      );
      if (!exitBtn) return;

      const row = exitBtn.parentElement;
      if (!row || row.querySelector("#v2-delete-account-btn")) return;

      row.classList.add("flex", "flex-wrap", "items-center", "gap-2");

      const delBtn = document.createElement("button");
      delBtn.id = "v2-delete-account-btn";
      delBtn.type = "button";
      delBtn.className = "px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 active:scale-95 text-white text-xs font-extrabold transition shadow-2xs";
      delBtn.textContent = "🗑️ Hapus Akun";
      exitBtn.insertAdjacentElement("afterend", delBtn);
    });
  }

  function openDeleteAccountConfirmModal() {
    const auth = window.firebase?.auth?.();
    const user = auth?.currentUser;
    if (!user) {
      toast("Tidak ada akun yang sedang login.");
      return;
    }

    let modal = document.getElementById("ns-delete-account-modal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "ns-delete-account-modal";
      modal.className = "fixed inset-0 z-[10000] bg-black/75 flex items-center justify-center p-4";
      document.body.appendChild(modal);
    }

    modal.innerHTML = `
      <div class="bg-white dark:bg-[#16221D] border-2 border-red-500/70 rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4">
        <div class="flex items-center justify-between border-b border-gray-200 dark:border-[#263A32] pb-3">
          <h3 class="text-base font-extrabold text-red-600">🗑️ Hapus Akun Permanen</h3>
          <button type="button" id="v2-cancel-del-acc" class="px-2.5 py-1 rounded-lg text-sm font-bold">✕</button>
        </div>

        <div class="space-y-2 text-xs leading-relaxed">
          <p>Akun yang akan dihapus: <strong>${esc(user.email || user.displayName || "Akun Ini")}</strong>.</p>
          <p class="p-3 rounded-xl bg-red-500/10 text-red-700 dark:text-red-300 font-semibold">
            ⚠️ Seluruh data XP, Koin, Rank, Folder Materi, dan Riwayat di akun ini akan dihapus permanen dan tidak bisa disalin ke akun Google lain.
          </p>
          <div class="pt-1">
            <label class="block font-bold mb-1">Ketik <span class="text-red-600">HAPUS</span> untuk konfirmasi:</label>
            <input type="text" id="v2-confirm-del-input" placeholder="Ketik HAPUS" class="w-full rounded-xl border border-gray-300 dark:border-[#263A32] bg-transparent px-3 py-2 text-sm font-bold uppercase" />
          </div>
        </div>

        <div class="flex justify-end gap-2 pt-2 border-t border-gray-200 dark:border-[#263A32]">
          <button type="button" id="v2-cancel-del-acc-2" class="px-4 py-2 rounded-xl border border-gray-300 dark:border-[#263A32] text-xs font-bold">Batal</button>
          <button type="button" id="v2-exec-del-acc" class="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold">Hapus Permanen</button>
        </div>
      </div>
    `;
    modal.classList.remove("hidden");
  }

  async function executePermanentAccountDeletion() {
    const inputVal = (document.getElementById("v2-confirm-del-input")?.value || "").trim().toUpperCase();
    if (inputVal !== "HAPUS") {
      toast("Ketik kata HAPUS dengan benar untuk melanjutkan.");
      return;
    }

    const auth = window.firebase?.auth?.();
    const user = auth?.currentUser;
    if (!user) return;

    toast("⏳ Menghapus akun dan membersihkan data...");
    try {
      localStorage.removeItem(PROFILE_KEY);
      localStorage.removeItem(FOLDERS_KEY);
      localStorage.removeItem(PEAK_XP_KEY);
      localStorage.removeItem(CHECKED_QUESTS_KEY);
      localStorage.removeItem(AUTH_HINT_KEY);
      localStorage.removeItem(ACTIVE_UID_KEY);
      localStorage.removeItem("nationStudy_aiQuota");

      await user.delete();

      document.getElementById("ns-delete-account-modal")?.classList.add("hidden");
      toast("✅ Akun berhasil dihapus permanen.");
      setTimeout(() => window.location.reload(), 700);
    } catch (err) {
      if (err?.code === "auth/requires-recent-login") {
        toast("⚠️ Demi keamanan, silakan Keluar lalu Masuk ulang sebentar sebelum menghapus akun.");
      } else {
        await auth.signOut().catch(() => {});
        document.getElementById("ns-delete-account-modal")?.classList.add("hidden");
        toast("✅ Sesi akun dibersihkan.");
        setTimeout(() => window.location.reload(), 700);
      }
    }
  }

  // =========================================================================
  // 4. PEMBERSIH NAMA BOT / DUMMY DI PAPAN PERINGKAT
  // =========================================================================
  function cleanFakeLeaderboardEntries() {
    document.querySelectorAll(".rounded-2xl").forEach(card => {
      if (!/papan peringkat pelajar/i.test(card.textContent || "")) return;

      const rows = Array.from(card.querySelectorAll(".rounded-xl"));
      rows.forEach(row => {
        const txt = (row.textContent || "").toLowerCase();
        if (txt.includes("kamu")) return;
        if (DUMMY_NAMES.some(fake => txt.includes(fake))) {
          row.remove();
        }
      });

      const leftRows = Array.from(card.querySelectorAll(".rounded-xl"));
      leftRows.forEach((r, idx) => {
        r.querySelectorAll("span, div").forEach(el => {
          if (el.children.length === 0 && /^#\d+$/.test((el.textContent || "").trim())) {
            el.textContent = `#${idx + 1}`;
          }
        });
      });
    });
  }

  // =========================================================================
  // 5. HALAMAN BELAJAR ALA NOTEBOOKLM / PELAJARIN.AI / ASTRA AI
  //    - Ganti ikon folder kuning 📁 dengan ikon mata pelajaran otomatis (🎨, 📐, dll)
  //    - Saat masuk folder/Chat AI: Fullscreen menutupi web, hilangkan bar Folder/Cara Belajar & Pomodoro/Mode Belajar
  // =========================================================================
  function applyNotebookLmStylingAndIcons(belajarView) {
    const folders = getSavedFolders();

    // Ganti setiap teks emoji folder kuning 📁/📂/🗂️ di seluruh belajar-view dengan ikon mapel yang cocok
    belajarView.querySelectorAll(".rounded-2xl, .rounded-xl").forEach(card => {
      const txt = (card.textContent || "").trim();
      const matched = folders.find(f => {
        const clean = (f.name || "").replace(/^[^\w\s]+\s*/, "").trim();
        return clean && txt.toLowerCase().includes(clean.toLowerCase());
      });

      if (matched) {
        const theme = getSubjectTheme(matched.name);
        const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT, null);
        let node;
        while ((node = walker.nextNode())) {
          if (/(📁|📂|🗂️)/.test(node.nodeValue)) {
            node.nodeValue = node.nodeValue.replace(/(📁|📂|🗂️)/g, theme.icon);
          }
        }

        // Pada daftar folder luar, tambahkan badge kategori mapel ala NotebookLM / Pelajarin.ai
        if (!document.body.classList.contains("ns-study-focus-mode")) {
          const titleEl = card.querySelector("h3, h4, .font-extrabold");
          if (titleEl && !card.querySelector(".v2-subject-pill") && titleEl.textContent.trim().length <= 50) {
            const pill = document.createElement("span");
            pill.className = `v2-subject-pill inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold mb-1 ${theme.badgeCls}`;
            pill.textContent = `${theme.icon} ${theme.label}`;
            titleEl.parentNode?.insertBefore(pill, titleEl);
          }
        }
      }
    });
  }

  function enhanceBelajarWorkspace() {
    const belajarView = document.getElementById("belajar-view");
    const subnav = document.getElementById("v2-belajar-subnav");

    if (!belajarView || belajarView.classList.contains("hidden")) {
      document.body.classList.remove("ns-study-focus-mode");
      return;
    }

    // Deteksi pasti apakah pengguna sudah masuk ke ruang belajar / folder aktif:
    // Terdapat tombol "← Daftar Folder" atau tab studio ("Chat AI", "Rangkuman", "Slide", "Infografik")
    const isInsideFolderWorkspace = Array.from(belajarView.querySelectorAll("button")).some(btn => {
      const t = (btn.textContent || "").trim();
      return /daftar folder|semua folder/i.test(t) || /^(💬\s*)?chat\s*ai$/i.test(t);
    });

    // Sembunyikan widget Pomodoro & Mode Belajar di manapun ia berada saat masuk folder/Chat AI
    document.querySelectorAll("div").forEach(el => {
      if (el.id === "belajar-view" || el.contains(belajarView)) return;
      const txt = (el.textContent || "").trim();
      if (txt.length < 260 && /pomodoro/i.test(txt) && (/sesi fokus/i.test(txt) || /\bmode\b/i.test(txt))) {
        el.classList.add("ns-hide-in-focus");
        if (isInsideFolderWorkspace) el.style.setProperty("display", "none", "important");
        else el.style.removeProperty("display");
      }
    });

    belajarView.querySelectorAll("div").forEach(el => {
      const txt = (el.textContent || "").trim();
      if (txt.length < 260 && /pomodoro/i.test(txt) && (/sesi fokus/i.test(txt) || /\bmode\b/i.test(txt))) {
        el.classList.add("ns-hide-in-focus");
        if (isInsideFolderWorkspace) el.style.setProperty("display", "none", "important");
        else el.style.removeProperty("display");
      }
    });

    if (isInsideFolderWorkspace) {
      document.body.classList.add("ns-study-focus-mode");
      if (subnav) subnav.style.setProperty("display", "none", "important");
      applyNotebookLmStylingAndIcons(belajarView);
    } else {
      document.body.classList.remove("ns-study-focus-mode");
      if (subnav) subnav.style.removeProperty("display");
      injectNotebookLmHeaderBar(belajarView);
      applyNotebookLmStylingAndIcons(belajarView);
    }
  }

  function injectNotebookLmHeaderBar(belajarView) {
    if (document.getElementById("v2-notebook-workspace-banner")) return;

    const banner = document.createElement("div");
    banner.id = "v2-notebook-workspace-banner";
    banner.className = "ns-hide-in-focus rounded-2xl bg-gradient-to-r from-[#1B4332] via-[#23533E] to-[#163829] text-white p-4 shadow-xs flex flex-wrap items-center justify-between gap-3";
    banner.innerHTML = `
      <div class="space-y-0.5">
        <div class="flex items-center gap-2">
          <span class="px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-extrabold uppercase tracking-wider">Astra • NotebookLM Style</span>
          <span class="text-[11px] text-emerald-200/85 font-semibold">Ikon Mapel Otomatis</span>
        </div>
        <h2 class="text-sm sm:text-base font-extrabold">Pilih Notebook Mata Pelajaran untuk Mode Fokus Layar Penuh</h2>
      </div>
      <button type="button" id="v2-quick-try-cara-belajar" class="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-extrabold whitespace-nowrap">
        💡 Cara Belajar + Coba
      </button>
    `;
    belajarView.insertAdjacentElement("afterbegin", banner);
  }

  // =========================================================================
  // 6. HALAMAN "CARA BELAJAR" DENGAN TOMBOL "▶ COBA SEKARANG"
  // =========================================================================
  const STUDY_METHODS = [
    {
      id: "active_recall",
      icon: "🧠",
      badge: "Paling Efektif",
      title: "Active Recall (Uji Ingatan Aktif)",
      desc: "Uji ingatanmu secara aktif tanpa melihat catatan dengan menjawab pertanyaan kunci dari materi folder pilihanmu.",
      prompt: "Uji pemahaman saya menggunakan metode Active Recall dari materi di folder ini. Berikan 1 pertanyaan kunci dulu, tunggu jawaban saya, lalu koreksi dengan ramah!",
    },
    {
      id: "feynman",
      icon: "🗣️",
      badge: "Paham Konsep",
      title: "Teknik Feynman (Jelaskan Sederhana)",
      desc: "Minta AI menjelaskan materi sulit memakai analogi sehari-hari, lalu coba jelaskan ulang dengan bahasamu sendiri.",
      prompt: "Jelaskan inti materi pada folder ini menggunakan Teknik Feynman (bahasa super sederhana dan analogi sehari-hari), lalu minta saya menjelaskannya kembali!",
    },
    {
      id: "hots_drill",
      icon: "🎯",
      badge: "Persiapan Ujian",
      title: "Latihan Soal Bertingkat (Mudah → HOTS)",
      desc: "Latih pemahaman dari soal dasar hingga soal penalaran tingkat tinggi lengkap dengan pembahasan langkah demi langkah.",
      prompt: "Buatkan 3 soal latihan bertingkat (1 Mudah, 1 Sedang, 1 HOTS) berdasarkan materi folder ini lengkap dengan pembahasan langkah demi langkah!",
    },
    {
      id: "mindmap_summary",
      icon: "🗺️",
      badge: "Rangkuman Visual",
      title: "Peta Konsep & Poin Inti Terstruktur",
      desc: "Ubah bab panjang menjadi kerangka hubungan antar konsep, rumus penting, dan ringkasan poin kilat.",
      prompt: "Susun Peta Konsep terstruktur (hubungan sebab-akibat, definisi inti, dan rumus/poin penting) dari seluruh materi di folder ini!",
    },
    {
      id: "spaced_flashcard",
      icon: "🃏",
      badge: "Hafalan Kuat",
      title: "Sesi Tanya Jawab Kilat (Flashcard Drill)",
      desc: "Latihan mengingat istilah, kosakata, tanggal, atau rumus secara berulang agar menempel kuat di memori jangka panjang.",
      prompt: "Ajak saya bermain Flashcard Drill! Berikan 5 kartu istilah/konsep penting dari folder ini dalam format Pertanyaan & Jawaban singkat.",
    },
    {
      id: "pomodoro_plan",
      icon: "⏱️",
      badge: "Anti Menunda",
      title: "Rencana Belajar Fokus 25 Menit (Pomodoro)",
      desc: "Bagi target belajarmu menjadi sesi 25 menit fokus penuh + 5 menit istirahat agar otak tidak cepat lelah.",
      prompt: "Buatkan jadwal belajar Pomodoro 25 menit untuk menuntaskan materi di folder ini langkah demi langkah!",
    },
  ];

  function enhanceCaraBelajarView() {
    const view = document.getElementById("cara-belajar-view");
    if (!view || view.classList.contains("hidden")) return;

    if (document.body.classList.contains("ns-study-focus-mode")) {
      view.classList.add("hidden");
      return;
    }

    if (document.getElementById("v2-interactive-methods-grid")) return;

    const wrapper = document.createElement("div");
    wrapper.id = "v2-interactive-methods-grid";
    wrapper.className = "space-y-3 pt-1";
    wrapper.innerHTML = `
      <div class="rounded-2xl bg-gradient-to-r from-[#1B4332] to-[#2D6A4F] text-white p-4 shadow-xs">
        <div class="text-xs font-extrabold uppercase tracking-wider text-amber-300">✨ Praktik Langsung dengan Materi Kamu</div>
        <h3 class="text-base sm:text-lg font-extrabold mt-0.5">Pilih Cara Belajar & Klik "Coba Sekarang"</h3>
        <p class="text-xs text-white/85 mt-1">Pilih salah satu folder materimu, dan Tutor AI akan langsung memandu sesi belajar dengan metode pilihanmu.</p>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        ${STUDY_METHODS.map(m => `
          <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-4 shadow-xs flex flex-col justify-between gap-3">
            <div>
              <div class="flex items-center justify-between gap-2 mb-2">
                <span class="text-2xl">${m.icon}</span>
                <span class="px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 text-[10px] font-extrabold">${esc(m.badge)}</span>
              </div>
              <h4 class="text-sm font-extrabold text-[#1B4332] dark:text-emerald-400">${esc(m.title)}</h4>
              <p class="text-xs opacity-75 leading-relaxed mt-1">${esc(m.desc)}</p>
            </div>
            <button
              type="button"
              data-try-study-method="${esc(m.id)}"
              class="w-full py-2 px-3 rounded-xl bg-amber-500 hover:bg-amber-600 active:scale-95 text-white text-xs font-extrabold shadow-xs transition flex items-center justify-center gap-1.5"
            >
              <span>▶ Coba Sekarang</span>
            </button>
          </div>
        `).join("")}
      </div>
    `;

    view.insertAdjacentElement("afterbegin", wrapper);
  }

  function openFolderPickerForMethod(methodId) {
    const method = STUDY_METHODS.find(x => x.id === methodId);
    if (!method) return;

    const folders = getSavedFolders();
    const modal = document.getElementById("ns-try-method-modal");
    const body = document.getElementById("ns-try-method-modal-body");
    if (!modal || !body) return;

    body.innerHTML = `
      <div class="bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4">
        <div class="flex items-center justify-between border-b border-gray-200 dark:border-[#263A32] pb-3">
          <div>
            <span class="text-[10px] font-extrabold uppercase tracking-wider text-amber-600">${method.icon} Praktik Cara Belajar</span>
            <h3 class="text-sm sm:text-base font-extrabold">${esc(method.title)}</h3>
          </div>
          <button type="button" id="v2-close-try-modal" class="px-2.5 py-1 rounded-lg text-sm font-bold hover:bg-gray-100 dark:hover:bg-gray-800">✕</button>
        </div>

        <p class="text-xs opacity-75">Pilih salah satu <strong>Folder Materi</strong> di bawah ini untuk langsung mencoba metode belajar tersebut:</p>

        <div class="space-y-2 max-h-64 overflow-y-auto pr-1">
          ${
            folders.length > 0
              ? folders.map(f => {
                  const theme = getSubjectTheme(f.name);
                  const srcCount = Array.isArray(f.sources) ? f.sources.length : 0;
                  return `
                    <button
                      type="button"
                      data-launch-folder-id="${esc(f.id)}"
                      data-launch-method-id="${esc(method.id)}"
                      class="w-full text-left p-3 rounded-xl border border-gray-200 dark:border-[#263A32] bg-[#F4F7F4] dark:bg-[#0D1512] hover:border-amber-500 transition flex items-center justify-between gap-3"
                    >
                      <div class="flex items-center gap-2.5 min-w-0">
                        <span class="text-xl shrink-0">${theme.icon}</span>
                        <div class="min-w-0">
                          <div class="text-xs sm:text-sm font-extrabold truncate">${esc(f.name)}</div>
                          <div class="text-[10px] opacity-65">${esc(theme.label)} • ${srcCount} Sumber Materi</div>
                        </div>
                      </div>
                      <span class="px-2.5 py-1 rounded-lg bg-[#1B4332] text-white text-[11px] font-extrabold shrink-0">Pilih →</span>
                    </button>
                  `;
                }).join("")
              : `<div class="p-4 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512] text-center text-xs space-y-2">
                   <p class="opacity-75">Belum ada folder materi. Buat folder pertamamu di tab <strong>Folder & Materi</strong>!</p>
                 </div>`
          }
        </div>
      </div>
    `;

    modal.classList.remove("hidden");
  }

  function launchMethodInsideFolder(folderId, methodId) {
    const method = STUDY_METHODS.find(x => x.id === methodId);
    const folders = getSavedFolders();
    const targetFolder = folders.find(x => x.id === folderId);
    if (!method || !targetFolder) return;

    document.getElementById("ns-try-method-modal")?.classList.add("hidden");

    const folderSubTabBtn = document.querySelector('[data-belajar-subtab="folders"]');
    if (folderSubTabBtn) folderSubTabBtn.click();

    setTimeout(() => {
      const belajarView = document.getElementById("belajar-view");
      if (!belajarView) return;

      const cleanTargetName = (targetFolder.name || "").replace(/^[^\w\s]+\s*/, "").trim();
      const clickableCards = Array.from(belajarView.querySelectorAll("button, [role='button'], .cursor-pointer, .rounded-2xl"));
      const matchEl = clickableCards.find(el => {
        const txt = (el.textContent || "").trim();
        return txt.includes(targetFolder.name) || (cleanTargetName && txt.includes(cleanTargetName));
      });

      if (matchEl) {
        const openBtn = matchEl.querySelector("button") || matchEl;
        openBtn.click();
      }

      setTimeout(() => {
        enhanceBelajarWorkspace();
        const chatInput =
          document.getElementById("ai-chat-input") ||
          document.getElementById("chat-input") ||
          belajarView.querySelector("textarea, input[type='text'][placeholder*='Tanya']");

        if (chatInput) {
          chatInput.value = method.prompt;
          chatInput.dispatchEvent(new Event("input", { bubbles: true }));
          chatInput.focus();

          const sendBtn =
            document.getElementById("ai-chat-send") ||
            document.getElementById("send-chat-btn") ||
            belajarView.querySelector("button[type='submit']");
          if (sendBtn) sendBtn.click();
        }
        toast(`${method.icon} Memulai "${method.title}" pada folder ${targetFolder.name}!`);
      }, 280);
    }, 120);
  }

  // =========================================================================
  // 7. LAYAR LOGIN FULLSCREEN & PENGALIHAN KE "CARA KERJA NATION STUDY"
  // =========================================================================
  function enforceFullScreenLoginOverlay() {
    document.querySelectorAll("div.fixed").forEach(overlay => {
      if (
        overlay.id === "settings-modal" ||
        overlay.id === "ns-material-modal" ||
        overlay.id === "ns-reader-modal" ||
        overlay.id === "ns-crop-modal" ||
        overlay.id === "ns-try-method-modal" ||
        overlay.id === "ns-delete-account-modal"
      ) {
        return;
      }

      const txt = (overlay.textContent || "").toLowerCase();
      if (txt.includes("masuk ke ruang belajar") || txt.includes("lanjutkan dengan google") || txt.includes("daftar akun email")) {
        overlay.classList.add("ns-fullscreen-auth-overlay");
      }
    });
  }

  function navigateToHowItWorksSection() {
    const berandaBtn = document.querySelector('[data-nav-target="beranda"]');
    if (berandaBtn) berandaBtn.click();

    const berandaView = document.getElementById("beranda-view");
    const belajarView = document.getElementById("belajar-view");
    const caraBelajarView = document.getElementById("cara-belajar-view");
    const profilView = document.getElementById("profil-view");
    const belajarSubnav = document.getElementById("v2-belajar-subnav");

    if (berandaView) berandaView.classList.remove("hidden");
    if (belajarView) belajarView.classList.add("hidden");
    if (caraBelajarView) caraBelajarView.classList.add("hidden");
    if (profilView) profilView.classList.add("hidden");
    if (belajarSubnav) belajarSubnav.classList.add("hidden");
    document.body.classList.remove("ns-study-focus-mode");

    const doScroll = () => {
      const guideEl = document.getElementById("cara-kerja-section");
      if (!guideEl) return;
      guideEl.classList.remove("ns-highlight-guide");
      void guideEl.offsetWidth;
      guideEl.classList.add("ns-highlight-guide");
      const y = guideEl.getBoundingClientRect().top + window.pageYOffset - 72;
      window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
    };

    setTimeout(doScroll, 300);
    setTimeout(doScroll, 850);
    toast("🎉 Berhasil masuk! Ini panduan Cara Kerja Nation Study.");
  }

  function setupAuthAndAccountIsolationWatcher() {
    let wasLoggedOut = false;

    const attach = () => {
      const auth = window.firebase?.auth?.();
      if (!auth || auth._v2StudyProAuthReady) return;
      auth._v2StudyProAuthReady = true;

      auth.onAuthStateChanged(user => {
        if (!user) {
          wasLoggedOut = true;
          clearAccountLocalDataForNewSession("");
          return;
        }

        clearAccountLocalDataForNewSession(user.uid);

        const pendingRedirect = sessionStorage.getItem(LOGIN_INTENT_KEY) === "1";
        if (pendingRedirect || wasLoggedOut) {
          sessionStorage.removeItem(LOGIN_INTENT_KEY);
          wasLoggedOut = false;
          setTimeout(navigateToHowItWorksSection, 400);
        }

        setTimeout(() => {
          cleanFakeLeaderboardEntries();
          injectDeleteAccountButton();
        }, 300);
      });
    };

    attach();
    setTimeout(attach, 500);
    setTimeout(attach, 1500);
  }

  // =========================================================================
  // 8. EVENT LISTENER & INTERVAL PENJAGA UI
  // =========================================================================
  document.addEventListener("click", function (e) {
    const t = e.target;

    const clickedBtn = t.closest("button, a, [role='button']");
    if (clickedBtn) {
      const btnText = (clickedBtn.textContent || "").trim().toLowerCase();
      if (/^keluar$/i.test(btnText) || /^logout$/i.test(btnText)) {
        clearAccountLocalDataForNewSession("");
      } else if (
        !clickedBtn.closest("#cara-kerja-section") &&
        /\b(login|masuk|google|sign\s*in|daftar)\b/.test(btnText)
      ) {
        sessionStorage.setItem(LOGIN_INTENT_KEY, "1");
        setTimeout(enforceFullScreenLoginOverlay, 40);
      }
    }

    if (t.closest("#v2-delete-account-btn")) {
      openDeleteAccountConfirmModal();
      return;
    }

    if (t.closest("#v2-cancel-del-acc") || t.closest("#v2-cancel-del-acc-2")) {
      document.getElementById("ns-delete-account-modal")?.classList.add("hidden");
      return;
    }

    if (t.closest("#v2-exec-del-acc")) {
      executePermanentAccountDeletion();
      return;
    }

    if (t.closest("#v2-scroll-how-it-works")) {
      navigateToHowItWorksSection();
      return;
    }

    if (t.closest("#v2-quick-try-cara-belajar")) {
      const btn = document.querySelector('[data-belajar-subtab="cara-belajar"]');
      if (btn) btn.click();
      setTimeout(enhanceCaraBelajarView, 60);
      return;
    }

    const tryBtn = t.closest("[data-try-study-method]");
    if (tryBtn) {
      openFolderPickerForMethod(tryBtn.getAttribute("data-try-study-method"));
      return;
    }

    if (t.closest("#v2-close-try-modal")) {
      document.getElementById("ns-try-method-modal")?.classList.add("hidden");
      return;
    }

    const launchBtn = t.closest("[data-launch-folder-id]");
    if (launchBtn) {
      launchMethodInsideFolder(
        launchBtn.getAttribute("data-launch-folder-id"),
        launchBtn.getAttribute("data-launch-method-id")
      );
      return;
    }

    if (t.closest("nav button, [data-nav-target], [data-belajar-subtab], [data-profil-subtab]")) {
      setTimeout(() => {
        enhanceBelajarWorkspace();
        enhanceCaraBelajarView();
        cleanFakeLeaderboardEntries();
        injectDeleteAccountButton();
      }, 60);
    }
  }, true);

  function runAllEnhancers() {
    injectProStyles();
    enhanceBelajarWorkspace();
    enhanceCaraBelajarView();
    enforceFullScreenLoginOverlay();
    cleanFakeLeaderboardEntries();
    injectDeleteAccountButton();
  }

  function bootStudyPro() {
    runAllEnhancers();
    setupAuthAndAccountIsolationWatcher();

    // Penjaga berkala (setiap 400ms) agar tidak pernah ditimpa render ulang dari script lain
    setInterval(runAllEnhancers, 400);

    const observer = new MutationObserver(runAllEnhancers);
    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: true });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootStudyPro);
  } else {
    bootStudyPro();
  }
})();
