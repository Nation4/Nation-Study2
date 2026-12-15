/**
 * Nation Study V.2 — Fase 3 (v2-tools.js)
 * 1. Multi-Timer Fokus Belajar (Pomodoro, Sesi Kilat, Deep Focus, Simulasi Ujian, Kustom) + Bonus XP
 * 2. Export Semua Slide ke 1 File PDF Multi-Halaman
 * 3. Backup & Restore Data Belajar (.json) di Menu Pengaturan
 */

(function () {
  const FOLDERS_KEY = "nationStudy_folders";
  const PROFILE_KEY = "nationStudy_profile";
  const FOCUS_STATS_KEY = "nationStudy_focusStats";

  const TIMER_MODES = [
    { id: "pomodoro", label: "🍅 Pomodoro", focus: 25, rest: 5, xp: 25, desc: "25m fokus + 5m istirahat" },
    { id: "sprint", label: "⚡ Kilat", focus: 15, rest: 3, xp: 15, desc: "15m review cepat + 3m istirahat" },
    { id: "deep", label: "🧠 Deep Focus", focus: 50, rest: 10, xp: 50, desc: "50m fokus penuh + 10m istirahat" },
    { id: "exam", label: "📝 Simulasi Ujian", focus: 45, rest: 10, xp: 45, desc: "45m latihan soal tanpa jeda" },
    { id: "custom", label: "⚙️ Kustom", focus: 20, rest: 5, xp: 20, desc: "Atur durasi menit bebas" },
  ];

  const timerState = {
    expanded: false,
    modeId: "pomodoro",
    phase: "focus", // "focus" | "rest"
    customMinutes: 20,
    secondsLeft: 25 * 60,
    running: false,
    intervalId: null,
    soundEnabled: true,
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

  function giveXP(amount, reason) {
    try {
      const raw = localStorage.getItem(PROFILE_KEY);
      const p = raw ? JSON.parse(raw) : { xp: 0 };
      p.xp = (p.xp || 0) + amount;
      localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
      const hx = document.getElementById("home-xp");
      const hl = document.getElementById("home-level");
      if (hx) hx.textContent = `${p.xp} XP`;
      if (hl) hl.textContent = `Lv. ${Math.floor(p.xp / 100) + 1}`;
      if (reason) toast(`+${amount} XP: ${reason}`);
    } catch (_) {}
  }

  function getTodayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function getTodayFocusMinutes() {
    try {
      const stats = JSON.parse(localStorage.getItem(FOCUS_STATS_KEY) || "{}");
      return stats[getTodayISO()] || 0;
    } catch (_) {
      return 0;
    }
  }

  function addTodayFocusMinutes(mins) {
    try {
      const stats = JSON.parse(localStorage.getItem(FOCUS_STATS_KEY) || "{}");
      const today = getTodayISO();
      stats[today] = (stats[today] || 0) + mins;
      localStorage.setItem(FOCUS_STATS_KEY, JSON.stringify(stats));
    } catch (_) {}
  }

  function playChime() {
    if (!timerState.soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const notes = [523.25, 659.25, 783.99]; // C5 - E5 - G5
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.12, ctx.currentTime + idx * 0.18);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.18 + 0.5);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + idx * 0.18);
        osc.stop(ctx.currentTime + idx * 0.18 + 0.55);
      });
    } catch (_) {}
  }

  // =========================================================================
  // 1. MULTI-TIMER FOKUS BELAJAR
  // =========================================================================
  function getCurrentMode() {
    const base = TIMER_MODES.find(m => m.id === timerState.modeId) || TIMER_MODES[0];
    if (base.id === "custom") {
      const mins = Math.max(1, Math.min(120, Number(timerState.customMinutes) || 20));
      return { ...base, focus: mins, rest: Math.max(1, Math.round(mins / 5)), xp: mins };
    }
    return base;
  }

  function formatMMSS(totalSec) {
    const m = Math.floor(Math.max(0, totalSec) / 60);
    const s = Math.max(0, totalSec) % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function ensureTimerWidget() {
    let box = document.getElementById("v2-focus-timer-bar");
    const subnav = document.getElementById("v2-belajar-subnav");
    if (!box && subnav && subnav.parentNode) {
      box = document.createElement("div");
      box.id = "v2-focus-timer-bar";
      box.className = "hidden mb-4 rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-3.5 shadow-xs transition-all";
      subnav.parentNode.insertBefore(box, subnav.nextSibling);
    }
    return box;
  }

  function renderTimerWidget() {
    const box = ensureTimerWidget();
    if (!box) return;

    const mode = getCurrentMode();
    const todayMins = getTodayFocusMinutes();
    const timeStr = formatMMSS(timerState.secondsLeft);
    const phaseLabel = timerState.phase === "focus" ? "🎯 Sesi Fokus" : "☕ Waktu Istirahat";

    if (!timerState.expanded) {
      box.innerHTML = `
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5">
            <span class="px-2.5 py-1 rounded-xl text-xs font-extrabold ${
              timerState.running ? "bg-amber-500 text-white animate-pulse" : "bg-[#1B4332] text-white"
            }" id="v2-timer-mini-clock">⏱️ ${timeStr}</span>
            <div>
              <div class="text-xs font-extrabold">${esc(mode.label)} • ${phaseLabel}</div>
              <div class="text-[11px] opacity-70">Fokus hari ini: <strong>${todayMins} menit</strong></div>
            </div>
          </div>
          <div class="flex items-center gap-1.5">
            <button type="button" id="v2-timer-toggle-run" class="px-3 py-1.5 rounded-xl text-xs font-bold ${
              timerState.running ? "bg-amber-500 text-white" : "bg-[#1B4332] text-white"
            }">
              ${timerState.running ? "⏸️ Jeda" : "▶️ Mulai"}
            </button>
            <button type="button" id="v2-timer-expand" class="px-2.5 py-1.5 rounded-xl border border-gray-300 dark:border-[#263A32] text-xs font-bold">
              Mode ▼
            </button>
          </div>
        </div>
      `;
      return;
    }

    box.innerHTML = `
      <div class="space-y-3">
        <div class="flex items-center justify-between border-b border-gray-200 dark:border-[#263A32] pb-2">
          <div class="flex items-center gap-2">
            <span class="text-sm font-extrabold">⏱️ Multi-Timer Fokus Belajar</span>
            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600">
              +${mode.xp} XP
            </span>
          </div>
          <button type="button" id="v2-timer-collapse" class="text-xs font-bold opacity-75 hover:opacity-100">
            Ringkas ▲
          </button>
        </div>

        <!-- Pilihan Mode Timer -->
        <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          ${TIMER_MODES.map(m => `
            <button type="button" data-timer-mode="${m.id}" class="px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition ${
              timerState.modeId === m.id
                ? "bg-[#1B4332] text-white"
                : "border border-gray-300 dark:border-[#263A32] opacity-80"
            }">${esc(m.label)}</button>
          `).join("")}
        </div>

        ${timerState.modeId === "custom" ? `
          <div class="flex items-center gap-2 p-2.5 rounded-xl bg-[#F4F7F4] dark:bg-[#0D1512]">
            <label class="text-xs font-bold">Durasi Fokus (Menit):</label>
            <input type="number" id="v2-timer-custom-input" min="1" max="120" value="${timerState.customMinutes}" class="w-20 rounded-lg border border-gray-300 dark:border-[#263A32] bg-white dark:bg-[#16221D] px-2.5 py-1 text-xs font-extrabold text-center" />
            <span class="text-[11px] opacity-70">(1–120 mnt)</span>
          </div>
        ` : ""}

        <!-- Layar Hitung Mundur Utama -->
        <div class="p-4 rounded-2xl text-center space-y-2 ${
          timerState.phase === "focus"
            ? "bg-[#1B4332] text-white"
            : "bg-amber-500 text-white"
        }">
          <div class="text-[11px] font-bold uppercase tracking-wider opacity-90">
            ${phaseLabel} • ${esc(mode.desc)}
          </div>
          <div class="text-3xl sm:text-4xl font-extrabold tracking-wider font-mono" id="v2-timer-big-clock">
            ${timeStr}
          </div>
          <div class="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button type="button" id="v2-timer-toggle-run" class="px-4 py-2 rounded-xl bg-white text-[#1B4332] text-xs font-extrabold shadow-xs active:scale-95">
              ${timerState.running ? "⏸️ Jeda Timer" : "▶️ Mulai Fokus"}
            </button>
            <button type="button" id="v2-timer-reset" class="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold">
              🔄 Reset
            </button>
            <button type="button" id="v2-timer-switch-phase" class="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold">
              ${timerState.phase === "focus" ? "☕ Ke Istirahat" : "🎯 Ke Fokus"}
            </button>
          </div>
        </div>

        <div class="flex items-center justify-between text-[11px] opacity-75">
          <span>Total fokus hari ini: <strong>${todayMins} menit</strong></span>
          <button type="button" id="v2-timer-sound-btn" class="font-bold hover:underline">
            ${timerState.soundEnabled ? "🔔 Suara Bel: Aktif" : "🔕 Suara Bel: Mati"}
          </button>
        </div>
      </div>
    `;
  }

  function startTimer() {
    if (timerState.running) return;
    timerState.running = true;
    renderTimerWidget();

    timerState.intervalId = setInterval(() => {
      timerState.secondsLeft -= 1;

      const miniEl = document.getElementById("v2-timer-mini-clock");
      const bigEl = document.getElementById("v2-timer-big-clock");
      const formatted = formatMMSS(timerState.secondsLeft);
      if (miniEl) miniEl.textContent = `⏱️ ${formatted}`;
      if (bigEl) bigEl.textContent = formatted;

      if (timerState.secondsLeft <= 0) {
        clearInterval(timerState.intervalId);
        timerState.intervalId = null;
        timerState.running = false;
        playChime();

        const mode = getCurrentMode();
        if (timerState.phase === "focus") {
          addTodayFocusMinutes(mode.focus);
          giveXP(mode.xp, `Menyelesaikan ${mode.focus} menit ${mode.label}`);
          timerState.phase = "rest";
          timerState.secondsLeft = mode.rest * 60;
        } else {
          toast("Waktu istirahat selesai! Siap lanjut fokus.");
          timerState.phase = "focus";
          timerState.secondsLeft = mode.focus * 60;
        }
        renderTimerWidget();
      }
    }, 1000);
  }

  function pauseTimer() {
    timerState.running = false;
    if (timerState.intervalId) {
      clearInterval(timerState.intervalId);
      timerState.intervalId = null;
    }
    renderTimerWidget();
  }

  function resetTimer() {
    pauseTimer();
    const mode = getCurrentMode();
    timerState.secondsLeft = (timerState.phase === "focus" ? mode.focus : mode.rest) * 60;
    renderTimerWidget();
  }

  // =========================================================================
  // 2. UPGRADE EXPORT SEMUA SLIDE KE PDF MULTI-HALAMAN
  // =========================================================================
  function getActiveFolderForSlides() {
    try {
      const folders = JSON.parse(localStorage.getItem(FOLDERS_KEY) || "[]");
      if (!folders.length) return null;
      const h2 = document.querySelector("#belajar-view h2");
      if (h2) {
        const clean = h2.textContent.replace(/^📁\s*/, "").trim().toLowerCase();
        const found = folders.find(f => (f.name || "").trim().toLowerCase() === clean);
        if (found) return found;
      }
      return folders[0];
    } catch (_) {
      return null;
    }
  }

  function normalizeSlides(folder) {
    const rawSlides = folder?.learningData?.slides;
    if (!Array.isArray(rawSlides) || !rawSlides.length) return [];

    return rawSlides.map((s, idx) => {
      if (typeof s === "string") {
        return { title: `Slide ${idx + 1}`, points: [s], note: "" };
      }
      const title = s.title || s.heading || `Slide ${idx + 1}`;
      let points = [];
      if (Array.isArray(s.bullets)) points = s.bullets;
      else if (Array.isArray(s.points)) points = s.points;
      else if (Array.isArray(s.items)) points = s.items;
      else if (typeof s.content === "string") points = s.content.split("\n").filter(Boolean);

      return {
        title,
        points: points.length ? points : ["Poin utama materi pelajaran."],
        note: s.note || s.footer || "",
      };
    });
  }

  async function exportAllSlidesToMultiPagePDF() {
    if (typeof window.html2canvas === "undefined" || !window.jspdf) {
      toast("Library PDF belum siap, coba muat ulang halaman.");
      return;
    }

    const folder = getActiveFolderForSlides();
    const slides = normalizeSlides(folder);

    if (!slides.length) {
      toast("Belum ada data slide untuk diunduh.");
      return;
    }

    toast(`Menyiapkan PDF ${slides.length} halaman slide...`);

    const stage = document.createElement("div");
    stage.style.cssText = "position:fixed; left:-9999px; top:0; width:800px; z-index:-1;";
    document.body.appendChild(stage);

    try {
      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({
        orientation: "landscape",
        unit: "px",
        format: [800, 450],
      });

      for (let i = 0; i < slides.length; i++) {
        const sl = slides[i];
        stage.innerHTML = `
          <div style="width:800px; height:450px; background:linear-gradient(135deg, #FFFDF7 0%, #F4F7F4 100%); border:6px solid #1B4332; border-radius:18px; padding:36px 44px; box-sizing:border-box; display:flex; flex-direction:column; justify-content:space-between; font-family:'Plus Jakarta Sans', sans-serif; color:#1F2937;">
            <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:2px solid rgba(27,67,50,0.18); padding-bottom:14px;">
              <div style="font-size:13px; font-weight:800; color:#1B4332; text-transform:uppercase; letter-spacing:1px;">
                📚 ${esc(folder.name || "Nation Study")} • ${esc(folder.subject || "Materi")}
              </div>
              <div style="background:#D97706; color:#FFFFFF; font-size:12px; font-weight:800; padding:4px 12px; border-radius:999px;">
                Slide ${i + 1} / ${slides.length}
              </div>
            </div>

            <div style="flex:1; display:flex; flex-direction:column; justify-content:center; padding:18px 0;">
              <h2 style="font-size:26px; font-weight:800; color:#1B4332; margin:0 0 18px 0; line-height:1.25;">
                ${esc(sl.title)}
              </h2>
              <ul style="margin:0; padding-left:22px; font-size:17px; line-height:1.6; color:#1F2937;">
                ${sl.points.slice(0, 5).map(pt => `<li style="margin-bottom:8px;">${esc(pt)}</li>`).join("")}
              </ul>
            </div>

            <div style="display:flex; justify-content:space-between; align-items:center; border-top:1px solid rgba(27,67,50,0.15); padding-top:10px; font-size:12px; color:#4B5563;">
              <span>${esc(sl.note || "Ringkasan Presentasi Belajar Mandiri")}</span>
              <span style="font-weight:700; color:#1B4332;">Nation Study • @2026study•lancar</span>
            </div>
          </div>
        `;

        const cardEl = stage.firstElementChild;
        const canvas = await window.html2canvas(cardEl, { scale: 2, backgroundColor: "#FFFDF7" });
        const imgData = canvas.toDataURL("image/png");

        if (i > 0) pdf.addPage([800, 450], "landscape");
        pdf.addImage(imgData, "PNG", 0, 0, 800, 450);
      }

      const safeTitle = (folder.name || "Materi").replace(/\s+/g, "_");
      pdf.save(`Slide-Lengkap-${safeTitle}.pdf`);
      toast(`Berhasil mengunduh ${slides.length} slide dalam 1 PDF!`);
    } catch (err) {
      console.error(err);
      toast("Gagal membuat PDF multi-halaman.");
    } finally {
      stage.remove();
    }
  }

  // =========================================================================
  // 3. BACKUP & RESTORE DATA BELAJAR (.JSON) DI PENGATURAN
  // =========================================================================
  function injectBackupSectionInSettings() {
    const modal = document.getElementById("settings-modal");
    if (!modal || document.getElementById("v2-backup-box")) return;

    const resetBtn = document.getElementById("reset-all-data-btn");
    const targetParent = resetBtn?.parentElement?.parentElement;
    if (!targetParent) return;

    const box = document.createElement("div");
    box.id = "v2-backup-box";
    box.className = "pt-3 border-t border-gray-200 dark:border-[#263A32] space-y-2";
    box.innerHTML = `
      <div class="text-xs font-extrabold uppercase tracking-wider opacity-75">💾 Cadangkan & Pulihkan Data (.JSON)</div>
      <p class="text-[11px] opacity-70 leading-relaxed">
        Simpan semua folder Study, catatan, XP, dan kalender ke file cadangan agar aman saat ganti browser atau HP.
      </p>
      <div class="flex flex-wrap items-center gap-2 pt-1">
        <button type="button" id="v2-export-json-btn" class="px-3.5 py-2 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white text-xs font-bold">
          ⬇️ Download Backup
        </button>
        <label for="v2-import-json-input" class="px-3.5 py-2 rounded-xl border border-gray-300 dark:border-[#263A32] text-xs font-bold hover:bg-gray-100 dark:hover:bg-gray-800">
          ⬆️ Pulihkan File
        </label>
        <input type="file" id="v2-import-json-input" accept=".json,application/json" class="hidden" />
      </div>
    `;

    targetParent.insertBefore(box, resetBtn.parentElement);
  }

  function exportAllBackupJSON() {
    const payload = {
      app: "Nation Study V.2",
      exportedAt: new Date().toISOString(),
      data: {},
    };

    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("nationStudy_")) {
        payload.data[k] = localStorage.getItem(k);
      }
    }

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `NationStudy-Backup-${getTodayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast("File backup (.json) berhasil diunduh!");
  }

  // =========================================================================
  // 4. EVENT LISTENERS
  // =========================================================================
  document.addEventListener("click", function (e) {
    const t = e.target;

    // Tampilkan/sembunyikan bar Timer Fokus saat pindah menu utama
    const navBtn = t.closest("[data-nav-target]");
    if (navBtn) {
      const target = navBtn.getAttribute("data-nav-target");
      const timerBox = ensureTimerWidget();
      if (timerBox) {
        if (target === "belajar") {
          timerBox.classList.remove("hidden");
          renderTimerWidget();
        } else {
          timerBox.classList.add("hidden");
        }
      }
    }

    // Kontrol Multi-Timer Fokus
    if (t.closest("#v2-timer-expand")) {
      timerState.expanded = true;
      renderTimerWidget();
      return;
    }
    if (t.closest("#v2-timer-collapse")) {
      timerState.expanded = false;
      renderTimerWidget();
      return;
    }
    if (t.closest("#v2-timer-toggle-run")) {
      if (timerState.running) pauseTimer();
      else startTimer();
      return;
    }
    if (t.closest("#v2-timer-reset")) {
      resetTimer();
      return;
    }
    if (t.closest("#v2-timer-switch-phase")) {
      pauseTimer();
      const mode = getCurrentMode();
      timerState.phase = timerState.phase === "focus" ? "rest" : "focus";
      timerState.secondsLeft = (timerState.phase === "focus" ? mode.focus : mode.rest) * 60;
      renderTimerWidget();
      return;
    }
    if (t.closest("#v2-timer-sound-btn")) {
      timerState.soundEnabled = !timerState.soundEnabled;
      renderTimerWidget();
      return;
    }

    const modeBtn = t.closest("[data-timer-mode]");
    if (modeBtn) {
      pauseTimer();
      timerState.modeId = modeBtn.getAttribute("data-timer-mode");
      timerState.phase = "focus";
      const mode = getCurrentMode();
      timerState.secondsLeft = mode.focus * 60;
      renderTimerWidget();
      return;
    }

    // Intercept tombol Export Semua Slide PDF dari V.1
    const btn = t.closest("button");
    if (btn) {
      const id = (btn.id || "").toLowerCase();
      const txt = (btn.textContent || "").toLowerCase();
      if (
        (id.includes("slide") && id.includes("pdf")) ||
        txt.includes("semua pdf") ||
        txt.includes("slide pdf")
      ) {
        e.stopImmediatePropagation();
        exportAllSlidesToMultiPagePDF();
        return;
      }
    }

    // Pengaturan: Inject & Export Backup JSON
    if (t.closest("#open-settings-btn")) {
      setTimeout(injectBackupSectionInSettings, 20);
    }
    if (t.closest("#v2-export-json-btn")) {
      exportAllBackupJSON();
      return;
    }
  }, true);

  document.addEventListener("change", function (e) {
    const t = e.target;

    // Ubah menit kustom timer
    if (t.id === "v2-timer-custom-input") {
      timerState.customMinutes = Math.max(1, Math.min(120, Number(t.value) || 20));
      if (!timerState.running && timerState.phase === "focus") {
        timerState.secondsLeft = timerState.customMinutes * 60;
        renderTimerWidget();
      }
    }

    // Restore Backup JSON
    if (t.id === "v2-import-json-input" && t.files?.[0]) {
      const file = t.files[0];
      const reader = new FileReader();
      reader.onload = function (ev) {
        try {
          const parsed = JSON.parse(ev.target.result);
          if (!parsed || typeof parsed.data !== "object") {
            alert("Format file backup tidak valid.");
            return;
          }
          if (!confirm("Pulihkan data dari file ini? Data saat ini akan digantikan oleh isi file backup.")) {
            return;
          }
          Object.keys(parsed.data).forEach(k => {
            if (k.startsWith("nationStudy_")) {
              localStorage.setItem(k, parsed.data[k]);
            }
          });
          toast("Data berhasil dipulihkan! Memuat ulang...");
          setTimeout(() => location.reload(), 700);
        } catch (_) {
          alert("File JSON rusak atau tidak dapat dibaca.");
        }
      };
      reader.readAsText(file);
      t.value = "";
    }
  });

  window.addEventListener("DOMContentLoaded", () => {
    ensureTimerWidget();
    injectBackupSectionInSettings();
  });
})();
