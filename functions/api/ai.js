/**
 * Cloudflare Pages Function — Jembatan Resmi ke Cloudflare Workers AI
 * Endpoint otomatis: /api/ai
 */

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Content-Type": "application/json",
};

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestPost(context) {
  try {
    const body = await context.request.json();
    const accountId = String(body.accountId || "").trim();
    const apiToken = String(body.apiToken || "").trim();

    if (!accountId || !apiToken) {
      return new Response(
        JSON.stringify({
          success: false,
          error: "Cloudflare Account ID dan API Token belum diisi di Pengaturan.",
        }),
        { status: 400, headers: CORS_HEADERS }
      );
    }

    // 1. Mode Transkripsi Audio MP3 (@cf/openai/whisper)
    if (body.action === "transcribe") {
      if (!Array.isArray(body.audioBytes) || body.audioBytes.length === 0) {
        return new Response(
          JSON.stringify({ success: false, error: "Data audio kosong." }),
          { status: 400, headers: CORS_HEADERS }
        );
      }

      const cfAudioRes = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/openai/whisper`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ audio: body.audioBytes }),
        }
      );

      const audioJson = await cfAudioRes.json();
      if (!cfAudioRes.ok || !audioJson.success) {
        const msg = audioJson?.errors?.[0]?.message || "Gagal mentranskripsi audio di Cloudflare AI.";
        return new Response(
          JSON.stringify({ success: false, error: msg }),
          { status: 502, headers: CORS_HEADERS }
        );
      }

      return new Response(
        JSON.stringify({
          success: true,
          text: audioJson.result?.text || "",
        }),
        { status: 200, headers: CORS_HEADERS }
      );
    }

    // 2. Mode Chat AI & Generator Alat Belajar
    const model = String(body.model || "@cf/meta/llama-3.1-8b-instruct").trim();
    const messages = Array.isArray(body.messages) ? body.messages : [];

    if (!messages.length) {
      return new Response(
        JSON.stringify({ success: false, error: "Pesan tidak boleh kosong." }),
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const cfRes = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messages,
          max_tokens: 1800,
          temperature: 0.5,
        }),
      }
    );

    const cfJson = await cfRes.json();
    if (!cfRes.ok || !cfJson.success) {
      const errMsg =
        cfJson?.errors?.[0]?.message ||
        "Cloudflare AI menolak permintaan. Periksa kembali Account ID dan API Token.";
      return new Response(
        JSON.stringify({ success: false, error: errMsg }),
        { status: 502, headers: CORS_HEADERS }
      );
    }

    const reply =
      cfJson.result?.response ||
      cfJson.result?.choices?.[0]?.message?.content ||
      "";

    return new Response(
      JSON.stringify({ success: true, reply }),
      { status: 200, headers: CORS_HEADERS }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        success: false,
        error: "Terjadi kesalahan server jembatan AI: " + (err?.message || "Unknown"),
      }),
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
