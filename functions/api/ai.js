export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    const body = await request.json();
    const action = body.action || "chat";
    const userId = body.userId || "guest_local";
    const isVip = Boolean(body.isVip);
    const actionType = body.actionType || "tutor"; // 'tutor' | 'generate'
    const skipQuota = Boolean(body.skipQuota);

    // 1. Mode Transkrip Audio (Whisper AI)
    if (action === "transcribe") {
      if (!Array.isArray(body.audioBytes) || !body.audioBytes.length) {
        return jsonResponse({ success: false, error: "File audio kosong." }, 400);
      }
      if (env.AI) {
        const res = await env.AI.run("@cf/openai/whisper", { audio: body.audioBytes });
        return jsonResponse({ success: true, text: res?.text || "" });
      }
      return jsonResponse({ success: false, error: "Binding Workers AI belum aktif di server." }, 500);
    }

    const messages = Array.isArray(body.messages) ? [...body.messages] : [];
    if (!messages.length) {
      return jsonResponse({ success: false, error: "Pesan tidak boleh kosong." }, 400);
    }

    // 2. Cek & Batasi Kuota Harian di Cloudflare KV (DB)
    const today = new Date().toISOString().slice(0, 10);
    const quotaKey = `quota_${userId}_${today}`;
    const limits = isVip ? { tutor: 30, generate: 10 } : { tutor: 5, generate: 2 };
    let usage = { tutor: 0, generate: 0 };

    if (env.DB && !skipQuota) {
      const savedQuota = await env.DB.get(quotaKey, { type: "json" });
      if (savedQuota) usage = savedQuota;

      const maxAllowed = limits[actionType] || 5;
      if ((usage[actionType] || 0) >= maxAllowed) {
        return jsonResponse({
          success: false,
          quotaExceeded: true,
          error: `Kuota harian ${actionType === "tutor" ? "Tanya AI" : "Buat Materi"} (${maxAllowed}x) sudah habis. Tukarkan Koin Study ke Tiket Scholar VIP di halaman Profil!`,
          usage,
          limits,
        }, 429);
      }
    }

    // 3. Cek KV Cache untuk Pertanyaan Umum (Hemat 0 Neurons jika sudah pernah ditanya)
    const queryText = (body.queryText || "").trim();
    const canCache = actionType === "tutor" && !body.hasFolderContext && queryText.length > 4 && queryText.length <= 120;
    const cacheKey = canCache ? `aicache_${simpleHash(queryText.toLowerCase())}` : "";

    if (env.DB && cacheKey) {
      const cachedReply = await env.DB.get(cacheKey);
      if (cachedReply) {
        usage[actionType] = (usage[actionType] || 0) + 1;
        await env.DB.put(quotaKey, JSON.stringify(usage), { expirationTtl: 86400 });
        return jsonResponse({
          success: true,
          reply: cachedReply,
          cached: true,
          usage,
          limits,
        });
      }
    }

    // 4. Sisipkan Referensi Fakta dari Wikipedia Bahasa Indonesia (Untuk Pertanyaan Tutor)
    if (actionType === "tutor" && queryText.length > 3) {
      const wikiFact = await fetchWikipediaSummary(queryText);
      if (wikiFact && messages[0]?.role === "system") {
        messages[0].content += `\n\n[REFERENSI WIKIPEDIA]\n${wikiFact}`;
      }
    }

    // 5. Jalankan Model AI (VIP = Llama 3.3 70B, Standar = Llama 3.1 8B)
    const primaryModel = isVip
      ? "@cf/meta/llama-3.3-70b-instruct-fp8-fast"
      : "@cf/meta/llama-3.1-8b-instruct";

    let replyText = "";

    if (body.accountId && body.apiToken) {
      // Jika pengguna mengisi kredensial Cloudflare pribadi di Pengaturan
      const cfRes = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${body.accountId}/ai/run/${primaryModel}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${body.apiToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messages,
            max_tokens: isVip ? 1200 : 750,
            temperature: 0.3,
          }),
        }
      );
      const cfJson = await cfRes.json();
      if (!cfRes.ok || !cfJson.success) {
        throw new Error(cfJson.errors?.[0]?.message || "Token Cloudflare tidak valid.");
      }
      replyText = cfJson.result?.response || "";
    } else if (env.AI) {
      // Jalur Utama: Binding Workers AI bawaan Cloudflare Pages
      try {
        const aiOut = await env.AI.run(primaryModel, {
          messages,
          max_tokens: isVip ? 1200 : 750,
          temperature: 0.3,
        });
        replyText = aiOut?.response || "";
      } catch (_) {
        const fallbackOut = await env.AI.run("@cf/meta/llama-3.1-8b-instruct", {
          messages,
          max_tokens: 750,
          temperature: 0.3,
        });
        replyText = fallbackOut?.response || "";
      }
    } else {
      return jsonResponse({
        success: false,
        error: "Binding Workers AI (variabel AI) belum ditambahkan di Cloudflare Pages.",
      }, 500);
    }

    // 6. Simpan Pembaruan Kuota & Cache ke Cloudflare KV
    if (env.DB && !skipQuota) {
      usage[actionType] = (usage[actionType] || 0) + 1;
      await env.DB.put(quotaKey, JSON.stringify(usage), { expirationTtl: 86400 });
    }
    if (env.DB && cacheKey && replyText) {
      await env.DB.put(cacheKey, replyText, { expirationTtl: 86400 });
    }

    return jsonResponse({
      success: true,
      reply: replyText,
      modelUsed: isVip ? "Llama 3.3 70B (VIP)" : "Llama 3.1 8B (Standar)",
      usage,
      limits,
    });
  } catch (err) {
    return jsonResponse({ success: false, error: err.message || "Terjadi kesalahan server AI." }, 500);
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

function simpleHash(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (Math.imul(31, h) + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h).toString(36);
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
