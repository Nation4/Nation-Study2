/**
 * Nation Study - Tahap 4: Chat AI Terintegrasi & Sinkronisasi Fitur Pelajaran
 * Terhubung langsung dengan Rangkuman, Slide, Infografik, Flashcard, Kuis, dan Pengaturan API.
 */

(function () {
  const FOLDERS_KEY = "nationStudy_folders";
  let isSending = false;

  // --- HELPER: STORAGE & FOLDER ---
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
      return [];
    }
  }

  function saveFolders(folders) {
    try {
      localStorage.setItem(FOLDERS_KEY, JSON.stringify(folders));
    } catch (e) {
      console.error("Gagal menyimpan chat:", e);
    }
  }

  function detectActiveFolder() {
    const folders = getFolders();
    if (!folders.length) return null;

    const possibleIds = [
      window.currentFolderId,
      window.activeFolderId,
      window.selectedFolderId,
      window.openFolderId,
    ];
    for (const gid of possibleIds) {
      if (gid) {
        const match = folders.find((f) => String(f.id) === String(gid));
        if (match) return match;
      }
    }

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

    return folders[folders.length - 1];
  }

  function extractMaterialText(folder) {
    if (!folder) return "";
    const parts = [];
    const arrays = [folder.materials, folder.sources, folder.items, folder.files];
    for (const arr of arrays) {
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

  function getSavedGeminiConfig() {
    let apiKey = "";
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      const val = localStorage.getItem(k) || "";
      if (k.toLowerCase().includes("apikey") || k.toLowerCase().includes("gemini") || k.toLowerCase().includes("setting")) {
        if (val.startsWith("AIza")) {
          apiKey = val.trim();
        } else {
          try {
            const obj = JSON.parse(val);
            if (obj && obj.apiKey && obj.apiKey.startsWith("AIza")) {
              apiKey = obj.apiKey.trim();
            }
          } catch (_) {}
        }
      }
    }
    return { apiKey, isRealAI: Boolean(apiKey) };
  }

  function awardChatXP(amount, label) {
    try {
      if (typeof window.addXP === "function") {
        window.addXP(amount);
      } else {
        const keys = ["nationStudy_profile", "nationStudy_user", "userProfile", "ns_profile"];
        for (const key of keys) {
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
    } catch (_) {}
  }

  // --- DETEKSI NIAT PERINTAH CHAT (RANGKUMAN, SLIDE, INFOGRAFIK, FLASHCARD, KUIS) ---
  function detectRequestedFeature(message) {
    const msg = message.toLowerCase();
    const wantsCreate =
      msg.includes("buat") ||
      msg.includes("bikin") ||
      msg.includes("susun") ||
      msg.includes("generate") ||
      msg.includes("ringkas") ||
      msg.includes("rangkum") ||
      msg.includes("jadikan") ||
      msg.includes("ubah ke");

    if (!wantsCreate) {
      // Cek juga jika user langsung mengetik kata kunci fitur secara eksplisit
      if (/^(rangkuman|slide|infografik|flashcard|kuis)\b/i.test(msg.trim())) {
        // lanjut deteksi tipe
      } else {
        return null;
      }
    }

    if (msg.includes("rangkum") || msg.includes("ringkas") || msg.includes("summary")) return "summary";
    if (msg.includes("slide") || msg.includes("presentasi") || msg.includes("ppt")) return "slides";
    if (msg.includes("infograf") || msg.includes("poster")) return "infographic";
    if (msg.includes("flashcard") || msg.includes("kartu")) return "flashcards";
    if (msg.includes("kuis") || msg.includes("soal") || msg.includes("latihan") || msg.includes("quiz")) return "quiz";
    return null;
  }

  const FEATURE_META = {
    summary: { label: "Rangkuman", tabKeyword: "rangkuman", icon: "📖" },
    slides: { label: "Slide Presentasi", tabKeyword: "slide", icon: "🖥️" },
    infographic: { label: "Infografik", tabKeyword: "infografik", icon: "📊" },
    flashcards: { label: "Flashcard", tabKeyword: "flashcard", icon: "🗂️" },
    quiz: { label: "Kuis Latihan", tabKeyword: "kuis", icon: "📝" },
  };

  // --- GENERATOR KONTEN TERSTRUKTUR (UNTUK SINKRONISASI KE TAB PELAJARAN) ---
  function buildStructuredDataOffline(folder, type) {
    const subject = folder.subject || "Semua Mata Pelajaran";
    const title = folder.name || folder.title || "Study";
    const rawText = extractMaterialText(folder);

    const fallback = `Materi ${title} dalam mata pelajaran ${subject} membahas konsep dasar, prinsip utama, dan penerapannya secara bertahap agar mudah dipahami pelajar.`;
    const sourceText = rawText.length > 30 ? rawText : fallback;

    const sentences = sourceText
      .replace(/\r\n/g, "\n")
      .split(/(?<=[.!?])\s+|\n+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 18 && s.length <= 280);

    const safeSentences =
      sentences.length >= 4
        ? sentences
        : [
            `${title} adalah bagian penting dalam pembelajaran ${subject}.`,
            `Pemahaman konsep inti membantu menguraikan materi secara sistematis.`,
            `Setiap bagian saling terhubung membentuk kerangka pengetahuan yang utuh.`,
            `Latihan teratur memperkuat pemahaman dan daya ingat jangka panjang.`,
          ];

    const definitions = [];
    safeSentences.forEach((s) => {
      const m = s.match(/^([^:.,]{3,45})\s+(?:adalah|merupakan|yaitu|:)\s+(.+)$/i);
      if (m && definitions.length < 5) {
        definitions.push({ term: m[1].trim(), definition: m[2].trim() });
      }
    });

    if (definitions.length < 3) {
      const words = [...new Set(sourceText.replace(/[^a-zA-ZÀ-ÿ\s]/g, "").split(/\s+/).filter((w) => w.length >= 6))].slice(0, 4);
      words.forEach((w, i) => {
        if (definitions.length < 4) {
          definitions.push({
            term: w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(),
            definition: safeSentences[i % safeSentences.length],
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
          title,
          subtitle: `Mata Pelajaran: ${subject} • Disusun via Chat AI`,
          bullets: [
            "Ringkasan terstruktur langsung dari sumber materi folder",
            `${safeSentences.length} gagasan kunci dipetakan ke dalam slide`,
            "Dapat diunduh sebagai gambar PNG atau dokumen PDF",
          ],
          note: "Slide Pembuka",
        },
      ];
      for (let i = 0; i < Math.min(4, safeSentences.length); i++) {
        slides.push({
          title: `Poin Utama #${i + 1}: ${definitions[i]?.term || title}`,
          subtitle: subject,
          bullets: safeSentences.slice(i, i + 3),
          note: "Nation Study AI",
        });
      }
      return { slides };
    }
    if (type === "infographic") {
      return {
        headline: title.toUpperCase(),
        tagline: `Infografik Ringkas • ${subject}`,
        highlights: [
          { label: "Konsep Kunci", value: definitions[0]?.term || subject },
          { label: "Jumlah Poin", value: `${safeSentences.length} Gagasan Penting` },
        ],
        steps: safeSentences.slice(0, 4).map((s, idx) => ({
          stepTitle: definitions[idx]?.term ? `${idx + 1}. ${definitions[idx].term}` : `Langkah ${idx + 1}`,
          detail: s,
        })),
        conclusion: safeSentences[safeSentences.length - 1],
      };
    }
    if (type === "flashcards") {
      const cards = definitions.map((d) => ({
        front: `Apa pengertian dari "${d.term}"?`,
        back: d.definition,
        mastered: false,
      }));
      safeSentences.slice(0, 5).forEach((s, i) => {
        if (cards.length < 8) {
          cards.push({
            front: `Jelaskan poin penting ke-${i + 1} pada materi ${title}!`,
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
        const correct = safeSentences[i % safeSentences.length];
        const options = [
          correct,
          "Pernyataan ini tidak berkaitan dengan pokok bahasan utama materi.",
          "Konsep tersebut hanya berlaku jika seluruh variabel diabaikan.",
          "Kesimpulan ini bertentangan dengan sumber materi yang diunggah.",
        ];
        const correctIndex = i % 4;
        [options[0], options[correctIndex]] = [options[correctIndex], options[0]];
        questions.push({
          question: `Berdasarkan materi "${title}" (${subject}), manakah pernyataan yang tepat?`,
          options,
          correctIndex,
          explanation: `Sesuai dengan isi materi: "${correct}"`,
        });
      }
      return { questions };
    }
    return null;
  }

  // --- PEMROSESAN PESAN CHAT (GEMINI API & SIMULASI CERDAS) ---
  async function processChatRequest(folder, userMessage) {
    const { apiKey, isRealAI } = getSavedGeminiConfig();
    const requestedFeature = detectRequestedFeature(userMessage);
    const subject = folder.subject || "Umum";
    const title = folder.name || folder.title || "Study";
    const material = extractMaterialText(folder).slice(0, 14000);

    // 1. Jika menggunakan Gemini API Asli
    if (isRealAI && apiKey) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
          apiKey
        )}`;

        if (requestedFeature) {
          const schemas = {
            summary: `{"reply":"Penjelasan singkat bahwa rangkuman sudah dibuat","data":{"title":"Judul","overview":"Ringkasan 3 kalimat","keyPoints":["Poin 1","Poin 2","Poin 3","Poin 4"],"glossary":[{"term":"Istilah","definition":"Arti"}]}}`,
            slides: `{"reply":"Penjelasan singkat bahwa slide sudah dibuat","data":{"slides":[{"title":"Judul Slide","subtitle":"Subjudul","bullets":["Poin 1","Poin 2","Poin 3"],"note":"Catatan"}]}}`,
            infographic: `{"reply":"Penjelasan singkat bahwa infografik sudah dibuat","data":{"headline":"JUDUL","tagline":"Subjudul","highlights":[{"label":"Sorotan 1","value":"Isi"},{"label":"Sorotan 2","value":"Isi"}],"steps":[{"stepTitle":"Judul Poin","detail":"Penjelasan"}],"conclusion":"Kesimpulan"}}`,
            flashcards: `{"reply":"Penjelasan singkat bahwa flashcard sudah dibuat","data":{"cards":[{"front":"Pertanyaan","back":"Jawaban","mastered":false}]}}`,
            quiz: `{"reply":"Penjelasan singkat bahwa kuis sudah dibuat","data":{"questions":[{"question":"Pertanyaan?","options":["A","B","C","D"],"correctIndex":0,"explanation":"Pembahasan"}]}}`,
          };

          const prompt = `Kamu adalah tutor belajar ramah di platform "Nation Study" untuk mata pelajaran ${subject} (Folder: "${title}").
User meminta: "${userMessage}".
Berdasarkan materi berikut, buatkan konten fitur "${requestedFeature}" sekaligus balasan chat singkat dalam Bahasa Indonesia.
Kembalikan HANYA JSON valid sesuai format:
${schemas[requestedFeature]}

Materi:
${material || "(Belum ada teks materi spesifik, gunakan pengetahuan akademik standar sesuai judul & mata pelajaran)"}`;

          const res = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { responseMimeType: "application/json" },
            }),
          });

          if (res.ok) {
            const json = await res.json();
            const raw = json?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
            const parsed = JSON.parse(raw.replace(/```json|```/g, "").trim());
            if (parsed.data) {
              return {
                reply:
                  parsed.reply ||
                  `Siap! Saya sudah menyusun ${FEATURE_META[requestedFeature].label} dari materi "${title}" dan menyimpannya langsung ke tab ${FEATURE_META[requestedFeature].label}.`,
                syncedFeature: requestedFeature,
                generatedData: parsed.data,
              };
            }
          }
        } else {
          // Tanya jawab biasa dengan konteks materi
          const prompt = `Kamu adalah tutor belajar ramah di "Nation Study" yang membantu pelajar memahami mata pelajaran ${subject} (Topik: "${title}").
Jawablah pertanyaan pelajar secara jelas, terstruktur, mudah dipahami, dan tidak bertele-tele dalam Bahasa Indonesia.
Gunakan materi berikut sebagai acuan utama jika relevan:
${material || "(Tidak ada teks lampiran, jawab berdasarkan konsep akademik mata pelajaran tersebut)"}

Pertanyaan pelajar: ${userMessage}`;

          const res = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
            }),
          });

          if (res.ok) {
            const json = await res.json();
            const replyText = json?.candidates?.[0]?.content?.parts?.[0]?.text;
            if (replyText) {
              return { reply: replyText.trim(), syncedFeature: null, generatedData: null };
            }
          }
        }
      } catch (err) {
        console.warn("Gemini API fallback ke simulasi lokal:", err);
      }
    }

    // 2. Mode Simulasi Cerdas (Gratis Tanpa API Key)
    await new Promise((r) => setTimeout(r, 450));

    if (requestedFeature) {
      const data = buildStructuredDataOffline(folder, requestedFeature);
      const meta = FEATURE_META[requestedFeature];
      return {
        reply: `Selesai! Saya sudah mengolah materi "${title}" (${subject}) menjadi **${meta.label}** dan otomatis mengirimkannya ke tab **${meta.label}**. Kamu bisa langsung membukanya lewat tombol di bawah ini.`,
        syncedFeature: requestedFeature,
        generatedData: data,
      };
    }

    // Tanya jawab berbasis pencocokan kalimat relevan dari materi
    if (!material) {
      return {
        reply: `Saat ini folder **"${title}"** (${subject}) belum memiliki teks sumber materi yang terdeteksi. Kamu bisa menekan tombol **+ Tambah Sumber Materi** di bagian atas untuk mengunggah PDF, gambar catatan, atau menempelkan teks pelajaran—atau langsung minta saya buatkan **Rangkuman**, **Slide**, **Infografik**, **Flashcard**, atau **Kuis**!`,
        syncedFeature: null,
        generatedData: null,
      };
    }

    const sentences = material
      .split(/(?<=[.!?])\s+|\n+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 20);

    const keywords = userMessage
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, "")
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !["yang", "untuk", "dengan", "adalah", "jelaskan", "bagaimana", "apakah", "materi"].includes(w));

    let matched = sentences.filter((s) =>
      keywords.some((kw) => s.toLowerCase().includes(kw))
    );

    if (!matched.length) {
      matched = sentences.slice(0, 3);
    } else {
      matched = matched.slice(0, 3);
    }

    return {
      reply: `Berdasarkan sumber materi pada folder **"${title}"** (${subject}), berikut penjelasan yang paling relevan dengan pertanyaanmu:\n\n• ${matched.join(
        "\n• "
      )}\n\n💡 *Tips: Ketik "Buatkan rangkuman" atau "Bikin flashcard" jika ingin saya menyusunnya ke tab fitur belajar otomatis.*`,
      syncedFeature: null,
      generatedData: null,
    };
  }

  // --- RENDER TAMPILAN CHAT AI DI DALAM FOLDER ---
  function formatMessageText(text) {
    return escapeHTML(text)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\n/g, "<br>");
  }

  function renderChatWorkspace(folder) {
    if (!folder) return;

    // Inisialisasi riwayat chat jika belum ada
    if (!Array.isArray(folder.chatHistory) || folder.chatHistory.length === 0) {
      const folders = getFolders();
      const idx = folders.findIndex((f) => String(f.id) === String(folder.id));
      const welcomeMsg = {
        role: "ai",
        text: `Halo! Saya asisten belajar **Nation Study** untuk folder **"${folder.name || "Study"}"** (${
          folder.subject || "Semua Mata Pelajaran"
        }).\n\nTanyakan bagian materi yang belum kamu pahami, atau minta saya membuatkan **Rangkuman**, **Slide**, **Infografik**, **Flashcard**, maupun **Kuis**—hasilnya akan langsung tersambung ke tab pelajaran di atas!`,
        syncedFeature: null,
        timestamp: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
      };
      folder.chatHistory = [welcomeMsg];
      if (idx !== -1) {
        folders[idx] = folder;
        saveFolders(folders);
      }
    }

    const container = findOrCreateChatContainer();
    if (!container) return;
    container.style.display = "block";

    // Sembunyikan stage pembelajaran lain saat tab Chat AI aktif
    const learningStage = document.getElementById("ns-learning-stage");
    if (learningStage) learningStage.style.display = "none";

    const { isRealAI } = getSavedGeminiConfig();

    const messagesHTML = folder.chatHistory
      .map((m) => {
        const isUser = m.role === "user";
        const meta = m.syncedFeature ? FEATURE_META[m.syncedFeature] : null;

        if (isUser) {
          return `
            <div class="flex justify-end">
              <div class="max-w-[82%] rounded-2xl rounded-tr-sm px-4 py-3 text-sm text-white shadow-sm" style="background-color:#1B4332;">
                <div>${formatMessageText(m.text)}</div>
                <div class="text-[10px] text-white/65 text-right mt-1">${escapeHTML(m.timestamp || "")}</div>
              </div>
            </div>
          `;
        }

        return `
          <div class="flex justify-start">
            <div class="ns-card-surface max-w-[88%] rounded-2xl rounded-tl-sm border border-gray-200 bg-white px-4 py-3 text-sm shadow-sm space-y-2.5">
              <div class="flex items-center gap-2 text-xs font-bold" style="color:#2D6A4F;">
                <span>🌿 Tutor Nation Study</span>
                <span class="opacity-50 font-normal">• ${escapeHTML(m.timestamp || "")}</span>
              </div>
              <div class="leading-relaxed">${formatMessageText(m.text)}</div>
              ${
                meta
                  ? `<div class="pt-1">
                      <button
                        type="button"
                        data-ns-jump-tab="${m.syncedFeature}"
                        class="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold text-white shadow-sm transition hover:opacity-95"
                        style="background-color:#D97706;"
                      >
                        <span>${meta.icon} Buka Tab ${meta.label} →</span>
                      </button>
                    </div>`
                  : ""
              }
            </div>
          </div>
        `;
      })
      .join("");

    container.innerHTML = `
      <div class="ns-card-surface rounded-2xl border border-gray-200 bg-white shadow-sm my-3 overflow-hidden flex flex-col">
        <!-- Header Status AI -->
        <div class="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-gray-200/70 bg-[#F6F8F6] dark:bg-[#0D1512]">
          <div class="flex items-center gap-2 text-xs font-semibold">
            <span class="h-2.5 w-2.5 rounded-full ${isRealAI ? "bg-emerald-500" : "bg-amber-500"}"></span>
            <span>${isRealAI ? "Mode Gemini AI Aktif" : "Mode Simulasi Cerdas (Gratis)"}</span>
          </div>
          <button type="button" id="ns-clear-chat-btn" class="text-xs opacity-65 hover:opacity-100 underline">
            Bersihkan Riwayat Chat
          </button>
        </div>

        <!-- Area Pesan -->
        <div id="ns-chat-messages" class="p-4 space-y-3.5 max-h-[380px] overflow-y-auto">
          ${messagesHTML}
          ${
            isSending
              ? `<div class="flex justify-start">
                  <div class="ns-muted-box rounded-2xl px-4 py-2.5 text-xs font-medium opacity-75 animate-pulse">
                    🌿 Sedang menganalisis materi & menyusun jawaban...
                  </div>
                </div>`
              : ""
          }
        </div>

        <!-- Pintasan Perintah Cepat (Terhubung ke Tab Pelajaran) -->
        <div class="px-4 py-2.5 border-t border-gray-200/60 flex items-center gap-2 overflow-x-auto no-scrollbar">
          <button type="button" data-ns-quick-prompt="Buatkan rangkuman materi ini" class="whitespace-nowrap px-3 py-1.5 rounded-full border border-emerald-800/25 text-xs font-semibold hover:bg-emerald-900/10 transition">
            📖 Buat Rangkuman
          </button>
          <button type="button" data-ns-quick-prompt="Susun slide presentasi dari materi ini" class="whitespace-nowrap px-3 py-1.5 rounded-full border border-emerald-800/25 text-xs font-semibold hover:bg-emerald-900/10 transition">
            🖥️ Buat Slide
          </button>
          <button type="button" data-ns-quick-prompt="Buatkan infografik ringkas materi ini" class="whitespace-nowrap px-3 py-1.5 rounded-full border border-emerald-800/25 text-xs font-semibold hover:bg-emerald-900/10 transition">
            📊 Buat Infografik
          </button>
          <button type="button" data-ns-quick-prompt="Bikin 8 flashcard untuk latihan hafalan" class="whitespace-nowrap px-3 py-1.5 rounded-full border border-emerald-800/25 text-xs font-semibold hover:bg-emerald-900/10 transition">
            🗂️ Buat Flashcard
          </button>
          <button type="button" data-ns-quick-prompt="Buat 5 soal kuis pilihan ganda dari materi ini" class="whitespace-nowrap px-3 py-1.5 rounded-full border border-emerald-800/25 text-xs font-semibold hover:bg-emerald-900/10 transition">
            📝 Buat Kuis
          </button>
        </div>

        <!-- Input Chat -->
        <form id="ns-chat-form" class="p-3 border-t border-gray-200/70 flex items-center gap-2">
          <input
            type="text"
            id="ns-chat-input"
            placeholder="Tanya materi pelajaran atau ketik 'Buatkan rangkuman'..."
            autocomplete="off"
            ${isSending ? "disabled" : ""}
            class="flex-1 rounded-xl border border-gray-300 dark:border-gray-700 bg-transparent px-3.5 py-2.5 text-sm focus:outline-none focus:border-emerald-700"
          />
          <button
            type="submit"
            ${isSending ? "disabled" : ""}
            class="px-4 py-2.5 rounded-xl text-sm font-bold text-white shadow-sm transition hover:opacity-95 disabled:opacity-50"
            style="background-color:#1B4332;"
          >
            Kirim
          </button>
        </form>
      </div>
    `;

    const msgBox = document.getElementById("ns-chat-messages");
    if (msgBox) msgBox.scrollTop = msgBox.scrollHeight;
  }

  function findOrCreateChatContainer() {
    const belajarView = document.getElementById("belajar-view");
    if (!belajarView) return null;

    let stage = document.getElementById("ns-chat-stage");
    if (stage) return stage;

    const buttons = Array.from(belajarView.querySelectorAll("button"));
    const tabBtn = buttons.find((b) =>
      ["chat ai", "rangkuman", "slide", "infografik", "flashcard", "kuis"].some((k) =>
        b.textContent.toLowerCase().includes(k)
      )
    );

    if (tabBtn && tabBtn.parentElement) {
      stage = document.createElement("div");
      stage.id = "ns-chat-stage";
      tabBtn.parentElement.insertAdjacentElement("afterend", stage);
      return stage;
    }

    return null;
  }

  // --- MENGIRIM PESAN & MENYINKRONKAN KE TAB PELAJARAN ---
  async function handleSendChatMessage(rawText) {
    const text = (rawText || "").trim();
    if (!text || isSending) return;

    const folder = detectActiveFolder();
    if (!folder) return;

    const folders = getFolders();
    const idx = folders.findIndex((f) => String(f.id) === String(folder.id));
    if (idx === -1) return;

    const timeNow = new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
    if (!Array.isArray(folders[idx].chatHistory)) folders[idx].chatHistory = [];

    folders[idx].chatHistory.push({
      role: "user",
      text,
      timestamp: timeNow,
    });
    saveFolders(folders);

    isSending = true;
    renderChatWorkspace(folders[idx]);

    try {
      const result = await processChatRequest(folders[idx], text);

      const updatedFolders = getFolders();
      const uIdx = updatedFolders.findIndex((f) => String(f.id) === String(folder.id));
      if (uIdx !== -1) {
        // Jika AI menghasilkan konten tab (Rangkuman/Slide/Infografik/Flashcard/Kuis), simpan langsung ke folder!
        if (result.syncedFeature && result.generatedData) {
          if (!updatedFolders[uIdx].learningData) updatedFolders[uIdx].learningData = {};
          updatedFolders[uIdx].learningData[result.syncedFeature] = result.generatedData;

          if (typeof window.applyGeneratedLearningContent === "function") {
            window.applyGeneratedLearningContent(
              updatedFolders[uIdx].id,
              result.syncedFeature,
              result.generatedData
            );
          }
          awardChatXP(10, `AI membuat ${FEATURE_META[result.syncedFeature].label}`);
        } else {
          awardChatXP(5, "Berdiskusi dengan Tutor AI");
        }

        updatedFolders[uIdx].chatHistory.push({
          role: "ai",
          text: result.reply,
          syncedFeature: result.syncedFeature,
          timestamp: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
        });

        saveFolders(updatedFolders);
        isSending = false;
        renderChatWorkspace(updatedFolders[uIdx]);
      }
    } catch (e) {
      console.error(e);
      isSending = false;
      renderChatWorkspace(detectActiveFolder());
    }
  }

  // --- PINDAH OTOMATIS KE TAB PELAJARAN DARI TOMBOL CHAT ---
  function jumpToLearningTab(featureType) {
    const meta = FEATURE_META[featureType];
    if (!meta) return;

    const belajarView = document.getElementById("belajar-view");
    if (belajarView) {
      const buttons = Array.from(belajarView.querySelectorAll("button, [role='tab']"));
      const targetTabBtn = buttons.find((b) =>
        b.textContent.toLowerCase().includes(meta.tabKeyword)
      );
      if (targetTabBtn) {
        targetTabBtn.click();
        return;
      }
    }

    // Fallback render langsung jika tombol tab tidak terdeteksi
    const chatStage = document.getElementById("ns-chat-stage");
    if (chatStage) chatStage.style.display = "none";
    const learningStage = document.getElementById("ns-learning-stage");
    if (learningStage) learningStage.style.display = "block";

    const folder = detectActiveFolder();
    if (folder && typeof window.renderLearningTab === "function") {
      window.renderLearningTab(folder.id, featureType);
    }
  }

  // --- EVENT LISTENERS & AUTO-MOUNT SAAT FOLDER DIBUKA ---
  document.addEventListener("submit", function (e) {
    if (e.target && e.target.id === "ns-chat-form") {
      e.preventDefault();
      const input = document.getElementById("ns-chat-input");
      if (input && input.value.trim()) {
        const val = input.value;
        input.value = "";
        handleSendChatMessage(val);
      }
    }
  });

  document.addEventListener("click", function (e) {
    const target = e.target;

    // Klik pintasan prompt cepat
    const quickBtn = target.closest("[data-ns-quick-prompt]");
    if (quickBtn) {
      const promptText = quickBtn.getAttribute("data-ns-quick-prompt");
      handleSendChatMessage(promptText);
      return;
    }

    // Klik tombol lompat ke tab hasil AI
    const jumpBtn = target.closest("[data-ns-jump-tab]");
    if (jumpBtn) {
      const feat = jumpBtn.getAttribute("data-ns-jump-tab");
      jumpToLearningTab(feat);
      return;
    }

    // Bersihkan riwayat chat
    if (target.closest("#ns-clear-chat-btn")) {
      const folder = detectActiveFolder();
      if (folder) {
        const folders = getFolders();
        const idx = folders.findIndex((f) => String(f.id) === String(folder.id));
        if (idx !== -1) {
          folders[idx].chatHistory = [];
          saveFolders(folders);
          renderChatWorkspace(folders[idx]);
        }
      }
      return;
    }

    // Deteksi perpindahan antar tab di dalam folder
    const clickedTab = target.closest("button, [role='tab']");
    if (clickedTab && document.getElementById("belajar-view")?.contains(clickedTab)) {
      const label = clickedTab.textContent.toLowerCase();
      if (label.includes("chat ai") || label.trim() === "chat") {
        setTimeout(() => renderChatWorkspace(detectActiveFolder()), 30);
      } else if (
        ["rangkuman", "slide", "infografik", "flashcard", "kuis"].some((k) => label.includes(k))
      ) {
        const chatStage = document.getElementById("ns-chat-stage");
        if (chatStage) chatStage.style.display = "none";
        const learningStage = document.getElementById("ns-learning-stage");
        if (learningStage) learningStage.style.display = "block";
      }
    }
  });

  // Pantau perubahan DOM di #belajar-view agar Chat AI otomatis muncul saat folder dibuka
  const observer = new MutationObserver(() => {
    const belajarView = document.getElementById("belajar-view");
    if (!belajarView) return;

    const hasFolderTabs = Array.from(belajarView.querySelectorAll("button")).some((b) =>
      b.textContent.toLowerCase().includes("chat ai")
    );

    if (hasFolderTabs && !document.getElementById("ns-chat-stage")) {
      const folder = detectActiveFolder();
      if (folder) renderChatWorkspace(folder);
    }
  });

  window.addEventListener("DOMContentLoaded", () => {
    const belajarView = document.getElementById("belajar-view");
    if (belajarView) {
      observer.observe(belajarView, { childList: true, subtree: true });
    }
  });
})();
