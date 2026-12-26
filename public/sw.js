importScripts("auth-ed25519.js");
// Notifikasi push Duan: pesan baru dan panggilan masuk saat halaman tertutup.
self.addEventListener("push", (event) => {
  let data = { title: "Duan", body: "Ada pesan baru buatmu" };
  try { data = { ...data, ...event.data.json() }; } catch {}
  event.waitUntil(self.registration.showNotification(data.title, {
    body: data.body,
    icon: "icon-192.png",
    badge: "icon-192.png",
    tag: data.call ? "duan-call" : "duan-chat-" + Date.now(),
    renotify: true,
    requireInteraction: !!data.call,
    vibrate: data.call ? [600, 200, 600, 200, 600, 200, 600] : [250, 100, 250],
    actions: data.call
      ? [{ action: "jawab", title: "Jawab" }, { action: "tolak", title: "Tolak" }]
      : [{ action: "balas", title: "Balas" }, { action: "cepat-love", title: "❤️" },
         { action: "cepat-iya", title: "iya" }],
    data: { url: self.registration.scope, call: !!data.call },
  }));
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || self.registration.scope;
  const aksi = event.action || "buka";
  if (aksi.startsWith("cepat-")) {
    const teks = aksi === "cepat-love" ? "❤️" : "iya";
    event.waitUntil(kirimBalasCepat(teks));
    return;
  }
  event.waitUntil((async () => {
    const wins = await clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const win of wins) {
      if (win.url.startsWith(url)) {
        await win.focus();
        win.postMessage({ type: "notif-aksi", aksi });
        return;
      }
    }
    await clients.openWindow(url + "#aksi=" + aksi);
  })());
});

// Aplikasi terpasang (PWA): halaman selalu ambil versi terbaru dari jaringan,
// aset statis dari cache biar buka cepat. API dan websocket tidak disentuh.
const CACHE = "duan-shell-v6";
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) =>
    c.addAll(["index.html", "auth-ed25519.js", "icon-192.png", "icon-512.png", "icon-192.png", "manifest.webmanifest"])));
  self.skipWaiting();
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) =>
    Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.pathname.startsWith("/api/")) return;
  if (e.request.mode === "navigate") {
    e.respondWith(fetch(e.request).catch(() => caches.match("index.html")));
    return;
  }
  e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(e.request, copy));
    return res;
  })));
});

// Balas cepat dari notifikasi: enkripsi pakai kunci ruangan dari IndexedDB,
// kirim ke server tanpa buka aplikasi.
function b64urlBytes(str) {
  const b = atob(str.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}
function bytesB64url(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 8192)
    bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function bacaSesiSw() {
  return new Promise((resolve) => {
    const req = indexedDB.open("duan-sw", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("kv");
    req.onsuccess = () => {
      const get = req.result.transaction("kv").objectStore("kv").get("sesi");
      get.onsuccess = () => resolve(get.result || null);
      get.onerror = () => resolve(null);
    };
    req.onerror = () => resolve(null);
  });
}
async function kirimBalasCepat(teks) {
  const sesi = await bacaSesiSw();
  if (!sesi) return;
  const key = await crypto.subtle.importKey("raw", b64urlBytes(sesi.key), "AES-GCM", false, ["encrypt"]);
  const id = "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const ts = Date.now();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key,
    new TextEncoder().encode(JSON.stringify(
      { kind: "chat", id, from: sesi.clientId, name: sesi.name, text: teks, ts }))));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv); out.set(ct, 12);
  let token = sesi.sessionToken || "";
  if (!token || (sesi.sessionExp || 0) < Date.now() + 60000) {
    // sesi kedaluwarsa: challenge nonce sekali pakai, tanda tangan Ed25519
    try {
      const penanda = await DuanAuth.buatPenanda(b64urlBytes(sesi.key), sesi.roomId);
      for (let coba = 0; coba < 2 && !token; coba++) {
        const rc = await fetch("/api/room/" + sesi.roomId + "/auth/challenge", { method: "POST" });
        const ch = await rc.json().catch(() => ({}));
        if (!rc.ok) break;
        const pesan = ch.mode === "enroll"
          ? "duan/enroll/v1\n" + sesi.roomId + "\n" + ch.sessionId + "\n" + ch.nonce + "\n" + penanda.pubB64u
          : "duan/join/v1\n" + sesi.roomId + "\n" + ch.sessionId + "\n" + ch.nonce;
        const body = { nonce: ch.nonce, sessionId: ch.sessionId,
          sig: await penanda.sign(new TextEncoder().encode(pesan)) };
        if (ch.mode === "enroll") {
          body.pub = penanda.pubB64u;
          const gabung = new Uint8Array([...b64urlBytes(sesi.key),
            ...new TextEncoder().encode(sesi.roomId)]);
          const h = await crypto.subtle.digest("SHA-256", gabung);
          body.proof = [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
        }
        const rv = await fetch("/api/room/" + sesi.roomId + "/auth/verify", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const hasil = await rv.json().catch(() => ({}));
        if (rv.ok && hasil.sessionToken) token = hasil.sessionToken;
        else if (hasil.code !== "sudah-enroll" && hasil.code !== "belum-enroll") break;
      }
    } catch {}
  }
  if (!token) return;
  await fetch("/api/room/" + sesi.roomId + "/msg", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-session": token },
    body: JSON.stringify({ id, ts, from: sesi.clientId, role: sesi.role,
      fromName: sesi.name, hint: "teks", data: bytesB64url(out) }),
  });
}
