export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    const body = await request.json();
    const prompt = (body.prompt || "").trim();
    const folderContext = (body.context || "").trim();
    const mode = body.mode || "tutor"; // 'tutor' | 'summary' | 'quiz'
    const userId = body.userId || "guest";
    const isVip = Boolean(body.isVip);

    if (!prompt && !folderContext) {
      return jsonResponse({ error: "Pertanyaan atau materi tidak boleh kosong." }, 400);
    }

    // 1. Cek & Batasi Kuota Harian di Cloudflare KV (Agar Neurons Awet)
    const today = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
    const quotaKey = `quota_${userId}_${today}`;
    const limits = isVip
      ? { tutor: 30, generate: 10 }
      : { tutor: 5, generate: 2 };

    let usage = { tutor: 0, generate: 0 };
    if (env.DB) {
      const saved = await env.DB.get(quotaKey, { type: "json" });
      if (saved) usage = saved;
    }

    const actionType = mode === "tutor" ? "tutor" : "generate";
    const maxAllowed = limits[actionType];

    if (usage[actionType] >= maxAllowed) {
      return jsonResponse({
        error: `Kuota harian ${actionType === "tutor" ? "Tanya AI" : "Buat Materi"} (${maxAllowed}x) sudah habis. Tukarkan Koin Study ke Tiket Scholar VIP di halaman Profil untuk membuka batas lebih besar!`,
        quotaExceeded: true,
        usage,
        limits
      }, 429);
    }

    // 2. Ambil Referensi Fakta dari Wikipedia Indonesia (Untuk Mode Tutor)
    let wikiReference = "";
    if (mode === "tutor" && prompt.length > 3) {
      wikiReference = await fetchWikipediaSummary(prompt);
    }

    // 3. Rancang System Prompt Ketat Anti-Halusinasi
    const systemPrompt = `Kamu adalah Tutor AI resmi platform edukasi "Nation Study".
ATURAN WAJIB:
1. Jawab dalam Bahasa Indonesia yang jelas, ramah pelajar, dan terstruktur dengan poin-poin singkat.
2. PRIORITAS SUMBER: Gunakan [CATATAN PENGGUNA] dan [REFERENSI WIKIPEDIA] di bawah sebagai rujukan utama jika tersedia. Jangan mengarang fakta di luar data jika topik terlalu spesifik; katakan jujur jika informasi tidak ditemukan.
3. HITUNGAN & LOGIKA: Untuk soal Matematika, Fisika, atau Kimia, wajib tuliskan langkah penyelesaian secara berurutan (Diketahui -> Rumus -> Langkah Hitung -> Jawaban Akhir).
4. FORMAT: Gunakan cetak tebal (**kata kunci**) pada istilah penting agar mudah dibaca di layar HP.`;

    let userMessage = "";
    if (mode === "summary") {
      userMessage = `Buatkan rangkuman materi yang terstruktur, padat, dan mudah dihafal dari catatan berikut:\n\n[CATATAN PENGGUNA]\n${folderContext || prompt}`;
    } else if (mode === "quiz") {
      userMessage = `Buatkan 5 soal latihan pilihan ganda beserta kunci jawaban dan pembahasan singkat berdasarkan materi berikut:\n\n[CATATAN PENGGUNA]\n${folderContext || prompt}`;
    } else {
      userMessage = `${folderContext ? `[CATATAN PENGGUNA]\n${folderContext}\n\n` : ""}${wikiReference ? `[REFERENSI WIKIPEDIA]\n${wikiReference}\n\n` : ""}[PERTANYAAN PELAJAR]\n${prompt}`;
    }

    // 4. Pilih Model AI Sesuai Status Tier (VIP = 70B, Standar = 8B)
    const primaryModel = isVip
      ? "@cf/meta/llama-3.3-70b-instruct-fp8-fast"
      : "@cf/meta/llama-3.1-8b-instruct";

    let aiResult;
    try {
      aiResult = await env.AI.run(primaryModel, {
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userMessage }
        ],
        max_tokens: isVip ? 1200 : 700,
        temperature: 0.3
      });
    } catch (modelErr) {
      // Fallback otomatis ke model hemat jika model 70B sibuk
      aiResult = await env.AI.run("@cf/meta/llama-3.1-8b-instruct", {
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userMessage }
        ],
        max_tokens: 700,
        temperature: 0.3
      });
    }

    // 5. Simpan Pembaruan Kuota Harian ke Cloudflare KV
    usage[actionType] += 1;
    if (env.DB) {
      await env.DB.put(quotaKey, JSON.stringify(usage), { expirationTtl: 86400 });
    }

    const replyText = aiResult?.response || "Maaf, AI belum dapat memproses jawaban saat ini.";
    return jsonResponse({
      reply: replyText,
      modelUsed: isVip ? "Llama 3.3 70B (VIP)" : "Llama 3.1 8B (Standar)",
      usage,
      limits
    });

  } catch (err) {
    return jsonResponse({ error: "Terjadi gangguan pada server AI: " + err.message }, 500);
  }
}

async function fetchWikipediaSummary(query) {
  try {
    const cleanQuery = query
      .replace(/^(apa itu|siapa itu|jelaskan tentang|pengertian|sejarah)\s+/i, "")
      .replace(/[?.,!]/g, "")
      .trim();
    if (!cleanQuery || cleanQuery.length > 60) return "";

    const searchUrl = `https://id.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(cleanQuery)}&format=json&origin=*`;
    const searchRes = await fetch(searchUrl);
    const searchData = await searchRes.json();
    const topTitle = searchData?.query?.search?.[0]?.title;
    if (!topTitle) return "";

    const summaryUrl = `https://id.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(topTitle)}`;
    const summaryRes = await fetch(summaryUrl);
    if (!summaryRes.ok) return "";
    const summaryData = await summaryRes.json();
    return summaryData.extract ? `${summaryData.title}: ${summaryData.extract}` : "";
  } catch {
    return "";
  }
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}
