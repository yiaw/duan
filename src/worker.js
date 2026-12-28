// Relay ruangan chat. Server hanya menerima dan menyimpan ciphertext.
// Kunci ruangan ada di fragment URL (#k=...) dan tidak pernah dikirim ke server.

// Web Push (RFC 8291/8292) tanpa pustaka: VAPID JWT + enkripsi aes128gcm.
// Kunci VAPID diisi pemilik deploy lewat secret: VAPID_PUBLIC + VAPID_PRIVATE.
const vapidPublic = (env) => env.VAPID_PUBLIC || "";
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const fromB64u = (s) => Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/")), (c) => c.charCodeAt(0));
async function hkdf(ikm, salt, info, len) {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt, info }, key, len * 8));
}
async function vapidJwt(endpoint, env) {
  const aud = new URL(endpoint).origin;
  const header = b64u(new TextEncoder().encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const payload = b64u(new TextEncoder().encode(JSON.stringify({
    aud, exp: Math.floor(Date.now()/1000) + 12*3600, sub: env.VAPID_SUBJECT || "mailto:admin@example.com",
  })));
  const pub = fromB64u(vapidPublic(env));
  const key = await crypto.subtle.importKey("jwk", {
    kty: "EC", crv: "P-256",
    x: b64u(pub.slice(1,33)), y: b64u(pub.slice(33,65)), d: env.VAPID_PRIVATE,
  }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key,
    new TextEncoder().encode(header + "." + payload));
  return header + "." + payload + "." + b64u(sig);
}
async function sendPush(sub, payloadObj, env) {
  // Tanpa kunci VAPID atau langganan rusak: bukan kedaluwarsa,
  // jangan sampai baris langganan ikut terhapus karenanya.
  if (!vapidPublic(env) || !env.VAPID_PRIVATE || !sub || !sub.endpoint ||
      !sub.keys || !sub.keys.p256dh || !sub.keys.auth) return 0;
  const uaPublic = fromB64u(sub.keys.p256dh);
  const authSecret = fromB64u(sub.keys.auth);
  const eph = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const ephPublic = new Uint8Array(await crypto.subtle.exportKey("raw", eph.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits(
    { name: "ECDH", public: uaKey }, eph.privateKey, 256));
  const keyInfo = new Uint8Array([...new TextEncoder().encode("WebPush: info\0"), ...uaPublic, ...ephPublic]);
  const ikm = await hkdf(shared, authSecret, keyInfo, 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(ikm, salt, new TextEncoder().encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(ikm, salt, new TextEncoder().encode("Content-Encoding: nonce\0"), 12);
  const aesKey = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const plain = new Uint8Array([...new TextEncoder().encode(JSON.stringify(payloadObj)), 2]);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aesKey, plain));
  const body = new Uint8Array(16 + 4 + 1 + 65 + cipher.length);
  body.set(salt, 0);
  new DataView(body.buffer).setUint32(16, 4096);
  body[20] = 65; body.set(ephPublic, 21); body.set(cipher, 86);
  const jwt = await vapidJwt(sub.endpoint, env);
  const res = await fetch(sub.endpoint, { signal: AbortSignal.timeout(5000),
    method: "POST",
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Encoding": "aes128gcm",
      "TTL": payloadObj.call ? "45" : "86400",
      "Urgency": payloadObj.call ? "high" : "normal",
      "Authorization": "vapid t=" + jwt + ", k=" + vapidPublic(env),
    },
    body,
  });
  return res.status;
}

const ROOM_RE = /^\/api\/room\/([a-f0-9]{64})\/ws$/;
const AUTH_RE = /^\/api\/room\/([a-f0-9]{64})\/auth\/(challenge|verify)$/;
const SESI_TTL_MS = 12 * 3600 * 1000;
async function sha256hex(teks) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(teks));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
// Sesi hasil challenge Ed25519; token mentah tidak disimpan, yang disimpan
// hash-nya di KV (buat jalur R2) + tabel DO (buat jalur DO).
async function cekSesiKv(request, env, roomId) {
  const token = request.headers.get("x-session") || "";
  if (!/^[A-Za-z0-9_-]{43}$/.test(token) || !env.CADANGAN) return false;
  const exp = await env.CADANGAN.get("ses:" + roomId + ":" + (await sha256hex(token)));
  return !!exp && Number(exp) > Date.now();
}

