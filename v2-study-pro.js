/**
 * Nation Study V.2.5 — Tahap 2 (Perbaikan Pengalihan Otomatis ke Cara Kerja Setelah Login
 * & Layar Login Layar Penuh + Workspace Belajar ala NotebookLM)
 */

(function () {
  const FOLDERS_KEY = "nationStudy_folders";
  const LOGIN_ACTION_FLAG = "nationStudy_justLoggedInAction";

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
    el._t = setTimeout(() => { el.style.opacity = "0"; }, 3600);
  }

  // =========================================================================
  // 1. DETEKSI IKON & WARNA OTOMATIS BERDASARKAN NAMA MATA PELAJARAN FOLDER
  // =========================================================================
  function getSubjectTheme(folderName) {
    const n = String(folderName || "").toLowerCase();
    if (/(matematika|mtk|kalkulus|aljabar|geometri|statistika|trigonometri)/.test(n)) {
      return { icon: "📐", label: "Matematika", badgeCls: "bg-blue-500/15 text-blue-600 dark:text-blue-400" };
    }
    if (/(fisika|mekanika|termodinamika|optik|listrik)/.test(n)) {
      return { icon: "⚛️", label: "Fisika", badgeCls: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400" };
    }
    if (/(kimia|reaksi|molekul|unsur|organik)/.test(n)) {
      return { icon: "🧪", label: "Kimia", badgeCls: "bg-purple-500/15 text-purple-600 dark:text-purple-400" };
    }
    if (/(biologi|ipa|anatomi|sel|ekosistem|genetika|alam)/.test(n)) {
      return { icon: "🧬", label: "Biologi / IPA", badgeCls: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" };
    }
    if (/(inggris|english|grammar|toefl|ielts|vocabulary)/.test(n)) {
      return { icon: "🌐", label: "Bahasa Inggris", badgeCls: "bg-sky-500/15 text-sky-600 dark:text-sky-400" };
    }
    if (/(indonesia|sastra|puisi|paragraf|bahasa)/.test(n)) {
      return { icon: "📖", label: "Bahasa & Sastra", badgeCls: "bg-rose-500/15 text-rose-600 dark:text-rose-400" };
    }
    if (/(sejarah|history|kerajaan|kemerdekaan|perang)/.test(n)) {
      return { icon: "🏛️", label: "Sejarah", badgeCls: "bg-amber-600/15 text-amber-700 dark:text-amber-400" };
    }
    if (/(geografi|peta|bumi|iklim|wilayah)/.test(n)) {
      return { icon: "🌍", label: "Geografi", badgeCls: "bg-teal-500/15 text-teal-600 dark:text-teal-400" };
    }
    if (/(ekonomi|akuntansi|bisnis|pasar|keuangan|ips)/.test(n)) {
      return { icon: "📊", label: "Ekonomi / IPS", badgeCls: "bg-yellow-500/15 text-yellow-700 dark:text-yellow-400" };
    }
    if (/(ppkn|pancasila|kewarganegaraan|hukum|sosiologi)/.test(n)) {
      return { icon: "⚖️", label: "PPKn / Sosiologi", badgeCls: "bg-orange-500/15 text-orange-600 dark:text-orange-400" };
    }
    if (/(informatika|komputer|coding|pemrograman|tik|algoritma|ai)/.test(n)) {
      return { icon: "💻", label: "Informatika", badgeCls: "bg-cyan-500/15 text-cyan-600 dark:text-cyan-400" };
    }
    if (/(agama|pai|islam|fiqih|akhlak|quran)/.test(n)) {
      return { icon: "🕌", label: "Pendidikan Agama", badgeCls: "bg-green-600/15 text-green-700 dark:text-green-400" };
    }
    if (/(seni|musik|lukis|budaya|desain)/.test(n)) {
      return { icon: "🎨", label: "Seni & Budaya", badgeCls: "bg-pink-500/15 text-pink-600 dark:text-pink-400" };
    }
    if (/(penjas|olahraga|pjok|kesehatan)/.test(n)) {
      return { icon: "⚽", label: "PJOK", badgeCls: "bg-lime-500/15 text-lime-700 dark:text-lime-400" };
    }
    return { icon: "📚", label: "Mata Pelajaran", badgeCls: "bg-[#1B4332]/15 text-[#1B4332] dark:text-emerald-400" };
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
  // 2. PENINGKATAN HALAMAN BELAJAR ALA NOTEBOOKLM + IKON MAPEL OTOMATIS
  //    & MODE FOKUS SAAT MASUK KE RUANG BELAJAR / CHAT AI
  // =========================================================================
  function enhanceBelajarWorkspace() {
    const belajarView = document.getElementById("belajar-view");
    if (!belajarView || belajarView.classList.contains("hidden")) {
      document.body.classList.remove("ns-study-focus-mode");
      return;
    }

    const hasBackBtn = Array.from(belajarView.querySelectorAll("button")).some(btn =>
      /kembali|daftar folder|semua folder|←/i.test((btn.textContent || "").trim())
    );
    const hasChatOrWorkspace = Boolean(
      belajarView.querySelector("#ai-chat-input, #chat-input, textarea[placeholder*='Tanya'], [data-ai-tool], #v2-ai-chat-box")
    );

    const isInsideFolderWorkspace = hasBackBtn || hasChatOrWorkspace;

    if (isInsideFolderWorkspace) {
      document.body.classList.add("ns-study-focus-mode");
      belajarView.querySelectorAll("[data-folder-list-header], .ns-folder-overview-banner").forEach(el => {
        el.setAttribute("data-ns-hide-in-focus", "1");
      });
    } else {
      document.body.classList.remove("ns-study-focus-mode");
      decorateFolderCardsWithSubjectIcons(belajarView);
      injectNotebookLmHeaderBar(belajarView);
    }
  }

  function injectNotebookLmHeaderBar(belajarView) {
    if (document.getElementById("v2-notebook-workspace-banner")) return;

    const banner = document.createElement("div");
    banner.id = "v2-notebook-workspace-banner";
    banner.setAttribute("data-ns-hide-in-focus", "1");
    banner.className = "rounded-2xl bg-gradient-to-r from-[#1B4332] via-[#23533E] to-[#163829] text-white p-4 shadow-xs flex flex-wrap items-center justify-between gap-3";
    banner.innerHTML = `
      <div class="space-y-0.5">
        <div class="flex items-center gap-2">
          <span class="px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-extrabold uppercase tracking-wider">Notebook Workspace</span>
          <span class="text-[11px] text-emerald-200/85 font-semibold">Ikon Mapel Otomatis</span>
        </div>
        <h2 class="text-sm sm:text-base font-extrabold">Pilih Folder Mata Pelajaran untuk Masuk Ruang Fokus AI</h2>
      </div>
      <button type="button" id="v2-quick-try-cara-belajar" class="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-extrabold whitespace-nowrap">
        💡 Cara Belajar + Coba
      </button>
    `;
    belajarView.insertAdjacentElement("afterbegin", banner);
  }

  function decorateFolderCardsWithSubjectIcons(belajarView) {
    const folders = getSavedFolders();
    if (folders.length === 0) return;

    const headings = belajarView.querySelectorAll("h3, h4, .font-extrabold, .font-bold");
    headings.forEach(el => {
      if (el.dataset.v2SubjectDecorated === "1") return;
      const rawTxt = (el.textContent || "").trim();
      if (!rawTxt || rawTxt.length > 60) return;

      const matchedFolder = folders.find(f => {
        const cleanFolder = (f.name || "").replace(/^[^\w\s]+\s*/, "").trim();
        return cleanFolder && (rawTxt === f.name || rawTxt === cleanFolder || rawTxt.includes(cleanFolder));
      });

      if (matchedFolder) {
        el.dataset.v2SubjectDecorated = "1";
        const theme = getSubjectTheme(matchedFolder.name);

        const card = el.closest(".rounded-2xl, .rounded-xl");
        if (card && !card.querySelector(".v2-subject-pill")) {
          const pill = document.createElement("span");
          pill.className = `v2-subject-pill inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold mb-1 ${theme.badgeCls}`;
          pill.textContent = `${theme.icon} ${theme.label}`;
          el.parentNode?.insertBefore(pill, el);
        }

        if (card) {
          card.querySelectorAll("span, div").forEach(box => {
            if (box.children.length === 0 && /^(📁|📂|🗂️)$/.test((box.textContent || "").trim())) {
              box.textContent = theme.icon;
            }
          });
        }
      }
    });
  }

  // =========================================================================
  // 3. HALAMAN "CARA BELAJAR" DENGAN TOMBOL "▶ COBA SEKARANG" INTERAKTIF
  // =========================================================================
  const STUDY_METHODS = [
    {
      id: "active_recall",
      icon: "🧠",
      badge: "Paling Efektif",
      title: "Active Recall (Uji Ingatan Aktif)",
      desc: "Alih-alih hanya membaca ulang catatan, tutup materi lalu uji dirimu menjawab pertanyaan kunci dari folder pelajaranmu.",
      prompt: "Uji pemahaman saya menggunakan metode Active Recall dari materi di folder ini. Berikan 1 pertanyaan kunci dulu, tunggu jawaban saya, lalu koreksi dengan ramah!",
    },
    {
      id: "feynman",
      icon: "🗣️",
      badge: "Paham Konsep",
      title: "Teknik Feynman (Jelaskan Sederhana)",
      desc: "Pelajari suatu topik sulit dengan meminta AI menjelaskannya memakai analogi sehari-hari, lalu coba jelaskan balik dengan bahasamu.",
      prompt: "Jelaskan inti materi pada folder ini menggunakan Teknik Feynman (bahasa super sederhana dan analogi sehari-hari), lalu minta saya menjelaskannya kembali!",
    },
    {
      id: "hots_drill",
      icon: "🎯",
      badge: "Persiapan Ujian",
      title: "Latihan Soal Bertingkat (Mudah → HOTS)",
      desc: "Latih ketajaman analisis dari soal pemahaman dasar hingga soal penalaran tingkat tinggi lengkap dengan pembahasan langkah demi langkah.",
      prompt: "Buatkan 3 soal latihan bertingkat (1 Mudah, 1 Sedang, 1 HOTS) berdasarkan materi folder ini lengkap dengan pembahasan langkah demi langkah!",
    },
    {
      id: "mindmap_summary",
      icon: "🗺️",
      badge: "Rangkuman Visual",
      title: "Peta Konsep & Poin Inti Terstruktur",
      desc: "Ubah bab panjang menjadi kerangka hubungan antar konsep, rumus penting, dan ringkasan poin kilat siap hafal.",
      prompt: "Susun Peta Konsep terstruktur (hubungan sebab-akibat, definisi inti, dan rumus/poin penting) dari seluruh materi di folder ini!",
    },
    {
      id: "spaced_flashcard",
      icon: "🃏",
      badge: "Hafalan Jangka Panjang",
      title: "Sesi Tanya Jawab Kilat (Flashcard Drill)",
      desc: "Latihan mengingat istilah, tanggal sejarah, kosakata bahasa, atau rumus secara berulang agar menempel kuat di ingatan.",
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
          if (sendBtn) {
            sendBtn.click();
          }
        }
        toast(`${method.icon} Memulai "${method.title}" pada folder ${targetFolder.name}!`);
      }, 280);
    }, 120);
  }

  // =========================================================================
  // 4. LAYAR LOGIN FULLSCREEN & PENGALIHAN PASTI KE "CARA KERJA NATION STUDY"
  // =========================================================================
  function enforceFullScreenLoginOverlay() {
    document.querySelectorAll("div.fixed").forEach(overlay => {
      if (
        overlay.id === "settings-modal" ||
        overlay.id === "ns-material-modal" ||
        overlay.id === "ns-reader-modal" ||
        overlay.id === "ns-crop-modal" ||
        overlay.id === "ns-try-method-modal"
      ) {
        return;
      }

      const txt = (overlay.textContent || "").toLowerCase();
      if (
        (txt.includes("login") || txt.includes("masuk") || txt.includes("google") || txt.includes("daftar")) &&
        (txt.includes("email") || txt.includes("sandi") || txt.includes("password") || txt.includes("akun") || txt.includes("google"))
      ) {
        overlay.style.position = "fixed";
        overlay.style.inset = "0";
        overlay.style.width = "100vw";
        overlay.style.height = "100vh";
        overlay.style.zIndex = "9999";
        overlay.style.backgroundColor = "rgba(11, 19, 16, 0.97)";
        overlay.style.backdropFilter = "blur(12px)";
        overlay.style.display = "flex";
        overlay.style.alignItems = "center";
        overlay.style.justifyContent = "center";
        overlay.style.padding = "16px";

        const innerCard = overlay.querySelector(".max-w-md, .max-w-sm, .max-w-lg, .rounded-2xl");
        if (innerCard) {
          innerCard.classList.remove("max-w-sm", "max-w-md");
          innerCard.classList.add("max-w-xl", "w-full", "p-6", "sm:p-8");
        }
      }
    });
  }

  function navigateToHowItWorksSection() {
    // 1. Pastikan halaman Beranda aktif baik via tombol navigasi maupun langsung class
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

    // 2. Gulir tepat ke kartu "Cara Kerja Nation Study"
    setTimeout(() => {
      const guideEl = document.getElementById("cara-kerja-section");
      if (guideEl) {
        guideEl.classList.remove("ns-highlight-guide");
        void guideEl.offsetWidth; // trigger ulang animasi sorotan
        guideEl.classList.add("ns-highlight-guide");
        const yOffset = -72; // kompensasi tinggi header sticky
        const y = guideEl.getBoundingClientRect().top + window.pageYOffset + yOffset;
        window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
      }
      toast("🎉 Selamat datang! Ini panduan Cara Kerja Nation Study.");
    }, 250);
  }

  function setupPostLoginGuideWatcher() {
    let lastKnownUid = null;

    const attach = () => {
      const auth = window.firebase?.auth?.();
      if (!auth || auth._v2StudyProGuideReady) return;
      auth._v2StudyProGuideReady = true;

      auth.onAuthStateChanged(user => {
        const hadLoginIntent = sessionStorage.getItem(LOGIN_ACTION_FLAG) === "1";

        if (user && user.uid) {
          // Arahkan ke Cara Kerja Nation Study jika pengguna baru saja menekan tombol login
          // atau baru berpindah dari status belum login -> login
          if (hadLoginIntent || (lastKnownUid === null && !sessionStorage.getItem("ns_boot_checked"))) {
            sessionStorage.removeItem(LOGIN_ACTION_FLAG);
            setTimeout(navigateToHowItWorksSection, 350);
          }
          lastKnownUid = user.uid;
        } else {
          lastKnownUid = null;
        }
        sessionStorage.setItem("ns_boot_checked", "1");
      });
    };

    attach();
    setTimeout(attach, 500);
    setTimeout(attach, 1500);
  }

  // =========================================================================
  // 5. EVENT LISTENER & OBSERVER
  // =========================================================================
  document.addEventListener("click", function (e) {
    const t = e.target;

    // Tangkap setiap klik pada tombol yang berkaitan dengan Login / Masuk / Google Sign-In
    const clickedBtn = t.closest("button, a, [role='button']");
    if (clickedBtn && !clickedBtn.closest("#cara-kerja-section")) {
      const btnText = (clickedBtn.textContent || "").trim().toLowerCase();
      if (
        /\b(login|masuk|google|sign\s*in|daftar)\b/.test(btnText) &&
        !btnText.includes("keluar") &&
        !btnText.includes("logout")
      ) {
        sessionStorage.setItem(LOGIN_ACTION_FLAG, "1");
        setTimeout(enforceFullScreenLoginOverlay, 50);
      }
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
      const methodId = tryBtn.getAttribute("data-try-study-method");
      openFolderPickerForMethod(methodId);
      return;
    }

    if (t.closest("#v2-close-try-modal")) {
      document.getElementById("ns-try-method-modal")?.classList.add("hidden");
      return;
    }

    const launchBtn = t.closest("[data-launch-folder-id]");
    if (launchBtn) {
      const folderId = launchBtn.getAttribute("data-launch-folder-id");
      const methodId = launchBtn.getAttribute("data-launch-method-id");
      launchMethodInsideFolder(folderId, methodId);
      return;
    }

    if (t.closest("nav button, [data-nav-target], [data-belajar-subtab]")) {
      setTimeout(() => {
        enhanceBelajarWorkspace();
        enhanceCaraBelajarView();
      }, 60);
    }
  }, true);

  function bootStudyPro() {
    enhanceBelajarWorkspace();
    enhanceCaraBelajarView();
    enforceFullScreenLoginOverlay();
    setupPostLoginGuideWatcher();

    const observer = new MutationObserver(() => {
      enhanceBelajarWorkspace();
      enhanceCaraBelajarView();
      enforceFullScreenLoginOverlay();
    });

    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootStudyPro);
  } else {
    bootStudyPro();
  }
})();
