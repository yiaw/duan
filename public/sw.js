importScripts("auth-ed25519.js");
/* jam-tenang-sw-mulai */
// Salinan logika jam tenang halaman: pengaturan per perangkat di
// IndexedDB duan-sw kunci "jamTenang", disinkronkan halaman tiap
// berubah. Nilai rusak/tidak ada = berbunyi, bukan membisu.
function jamTenangAktifSw(cfg, now) {
  if (!cfg || typeof cfg !== "object" || cfg.aktif !== true) return false;
  const menit = (jam) => {
    const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(typeof jam === "string" ? jam : "");
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  };
  const mulai = menit(cfg.mulai), selesai = menit(cfg.selesai);
  if (mulai === null || selesai === null || mulai === selesai) return false;
  for (const geser of [-1, 0]) {
    const awal = new Date(now);
    awal.setDate(awal.getDate() + geser);
    awal.setHours(Math.floor(mulai / 60), mulai % 60, 0, 0);
    const akhir = new Date(awal);
    if (selesai < mulai) akhir.setDate(akhir.getDate() + 1);
    akhir.setHours(Math.floor(selesai / 60), selesai % 60, 0, 0);
    if (awal.getTime() <= now && now < akhir.getTime())
      return !(typeof cfg.lewatiSampai === "number" && cfg.lewatiSampai >= akhir.getTime());
  }
  return false;
}
/* jam-tenang-sw-selesai */
/* sembunyi-notif-sw-mulai */
// Payload push generik penuh (Odin+Saga 29 Des 07.01): server
// hanya mengirim penanda {type:"message"|"call"|"test",v:1},
// tanpa nama pengirim/penelepon, isi, jenis pesan, atau
// ruangan. Service worker tidak percaya medan tampilan payload
// sama sekali: payload lama yang masih membawa title/body/nama
// digenerikkan di sini juga, jadi teks notifikasi selalu tetap
// dari kode lokal. Panggilan lama dikenali hanya dari
// call===true persis (boolean); nilai truthy lain bukan
// panggilan. Bisu ruangan, PIN, sembunyi isi, jam tenang, dan
// blokir pasangan tetap mengatur bunyi/getar/aksi seperti
// sebelumnya; teksnya kini generik dalam semua keadaan.
function jenisPushSw(data) {
  if (data && (data.type === "call" || data.call === true)) return "call";
  if (data && data.type === "test") return "test";
  return "message";
}
function teksPushSw(data, sembunyi, blokir, pin, bisu, gagalBaca) {
  if (blokir === true) return { title: "Duan", body: "Ada pesan baru buatmu" };
  const jenis = jenisPushSw(data);
  if (jenis === "call")
    return { title: "Panggilan masuk Duan",
             body: "Buka Duan untuk melihat penelepon." };
  if (jenis === "test") return { title: "Duan", body: "Tes notifikasi Duan" };
  return { title: "Duan", body: "Ada pesan baru buatmu" };
}
function bisuPushAktifSw(bisu, now) {
  if (!bisu || typeof bisu !== "object") return false;
  return bisu.until === "selalu" ||
    (typeof bisu.until === "number" && bisu.until > now);
}
/* sembunyi-notif-sw-selesai */
/* tag-notif-sw-mulai */
// Tag notifikasi stabil tanpa timestamp (Odin+Saga 29 Des
// 08.01): chat berdering dan chat senyap kelas tag terpisah
// supaya yang senyap tidak menimpa yang berdering dan
// sebaliknya; panggilan dan tes tag sendiri, tidak saling
// menimpa chat. Senyap mengikuti logika diam yang sudah ada:
// jam tenang, bisu ruangan, gagal baca pengaturan, atau
// pasangan diblokir. PIN dan sembunyi isi hanya mengubah
// teks/aksi, bukan bunyi, jadi tetap kelas berdering dengan
// teks generik. Renotify chat mati (Hermes): pesan pertama
// berdering, pengganti bertag sama diam sampai notifikasi
// dibuka/disingkirkan, jadi ledakan pesan tidak menggetar
// berulang; panggilan dan tes tetap renotify karena mendesak
// / memang buat membuktikan bunyi. Chat berdering berikutnya
// menutup chat senyap lama yang basi (Ve); chat senyap tidak
// pernah menyentuh yang berdering.
function rencanaNotifSw(jenis, tenang, bisu, gagalBaca, blokir) {
  const panggilan = jenis === "call";
  const diam = !panggilan && (tenang === true || bisu === true || gagalBaca === true);
  const senyap = diam || blokir === true;
  const tag = panggilan ? "duan-call" : jenis === "test" ? "duan-test"
    : senyap ? "duan-chat-silent" : "duan-chat-alert";
  return { tag, diam, senyap, silent: senyap,
    renotify: jenis === "message" ? false : !senyap,
    tutupTag: jenis === "message" && !senyap ? "duan-chat-silent" : null };
}
// Sisa tag chat lama bertimestamp ("duan-chat-<angka>") dari
// versi sebelum tag stabil; tag baru tidak ikut tertutup.
function tagChatLamaSw(tag) {
  return /^duan-chat-\d+$/.test(typeof tag === "string" ? tag : "");
}
// Tag chat stabil yang dibersihkan saat ruangan terlihat;
// panggilan dan tes tidak pernah ikut tertutup.
function tagChatBersihSw(tag) {
  return tag === "duan-chat-alert" || tag === "duan-chat-silent";
}
/* tag-notif-sw-selesai */
// Notifikasi push Duan: pesan baru dan panggilan masuk saat halaman tertutup.
// Selama jam tenang, push pesan tetap ditampilkan (push memang
// wajib menampilkan notifikasi) tetapi diam tanpa getar; panggilan
// tetap berdering penuh.
self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data.json() || {}; } catch {}
  const jenis = jenisPushSw(data);
  const panggilan = jenis === "call";
  event.waitUntil((async () => {
    let tenang = false, sembunyi = false, blokir = false;
    let pin = false, bisu = false, gagalBaca = false;
    try { blokir = await bacaKvSw("blokirPasangan"); } catch { gagalBaca = true; }
    if (!panggilan) {
      try { tenang = jamTenangAktifSw(await bacaKvSw("jamTenang"), Date.now()); }
      catch { gagalBaca = true; }
      try { sembunyi = await bacaKvSw("sembunyiIsiNotifikasi"); }
      catch { gagalBaca = true; }
      try { pin = await bacaKvSw("pinTerkunci"); } catch { gagalBaca = true; }
      try { bisu = bisuPushAktifSw(await bacaKvSw("bisuRuangan"), Date.now()); }
      catch { gagalBaca = true; }
    }
    const teks = teksPushSw(data, sembunyi, blokir, pin, bisu, gagalBaca);
    const rencana = rencanaNotifSw(jenis, tenang, bisu, gagalBaca, blokir);
    const diam = rencana.diam;
    await self.registration.showNotification(teks.title, {
      body: teks.body,
      icon: "icon-192.png",
      badge: "icon-192.png",
      tag: rencana.tag,
      renotify: rencana.renotify,
      silent: rencana.silent,
      requireInteraction: panggilan && blokir !== true,
      vibrate: blokir === true ? undefined : panggilan ? [600, 200, 600, 200, 600, 200, 600] : diam ? undefined : [250, 100, 250],
      actions: blokir === true || jenis === "test" ||
          (pin === true && !panggilan) ? []
        : panggilan
        ? [{ action: "jawab", title: "Jawab" }, { action: "tolak", title: "Tolak" }]
        : [{ action: "balas", title: "Balas" }, { action: "cepat-love", title: "❤️" },
           { action: "cepat-iya", title: "iya" }],
      // Data notifikasi sengaja tanpa ID pesan/ruangan (Syn):
      // tag stabil menimpa notifikasi lama, jadi aksi balas/
      // cepat tidak boleh terikat pesan lama. Balas membuka
      // aplikasi ke kolom ketik, cepat mengirim pesan baru di
      // ruangan sesi saat klik, bukan kutipan pesan tertentu.
      data: { url: self.registration.scope, call: panggilan },
    });
    if (rencana.tutupTag) {
      try {
        const basi = await self.registration.getNotifications({ tag: rencana.tutupTag });
        for (const n of basi) n.close();
      } catch {}
    }
  })());
});
let balasCepatJalan = false;
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || self.registration.scope;
  const aksi = event.action || "buka";
  if (aksi.startsWith("cepat-")) {
    // Ketuk dobel selagi kirim pertama jalan tidak mengirim dua
    // kali; notifikasi chat kini cuma satu bertag stabil.
    if (balasCepatJalan) return;
    balasCepatJalan = true;
    const teks = aksi === "cepat-love" ? "❤️" : "iya";
    event.waitUntil(kirimBalasCepat(teks)
      .catch(() => {}).finally(() => { balasCepatJalan = false; }));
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
// Halaman meminta pembersihan notifikasi chat saat ruangan
// terlihat (Magni): jalur cadangan bila halaman tidak bisa
// membaca daftar notifikasi sendiri. Hanya tag chat stabil
// yang ditutup; panggilan dan tes utuh. PIN terkunci dicek
// ulang di sini, jadi permintaan dari layar kunci tidak
// membersihkan apa pun.
self.addEventListener("message", (event) => {
  if (!event.data || event.data.type !== "bersihkan-notif-chat") return;
  event.waitUntil((async () => {
    const pin = await bacaKvSw("pinTerkunci").catch(() => null);
    if (pin === true) return;
    try {
      const semua = await self.registration.getNotifications();
      for (const n of semua) if (tagChatBersihSw(n.tag)) n.close();
    } catch {}
  })());
});

const CACHE = "duan-shell-v8";
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) =>
    c.addAll(["index.html", "auth-ed25519.js", "icon-192.png", "icon-512.png", "icon-192.png", "manifest.webmanifest"])));
  self.skipWaiting();
});
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    const ks = await caches.keys();
    await Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    // Bersihkan sisa notifikasi chat bertag timestamp dari
    // versi lama (Lodurr); tag stabil baru, panggilan, dan
    // tes tidak disentuh.
    try {
      const semua = await self.registration.getNotifications();
      for (const n of semua) if (tagChatLamaSw(n.tag)) n.close();
    } catch {}
    await self.clients.claim();
  })());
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
function bacaKvSw(kunci) {
  // Gagal baca ditolak (reject), beda dari kunci belum ada yang
  // hasilnya null: pemanggil push memilih senyap generik saat
  // preferensi tidak terbaca, bukan menganggapnya mati.
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("duan-sw", 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains("kv")) req.result.createObjectStore("kv");
    };
    req.onsuccess = () => {
      const get = req.result.transaction("kv").objectStore("kv").get(kunci);
      get.onsuccess = () => resolve(get.result || null);
      get.onerror = () => reject(get.error || new Error("baca kv gagal"));
    };
    req.onerror = () => reject(req.error || new Error("buka kv gagal"));
  });
}
function tulisKvSw(kunci, nilai) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("duan-sw", 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains("kv")) req.result.createObjectStore("kv");
    };
    req.onsuccess = () => {
      const tx = req.result.transaction("kv", "readwrite");
      tx.objectStore("kv").put(nilai, kunci);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error("tulis kv gagal"));
    };
    req.onerror = () => reject(req.error || new Error("buka kv gagal"));
  });
}
function bacaSesiSw() { return bacaKvSw("sesi").catch(() => null); }
async function ambilTokenSw(sesi) {
  let token = sesi.sessionToken || "";
  if (token && (sesi.sessionExp || 0) >= Date.now() + 60000) return token;
  token = "";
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
  return token;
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
  const token = await ambilTokenSw(sesi);
  if (!token) return;
  await fetch("/api/room/" + sesi.roomId + "/msg", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-session": token },
    body: JSON.stringify({ id, ts, from: sesi.clientId, role: sesi.role,
      data: bytesB64url(out) }),
  });
}