// Auth stateless: challenge ditandatangani HMAC server, verifikasi Ed25519
// lawan pub yang terpin di KV. Jalur ini tidak menyentuh Durable Object,
// jadi kuota DO habis tidak lagi mengunci login/chat cadangan.
async function hmacHex(env, teks) {
  const bahan = await sha256hex("duan-auth-v1:" + (env.SERVER_SECRET || ""));
  const kunci = await crypto.subtle.importKey("raw",
    new TextEncoder().encode(bahan), { name: "HMAC", hash: "SHA-256" },
    false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", kunci,
    new TextEncoder().encode(teks));
  return [...new Uint8Array(mac)].map((b) =>
    b.toString(16).padStart(2, "0")).join("");
}
async function challengeStateless(env, roomId) {
  const nonce = b64u(crypto.getRandomValues(new Uint8Array(32)));
  const sessionId = b64u(crypto.getRandomValues(new Uint8Array(16)));
  const exp = Date.now() + 60000;
  const mac = await hmacHex(env,
    [roomId, nonce, sessionId, exp, "join"].join("\n"));
  return { mode: "join", nonce, sessionId, exp, mac };
}
async function verifyStateless(env, roomId, body) {
  if (!body || typeof body.mac !== "string" ||
      typeof body.nonce !== "string" || typeof body.sessionId !== "string" ||
      typeof body.sig !== "string" || typeof body.exp !== "number")
    return { ok: false, code: "buruk" };
  if (body.exp < Date.now()) return { ok: false, code: "nonce" };
  const mac = await hmacHex(env,
    [roomId, body.nonce, body.sessionId, body.exp, "join"].join("\n"));
  if (mac !== body.mac) return { ok: false, code: "nonce" };
  const pub = env.CADANGAN ? await env.CADANGAN.get("pub:" + roomId) : null;
  if (!pub) return { ok: false, code: "belum-enroll" };
  let sig;
  try { sig = fromB64u(body.sig); } catch { return { ok: false, code: "sig" }; }
  if (sig.length !== 64) return { ok: false, code: "sig" };
  const pesan = new TextEncoder().encode(
    "duan/join/v1\n" + roomId + "\n" + body.sessionId + "\n" + body.nonce);
  const kunci = await crypto.subtle.importKey("raw", fromB64u(pub),
    { name: "Ed25519" }, false, ["verify"]);
  if (!(await crypto.subtle.verify({ name: "Ed25519" }, kunci, sig, pesan)))
    return { ok: false, code: "sig" };
  const token = b64u(crypto.getRandomValues(new Uint8Array(32)));
  const exp = Date.now() + SESI_TTL_MS;
  await env.CADANGAN.put("ses:" + roomId + ":" + (await sha256hex(token)),
    String(exp), { expirationTtl: Math.floor(SESI_TTL_MS / 1000) });
  return { ok: true, enrolled: false, sessionToken: token, sessionExp: exp };
}
const CALLLOG_RE = /^\/api\/room\/([a-f0-9]{64})\/calllog$/;
const SETTINGS_RE = /^\/api\/room\/([a-f0-9]{64})\/settings$/;
const PUSH_RE = /^\/api\/room\/([a-f0-9]{64})\/(push|push-test|msg|turn|cadangan|sinyal)$/;
const BLOB_RE = /^\/api\/room\/([a-f0-9]{64})\/blob\/([A-Za-z0-9-]{8,64})$/;
const MAX_PAYLOAD = 16000;
const MAX_BLOB = 11 * 1024 * 1024;

