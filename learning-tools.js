/**
 * Nation Study - Tahap 3: Fitur Pelajaran Interaktif & Ekspor File
 * Mencakup: Rangkuman, Slide (+Download PNG/PDF), Infografik (+Download PNG), Flashcard 3D, dan Kuis.
 */

(function () {
  const FOLDERS_KEY = "nationStudy_folders";

  // State internal untuk navigasi kartu/slide/kuis per folder
  const uiState = {
    activeTab: null,
    slideIndex: 0,
    cardIndex: 0,
    cardFlipped: false,
    quizAnswers: {}, // { questionIndex: selectedOptionIndex }
    quizSubmitted: false,
    isGenerating: false,
  };

  // --- HELPER: SANITASI & STORAGE ---
  function escapeHTML(str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function getFolders() {
    try {
      const raw = localStorage.getItem(FOLDERS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : Object.values(parsed);
    } catch (e) {
      console.error("Gagal membaca folder:", e);
      return [];
    }
  }

  function saveFolders(folders) {
    try {
      localStorage.setItem(FOLDERS_KEY, JSON.stringify(folders));
    } catch (e) {
      console.error("Gagal menyimpan folder:", e);
    }
  }

  function getFolderById(folderId) {
    const folders = getFolders();
    if (!folders.length) return null;
    if (folderId) {
      const found = folders.find((f) => String(f.id) === String(folderId));
      if (found) return found;
    }
    return folders[0];
  }

  // Mencari folder yang sedang aktif dibuka di layar
  function detectActiveFolder() {
    const folders = getFolders();
    if (!folders.length) return null;

    // 1. Cek variabel global yang mungkin diset oleh study-manager.js
    const possibleGlobalIds = [
      window.currentFolderId,
      window.activeFolderId,
      window.selectedFolderId,
      window.openFolderId,
    ];
    for (const gid of possibleGlobalIds) {
      if (gid) {
        const match = folders.find((f) => String(f.id) === String(gid));
        if (match) return match;
      }
    }

    // 2. Cek judul folder yang tampil di dalam #belajar-view
    const belajarView = document.getElementById("belajar-view");
    if (belajarView) {
      const headings = belajarView.querySelectorAll("h1, h2, h3, input");
      for (const el of headings) {
        const text = (el.value || el.textContent || "").trim();
        if (text) {
          const match = folders.find(
            (f) => (f.name || f.title || "").trim().toLowerCase() === text.toLowerCase()
          );
          if (match) return match;
        }
      }
    }

    // 3. Fallback ke folder terakhir/pertama
    return folders[folders.length - 1];
  }

  // Menggabungkan seluruh teks materi dari berbagai kemungkinan struktur objek folder
  function extractFolderMaterialText(folder) {
    if (!folder) return "";
    const parts = [];

    const arraysToCheck = [folder.materials, folder.sources, folder.items, folder.files];
    for (const arr of arraysToCheck) {
      if (Array.isArray(arr)) {
        arr.forEach((m) => {
          if (typeof m === "string") parts.push(m);
          else if (m && typeof m === "object") {
            const txt = m.text || m.content || m.extractedText || m.ocrText || m.body || "";
            if (txt) parts.push(txt);
          }
        });
      }
    }

    if (folder.content) parts.push(folder.content);
    if (folder.text) parts.push(folder.text);

    return parts.join("\n\n").trim();
  }

  // Menambah XP ke Profil Pelajar (kompatibel dengan berbagai struktur penyimpanan Tahap 1)
  function awardXP(amount, reason) {
    try {
      if (typeof window.addXP === "function") {
        window.addXP(amount);
      } else {
        const profileKeys = ["nationStudy_profile", "nationStudy_user", "userProfile", "ns_profile"];
        for (const key of profileKeys) {
          const raw = localStorage.getItem(key);
          if (raw) {
            const data = JSON.parse(raw);
            if (typeof data.xp === "number") {
              data.xp += amount;
              data.level = Math.floor(data.xp / 100) + 1;
              localStorage.setItem(key, JSON.stringify(data));
              break;
            }
          }
        }
      }
      showToast(`+${amount} XP: ${reason}`);
    } catch (e) {
      console.warn("Update XP dilewati:", e);
    }
  }

  function showToast(message) {
    let toast = document.getElementById("ns-learning-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "ns-learning-toast";
      toast.className =
        "fixed top-20 right-4 z-50 px-4 py-2.5 rounded-xl shadow-lg text-sm font-medium text-white transition-all duration-300 transform translate-y-0";
      toast.style.backgroundColor = "#1B4332";
      toast.style.borderLeft = "4px solid #D97706";
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.style.opacity = "1";
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => {
      toast.style.opacity = "0";
    }, 3000);
  }

  // --- GENERATOR KONTEN BELAJAR (GEMINI API + SMART LOCAL ENGINE) ---
  function getSavedGeminiConfig() {
    let apiKey = "";
    let useRealAI = false;

    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      const val = localStorage.getItem(k) || "";
      if (k.toLowerCase().includes("apikey") || k.toLowerCase().includes("gemini")) {
        if (val.startsWith("AIza")) {
          apiKey = val.trim();
        } else {
          try {
            const obj = JSON.parse(val);
            if (obj && obj.apiKey && obj.apiKey.startsWith("AIza")) {
              apiKey = obj.apiKey.trim();
            }
            if (obj && (obj.mode === "api" || obj.mode === "real" || obj.useApi)) {
              useRealAI = true;
            }
          } catch (_) {}
        }
      }
    }
    return { apiKey, useRealAI: Boolean(apiKey) };
  }

  async function generateViaGeminiAPI(apiKey, folder, type) {
    const subject = folder.subject || "Umum";
    const title = folder.name || folder.title || "Materi Belajar";
    const material = extractFolderMaterialText(folder).slice(0, 12000);

    const prompts = {
      summary: `Buatkan rangkuman belajar Bahasa Indonesia untuk mata pelajaran ${subject} berjudul "${title}" dari materi berikut. Kembalikan HANYA JSON valid dengan format:
{"title":"Judul Rangkuman","overview":"Paragraf ringkasan inti 3-4 kalimat yang jelas","keyPoints":["Poin penting 1","Poin penting 2","Poin penting 3","Poin penting 4","Poin penting 5"],"glossary":[{"term":"Istilah 1","definition":"Definisi singkat"},{"term":"Istilah 2","definition":"Definisi singkat"},{"term":"Istilah 3","definition":"Definisi singkat"}]}
Materi:\n${material}`,

      slides: `Buatkan 6 slide presentasi pembelajaran Bahasa Indonesia untuk mata pelajaran ${subject} berjudul "${title}" dari materi berikut. Kembalikan HANYA JSON valid dengan format:
{"slides":[{"title":"Judul Slide 1","subtitle":"Subjudul singkat","bullets":["Poin 1","Poin 2","Poin 3"],"note":"Catatan ringkas"}]}
Materi:\n${material}`,

      infographic: `Buatkan data infografik poster edukasi Bahasa Indonesia untuk mata pelajaran ${subject} berjudul "${title}" dari materi berikut. Kembalikan HANYA JSON valid dengan format:
{"headline":"Judul Utama Infografik","tagline":"Subjudul menarik","highlights":[{"label":"Fakta/Angka 1","value":"Sorotan singkat"},{"label":"Fakta/Angka 2","value":"Sorotan singkat"}],"steps":[{"stepTitle":"Judul Poin 1","detail":"Penjelasan padat 1-2 kalimat"},{"stepTitle":"Judul Poin 2","detail":"Penjelasan padat 1-2 kalimat"},{"stepTitle":"Judul Poin 3","detail":"Penjelasan padat 1-2 kalimat"},{"stepTitle":"Judul Poin 4","detail":"Penjelasan padat 1-2 kalimat"}],"conclusion":"Kesimpulan utama satu kalimat"}
Materi:\n${material}`,

      flashcards: `Buatkan 8 flashcard belajar Bahasa Indonesia untuk mata pelajaran ${subject} dari materi berikut. Kembalikan HANYA JSON valid dengan format:
{"cards":[{"front":"Pertanyaan atau istilah singkat","back":"Jawaban atau penjelasan jelas","mastered":false}]}
Materi:\n${material}`,

      quiz: `Buatkan 5 soal pilihan ganda (4 opsi) Bahasa Indonesia untuk mata pelajaran ${subject} dari materi berikut. Kembalikan HANYA JSON valid dengan format:
{"questions":[{"question":"Teks pertanyaan?","options":["Opsi A","Opsi B","Opsi C","Opsi D"],"correctIndex":0,"explanation":"Penjelasan mengapa jawaban tersebut benar"}]}
Materi:\n${material}`,
    };

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
      apiKey
    )}`;

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompts[type] }] }],
        generationConfig: { responseMimeType: "application/json" },
      }),
    });

    if (!res.ok) throw new Error("Gagal menghubungi Gemini API");
    const json = await res.json();
    const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const cleaned = rawText.replace(/```json|```/g, "").trim();
    return JSON.parse(cleaned);
  }

  // Mesin cerdas offline: mengekstrak kalimat, definisi, dan poin kunci langsung dari teks materi pengguna
  function generateSmartOfflineContent(folder, type) {
    const subject = folder.subject || "Semua Mata Pelajaran";
    const title = folder.name || folder.title || "Study";
    const rawText = extractFolderMaterialText(folder);

    const fallbackText = `Materi ${title} pada mata pelajaran ${subject} membahas konsep dasar, prinsip utama, serta penerapan praktis dalam kehidupan sehari-hari. Pemahaman bertahap membantu pelajar menguasai hubungan antar konsep secara menyeluruh.`;
    const sourceText = rawText.length > 30 ? rawText : fallbackText;

    // Pecah menjadi kalimat bersih
    const sentences = sourceText
      .replace(/\r\n/g, "\n")
      .split(/(?<=[.!?])\s+|\n+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 20 && s.length <= 280);

    const safeSentences =
      sentences.length >= 4
        ? sentences
        : [
            `${title} merupakan topik penting dalam mata pelajaran ${subject}.`,
            `Konsep utama dalam ${title} berfokus pada pemahaman struktur dan prinsip dasarnya.`,
            `Penerapan materi ${title} membutuhkan latihan bertahap serta analisis hubungan antar bagian.`,
            `Evaluasi berkala melalui latihan soal membantu memperkuat daya ingat jangka panjang.`,
            `Ringkasan dan catatan visual mempermudah proses mengulang materi sebelum ujian.`,
          ];

    // Cari kalimat definisi (mengandung "adalah", "merupakan", "yaitu", atau ":")
    const definitions = [];
    safeSentences.forEach((s) => {
      const match = s.match(/^([^:.,]{3,45})\s+(?:adalah|merupakan|yaitu|:)\s+(.+)$/i);
      if (match && definitions.length < 5) {
        definitions.push({
          term: match[1].trim(),
          definition: match[2].trim(),
        });
      }
    });

    // Jika definisi sedikit, ambil kata kunci terpanjang dari kalimat
    if (definitions.length < 3) {
      const words = sourceText
        .replace(/[^a-zA-ZÀ-ÿ\s]/g, "")
        .split(/\s+/)
        .filter((w) => w.length >= 6);
      const uniqueWords = [...new Set(words)].slice(0, 4);
      uniqueWords.forEach((w, idx) => {
        if (definitions.length < 4) {
          definitions.push({
            term: w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(),
            definition:
              safeSentences[idx % safeSentences.length] ||
              `Konsep kunci yang berkaitan dengan pembahasan ${title}.`,
          });
        }
      });
    }

    if (type === "summary") {
      return {
        title: `Rangkuman: ${title}`,
        overview: safeSentences.slice(0, 3).join(" "),
        keyPoints: safeSentences.slice(0, 6),
        glossary: definitions.slice(0, 4),
      };
    }

    if (type === "slides") {
      const slides = [
        {
          title: title,
          subtitle: `Mata Pelajaran: ${subject} • Nation Study`,
          bullets: [
            "Ringkasan terstruktur dari sumber materi yang diunggah",
            `Total ${safeSentences.length} gagasan utama berhasil dipetakan`,
            "Siap dipelajari dan diunduh dalam format PNG / PDF",
          ],
          note: "Slide Pembuka",
        },
      ];

      const chunkSize = Math.max(2, Math.ceil(safeSentences.slice(0, 12).length / 4));
      for (let i = 0; i < 4; i++) {
        const chunk = safeSentences.slice(i * chunkSize, (i + 1) * chunkSize);
        if (chunk.length) {
          slides.push({
            title: `Bagian ${i + 1}: Pokok Bahasan ${definitions[i]?.term || title}`,
            subtitle: `Poin Inti Materi ${subject}`,
            bullets: chunk.slice(0, 3),
            note: definitions[i]
              ? `${definitions[i].term}: ${definitions[i].definition}`
              : "Catat poin penting ini untuk bahan ulangan.",
          });
        }
      }

      slides.push({
        title: "Kesimpulan & Langkah Belajar",
        subtitle: `Penutup Materi ${title}`,
        bullets: [
          safeSentences[safeSentences.length - 1],
          "Uji pemahamanmu menggunakan tab Flashcard dan Kuis",
          "Ulangi materi secara berkala agar melekat jangka panjang",
        ],
        note: "Selesai • @2026study•lancar",
      });

      return { slides };
    }

    if (type === "infographic") {
      return {
        headline: title.toUpperCase(),
        tagline: `Peta Visual Ringkas • Mata Pelajaran ${subject}`,
        highlights: [
          {
            label: "Fokus Utama",
            value: definitions[0]?.term || subject,
          },
          {
            label: "Cakupan Materi",
            value: `${safeSentences.length} Poin Inti Teridentifikasi`,
          },
        ],
        steps: safeSentences.slice(0, 4).map((s, idx) => ({
          stepTitle: definitions[idx]?.term
            ? `Konsep ${idx + 1}: ${definitions[idx].term}`
            : `Poin Kunci #${idx + 1}`,
          detail: s,
        })),
        conclusion:
          safeSentences[safeSentences.length - 1] ||
          `Menguasai ${title} membantu memahami ${subject} secara menyeluruh.`,
      };
    }

    if (type === "flashcards") {
      const cards = [];
      definitions.forEach((d) => {
        cards.push({
          front: `Apa yang dimaksud dengan "${d.term}" dalam materi ${title}?`,
          back: d.definition,
          mastered: false,
        });
      });

      safeSentences.slice(0, 6).forEach((s, idx) => {
        if (cards.length < 8) {
          cards.push({
            front: `Jelaskan poin penting ke-${idx + 1} pada materi ${title}!`,
            back: s,
            mastered: false,
          });
        }
      });

      return { cards };
    }

    if (type === "quiz") {
      const questions = [];
      for (let i = 0; i < 5; i++) {
        const targetSentence = safeSentences[i % safeSentences.length];
        const targetDef = definitions[i % definitions.length];

        if (targetDef && i % 2 === 0) {
          const distractors = [
            "Proses perubahan wujud zat tanpa melalui fase perantara",
            "Metode perhitungan statistik untuk data populasi acak",
            "Peristiwa sejarah yang terjadi sebelum era modernisasi",
          ];
          const options = [targetDef.definition, ...distractors];
          // Acak posisi jawaban benar berdasarkan indeks i
          const correctIndex = i % 4;
          const swapped = [...options];
          [swapped[0], swapped[correctIndex]] = [swapped[correctIndex], swapped[0]];

          questions.push({
            question: `Dalam pembahasan ${title} (${subject}), pernyataan yang paling tepat mengenai "${targetDef.term}" adalah...`,
            options: swapped,
            correctIndex,
            explanation: `Berdasarkan materi: "${targetDef.term} adalah ${targetDef.definition}"`,
          });
        } else {
          const distractors = [
            "Materi ini tidak memiliki keterkaitan dengan konsep dasar mata pelajaran.",
            "Penerapannya hanya berlaku pada kondisi tanpa variabel pendukung.",
            "Kesimpulan tersebut bertentangan dengan prinsip utama dalam sumber bacaan.",
          ];
          const options = [targetSentence, ...distractors];
          const correctIndex = (i + 1) % 4;
          const swapped = [...options];
          [swapped[0], swapped[correctIndex]] = [swapped[correctIndex], swapped[0]];

          questions.push({
            question: `Manakah pernyataan berikut yang sesuai dengan isi materi "${title}"?`,
            options: swapped,
            correctIndex,
            explanation: `Pernyataan tersebut tercantum langsung dalam pokok bahasan materi ${title}.`,
          });
        }
      }
      return { questions };
    }

    return {};
  }

  async function generateLearningData(folderId, type) {
    if (uiState.isGenerating) return;
    const folders = getFolders();
    const idx = folders.findIndex((f) => String(f.id) === String(folderId));
    if (idx === -1) return;

    const folder = folders[idx];
    uiState.isGenerating = true;
    renderCurrentTab(folder.id, type);

    try {
      const { apiKey, useRealAI } = getSavedGeminiConfig();
      let generated = null;

      if (useRealAI && apiKey) {
        try {
          generated = await generateViaGeminiAPI(apiKey, folder, type);
        } catch (apiErr) {
          console.warn("Fallback ke generator lokal:", apiErr);
          generated = generateSmartOfflineContent(folder, type);
        }
      } else {
        // Simulasi jeda singkat agar terasa responsif
        await new Promise((r) => setTimeout(r, 450));
        generated = generateSmartOfflineContent(folder, type);
      }

      if (!folder.learningData) folder.learningData = {};
      folder.learningData[type] = generated;
      folders[idx] = folder;
      saveFolders(folders);

      // Reset state interaktif untuk tab terkait
      if (type === "slides") uiState.slideIndex = 0;
      if (type === "flashcards") {
        uiState.cardIndex = 0;
        uiState.cardFlipped = false;
      }
      if (type === "quiz") {
        uiState.quizAnswers = {};
        uiState.quizSubmitted = false;
      }

      awardXP(10, `Membuat ${getTabLabel(type)}`);
    } finally {
      uiState.isGenerating = false;
      renderCurrentTab(folder.id, type);
    }
  }

  function getTabLabel(type) {
    const map = {
      summary: "Rangkuman",
      slides: "Slide Presentasi",
      infographic: "Infografik",
      flashcards: "Flashcard",
      quiz: "Kuis Latihan",
    };
    return map[type] || type;
  }

  // --- FUNGSI EKSPOR / DOWNLOAD (PNG & PDF) ---
  async function downloadInfographicPNG(folderName) {
    const el = document.getElementById("ns-infographic-poster");
    if (!el || typeof html2canvas === "undefined") {
      showToast("Library unduh belum siap, coba muat ulang halaman.");
      return;
    }
    showToast("Menyiapkan gambar Infografik PNG...");
    try {
      const canvas = await html2canvas(el, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#FFFFFF",
      });
      const link = document.createElement("a");
      link.download = `Infografik-${folderName.replace(/\s+/g, "_")}-NationStudy.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
      awardXP(5, "Mengunduh Infografik");
    } catch (e) {
      console.error(e);
      showToast("Gagal mengunduh infografik.");
    }
  }

  async function downloadCurrentSlidePNG(folderName, slideNum) {
    const el = document.getElementById("ns-active-slide-card");
    if (!el || typeof html2canvas === "undefined") {
      showToast("Library unduh belum siap.");
      return;
    }
    showToast(`Mengunduh Slide ${slideNum}...`);
    try {
      const canvas = await html2canvas(el, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#1B4332",
      });
      const link = document.createElement("a");
      link.download = `Slide_${slideNum}-${folderName.replace(/\s+/g, "_")}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
      awardXP(5, "Mengunduh Slide PNG");
    } catch (e) {
      console.error(e);
      showToast("Gagal mengunduh slide.");
    }
  }

  async function downloadAllSlidesPDF(folder) {
    const slides = folder?.learningData?.slides?.slides || [];
    if (!slides.length || typeof html2canvas === "undefined" || !window.jspdf) {
      showToast("Pastikan slide sudah dibuat & library PDF aktif.");
      return;
    }
    showToast("Menyusun semua slide menjadi PDF...");

    try {
      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({ orientation: "landscape", unit: "px", format: [960, 540] });

      // Buat wadah render tersembunyi berukuran 16:9 presisi
      const staging = document.createElement("div");
      staging.style.position = "fixed";
      staging.style.left = "-9999px";
      staging.style.top = "0";
      staging.style.width = "960px";
      staging.style.height = "540px";
      document.body.appendChild(staging);

      for (let i = 0; i < slides.length; i++) {
        staging.innerHTML = buildSlideCardHTML(slides[i], i, slides.length, folder.subject, true);
        const canvas = await html2canvas(staging.firstElementChild, {
          scale: 2,
          useCORS: true,
          backgroundColor: "#1B4332",
        });
        const imgData = canvas.toDataURL("image/png");
        if (i > 0) pdf.addPage([960, 540], "landscape");
        pdf.addImage(imgData, "PNG", 0, 0, 960, 540);
      }

      document.body.removeChild(staging);
      const safeName = (folder.name || "Study").replace(/\s+/g, "_");
      pdf.save(`Presentasi-${safeName}-NationStudy.pdf`);
      awardXP(10, "Mengunduh Semua Slide PDF");
    } catch (e) {
      console.error(e);
      showToast("Terjadi kendala saat membuat PDF.");
    }
  }

  // --- TEMPLATE RENDERER TIAP TAB ---
  function buildEmptyGeneratorHTML(folder, type, description, iconSvg) {
    const label = getTabLabel(type);
    const loading = uiState.isGenerating;
    return `
      <div class="ns-card-surface rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm my-3">
        <div class="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl text-white shadow-sm" style="background-color:#1B4332;">
          ${iconSvg}
        </div>
        <h3 class="text-lg font-bold mb-1">${label} Belum Tersedia</h3>
        <p class="text-sm opacity-75 max-w-md mx-auto mb-5">${description}</p>
        <button
          type="button"
          data-ns-generate="${type}"
          data-folder-id="${escapeHTML(folder.id)}"
          ${loading ? "disabled" : ""}
          class="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white shadow-sm transition hover:opacity-95 disabled:opacity-60"
          style="background-color:#1B4332;"
        >
          ${
            loading
              ? `<span class="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"></span> Sedang Menyusun ${label}...`
              : `<span>✨ Buat ${label} dari Materi</span>`
          }
        </button>
      </div>
    `;
  }

  function renderSummaryHTML(folder) {
    const data = folder?.learningData?.summary;
    if (!data) {
      return buildEmptyGeneratorHTML(
        folder,
        "summary",
        "Ubah sumber materi di folder ini menjadi ringkasan terstruktur, poin-poin inti, dan daftar istilah penting yang nyaman dibaca.",
        `<svg xmlns="http://www.w3.org/2000/svg" class="w-7 h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>`
      );
    }

    const pointsHTML = (data.keyPoints || [])
      .map(
        (pt) => `
        <li class="flex items-start gap-2.5 text-sm leading-relaxed">
          <span class="mt-1.5 h-2 w-2 rounded-full flex-shrink-0" style="background-color:#2D6A4F;"></span>
          <span>${escapeHTML(pt)}</span>
        </li>`
      )
      .join("");

    const glossaryHTML = (data.glossary || [])
      .map(
        (g) => `
        <div class="ns-muted-box rounded-xl border border-gray-200 bg-gray-50 p-3.5">
          <div class="font-bold text-sm mb-1" style="color:#2D6A4F;">${escapeHTML(g.term)}</div>
          <div class="text-xs opacity-85 leading-relaxed">${escapeHTML(g.definition)}</div>
        </div>`
      )
      .join("");

    return `
      <div class="ns-card-surface rounded-2xl border border-gray-200 bg-white p-5 sm:p-6 shadow-sm my-3 space-y-5">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200/70 pb-4">
          <div>
            <span class="inline-block text-xs font-semibold px-2.5 py-0.5 rounded-full text-white mb-1" style="background-color:#1B4332;">
              ${escapeHTML(folder.subject || "Materi Belajar")}
            </span>
            <h3 class="text-xl font-bold">${escapeHTML(data.title || folder.name)}</h3>
          </div>
          <div class="flex items-center gap-2">
            <button type="button" id="ns-copy-summary-btn" class="px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-semibold hover:bg-gray-100 dark:hover:bg-gray-800 transition">
              📋 Salin Rangkuman
            </button>
            <button type="button" data-ns-generate="summary" data-folder-id="${escapeHTML(folder.id)}" class="px-3 py-1.5 rounded-lg text-xs font-semibold text-white transition" style="background-color:#2D6A4F;">
              ↻ Buat Ulang
            </button>
          </div>
        </div>

        <div class="ns-muted-box rounded-xl bg-[#F6F8F6] p-4 border-l-4" style="border-left-color:#1B4332;">
          <div class="text-xs font-bold uppercase tracking-wider opacity-60 mb-1">Intisari Materi</div>
          <p class="text-sm sm:text-base leading-relaxed" style="font-family: 'Lora', Georgia, serif;">
            ${escapeHTML(data.overview)}
          </p>
        </div>

        <div>
          <h4 class="text-sm font-bold uppercase tracking-wider opacity-75 mb-3">Poin-Poin Penting</h4>
          <ul class="space-y-2.5">${pointsHTML}</ul>
        </div>

        ${
          glossaryHTML
            ? `<div>
                <h4 class="text-sm font-bold uppercase tracking-wider opacity-75 mb-3">Istilah Kunci / Glosarium</h4>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">${glossaryHTML}</div>
              </div>`
            : ""
        }
      </div>
    `;
  }

  function buildSlideCardHTML(slide, index, total, subject, isExport = false) {
    const bulletsHTML = (slide.bullets || [])
      .map(
        (b) => `
        <li class="flex items-start gap-3 ${isExport ? "text-xl" : "text-sm sm:text-base"} text-white/95">
          <span class="mt-2 h-2.5 w-2.5 rounded-full flex-shrink-0" style="background-color:#D97706;"></span>
          <span>${escapeHTML(b)}</span>
        </li>`
      )
      .join("");

    return `
      <div
        ${!isExport ? 'id="ns-active-slide-card"' : ""}
        class="w-full rounded-2xl text-white shadow-md flex flex-col justify-between overflow-hidden relative"
        style="background: linear-gradient(135deg, #1B4332 0%, #122E22 100%); aspect-ratio: 16 / 9; padding: ${
          isExport ? "48px" : "1.75rem"
        };"
      >
        <div class="flex items-center justify-between gap-2 border-b border-white/15 pb-3">
          <span class="text-xs font-semibold uppercase tracking-wider px-2.5 py-1 rounded-md" style="background-color: rgba(217, 119, 6, 0.25); color: #FBBF24;">
            ${escapeHTML(subject || "Nation Study")}
          </span>
          <span class="text-xs text-white/70 font-medium">Slide ${index + 1} / ${total}</span>
        </div>

        <div class="my-auto py-3">
          <h3 class="${isExport ? "text-4xl" : "text-lg sm:text-2xl"} font-bold leading-snug mb-1 text-white">
            ${escapeHTML(slide.title)}
          </h3>
          ${
            slide.subtitle
              ? `<p class="${isExport ? "text-lg" : "text-xs sm:text-sm"} text-amber-300/90 mb-4">${escapeHTML(
                  slide.subtitle
                )}</p>`
              : ""
          }
          <ul class="space-y-2.5 mt-3">${bulletsHTML}</ul>
        </div>

        <div class="flex items-center justify-between text-xs text-white/65 border-t border-white/15 pt-2.5">
          <span>${escapeHTML(slide.note || "Nation Study Presentation")}</span>
          <span>@2026study•lancar</span>
        </div>
      </div>
    `;
  }

  function renderSlidesHTML(folder) {
    const slides = folder?.learningData?.slides?.slides;
    if (!slides || !slides.length) {
      return buildEmptyGeneratorHTML(
        folder,
        "slides",
        "Susun materi pelajaran menjadi slide presentasi 16:9 yang rapi untuk bahan belajar cepat atau dipresentasikan di kelas.",
        `<svg xmlns="http://www.w3.org/2000/svg" class="w-7 h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="18" height="14" x="3" y="3" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/></svg>`
      );
    }

    const idx = Math.min(Math.max(0, uiState.slideIndex), slides.length - 1);
    uiState.slideIndex = idx;

    return `
      <div class="my-3 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-bold">Dek Presentasi (${slides.length} Slide)</div>
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" id="ns-dl-slide-png" class="px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-semibold hover:bg-gray-100 dark:hover:bg-gray-800 transition">
              🖼️ Download Slide Ini (PNG)
            </button>
            <button type="button" id="ns-dl-slides-pdf" class="px-3 py-1.5 rounded-lg text-xs font-semibold text-white shadow-sm transition" style="background-color:#D97706;">
              📄 Download Semua Slide (PDF)
            </button>
            <button type="button" data-ns-generate="slides" data-folder-id="${escapeHTML(folder.id)}" class="px-3 py-1.5 rounded-lg text-xs font-semibold text-white transition" style="background-color:#2D6A4F;">
              ↻ Buat Ulang
            </button>
          </div>
        </div>

        ${buildSlideCardHTML(slides[idx], idx, slides.length, folder.subject, false)}

        <div class="flex items-center justify-between gap-3 pt-1">
          <button
            type="button"
            id="ns-prev-slide"
            ${idx === 0 ? "disabled" : ""}
            class="px-4 py-2 rounded-xl border border-gray-300 text-xs sm:text-sm font-semibold disabled:opacity-40 hover:bg-gray-100 dark:hover:bg-gray-800 transition"
          >
            ← Sebelumnya
          </button>
          <span class="text-xs sm:text-sm font-bold px-3 py-1 rounded-full bg-emerald-900/10" style="color:#2D6A4F;">
            Slide ${idx + 1} dari ${slides.length}
          </span>
          <button
            type="button"
            id="ns-next-slide"
            ${idx === slides.length - 1 ? "disabled" : ""}
            class="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-white disabled:opacity-40 transition"
            style="background-color:#1B4332;"
          >
            Berikutnya →
          </button>
        </div>
      </div>
    `;
  }

  function renderInfographicHTML(folder) {
    const data = folder?.learningData?.infographic;
    if (!data) {
      return buildEmptyGeneratorHTML(
        folder,
        "infographic",
        "Ubah materi menjadi poster infografik vertikal yang terstruktur dengan sorotan poin utama dan siap diunduh sebagai gambar PNG.",
        `<svg xmlns="http://www.w3.org/2000/svg" class="w-7 h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" x2="18" y1="20" y2="10"/><line x1="12" x2="12" y1="20" y2="4"/><line x1="6" x2="6" y1="20" y2="14"/></svg>`
      );
    }

    const highlightsHTML = (data.highlights || [])
      .map(
        (h) => `
        <div class="rounded-xl p-4 bg-white border border-emerald-900/15 shadow-sm">
          <div class="text-xs font-bold uppercase tracking-wider" style="color:#D97706;">${escapeHTML(h.label)}</div>
          <div class="text-sm sm:text-base font-bold text-gray-900 mt-1">${escapeHTML(h.value)}</div>
        </div>`
      )
      .join("");

    const stepsHTML = (data.steps || [])
      .map(
        (st, idx) => `
        <div class="flex items-start gap-3.5 bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
          <div class="h-8 w-8 rounded-full flex items-center justify-center text-white font-bold text-sm flex-shrink-0" style="background-color:#1B4332;">
            ${idx + 1}
          </div>
          <div>
            <h4 class="font-bold text-sm sm:text-base text-gray-900">${escapeHTML(st.stepTitle)}</h4>
            <p class="text-xs sm:text-sm text-gray-600 mt-1 leading-relaxed">${escapeHTML(st.detail)}</p>
          </div>
        </div>`
      )
      .join("");

    return `
      <div class="my-3 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-bold">Poster Infografik Pelajaran</div>
          <div class="flex items-center gap-2">
            <button type="button" id="ns-dl-infographic" class="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white shadow-sm transition" style="background-color:#D97706;">
              ⬇️ Download Infografik (PNG)
            </button>
            <button type="button" data-ns-generate="infographic" data-folder-id="${escapeHTML(folder.id)}" class="px-3 py-1.5 rounded-lg text-xs font-semibold text-white transition" style="background-color:#2D6A4F;">
              ↻ Buat Ulang
            </button>
          </div>
        </div>

        <!-- Area Poster Infografik (Selalu cerah & kontras agar hasil download PNG tajam) -->
        <div id="ns-infographic-poster" class="max-w-2xl mx-auto rounded-2xl overflow-hidden shadow-md border border-gray-200" style="background-color:#F6F8F6; color:#1F2937;">
          <div class="p-6 text-white text-center" style="background: linear-gradient(135deg, #1B4332 0%, #2D6A4F 100%);">
            <span class="inline-block text-xs font-bold uppercase tracking-widest px-3 py-1 rounded-full mb-2" style="background-color:#D97706; color:#FFFFFF;">
              ${escapeHTML(folder.subject || "Infografik Belajar")}
            </span>
            <h2 class="text-xl sm:text-2xl font-extrabold tracking-tight">${escapeHTML(data.headline)}</h2>
            <p class="text-xs sm:text-sm text-emerald-100 mt-1">${escapeHTML(data.tagline || "")}</p>
          </div>

          <div class="p-5 sm:p-6 space-y-5">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              ${highlightsHTML}
            </div>

            <div class="space-y-3">
              <div class="text-xs font-bold uppercase tracking-wider text-gray-500 text-center">Alur Pemahaman Utama</div>
              ${stepsHTML}
            </div>

            <div class="rounded-xl p-4 text-white text-center" style="background-color:#1B4332;">
              <div class="text-xs uppercase tracking-wider text-amber-300 font-bold mb-1">Kesimpulan Inti</div>
              <p class="text-xs sm:text-sm leading-relaxed">${escapeHTML(data.conclusion)}</p>
            </div>

            <div class="text-center text-xs text-gray-500 pt-1">
              Dibuat dengan <strong>Nation Study</strong> • @2026study•lancar
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderFlashcardsHTML(folder) {
    const cards = folder?.learningData?.flashcards?.cards;
    if (!cards || !cards.length) {
      return buildEmptyGeneratorHTML(
        folder,
        "flashcards",
        "Latih daya ingatmu dengan kartu bolak-balik (pertanyaan di depan, jawaban di belakang) dan kumpulkan XP tiap kartu yang kamu kuasai.",
        `<svg xmlns="http://www.w3.org/2000/svg" class="w-7 h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="16" height="20" x="4" y="2" rx="2"/><path d="M8 6h8"/><path d="M8 10h8"/></svg>`
      );
    }

    const idx = Math.min(Math.max(0, uiState.cardIndex), cards.length - 1);
    uiState.cardIndex = idx;
    const card = cards[idx];
    const masteredCount = cards.filter((c) => c.mastered).length;

    return `
      <div class="my-3 space-y-4 max-w-xl mx-auto">
        <div class="flex items-center justify-between gap-2">
          <div class="text-xs sm:text-sm font-bold">
            Kartu ${idx + 1} dari ${cards.length} • <span style="color:#2D6A4F;">${masteredCount} Paham</span>
          </div>
          <button type="button" data-ns-generate="flashcards" data-folder-id="${escapeHTML(folder.id)}" class="px-3 py-1.5 rounded-lg text-xs font-semibold text-white transition" style="background-color:#2D6A4F;">
            ↻ Buat Ulang
          </button>
        </div>

        <div class="ns-perspective cursor-pointer select-none" id="ns-flashcard-box">
          <div class="ns-flip-inner ${uiState.cardFlipped ? "is-flipped" : ""}">
            <!-- Sisi Depan -->
            <div class="ns-flip-front ns-card-surface bg-white border-2 shadow-sm" style="border-color:#1B4332;">
              <div class="flex items-center justify-between">
                <span class="text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full text-white" style="background-color:#1B4332;">
                  Pertanyaan / Istilah
                </span>
                ${
                  card.mastered
                    ? `<span class="text-xs font-bold text-emerald-600">✓ Sudah Paham</span>`
                    : `<span class="text-xs opacity-60">Klik kartu untuk balik</span>`
                }
              </div>
              <div class="my-auto text-center px-2">
                <p class="text-base sm:text-lg font-bold leading-snug">${escapeHTML(card.front)}</p>
              </div>
              <div class="text-center text-xs opacity-60">🔄 Ketuk untuk melihat jawaban</div>
            </div>

            <!-- Sisi Belakang -->
            <div class="ns-flip-back text-white shadow-md" style="background: linear-gradient(135deg, #1B4332 0%, #2D6A4F 100%);">
              <div class="flex items-center justify-between">
                <span class="text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full" style="background-color:#D97706;">
                  Jawaban / Penjelasan
                </span>
                <span class="text-xs text-white/75">Kartu #${idx + 1}</span>
              </div>
              <div class="my-auto text-center px-2">
                <p class="text-sm sm:text-base leading-relaxed" style="font-family: 'Lora', Georgia, serif;">
                  ${escapeHTML(card.back)}
                </p>
              </div>
              <div class="text-center text-xs text-white/70">🔄 Ketuk untuk kembali ke pertanyaan</div>
            </div>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 pt-2">
          <button
            type="button"
            id="ns-prev-card"
            ${idx === 0 ? "disabled" : ""}
            class="px-4 py-2 rounded-xl border border-gray-300 text-xs sm:text-sm font-semibold disabled:opacity-40"
          >
            ← Sebelumnya
          </button>

          <button
            type="button"
            id="ns-master-card"
            ${card.mastered ? "disabled" : ""}
            class="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold text-white shadow-sm disabled:opacity-60 transition"
            style="background-color:${card.mastered ? "#2D6A4F" : "#D97706"};"
          >
            ${card.mastered ? "✓ Sudah Dikuasai" : "⭐ Tandai Paham (+5 XP)"}
          </button>

          <button
            type="button"
            id="ns-next-card"
            ${idx === cards.length - 1 ? "disabled" : ""}
            class="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-white disabled:opacity-40"
            style="background-color:#1B4332;"
          >
            Berikutnya →
          </button>
        </div>
      </div>
    `;
  }

  function renderQuizHTML(folder) {
    const questions = folder?.learningData?.quiz?.questions;
    if (!questions || !questions.length) {
      return buildEmptyGeneratorHTML(
        folder,
        "quiz",
        "Uji pemahamanmu lewat 5 soal pilihan ganda berbasis materi lengkap dengan kunci jawaban, pembahasan, dan hadiah +15 XP.",
        `<svg xmlns="http://www.w3.org/2000/svg" class="w-7 h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" x2="12.01" y1="17" y2="17"/></svg>`
      );
    }

    let correctTotal = 0;
    const answeredCount = Object.keys(uiState.quizAnswers).length;

    const questionsHTML = questions
      .map((q, qIdx) => {
        const chosen = uiState.quizAnswers[qIdx];
        const hasAnswered = chosen !== undefined;
        if (hasAnswered && chosen === q.correctIndex) correctTotal++;

        const optionsHTML = (q.options || [])
          .map((opt, oIdx) => {
            let extraClass = "border-gray-200 hover:border-emerald-700";
            let badge = String.fromCharCode(65 + oIdx);

            if (hasAnswered) {
              if (oIdx === q.correctIndex) {
                extraClass = "border-emerald-600 bg-emerald-600/15 font-semibold";
                badge = "✓";
              } else if (oIdx === chosen) {
                extraClass = "border-red-500 bg-red-500/15";
                badge = "✕";
              } else {
                extraClass = "border-gray-200 opacity-60";
              }
            }

            return `
              <button
                type="button"
                data-ns-quiz-q="${qIdx}"
                data-ns-quiz-opt="${oIdx}"
                ${hasAnswered ? "disabled" : ""}
                class="w-full text-left p-3 rounded-xl border text-xs sm:text-sm flex items-start gap-3 transition ${extraClass}"
              >
                <span class="h-6 w-6 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 text-white" style="background-color:#1B4332;">
                  ${badge}
                </span>
                <span class="pt-0.5">${escapeHTML(opt)}</span>
              </button>
            `;
          })
          .join("");

        return `
          <div class="ns-card-surface rounded-2xl border border-gray-200 bg-white p-4 sm:p-5 shadow-sm space-y-3">
            <div class="text-xs font-bold uppercase tracking-wider" style="color:#2D6A4F;">
              Soal ${qIdx + 1} dari ${questions.length}
            </div>
            <p class="text-sm sm:text-base font-bold leading-snug">${escapeHTML(q.question)}</p>
            <div class="space-y-2">${optionsHTML}</div>
            ${
              hasAnswered
                ? `<div class="ns-muted-box rounded-xl p-3 text-xs leading-relaxed border-l-4" style="border-left-color:${
                    chosen === q.correctIndex ? "#16A34A" : "#DC2626"
                  };">
                    <strong>${chosen === q.correctIndex ? "Benar!" : "Kurang tepat."}</strong> ${escapeHTML(
                    q.explanation || ""
                  )}
                  </div>`
                : ""
            }
          </div>
        `;
      })
      .join("");

    const allDone = answeredCount === questions.length;
    const scorePercent = Math.round((correctTotal / questions.length) * 100);

    return `
      <div class="my-3 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-bold">Latihan Kuis (${answeredCount}/${questions.length} Dijawab)</div>
          <div class="flex items-center gap-2">
            <button type="button" id="ns-reset-quiz" class="px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-semibold">
              🔄 Ulangi Kuis
            </button>
            <button type="button" data-ns-generate="quiz" data-folder-id="${escapeHTML(folder.id)}" class="px-3 py-1.5 rounded-lg text-xs font-semibold text-white" style="background-color:#2D6A4F;">
              ✨ Soal Baru
            </button>
          </div>
        </div>

        ${
          allDone
            ? `<div class="rounded-2xl p-5 text-white text-center shadow-md space-y-2" style="background: linear-gradient(135deg, #1B4332 0%, #2D6A4F 100%);">
                <div class="text-xs uppercase tracking-widest text-amber-300 font-bold">Hasil Evaluasi Kuis</div>
                <div class="text-3xl font-extrabold">Skor: ${scorePercent} / 100</div>
                <p class="text-xs sm:text-sm text-emerald-100">Kamu menjawab benar ${correctTotal} dari ${questions.length} soal!</p>
              </div>`
            : ""
        }

        <div class="space-y-4">${questionsHTML}</div>
      </div>
    `;
  }

  // --- RENDERER UTAMA & SINKRONISASI DOM ---
  function normalizeTabName(raw) {
    if (!raw) return null;
    const t = String(raw).toLowerCase().trim();
    if (t.includes("rangkum") || t === "summary") return "summary";
    if (t.includes("slide")) return "slides";
    if (t.includes("infograf") || t.includes("infograph")) return "infographic";
    if (t.includes("flash")) return "flashcards";
    if (t.includes("kuis") || t.includes("quiz")) return "quiz";
    if (t.includes("chat")) return "chat";
    return null;
  }

  function findOrCreateTargetContainer() {
    const belajarView = document.getElementById("belajar-view");
    if (!belajarView) return null;

    // Cari container tab standar yang mungkin sudah disediakan Tahap 2
    const selectors = [
      "#tab-content",
      "#folder-tab-content",
      "#study-tab-content",
      "[data-tab-content]",
      "#ns-learning-stage",
    ];
    for (const sel of selectors) {
      const el = belajarView.querySelector(sel);
      if (el) return el;
    }

    // Jika belum ada, cari baris tombol tab (yang memuat Rangkuman / Slide / Kuis) lalu sisipkan wadah tepat di bawahnya
    const buttons = Array.from(belajarView.querySelectorAll("button"));
    const tabBtn = buttons.find((b) =>
      ["rangkuman", "slide", "infografik", "flashcard", "kuis"].some((k) =>
        b.textContent.toLowerCase().includes(k)
      )
    );

    if (tabBtn && tabBtn.parentElement) {
      let stage = document.getElementById("ns-learning-stage");
      if (!stage) {
        stage = document.createElement("div");
        stage.id = "ns-learning-stage";
        tabBtn.parentElement.insertAdjacentElement("afterend", stage);
      }
      return stage;
    }

    return null;
  }

  function renderCurrentTab(folderId, tabType) {
    const type = normalizeTabName(tabType) || uiState.activeTab;
    if (!type || type === "chat") return;

    uiState.activeTab = type;
    const folder = folderId ? getFolderById(folderId) : detectActiveFolder();
    if (!folder) return;

    const container = findOrCreateTargetContainer();
    if (!container) return;

    // Sembunyikan placeholder bawaan tahap 2 jika ada di sibling berikutnya
    const nextEl = container.nextElementSibling;
    if (
      nextEl &&
      !nextEl.id &&
      (nextEl.textContent.includes("Tahap 3") || nextEl.textContent.includes("Segera hadir"))
    ) {
      nextEl.style.display = "none";
    }

    if (type === "summary") container.innerHTML = renderSummaryHTML(folder);
    else if (type === "slides") container.innerHTML = renderSlidesHTML(folder);
    else if (type === "infographic") container.innerHTML = renderInfographicHTML(folder);
    else if (type === "flashcards") container.innerHTML = renderFlashcardsHTML(folder);
    else if (type === "quiz") container.innerHTML = renderQuizHTML(folder);
  }

  // --- GLOBAL API UNTUK KONEKSI CHAT AI (TAHAP 4) ---
  window.renderLearningTab = function (folderId, tabName) {
    renderCurrentTab(folderId, tabName);
  };

  window.applyGeneratedLearningContent = function (folderId, type, data) {
    const normalized = normalizeTabName(type);
    if (!normalized || normalized === "chat") return;

    const folders = getFolders();
    const idx = folders.findIndex((f) => String(f.id) === String(folderId));
    if (idx === -1) return;

    if (!folders[idx].learningData) folders[idx].learningData = {};
    folders[idx].learningData[normalized] = data;
    saveFolders(folders);

    if (uiState.activeTab === normalized) {
      renderCurrentTab(folderId, normalized);
    }
  };

  // --- EVENT DELEGATION UNTUK SELURUH INTERAKSI TAB & TOMBOL ---
  document.addEventListener("click", function (e) {
    const target = e.target;

    // 1. Deteksi klik pada tab navigasi folder (Rangkuman, Slide, Infografik, Flashcard, Kuis, Chat AI)
    const clickedBtn = target.closest("button, [role='tab']");
    if (clickedBtn && document.getElementById("belajar-view")?.contains(clickedBtn)) {
      const tabAttr = clickedBtn.getAttribute("data-tab") || clickedBtn.textContent;
      const tabName = normalizeTabName(tabAttr);

      if (tabName === "chat") {
        uiState.activeTab = "chat";
        const stage = document.getElementById("ns-learning-stage");
        if (stage) stage.innerHTML = "";
        return;
      }

      if (tabName) {
        const folder = detectActiveFolder();
        if (folder) {
          setTimeout(() => renderCurrentTab(folder.id, tabName), 30);
        }
      }
    }

    // 2. Tombol Generate / Buat Ulang Konten
    const genBtn = target.closest("[data-ns-generate]");
    if (genBtn) {
      const type = genBtn.getAttribute("data-ns-generate");
      const folderId = genBtn.getAttribute("data-folder-id") || detectActiveFolder()?.id;
      if (folderId && type) {
        generateLearningData(folderId, type);
      }
      return;
    }

    // 3. Salin Rangkuman
    if (target.closest("#ns-copy-summary-btn")) {
      const folder = detectActiveFolder();
      const s = folder?.learningData?.summary;
      if (s) {
        const text = `${s.title}\n\n${s.overview}\n\nPoin Penting:\n${(s.keyPoints || [])
          .map((p) => `- ${p}`)
          .join("\n")}`;
        navigator.clipboard?.writeText(text);
        showToast("Rangkuman berhasil disalin!");
      }
      return;
    }

    // 4. Navigasi Slide & Download Slide
    if (target.closest("#ns-prev-slide")) {
      uiState.slideIndex = Math.max(0, uiState.slideIndex - 1);
      renderCurrentTab(detectActiveFolder()?.id, "slides");
      return;
    }
    if (target.closest("#ns-next-slide")) {
      uiState.slideIndex += 1;
      renderCurrentTab(detectActiveFolder()?.id, "slides");
      return;
    }
    if (target.closest("#ns-dl-slide-png")) {
      const folder = detectActiveFolder();
      downloadCurrentSlidePNG(folder?.name || "Study", uiState.slideIndex + 1);
      return;
    }
    if (target.closest("#ns-dl-slides-pdf")) {
      const folder = detectActiveFolder();
      if (folder) downloadAllSlidesPDF(folder);
      return;
    }

    // 5. Download Infografik PNG
    if (target.closest("#ns-dl-infographic")) {
      const folder = detectActiveFolder();
      downloadInfographicPNG(folder?.name || "Study");
      return;
    }

    // 6. Interaksi Flashcard (Flip, Prev, Next, Tandai Paham)
    if (target.closest("#ns-flashcard-box")) {
      uiState.cardFlipped = !uiState.cardFlipped;
      renderCurrentTab(detectActiveFolder()?.id, "flashcards");
      return;
    }
    if (target.closest("#ns-prev-card")) {
      uiState.cardIndex = Math.max(0, uiState.cardIndex - 1);
      uiState.cardFlipped = false;
      renderCurrentTab(detectActiveFolder()?.id, "flashcards");
      return;
    }
    if (target.closest("#ns-next-card")) {
      uiState.cardIndex += 1;
      uiState.cardFlipped = false;
      renderCurrentTab(detectActiveFolder()?.id, "flashcards");
      return;
    }
    if (target.closest("#ns-master-card")) {
      const folders = getFolders();
      const active = detectActiveFolder();
      const idx = folders.findIndex((f) => String(f.id) === String(active?.id));
      if (idx !== -1 && folders[idx]?.learningData?.flashcards?.cards?.[uiState.cardIndex]) {
        const card = folders[idx].learningData.flashcards.cards[uiState.cardIndex];
        if (!card.mastered) {
          card.mastered = true;
          saveFolders(folders);
          awardXP(5, "Menguasai Kartu Flashcard");
          renderCurrentTab(folders[idx].id, "flashcards");
        }
      }
      return;
    }

    // 7. Interaksi Kuis
    const quizOptBtn = target.closest("[data-ns-quiz-opt]");
    if (quizOptBtn) {
      const qIdx = Number(quizOptBtn.getAttribute("data-ns-quiz-q"));
      const oIdx = Number(quizOptBtn.getAttribute("data-ns-quiz-opt"));
      const folder = detectActiveFolder();
      const questions = folder?.learningData?.quiz?.questions || [];

      if (uiState.quizAnswers[qIdx] === undefined) {
        uiState.quizAnswers[qIdx] = oIdx;
        if (Object.keys(uiState.quizAnswers).length === questions.length && !uiState.quizSubmitted) {
          uiState.quizSubmitted = true;
          awardXP(15, "Menyelesaikan Kuis Latihan");
        }
        renderCurrentTab(folder?.id, "quiz");
      }
      return;
    }

    if (target.closest("#ns-reset-quiz")) {
      uiState.quizAnswers = {};
      uiState.quizSubmitted = false;
      renderCurrentTab(detectActiveFolder()?.id, "quiz");
      return;
    }
  });
})();
