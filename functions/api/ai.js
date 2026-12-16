export async function onRequestOptions() {
  return new Response(null, {
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
    },
  });
}

export async function onRequestPost({ request, env }) {
  const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Content-Type": "application/json",
  };

  try {
    const body = await request.json();
    const {
      action = "chat",
      accountId = "",
      apiToken = "",
      model = "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
      messages = [],
      audioBytes = [],
    } = body;

    // Bersihkan model lama yang deprecated ke model aktif Cloudflare
    const targetModel = String(model).includes("8b")
      ? "@cf/meta/llama-3.1-8b-instruct-fp8"
      : "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

    const fallbackModels =
      targetModel === "@cf/meta/llama-3.3-70b-instruct-fp8-fast"
        ? ["@cf/meta/llama-3.3-70b-instruct-fp8-fast", "@cf/meta/llama-3.1-8b-instruct-fp8"]
        : ["@cf/meta/llama-3.1-8b-instruct-fp8", "@cf/meta/llama-3.3-70b-instruct-fp8-fast"];

    // Mode Transkrip Audio Whisper
    if (action === "transcribe") {
      if (!env.AI && (!accountId || !apiToken)) {
        throw new Error("Binding AI Cloudflare belum aktif.");
      }
      let out;
      if (accountId && apiToken) {
        const r = await fetch(
          `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/openai/whisper`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${apiToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ audio: audioBytes }),
          }
        );
        const j = await r.json();
        out = j.result;
      } else {
        out = await env.AI.run("@cf/openai/whisper", { audio: audioBytes });
      }
      return new Response(
        JSON.stringify({ success: true, text: out?.text || "" }),
        { headers: corsHeaders }
      );
    }

    // Mode Chat & Generator Materi (Rangkuman, Kuis, Slide, Infografik, Flashcard)
    let reply = "";
    let lastError = null;

    for (const m of fallbackModels) {
      try {
        let result;
        if (accountId && apiToken) {
          const r = await fetch(
            `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${m}`,
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${apiToken}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                messages,
                max_tokens: 1500,
                temperature: 0.45,
              }),
            }
          );
          const j = await r.json();
          if (!r.ok || !j.success) {
            throw new Error(j.errors?.[0]?.message || `HTTP ${r.status}`);
          }
          result = j.result;
        } else if (env.AI) {
          result = await env.AI.run(m, {
            messages,
            max_tokens: 1500,
            temperature: 0.45,
          });
        } else {
          throw new Error("Binding env.AI belum terpasang di Cloudflare Pages.");
        }

        reply =
          result?.response ||
          result?.choices?.[0]?.message?.content ||
          (typeof result === "string" ? result : "");

        if (reply && reply.trim()) break;
      } catch (err) {
        lastError = err;
      }
    }

    if (!reply || !reply.trim()) {
      throw new Error(lastError?.message || "Model AI gagal menghasilkan jawaban.");
    }

    return new Response(
      JSON.stringify({ success: true, reply: reply.trim() }),
      { headers: corsHeaders }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ success: false, error: err.message || "Kesalahan Server AI" }),
      { status: 500, headers: corsHeaders }
    );
  }
}
