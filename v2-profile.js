/**
 * Nation Study V.2 — Fase 2 (v2-profile.js)
 * 1. Pangkas & Selaraskan Foto Profil (Crop, Zoom & Geser Posisi)
 * 2. Kalender Belajar Bulanan & Check-In Harian (+15 XP)
 * 3. Misi Pencapaian Tambahan (Milestone Quests)
 * 4. Pembuat Sertifikat ASLI (Preview + Download PNG & PDF)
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
    month: new Date().getMonth(), // 0 - 11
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
    el._t = setTimeout(() => { el.style.opacity = "0"; }, 2800);
  }

  function getTodayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function getProfile() {
    try {
      const raw = localStorage.getItem(PROFILE_KEY);
      const p = raw ? JSON.parse(raw) : {};
      if (!Array.isArray(p.checkInDates)) p.checkInDates = [];
      if (!Array.isArray(p.claimedMilestones)) p.claimedMilestones = [];
      if (!p.certSerial) {
        p.certSerial = "NS-" + new Date().getFullYear() + "-" + Math.floor(100000 + Math.random() * 900000);
        localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
      }
      return p;
    } catch (_) {
      return { name: "Pelajar Nusantara", xp: 0, streak: 1, checkInDates: [], claimedMilestones: [], certSerial: "NS-2026-100001" };
    }
  }

  function saveProfile(p) {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
    syncStatsHeader(p);
  }

  function syncStatsHeader(p) {
    const lv = Math.floor((p.xp || 0) / 100) + 1;
    const modXp = (p.xp || 0) % 100;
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
    if (lvTitle) lvTitle.textContent = `Level ${lv} — ${getRankTitle(lv)}`;
    if (xpTxt) xpTxt.textContent = `${modXp} / 100 XP (Total: ${p.xp || 0})`;
    if (xpBar) xpBar.style.width = `${modXp}%`;
    if (badge) badge.textContent = `🔥 ${p.streak || 1} Hari Streak`;
  }

  function getRankTitle(lv) {
    if (lv <= 1) return "Pelajar Pemula";
    if (lv === 2) return "Penjelajah Ilmu";
    if (lv === 3) return "Pembelajar Tekun";
    if (lv === 4) return "Cendekia Muda";
    return "Master Akademik";
  }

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

    // Hitung skala dasar agar gambar menutupi kotak persegi
    const baseScale = Math.max(size / img.width, size / img.height);
    const scale = baseScale * cropState.zoom;
    const drawW = img.width * scale;
    const drawH = img.height * scale;

    const dx = (size - drawW) / 2 + cropState.offsetX;
    const dy = (size - drawH) / 2 + cropState.offsetY;

    ctx.drawImage(img, dx, dy, drawW, drawH);
  }

  // =========================================================================
  // 2. KALENDER BELAJAR, CHECK-IN HARIAN, MISI PENCAPAIAN & SERTIFIKAT ASLI
  // =========================================================================
  function getMilestonesData(profile) {
    let folderCount = 0;
    try {
      const f = JSON.parse(localStorage.getItem(FOLDERS_KEY) || "[]");
      folderCount = Array.isArray(f) ? f.length : 0;
    } catch (_) {}

    const xp = profile.xp || 0;
    const checkIns = (profile.checkInDates || []).length;

    return [
      { id: "ms_folder1", title: "Buat 1 Folder Study Pertama", xp: 25, unlocked: folderCount >= 1 },
      { id: "ms_checkin3", title: "Lakukan Check-In Belajar 3 Hari", xp: 40, unlocked: checkIns >= 3 },
      { id: "ms_xp100", title: "Kumpulkan 100 Poin XP (Naik Level 2)", xp: 50, unlocked: xp >= 100 },
      { id: "ms_xp300", title: "Kumpulkan 300 Poin XP (Pembelajar Tekun)", xp: 100, unlocked: xp >= 300 },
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
    const today = getTodayISO();
    const alreadyCheckedIn = (p.checkInDates || []).includes(today);
    const totalCheckIns = (p.checkInDates || []).length;
    const lv = Math.floor((p.xp || 0) / 100) + 1;
    const rankTitle = getRankTitle(lv);
    const milestones = getMilestonesData(p);
    const claimedSet = new Set(p.claimedMilestones || []);

    const issueDate = new Date().toLocaleDateString("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });

    container.innerHTML = `
      <!-- 1. CHECK-IN HARIAN & KALENDER BELAJAR -->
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
            ${alreadyCheckedIn ? "✓ Sudah Check-In Hari Ini" : "🎁 Check-In Hari Ini (+15 XP)"}
          </button>
        </div>

        ${buildCalendarHTML(p)}
      </div>

      <!-- 2. MISI PENCAPAIAN (MILESTONE XP) -->
      <div class="rounded-2xl bg-white dark:bg-[#16221D] border border-gray-200 dark:border-[#263A32] p-5 shadow-xs space-y-3">
        <div>
          <h2 class="text-base sm:text-lg font-extrabold">🏅 Misi Pencapaian Poin</h2>
          <p class="text-xs opacity-70">Klaim bonus poin XP setelah mencapai target belajar</p>
        </div>
        <div class="space-y-2">
          ${milestones.map(m => {
            const isClaimed = claimedSet.has(m.id);
            return `
              <div class="flex items-center justify-between gap-3 p-3 rounded-xl border border-gray-200 dark:border-[#263A32] bg-[#F4F7F4] dark:bg-[#0D1512]">
                <div>
                  <div class="text-xs sm:text-sm font-bold">${esc(m.title)}</div>
                  <div class="text-[11px] opacity-70">Hadiah: +${m.xp} XP</div>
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
                  ${isClaimed ? "✓ Diklaim" : m.unlocked ? `Klaim +${m.xp} XP` : "Belum Tercapai"}
                </button>
              </div>
            `;
          }).join("")}
        </div>
      </div>

      <!-- 3. PEMBUATAN SERTIFIKAT ASLI (PENCAPAIAN BELAJAR) -->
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

        <!-- Desain Sertifikat Formal (Selalu terang & kontras untuk dicetak/diunduh) -->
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
  // Intercept upload foto profil agar masuk ke fitur Pangkas Foto dulu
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

    // Check-In Harian
    if (t.closest("#v2-daily-checkin-btn")) {
      const p = getProfile();
      const today = getTodayISO();
      if (!p.checkInDates.includes(today)) {
        p.checkInDates.push(today);
        p.xp = (p.xp || 0) + 15;
        saveProfile(p);
        renderProfileExtras();
        toast("+15 XP: Check-In harian berhasil!");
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

    // Klaim Misi Pencapaian
    const claimBtn = t.closest("[data-claim-milestone]");
    if (claimBtn) {
      const mid = claimBtn.getAttribute("data-claim-milestone");
      const p = getProfile();
      const ms = getMilestonesData(p).find(x => x.id === mid);
      if (ms && ms.unlocked && !p.claimedMilestones.includes(mid)) {
        p.claimedMilestones.push(mid);
        p.xp = (p.xp || 0) + ms.xp;
        saveProfile(p);
        renderProfileExtras();
        toast(`+${ms.xp} XP: Misi pencapaian diklaim!`);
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
