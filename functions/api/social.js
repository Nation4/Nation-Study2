/**
 * Cloudflare Pages Function — Database Cloud & Leaderboard (Terhubung ke Firebase Auth)
 * Endpoint: /api/social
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

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestGet(context) {
  const db = context.env?.DB;
  if (!db) {
    return jsonRes({
      success: false,
      needsBinding: true,
      error: "KV Binding 'DB' belum dihubungkan di Cloudflare Pages.",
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
      error: "KV Binding 'DB' belum dihubungkan di Cloudflare Pages.",
    });
  }

  try {
    const body = await context.request.json();
    const uid = String(body.uid || "").trim();

    if (!uid || uid.length < 6) {
      return jsonRes({ success: false, error: "ID akun pengguna tidak valid." }, 400);
    }

    const userKey = `uid_${uid}`;
    const existingRaw = await db.get(userKey);
    const existingUser = existingRaw ? JSON.parse(existingRaw) : null;

    const incomingXP = Number(body.xp ?? 0);
    const savedXP = Number(existingUser?.xp ?? 0);
    const finalXP = body.preferCloud ? Math.max(incomingXP, savedXP) : incomingXP;

    const userRecord = {
      uid,
      email: String(body.email || existingUser?.email || "").trim(),
      displayName: String(body.displayName || existingUser?.displayName || "Pelajar Nation").trim().slice(0, 36),
      photoURL: String(body.photoURL || existingUser?.photoURL || "").trim(),
      provider: String(body.provider || existingUser?.provider || "email"),
      xp: finalXP,
      streak: Math.max(Number(body.streak ?? 1), Number(existingUser?.streak ?? 1)),
      cloudData:
        body.preferCloud && existingUser?.cloudData && Object.keys(existingUser.cloudData).length
          ? existingUser.cloudData
          : (body.cloudData || existingUser?.cloudData || {}),
      updatedAt: new Date().toISOString(),
    };

    await db.put(userKey, JSON.stringify(userRecord));
    const board = await updateLeaderboard(db, userRecord);

    return jsonRes({
      success: true,
      isReturningUser: Boolean(existingUser),
      user: {
        uid: userRecord.uid,
        email: userRecord.email,
        displayName: userRecord.displayName,
        photoURL: userRecord.photoURL,
        xp: userRecord.xp,
        streak: userRecord.streak,
        updatedAt: userRecord.updatedAt,
      },
      cloudData: userRecord.cloudData,
      leaderboard: board,
    });
  } catch (err) {
    return jsonRes({ success: false, error: "Kesalahan server: " + (err?.message || "Unknown") }, 500);
  }
}

async function updateLeaderboard(db, userRecord) {
  const rawBoard = await db.get("leaderboard_v2");
  let board = rawBoard ? JSON.parse(rawBoard) : [];

  const idx = board.findIndex(item => item.uid === userRecord.uid);
  const entry = {
    uid: userRecord.uid,
    displayName: userRecord.displayName || "Pelajar Nation",
    email: userRecord.email || "",
    photoURL: userRecord.photoURL || "",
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