function pathnameTurn(url) { return url.pathname.endsWith("/turn"); }
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const match = url.pathname.match(ROOM_RE);
    if (match) {
      if (request.headers.get("Upgrade") !== "websocket") {
        return new Response("websocket required", { status: 426 });
      }
      const id = env.CHAT_ROOM.idFromName(match[1]);
      return env.CHAT_ROOM.get(id).fetch(request);
    }
    const auth = url.pathname.match(AUTH_RE);
    if (auth) {
      const pub = env.CADANGAN
        ? await env.CADANGAN.get("pub:" + auth[1]).catch(() => null) : null;
      if (pub && auth[2] === "challenge")
        return Response.json(await challengeStateless(env, auth[1]));
      if (pub && auth[2] === "verify") {
        let body; try { body = await request.json(); }
        catch { return new Response("bad", { status: 400 }); }
        if (body && body.mac) {
          const hasil = await verifyStateless(env, auth[1], body);
          return hasil.ok ? Response.json(hasil)
            : Response.json(hasil, { status: 403 });
        }
        // body tanpa mac = klien lama, teruskan ke DO seperti dulu
        const ulang = new Request(request.url, {
          method: "POST", headers: request.headers,
          body: JSON.stringify(body) });
        const id = env.CHAT_ROOM.idFromName(auth[1]);
        return env.CHAT_ROOM.get(id).fetch(ulang);
      }
      const id = env.CHAT_ROOM.idFromName(auth[1]);
      return env.CHAT_ROOM.get(id).fetch(request);
    }
    const calllog = url.pathname.match(CALLLOG_RE);
    if (calllog) {
      const id = env.CHAT_ROOM.idFromName(calllog[1]);
      return env.CHAT_ROOM.get(id).fetch(request);
    }
    const settings = url.pathname.match(SETTINGS_RE);
    if (settings) {
      const id = env.CHAT_ROOM.idFromName(settings[1]);
      return env.CHAT_ROOM.get(id).fetch(request);
    }
    const sig2 = url.pathname.match(/^\/api\/room\/([a-f0-9]{64})\/sig2$/);
    if (sig2 && env.FOTO) {
      // Relay darurat pas DO kuota habis + token sesi tidak ada. Isinya
      // cuma blob AES-GCM terenkripsi kunci ruangan: server dan orang
      // lain tidak bisa membaca atau memalsukan isinya. Batas ukuran,
      // umur, dan jumlah dijaga di sini.
      const prefix = "sig2/" + sig2[1] + "/";
      if (request.method === "POST") {
        let body; try { body = await request.json(); }
        catch { return new Response("bad", { status: 400 }); }
        if (!body || typeof body.id !== "string" ||
            !/^[A-Za-z0-9-]{4,64}$/.test(body.id) ||
            typeof body.data !== "string" ||
            body.data.length > MAX_PAYLOAD ||
            typeof body.ts !== "number" ||
            Math.abs(Date.now() - body.ts) > 3600000)
          return new Response("bad", { status: 400 });
        await env.FOTO.put(prefix + body.ts + "-" + body.id,
          JSON.stringify(body));
        return Response.json({ ok: true });
      }
      if (request.method === "GET") {
        const sejak = Number(url.searchParams.get("sejak") || 0);
        const daftar = await env.FOTO.list(
          { prefix, limit: 200, startAfter: prefix + sejak + "-~" });
        const kunci = daftar.objects
          .filter((o) => Number(o.key.slice(prefix.length).split("-")[0]) > sejak)
          .slice(-60);
        const keluar = (await Promise.all(kunci.map(async (obj) => {
          const isi = await env.FOTO.get(obj.key);
          return isi ? JSON.parse(await isi.text()) : null;
        }))).filter(Boolean);
        keluar.sort((a, b) => a.ts - b.ts);
        return Response.json({ signals: keluar });
      }
    }
    const sinyal = url.pathname.match(PUSH_RE);
    if (sinyal && sinyal[2] === "sinyal" && env.FOTO) {
      if (!(await cekSesiKv(request, env, sinyal[1])))
        return new Response("forbidden", { status: 403 });
      const prefix = "sig/" + sinyal[1] + "/";
      if (request.method === "POST") {
        let body; try { body = await request.json(); } catch { return new Response("bad", { status: 400 }); }
        if (!body || typeof body.id !== "string" || typeof body.data !== "string" ||
            body.data.length > MAX_PAYLOAD) return new Response("bad", { status: 400 });
        await env.FOTO.put(prefix + (body.ts || Date.now()) + "-" + body.id,
          JSON.stringify(body));
        return Response.json({ ok: true });
      }
      if (request.method === "GET") {
        const sejak = Number(url.searchParams.get("sejak") || 0);
        const daftar = await env.FOTO.list({ prefix, limit: 200, startAfter: prefix + sejak + "-~" });
        const kunci = daftar.objects
          .filter((o) => Number(o.key.slice(prefix.length).split("-")[0]) > sejak)
          .slice(-60);
        const keluar = (await Promise.all(kunci.map(async (obj) => {
          const isi = await env.FOTO.get(obj.key);
          return isi ? JSON.parse(await isi.text()) : null;
        }))).filter(Boolean);
        keluar.sort((a, b) => a.ts - b.ts);
        return Response.json({ signals: keluar });
      }
    }
    const cadangan = url.pathname.match(PUSH_RE);
    if (cadangan && cadangan[2] === "cadangan" && env.FOTO) {
      if (!(await cekSesiKv(request, env, cadangan[1])))
        return new Response("forbidden", { status: 403 });
      const prefix = "fb/" + cadangan[1] + "/";
      if (request.method === "POST") {
        let body; try { body = await request.json(); } catch { return new Response("bad", { status: 400 }); }
        if (!body || typeof body.id !== "string" || typeof body.data !== "string" ||
            body.data.length > MAX_PAYLOAD) return new Response("bad", { status: 400 });
        await env.FOTO.put(prefix + (body.ts || Date.now()) + "-" + body.id,
          JSON.stringify(body));
        return Response.json({ ok: true });
      }
      if (request.method === "GET") {
        const sejak = Number(url.searchParams.get("sejak") || 0);
        const daftar = await env.FOTO.list({ prefix, limit: 200, startAfter: prefix + sejak + "-~" });
        const kunci = daftar.objects
          .filter((o) => Number(o.key.slice(prefix.length).split("-")[0]) > sejak)
          .slice(-60);
        const keluar = (await Promise.all(kunci.map(async (obj) => {
          const isi = await env.FOTO.get(obj.key);
          return isi ? JSON.parse(await isi.text()) : null;
        }))).filter(Boolean);
        keluar.sort((a, b) => a.ts - b.ts);
        return Response.json({ messages: keluar });
      }
    }
    const turn = url.pathname.match(PUSH_RE);
    if (turn && turn[2] === "turn" && request.method === "GET") {
     try {
      if (!(await cekSesiKv(request, env, turn[1])))
        return new Response("forbidden", { status: 403 });
      if (!env.TURN_UID || !env.TURN_SECRET) return Response.json({ iceServers: [] });
      try {
        const res = await fetch(
          "https://rtc.live.cloudflare.com/v1/turn/keys/" +
            String(env.TURN_UID).trim().replace(/^["']|["']$/g, "") + "/credentials/generate-ice-servers",
          { method: "POST",
            headers: { Authorization: "Bearer " + String(env.TURN_SECRET).trim().replace(/^["']|["']$/g, ""),
                       "Content-Type": "application/json" },
            body: JSON.stringify({ ttl: 86400 }) });
        const body = await res.json().catch(() => ({}));
        return Response.json({ iceServers: body.iceServers || [], status: res.status });
      } catch (e) {
        return Response.json({ iceServers: [], error: String(e).slice(0, 120) });
      }
     } catch (e) {
       return Response.json({ iceServers: [], error: "luar:" + String(e).slice(0, 120) });
     }
    }
    const push = url.pathname.match(PUSH_RE);
    if (push && (request.method === "POST" || pathnameTurn(url))) {
      const id = env.CHAT_ROOM.idFromName(push[1]);
      return env.CHAT_ROOM.get(id).fetch(request);
    }
    const blob = url.pathname.match(BLOB_RE);
    if (blob) {
      if (!(await cekSesiKv(request, env, blob[1])))
        return new Response("forbidden", { status: 403 });
      // Foto terenkripsi di browser pengirim. Yang disimpan di R2 hanya
      // ciphertext, server tidak punya kunci untuk membukanya.
      const key = blob[1] + "/" + blob[2];
      if (request.method === "PUT") {
        const len = Number(request.headers.get("Content-Length") || 0);
        if (!len || len > MAX_BLOB) return new Response("too large", { status: 413 });
        if (await env.FOTO.head(key)) return new Response("sudah ada", { status: 409 });
        const daftar = await env.FOTO.list({ prefix: blob[1] + "/", limit: 2000 });
        if (daftar.objects.length >= 2000) return new Response("penyimpanan penuh", { status: 507 });
        await env.FOTO.put(key, request.body, {
          httpMetadata: { contentType: "application/octet-stream" },
        });
        return Response.json({ ok: true });
      }
      if (request.method === "GET") {
        const obj = await env.FOTO.get(key);
        if (!obj) return new Response("not found", { status: 404 });
        return new Response(obj.body, {
          headers: {
            "Content-Type": "application/octet-stream",
            "Cache-Control": "private, max-age=31536000, immutable",
          },
        });
      }
      return new Response("method not allowed", { status: 405 });
    }
    if (url.pathname === "/api/version") {
      return Response.json({ version: env.CF_VERSION ? env.CF_VERSION.id : "dev" });
    }
    if (url.pathname === "/api/health") {
      return Response.json({ ok: true, service: "duan" });
    }
    if (url.pathname === "/api/push-key" && request.method === "GET") {
      // Kunci publik VAPID memang publik: halaman dan service
      // worker membutuhkannya buat berlangganan/daftar ulang.
      // Kosong = pemilik deploy belum mengaktifkan push.
      return Response.json({ publicKey: vapidPublic(env) });
    }
    return env.ASSETS.fetch(request);
  },
};

export class ChatRoom {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.sql = ctx.storage.sql;
    this.sql.exec(
      "CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, ts INTEGER NOT NULL, payload TEXT NOT NULL)"
    );
    this.sql.exec(
      "CREATE TABLE IF NOT EXISTS push_subs (client_id TEXT PRIMARY KEY, sub TEXT NOT NULL, role TEXT)"
    );
    this.sql.exec(
      "CREATE TABLE IF NOT EXISTS pending_call (id INTEGER PRIMARY KEY CHECK (id = 1), ts INTEGER NOT NULL, data TEXT NOT NULL)"
    );
    this.sql.exec(
      "CREATE TABLE IF NOT EXISTS shared_settings (id INTEGER PRIMARY KEY CHECK (id = 1), ts INTEGER NOT NULL, data TEXT NOT NULL)"
    );
    this.sql.exec("CREATE TABLE IF NOT EXISTS room_auth (proof TEXT)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS auth_meta (id INTEGER PRIMARY KEY CHECK (id = 1), public_key TEXT NOT NULL, enrolled_at INTEGER NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS auth_challenges (nonce TEXT PRIMARY KEY, session_id TEXT NOT NULL, mode TEXT NOT NULL, exp INTEGER NOT NULL, dibuat INTEGER NOT NULL, ip TEXT)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS auth_sessions (hash TEXT PRIMARY KEY, exp INTEGER NOT NULL)");
    this.sql.exec(
      "CREATE TABLE IF NOT EXISTS ai_queue (id TEXT PRIMARY KEY, ts INTEGER NOT NULL, prompt TEXT NOT NULL, asker TEXT NOT NULL, status TEXT NOT NULL, answer TEXT, clone TEXT)"
    );
    this.sql.exec(
      "CREATE TABLE IF NOT EXISTS shared_calllog (id INTEGER PRIMARY KEY CHECK (id = 1), ts INTEGER NOT NULL, data TEXT NOT NULL)"
    );
  }

  // Langganan push per perangkat (Thor/Kvasir): baris lama
  // ditambah cap waktu tanpa menghapus apa pun; cap kosong
  // diisi sekarang supaya langganan lama tidak langsung
  // tersapu. Sapu hanya yang lama tidak dipastikan dan lama
  // tidak berhasil dipakai; ruangan/riwayat tidak disentuh.
  siapkanPush() {
    if (this.pushSiap) return;
    this.pushSiap = true;
    for (const kolom of ["role TEXT", "diubah INTEGER",
        "terakhir_berhasil INTEGER", "ganti_n INTEGER", "ganti_jendela INTEGER"])
      try { this.sql.exec("ALTER TABLE push_subs ADD COLUMN " + kolom); } catch {}
    try {
      this.sql.exec("UPDATE push_subs SET diubah = ? WHERE diubah IS NULL",
        Date.now());
    } catch {}
  }
  sapuPush(now = Date.now()) {
    this.siapkanPush();
    const batas = now - 180 * 24 * 3600 * 1000;
    try {
      this.sql.exec(
        "DELETE FROM push_subs WHERE diubah < ? AND " +
        "(terakhir_berhasil IS NULL OR terakhir_berhasil < ?)", batas, batas);
    } catch {}
  }
  async kirimPushBaris(row, payload) {
    let sub = null;
    try { sub = JSON.parse(row.sub); } catch {}
    let status = 0;
    try { status = await sendPush(sub, payload, this.env); } catch { status = 0; }
    if (status === 404 || status === 410) {
      // Hanya perangkat itu yang dibersihkan; perangkat lain
      // dalam ruangan yang sama tetap aktif.
      this.sql.exec("DELETE FROM push_subs WHERE client_id = ?", row.client_id);
    } else if (status >= 200 && status < 300) {
      try {
        this.sql.exec(
          "UPDATE push_subs SET terakhir_berhasil = ? WHERE client_id = ?",
          Date.now(), row.client_id);
      } catch {}
    }
    return status;
  }
  async notifyOthers(fromClient, payload, fromRole) {
    this.sapuPush();
    const rows = this.sql.exec("SELECT client_id, sub, role FROM push_subs").toArray()
      .filter((row) => row.client_id !== fromClient && !(fromRole && row.role === fromRole));
    await Promise.allSettled(rows.map((row) => this.kirimPushBaris(row, payload)));
  }

  enrollDeadline() {
    const v = Number(this.env.ENROLL_DEADLINE_MS || 0);
    return v > 0 ? v : Date.now() + 2 * 3600 * 1000;
  }
  modeAuth() {
    const meta = this.sql.exec("SELECT public_key FROM auth_meta WHERE id = 1").toArray()[0];
    if (meta) return "join";
    return Date.now() < this.enrollDeadline() ? "enroll" : "tutup";
  }
  terbitkanChallenge(ip) {
    const mode = this.modeAuth();
    if (mode === "tutup") return { error: "enroll-tutup" };
    const now = Date.now();
    this.sql.exec("DELETE FROM auth_challenges WHERE exp < ?", now);
    const perIp = this.sql.exec(
      "SELECT COUNT(*) AS n FROM auth_challenges WHERE ip = ? AND dibuat > ?", ip || "", now - 60000).toArray()[0].n;
    const total = this.sql.exec("SELECT COUNT(*) AS n FROM auth_challenges").toArray()[0].n;
    if (perIp >= 20 || total >= 200) return { error: "terlalu-sering", retryAfterMs: 20000 };
    const ttl = Number(this.env.AUTH_NONCE_TTL_MS || 60000);
    const nonce = b64u(crypto.getRandomValues(new Uint8Array(32)));
    const sessionId = b64u(crypto.getRandomValues(new Uint8Array(16)));
    this.sql.exec("INSERT INTO auth_challenges (nonce, session_id, mode, exp, dibuat, ip) VALUES (?, ?, ?, ?, ?, ?)",
      nonce, sessionId, mode, now + ttl, now, ip || "");
    return { mode, nonce, sessionId, exp: now + ttl };
  }
  async verifikasiAuth(body, roomId) {
    if (!body || typeof body.nonce !== "string" || typeof body.sessionId !== "string" ||
        typeof body.sig !== "string") return { ok: false, code: "buruk" };
    // nonce dikonsumsi atomik sebelum verifikasi apa pun: replay pasti gagal
    const row = this.sql.exec(
      "DELETE FROM auth_challenges WHERE nonce = ? RETURNING session_id, mode, exp", body.nonce).toArray()[0];
    if (!row || row.session_id !== body.sessionId || row.exp < Date.now())
      return { ok: false, code: "nonce" };
    let sig;
    try { sig = fromB64u(body.sig); } catch { return { ok: false, code: "sig" }; }
    if (sig.length !== 64) return { ok: false, code: "sig" };
    const meta = this.sql.exec("SELECT public_key FROM auth_meta WHERE id = 1").toArray()[0];
    if (row.mode === "enroll") {
      if (meta) return { ok: false, code: "sudah-enroll" };
      if (Date.now() >= this.enrollDeadline()) return { ok: false, code: "enroll-tutup" };
      // bukti lama hanya buat enrollment sekali ini, sesudah itu dimatikan
      const proof = typeof body.proof === "string" ? body.proof : "";
      if (!/^[a-f0-9]{64}$/.test(proof)) return { ok: false, code: "proof" };
      const lama = this.sql.exec("SELECT proof FROM room_auth LIMIT 1").toArray()[0];
      if (lama && lama.proof !== proof) return { ok: false, code: "proof" };
      let pub;
      try { pub = fromB64u(String(body.pub || "")); } catch { return { ok: false, code: "pub" }; }
      if (pub.length !== 32) return { ok: false, code: "pub" };
      const pesan = new TextEncoder().encode(
        "duan/enroll/v1\n" + roomId + "\n" + body.sessionId + "\n" + body.nonce + "\n" + body.pub);
      const kunci = await crypto.subtle.importKey("raw", pub, { name: "Ed25519" }, false, ["verify"]);
      if (!(await crypto.subtle.verify({ name: "Ed25519" }, kunci, sig, pesan)))
        return { ok: false, code: "sig" };
      this.sql.exec("INSERT OR IGNORE INTO auth_meta (id, public_key, enrolled_at) VALUES (1, ?, ?)",
        body.pub, Date.now());
      const sesudah = this.sql.exec("SELECT public_key FROM auth_meta WHERE id = 1").toArray()[0];
      if (!sesudah || sesudah.public_key !== body.pub) return { ok: false, code: "sudah-enroll" };
      this.sql.exec("DELETE FROM room_auth");
      return { ok: true, enrolled: true, pub: body.pub };
    }
    if (!meta) return { ok: false, code: "belum-enroll" };
    const pesan = new TextEncoder().encode(
      "duan/join/v1\n" + roomId + "\n" + body.sessionId + "\n" + body.nonce);
    const kunci = await crypto.subtle.importKey("raw", fromB64u(meta.public_key),
      { name: "Ed25519" }, false, ["verify"]);
    if (!(await crypto.subtle.verify({ name: "Ed25519" }, kunci, sig, pesan)))
      return { ok: false, code: "sig" };
    return { ok: true, enrolled: false, pub: meta.public_key };
  }
  async buatSesi(roomId) {
    const token = b64u(crypto.getRandomValues(new Uint8Array(32)));
    const hash = await sha256hex(token);
    const exp = Date.now() + SESI_TTL_MS;
    this.sql.exec("DELETE FROM auth_sessions WHERE exp < ?", Date.now());
    this.sql.exec("INSERT OR REPLACE INTO auth_sessions (hash, exp) VALUES (?, ?)", hash, exp);
    if (this.env.CADANGAN) {
      try {
        await this.env.CADANGAN.put("ses:" + roomId + ":" + hash, String(exp),
          { expirationTtl: Math.floor(SESI_TTL_MS / 1000) });
      } catch {}
    }
    return { sessionToken: token, sessionExp: exp };
  }
  async cekSesi(request) {
    const token = request.headers.get("x-session") || "";
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return false;
    const row = this.sql.exec("SELECT exp FROM auth_sessions WHERE hash = ?",
      await sha256hex(token)).toArray()[0];
    return !!row && row.exp > Date.now();
  }

  async fetch(request) {
    const pathname = request ? new URL(request.url).pathname : "";
    const roomId = (pathname.match(/^\/api\/room\/([a-f0-9]{64})\//) || [])[1] || "";
    const ip = request.headers.get("cf-connecting-ip") || "";
    if (request.method === "POST" && pathname.endsWith("/auth/challenge")) {
      const ch = this.terbitkanChallenge(ip);
      return ch.error ? Response.json(ch, { status: ch.error === "terlalu-sering" ? 429 : 403 })
        : Response.json(ch);
    }
    if (request.method === "POST" && pathname.endsWith("/auth/verify")) {
      let body; try { body = await request.json(); } catch { return new Response("bad", { status: 400 }); }
      const hasil = await this.verifikasiAuth(body, roomId);
      if (!hasil.ok) return Response.json(hasil, { status: 403 });
      if (hasil.pub && this.env.CADANGAN) {
        try { await this.env.CADANGAN.put("pub:" + roomId, hasil.pub); }
        catch {}
      }
      return Response.json({ ok: true, enrolled: hasil.enrolled, ...(await this.buatSesi(roomId)) });
    }
    const upgradeWs = request.headers.get("Upgrade") === "websocket";
    if (pathname.includes("/authcheck")) {
      return (await this.cekSesi(request)) ? Response.json({ ok: true })
        : new Response("forbidden", { status: 403 });
    }
    if (!upgradeWs && !(await this.cekSesi(request))) {
      return new Response("forbidden", { status: 403 });
    }
    if (request && (pathname.endsWith("/settings") || pathname.endsWith("/calllog"))) {
      const table = pathname.endsWith("/calllog") ? "shared_calllog" : "shared_settings";
      if (request.method === "GET") {
        const row = this.sql.exec("SELECT ts, data FROM " + table + " WHERE id = 1").toArray()[0];
        return Response.json(row ? { ts: row.ts, data: row.data } : { ts: 0, data: null });
      }
      if (request.method === "PUT") {
        let body; try { body = await request.json(); } catch { return new Response("bad", { status: 400 }); }
        if (!body || typeof body.data !== "string" || body.data.length > 240000) {
          return new Response("bad", { status: 400 });
        }
        const ts = Math.min(Number.isFinite(body.ts) ? Math.trunc(body.ts) : Date.now(), Date.now() + 60000);
        const existing = this.sql.exec("SELECT ts FROM " + table + " WHERE id = 1").toArray()[0];
        if (existing && ts < existing.ts) return Response.json({ ok: false, ts: existing.ts }, { status: 409 });
        this.sql.exec("INSERT OR REPLACE INTO " + table + " (id, ts, data) VALUES (1, ?, ?)", ts, body.data);
        return Response.json({ ok: true, ts });
      }
      return new Response("method not allowed", { status: 405 });
    }
    if (request && request.method === "POST" && pathname.endsWith("/msg")) {
      let body; try { body = await request.json(); } catch { return new Response("bad", { status: 400 }); }
      if (!body || typeof body.id !== "string" || !body.id || body.id.length > 80 ||
          typeof body.data !== "string" || body.data.length > MAX_PAYLOAD)
        return new Response("bad", { status: 400 });
      const ts = Math.min(Number.isFinite(body.ts) ? Math.trunc(body.ts) : Date.now(), Date.now() + 60000);
      this.sql.exec("INSERT OR IGNORE INTO messages (id, ts, payload) VALUES (?, ?, ?)",
        body.id, ts, body.data);
      this.sql.exec(
        "DELETE FROM messages WHERE id IN (SELECT id FROM messages ORDER BY ts DESC LIMIT -1 OFFSET 1000)");
      for (const peer of this.ctx.getWebSockets()) {
        if ((peer.deserializeAttachment() || {}).authed)
          try { peer.send(JSON.stringify({ type: "msg", id: body.id, ts, data: body.data })); } catch {}
      }
      this.ctx.waitUntil(this.notifyOthers(body.from, {
        title: (typeof body.fromName === "string" && body.fromName.slice(0, 40)) || "Duan",
        body: "mengirim chat baru buatmu",
      }, body.role));
      return Response.json({ ok: true });
    }
    if (request && request.method === "POST" && pathname.endsWith("/push-test")) {
      let body; try { body = await request.json(); } catch { body = {}; }
      const role = ["aku", "pasangan"].includes(body && body.role) ? body.role : null;
      this.sapuPush();
      const rows = this.sql.exec("SELECT client_id, sub, role FROM push_subs").toArray()
        .filter((row) => !role || row.role === role);
      const hasil = await Promise.allSettled(rows.map((row) =>
        this.kirimPushBaris(row, {
          title: "Duan",
          body: "Ini contoh notifikasi. Chat dan panggilan dari dia bakal muncul kayak gini.",
        })));
      const terkirim = hasil.filter((h) => h.status === "fulfilled" &&
        h.value >= 200 && h.value < 300).length;
      return Response.json({ ok: true, terkirim, total: rows.length });
    }
    if (request && request.method === "POST") {
      let body; try { body = await request.json(); } catch { return new Response("bad", { status: 400 }); }
      if (body && typeof body.clientId === "string" && body.subscription && body.subscription.endpoint) {
        const subMasuk = body.subscription;
        let host = "";
        try { const u = new URL(subMasuk.endpoint); if (u.protocol === "https:") host = u.hostname; } catch {}
        const resmi = ["fcm.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com"]
          .includes(host) || host.endsWith(".notify.windows.com");
        if (!resmi) return new Response("endpoint ditolak", { status: 400 });
        // Bentuk langganan divalidasi dan dinormalkan ke medan
        // yang sama seperti sebelumnya; tidak ada isi pesan.
        const kunci = subMasuk.keys || {};
        if (typeof subMasuk.endpoint !== "string" || subMasuk.endpoint.length > 2048 ||
            typeof kunci.p256dh !== "string" || kunci.p256dh.length > 200 ||
            typeof kunci.auth !== "string" || kunci.auth.length > 100)
          return new Response("langganan ditolak", { status: 400 });
        const sub = { endpoint: subMasuk.endpoint,
          expirationTime: typeof subMasuk.expirationTime === "number"
            ? subMasuk.expirationTime : null,
          keys: { p256dh: kunci.p256dh, auth: kunci.auth } };
        const cid = body.clientId.slice(0, 80);
        const role = ["aku", "pasangan"].includes(body.role) ? body.role : null;
        const now = Date.now();
        this.sapuPush(now);
        const semua = this.sql.exec(
          "SELECT client_id, sub, role, diubah, terakhir_berhasil, ganti_n, ganti_jendela FROM push_subs")
          .toArray();
        const punya = semua.find((r) => r.client_id === cid) || null;
        let endpointLama = "";
        if (punya) { try { endpointLama = JSON.parse(punya.sub).endpoint || ""; } catch {} }
        // Dedupe per endpoint: perangkat yang sama daftar ulang
        // dengan clientId baru tidak menumpuk baris ganda.
        for (const r of semua) {
          if (r.client_id === cid) continue;
          let ep = "";
          try { ep = JSON.parse(r.sub).endpoint || ""; } catch {}
          if (ep && ep === sub.endpoint)
            this.sql.exec("DELETE FROM push_subs WHERE client_id = ?", r.client_id);
        }
        // Batas laju ganti endpoint per perangkat: daftar ulang
        // endpoint yang sama selalu boleh (idempoten), ganti
        // endpoint dibatasi 10 kali per jam.
        let gantiN = punya && punya.ganti_jendela && now - punya.ganti_jendela < 3600000
          ? Number(punya.ganti_n) || 0 : 0;
        const gantiJendela = gantiN > 0 ? punya.ganti_jendela : now;
        if (punya && endpointLama && endpointLama !== sub.endpoint) {
          if (gantiN >= 10)
            return Response.json({ ok: false, code: "terlalu-sering" },
              { status: 429 });
          gantiN++;
        }
        if (!punya) {
          // Anti banjir: maks 10 langganan per peserta, 20 per
          // ruangan. Penuh: yang tertua dan sudah lama tidak
          // dipastikan (>30 hari) dicabut dulu; kalau semua
          // masih segar, pendaftaran ditolak apa adanya.
          const sisa = this.sql.exec(
            "SELECT client_id, role, diubah FROM push_subs").toArray();
          const seRole = role ? sisa.filter((r) => r.role === role) : [];
          if (seRole.length >= 10 || sisa.length >= 20) {
            const calon = (seRole.length >= 10 ? seRole : sisa)
              .filter((r) => !r.diubah || r.diubah < now - 30 * 24 * 3600 * 1000)
              .sort((a, b) => (a.diubah || 0) - (b.diubah || 0))[0];
            if (!calon) return new Response("penuh", { status: 409 });
            this.sql.exec("DELETE FROM push_subs WHERE client_id = ?",
              calon.client_id);
          }
        }
        this.sql.exec(
          "INSERT OR REPLACE INTO push_subs " +
          "(client_id, sub, role, diubah, terakhir_berhasil, ganti_n, ganti_jendela) " +
          "VALUES (?, ?, ?, ?, ?, ?, ?)",
          cid, JSON.stringify(sub), role, now,
          punya ? punya.terakhir_berhasil || null : null, gantiN, gantiJendela);
        return Response.json({ ok: true });
      }
      return new Response("bad", { status: 400 });
    }
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ joinedAt: Date.now(), sent: [], authed: false, roomId, ip });
    const ch = this.terbitkanChallenge(ip);
    if (ch.error) {
      try { server.send(JSON.stringify({ type: "auth-error", code: ch.error, retryAfterMs: ch.retryAfterMs || 0 })); } catch {}
      try { server.close(4403, ch.error); } catch {}
    } else {
      server.send(JSON.stringify({ type: "auth-challenge", ...ch }));
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  broadcastPresence(kecuali) {
    const semua = this.ctx.getWebSockets().filter((x) => x !== kecuali &&
      (x.deserializeAttachment() || {}).authed);
    const count = semua.length;
    for (const ws of semua) {
      try { ws.send(JSON.stringify({ type: "presence", count })); } catch {}
    }
  }

  async webSocketMessage(ws, raw) {
    if (typeof raw !== "string" || raw.length > MAX_PAYLOAD) return;
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    const att0 = ws.deserializeAttachment() || {};
    if (msg && msg.type === "auth") {
      if (att0.authed) return;
      const hasil = await this.verifikasiAuth(msg, att0.roomId || "");
      if (!hasil.ok) {
        try { ws.send(JSON.stringify({ type: "auth-error", code: hasil.code })); } catch {}
        if (hasil.code === "sudah-enroll" || hasil.code === "belum-enroll") {
          const ch = this.terbitkanChallenge(att0.ip || "");
          if (!ch.error) {
            try { ws.send(JSON.stringify({ type: "auth-challenge", ...ch })); } catch {}
            return;
          }
        }
        try { ws.close(4403, hasil.code); } catch {}
        return;
      }
      att0.authed = true;
      ws.serializeAttachment(att0);
      if (hasil.pub && this.env.CADANGAN) {
        try { await this.env.CADANGAN.put(
          "pub:" + (att0.roomId || ""), hasil.pub); } catch {}
      }
      const sesi = await this.buatSesi(att0.roomId || "");
      try { ws.send(JSON.stringify({ type: "auth-ok", enrolled: hasil.enrolled, ...sesi })); } catch {}
      const rows = this.sql
        .exec("SELECT id, ts, payload FROM messages ORDER BY ts DESC, id DESC LIMIT 1000")
        .toArray().reverse();
      try { ws.send(JSON.stringify({ type: "history", messages: rows })); } catch {}
      const pending = this.sql.exec("SELECT ts, data FROM pending_call WHERE id = 1").toArray()[0];
      if (pending && Date.now() - pending.ts < 45000) {
        try { ws.send(JSON.stringify({ type: "signal", data: pending.data })); } catch {}
      } else if (pending) {
        this.sql.exec("DELETE FROM pending_call WHERE id = 1");
      }
      this.broadcastPresence();
      return;
    }
    if (!att0.authed) return;
    if (!msg || typeof msg.data !== "string" || msg.data.length > MAX_PAYLOAD) return;

    if (msg.type === "signal") {
      if (msg.hint === "call-offer") {
        this.sql.exec("INSERT OR REPLACE INTO pending_call (id, ts, data) VALUES (1, ?, ?)", Date.now(), msg.data);
        this.ctx.waitUntil(this.notifyOthers(msg.from, {
          title: "📞 Panggilan masuk",
          body: ((typeof msg.fromName === "string" && msg.fromName.slice(0, 40)) || "Dia") +
                " meneleponmu. Ketuk buat menjawab.",
          call: true,
        }, msg.role));
      } else if (msg.hint === "call-end" || msg.hint === "call-reject") {
        this.sql.exec("DELETE FROM pending_call WHERE id = 1");
      }
      for (const peer of this.ctx.getWebSockets()) {
        if (peer !== ws && (peer.deserializeAttachment() || {}).authed) {
          try { peer.send(JSON.stringify({ type: "signal", data: msg.data })); } catch {}
        }
      }
      return;
    }

    if (msg.type !== "msg") return;
    if (typeof msg.id !== "string" || !msg.id || msg.id.length > 80) return;
    const ts = Math.min(Number.isFinite(msg.ts) ? Math.trunc(msg.ts) : Date.now(), Date.now() + 60000);

    // Batas kasar anti spam: 90 pesan per menit per koneksi.
    const att = ws.deserializeAttachment() || { sent: [] };
    const now = Date.now();
    att.sent = (att.sent || []).filter((t) => now - t < 60000);
    if (att.sent.length >= 90) {
      try { ws.send(JSON.stringify({ type: "error", code: "rate", id: msg.id })); } catch {}
      return;
    }
    att.sent.push(now);
    ws.serializeAttachment(att);

    this.sql.exec(
      "INSERT OR IGNORE INTO messages (id, ts, payload) VALUES (?, ?, ?)",
      msg.id, ts, msg.data
    );
    // Simpan 1000 pesan terakhir per ruangan.
    this.sql.exec(
      "DELETE FROM messages WHERE id IN (SELECT id FROM messages ORDER BY ts DESC LIMIT -1 OFFSET 1000)"
    );

    try { ws.send(JSON.stringify({ type: "ack", id: msg.id })); } catch {}
    const kindText = { foto: "mengirim foto buatmu", vn: "mengirim voice note buatmu",
                       stiker: "mengirim stiker buatmu", teks: "mengirim chat baru buatmu" }[msg.hint] || "mengirim chat baru buatmu";
    this.ctx.waitUntil(this.notifyOthers(msg.from, {
      title: (typeof msg.fromName === "string" && msg.fromName.slice(0, 40)) || "Duan",
      body: kindText + " buatmu",
    }, msg.role));
    for (const peer of this.ctx.getWebSockets()) {
      if (peer !== ws && (peer.deserializeAttachment() || {}).authed) {
        try {
          peer.send(JSON.stringify({ type: "msg", id: msg.id, ts, data: msg.data }));
        } catch {}
      }
    }
  }

  async webSocketClose(ws) { this.broadcastPresence(ws); }
  async webSocketError(ws) { this.broadcastPresence(ws); }
}
