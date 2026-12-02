// API sinkronisasi NAILED.VE POS — menyimpan satu dokumen state di Netlify Blobs.
// GET  /.netlify/functions/state?since=<rev>  -> {rev, state} atau {rev, changed:false}
// PUT  /.netlify/functions/state              -> body {baseRev, state}; 409 jika rev sudah berubah
//      baseRev = -1 berarti timpa paksa (dipakai tombol Reset).
import { getStore } from "@netlify/blobs";

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

export default async (req) => {
  // PIN opsional: set environment variable SYNC_PIN di Netlify.
  const pin = Netlify.env.get("SYNC_PIN");
  if (pin && req.headers.get("x-sync-pin") !== pin) {
    return json({ error: "unauthorized" }, 401);
  }

  const store = getStore("nailed-ve-pos");
  const doc = (await store.get("state", { type: "json" })) || { rev: 0, state: null };

  if (req.method === "GET") {
    const since = Number(new URL(req.url).searchParams.get("since"));
    if (Number.isFinite(since) && since === doc.rev && doc.state) {
      return json({ rev: doc.rev, changed: false });
    }
    return json({ rev: doc.rev, state: doc.state });
  }

  if (req.method === "PUT") {
    let body;
    try { body = await req.json(); } catch { return json({ error: "bad json" }, 400); }
    if (!body || typeof body.state !== "object" || body.state === null) {
      return json({ error: "state required" }, 400);
    }
    if (body.baseRev !== -1 && body.baseRev !== doc.rev) {
      return json({ error: "conflict", rev: doc.rev, state: doc.state }, 409);
    }
    const next = { rev: doc.rev + 1, state: body.state };
    await store.setJSON("state", next);
    return json({ rev: next.rev });
  }

  return json({ error: "method not allowed" }, 405);
};