// Langganan push kedaluwarsa/berubah (Magni): daftar ulang
// sekali memakai kunci aplikasi yang sama, tanpa membuka
// halaman dan tanpa meminta izin baru. Izin dicabut, jaringan
// mati, atau server menolak = penanda tertunda ditulis dan
// halaman menyelaraskan statusnya jujur saat dibuka; langganan
// lama di server hanya terganti sesudah yang baru diterima.
// Selama PIN terkunci pendaftaran ditunda sampai kunci dibuka.
// Bisu ruangan/jam tenang tidak disentuh. Tanpa AI.
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil((async () => {
    const kabari = async (type) => {
      try {
        const wins = await clients.matchAll({ type: "window", includeUncontrolled: true });
        for (const win of wins) win.postMessage({ type });
      } catch {}
    };
    try {
      const pin = await bacaKvSw("pinTerkunci").catch(() => null);
      if (pin === true) {
        await tulisKvSw("pushPerluSembuh", true).catch(() => {});
        return;
      }
      const sesi = await bacaSesiSw();
      if (!sesi || !sesi.roomId || !sesi.clientId)
        throw new Error("sesi belum ada");
      let sub = event.newSubscription || null;
      if (!sub) {
        let kunci = event.oldSubscription && event.oldSubscription.options
          ? event.oldSubscription.options.applicationServerKey : null;
        if (!kunci) {
          const tersimpan = await bacaKvSw("pushKunci").catch(() => null);
          if (typeof tersimpan === "string" && tersimpan)
            kunci = b64urlBytes(tersimpan);
        }
        if (!kunci) {
          const res = await fetch("/api/push-key");
          const data = res.ok ? await res.json().catch(() => ({})) : {};
          if (typeof data.publicKey === "string" && data.publicKey)
            kunci = b64urlBytes(data.publicKey);
        }
        if (!kunci) throw new Error("kunci push tidak ada");
        sub = await self.registration.pushManager.subscribe({
          userVisibleOnly: true, applicationServerKey: kunci,
        });
      }
      const token = await ambilTokenSw(sesi);
      if (!token) throw new Error("sesi tidak terbukti");
      const res = await fetch("/api/room/" + sesi.roomId + "/push", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-session": token },
        body: JSON.stringify({ clientId: sesi.clientId, role: sesi.role,
          subscription: sub.toJSON() }),
      });
      if (!res.ok) throw new Error("server menolak " + res.status);
      await tulisKvSw("pushSembuh",
        { endpoint: sub.endpoint, pada: Date.now(), roomId: sesi.roomId });
      await tulisKvSw("pushPerluSembuh", false);
      await kabari("push-sembuh");
    } catch {
      await tulisKvSw("pushPerluSembuh", true).catch(() => {});
      await tulisKvSw("pushGagalPada", Date.now()).catch(() => {});
      await kabari("push-perlu-sembuh");
    }
  })());
});
