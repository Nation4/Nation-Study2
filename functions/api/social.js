/**
 * Cloudflare Pages Function — Database Cloud, Autentikasi Akun, & Leaderboard Rank
 * Endpoint otomatis: /api/social
 * Binding KV Opsional di Cloudflare Pages: DB
 */

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Content-Type": "application/json",
};

function jsonRes(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: CORS_HEADERS });
}

async function hashPin(username, pin) {
  const raw = new TextEncoder().encode(`ns_v2_${username.toLowerCase()}_${pin}`);
  const buf = await crypto.subtle.digest("SHA-256", raw);
  return Array.from(new Uint8Array(buf))
    .map(b => b.toString(16).padStart(2, "0"))
    .join("");
}

function cleanUsername(u) {
  return String(u || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "");
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestGet(context) {
  const db = context.env?.DB;
  if (!db) {
    return jsonRes({
      success: false,
      needsBinding: true,
      error: "Database Cloud (KV Binding 'DB') belum dihubungkan di Cloudflare Pages.",
    });
  }

  try {
    const rawBoard = await db.get("leaderboard_v2");
    const board = rawBoard ? JSON.parse(rawBoard) : [];
    board.sort((a, b) => (b.xp || 0) - (a.xp || 0));
    return jsonRes({ success: true, leaderboard: board.slice(0, 50) });
  } catch (err) {
    return jsonRes({ success: false, error: err?.message || "Gagal memuat leaderboard." }, 500);
  }
}

export async function onRequestPost(context) {
  const db = context.env?.DB;
  if (!db) {
    return jsonRes({
      success: false,
      needsBinding: true,
      error: "Database Cloud (KV Binding 'DB') belum dihubungkan di Cloudflare Pages.",
    });
  }

  try {
    const body = await context.request.json();
    const action = String(body.action || "");
    const username = cleanUsername(body.username);
    const pin = String(body.pin || "").trim();

    if (!username || username.length < 3 || username.length > 20) {
      return jsonRes({
        success: false,
        error: "Username harus 3–20 karakter (huruf kecil, angka, atau garis bawah _).",
      }, 400);
    }

    if (!/^\d{4,6}$/.test(pin)) {
      return jsonRes({
        success: false,
        error: "PIN harus berupa 4 sampai 6 digit angka.",
      }, 400);
    }

    const userKey = `user_${username}`;
    const existingRaw = await db.get(userKey);
    const existingUser = existingRaw ? JSON.parse(existingRaw) : null;
    const pinHash = await hashPin(username, pin);

    // 1. DAFTAR AKUN BARU
    if (action === "register") {
      if (existingUser) {
        return jsonRes({ success: false, error: "Username sudah dipakai pelajar lain. Pilih nama lain." }, 409);
      }

      const displayName = String(body.displayName || username).trim().slice(0, 32);
      const userRecord = {
        username,
        displayName,
        pinHash,
        xp: Number(body.xp || 0),
        streak: Number(body.streak || 1),
        bio: String(body.bio || "").slice(0, 140),
        cloudData: body.cloudData || {},
        updatedAt: new Date().toISOString(),
      };

      await db.put(userKey, JSON.stringify(userRecord));
      await updateLeaderboard(db, userRecord);

      return jsonRes({
        success: true,
        message: "Akun berhasil dibuat & data tersimpan di Cloud!",
        user: sanitizeUser(userRecord),
      });
    }

    // 2. LOGIN AKUN LAMA
    if (action === "login") {
      if (!existingUser) {
        return jsonRes({ success: false, error: "Username tidak ditemukan. Silakan daftar akun baru." }, 404);
      }
      if (existingUser.pinHash !== pinHash) {
        return jsonRes({ success: false, error: "PIN salah. Periksa kembali 4–6 digit PIN kamu." }, 401);
      }

      return jsonRes({
        success: true,
        message: "Berhasil masuk ke akun Cloud!",
        user: sanitizeUser(existingUser),
        cloudData: existingUser.cloudData || {},
      });
    }

    // 3. SINKRONISASI DATA & SKOR KE CLOUD
    if (action === "sync") {
      if (!existingUser || existingUser.pinHash !== pinHash) {
        return jsonRes({ success: false, error: "Sesi akun tidak valid. Silakan login ulang." }, 401);
      }

      existingUser.displayName = String(body.displayName || existingUser.displayName).trim().slice(0, 32);
      existingUser.xp = Number(body.xp ?? existingUser.xp ?? 0);
      existingUser.streak = Number(body.streak ?? existingUser.streak ?? 1);
      existingUser.bio = String(body.bio ?? existingUser.bio ?? "").slice(0, 140);
      if (body.cloudData && typeof body.cloudData === "object") {
        existingUser.cloudData = body.cloudData;
      }
      existingUser.updatedAt = new Date().toISOString();

      await db.put(userKey, JSON.stringify(existingUser));
      const board = await updateLeaderboard(db, existingUser);

      return jsonRes({
        success: true,
        message: "Data & Poin Rank berhasil disinkronkan ke Cloud!",
        user: sanitizeUser(existingUser),
        leaderboard: board,
      });
    }

    return jsonRes({ success: false, error: "Aksi tidak dikenali." }, 400);
  } catch (err) {
    return jsonRes({ success: false, error: "Kesalahan server: " + (err?.message || "Unknown") }, 500);
  }
}

function sanitizeUser(u) {
  return {
    username: u.username,
    displayName: u.displayName,
    xp: u.xp || 0,
    streak: u.streak || 1,
    bio: u.bio || "",
    updatedAt: u.updatedAt,
  };
}

async function updateLeaderboard(db, userRecord) {
  const rawBoard = await db.get("leaderboard_v2");
  let board = rawBoard ? JSON.parse(rawBoard) : [];

  const idx = board.findIndex(item => item.username === userRecord.username);
  const entry = {
    username: userRecord.username,
    displayName: userRecord.displayName || userRecord.username,
    xp: Number(userRecord.xp || 0),
    streak: Number(userRecord.streak || 1),
    updatedAt: userRecord.updatedAt,
  };

  if (idx !== -1) board[idx] = entry;
  else board.push(entry);

  board.sort((a, b) => (b.xp || 0) - (a.xp || 0));
  board = board.slice(0, 50);
  await db.put("leaderboard_v2", JSON.stringify(board));
  return board;
}
