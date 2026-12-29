// Harness logika kunci ZIP lintas tab + batas entri galeri.
// Menjalankan potongan asli public/index.html di antara penanda
// GALERIZIP-MULAI/SELESAI, bukan salinan logikanya.
// Jalan: node --test tests/galeri-zip-kunci.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
const mulai = html.indexOf("/* GALERIZIP-MULAI */");
const selesai = html.indexOf("/* GALERIZIP-SELESAI */");
assert.ok(mulai >= 0 && selesai > mulai, "penanda GALERIZIP tidak ketemu");
const kode = html.slice(mulai, selesai);
const api = new Function("sanitasiNamaBerkas", kode + `
  return { ZIP_MAKS_BERKAS, ZIP_MAKS_BYTE, ZIP_BATAS_ENTRI_FORMAT,
    KUNCI_ZIP_NAMA, KUNCI_ZIP_LEASE_MS, PESAN_ZIP_TAB_LAIN,
    zipJumlahEntriSah, parseLeaseZip, leaseZipAktif,
    ambilKunciZipGlobal, rencanaBagianZip, buatZipBlob };`)(
  (n) => String(n).replace(/[\\/]/g, "_"));

const tidur = (ms) => new Promise((r) => setTimeout(r, ms));

function storagePalsu() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    _m: m,
  };
}

// Web Locks palsu: eksklusif + ifAvailable, satu pemegang saja.
function locksPalsu() {
  let pemegang = false;
  return {
    async request(nama, opsi, cb) {
      assert.equal(opsi.mode, "exclusive");
      assert.equal(opsi.ifAvailable, true);
      if (pemegang) return cb(null);
      pemegang = true;
      try { return await cb({ name: nama }); }
      finally { pemegang = false; }
    },
  };
}

test("batas entri eksplisit 200, jauh di bawah ZIP64", () => {
  assert.equal(api.ZIP_MAKS_BERKAS, 200);
  assert.equal(api.ZIP_BATAS_ENTRI_FORMAT, 65535);
  assert.ok(api.ZIP_MAKS_BERKAS < api.ZIP_BATAS_ENTRI_FORMAT / 100);
  assert.equal(api.zipJumlahEntriSah(199), true);
  assert.equal(api.zipJumlahEntriSah(200), true);
  assert.equal(api.zipJumlahEntriSah(201), false);
  assert.equal(api.zipJumlahEntriSah(65535), false);
  assert.equal(api.zipJumlahEntriSah(-1), false);
  assert.equal(api.zipJumlahEntriSah(1.5), false);
});

test("rencana bagian: 199/200/201/401 berkas dan batas byte", () => {
  const buat = (n, ukuran = 1) =>
    Array.from({ length: n }, () => ({ ukuran }));
  assert.deepEqual(api.rencanaBagianZip(buat(199)).map((b) => b.length), [199]);
  assert.deepEqual(api.rencanaBagianZip(buat(200)).map((b) => b.length), [200]);
  assert.deepEqual(api.rencanaBagianZip(buat(201)).map((b) => b.length), [200, 1]);
  assert.deepEqual(api.rencanaBagianZip(buat(401)).map((b) => b.length), [200, 200, 1]);
  const mib = 1024 * 1024;
  assert.deepEqual(
    api.rencanaBagianZip(buat(3, 200 * mib)).map((b) => b.length), [2, 1]);
});

test("buatZipBlob menegakkan batas entri sebelum menulis", async () => {
  const entri = (n) => Array.from({ length: n }, (_, i) => ({
    nama: String(i).padStart(4, "0") + "_x.txt",
    blob: new Blob(["x"]), ts: 0,
  }));
  let progres = 0;
  await assert.rejects(
    api.buatZipBlob(entri(201), () => { progres++; }, null),
    /batas entri eksplisit 200 berkas per ZIP/);
  assert.equal(progres, 0, "tidak ada entri ditulis sebelum penolakan");
  const zip = await api.buatZipBlob(entri(200), null, null);
  const buf = new Uint8Array(await zip.arrayBuffer());
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  // End of central directory: 22 byte terakhir, jumlah entri di +8/+10.
  assert.equal(dv.getUint32(buf.length - 22, true), 0x06054b50);
  assert.equal(dv.getUint16(buf.length - 22 + 8, true), 200);
  assert.equal(dv.getUint16(buf.length - 22 + 10, true), 200);
});

test("Web Locks: tab kedua ditolak eksplisit, bukan antre", async () => {
  const locks = locksPalsu();
  const a = await api.ambilKunciZipGlobal({ locks });
  assert.equal(a.ok, true);
  assert.equal(a.cara, "web-locks");
  const b = await api.ambilKunciZipGlobal({ locks });
  assert.equal(b.ok, false);
  assert.equal(b.alasan, "sibuk");
  assert.equal(b.pesan, api.PESAN_ZIP_TAB_LAIN);
  await a.lepas();
  await a.lepas(); // lepas ganda aman
  const c = await api.ambilKunciZipGlobal({ locks });
  assert.equal(c.ok, true, "sesudah lepas tab lain boleh mulai");
  await c.lepas();
});

test("kunci global satu nama, tidak per ruangan", () => {
  assert.equal(api.KUNCI_ZIP_NAMA, "duan:zip-media-global");
});

test("fallback lease: token pemilik, tolak tab lain, lepas hanya milik sendiri", async () => {
  const storage = storagePalsu();
  let kini = 1_000_000;
  const env = () => ({ locks: null, storage, sekarang: () => kini,
    heartbeatMs: 5 });
  const a = await api.ambilKunciZipGlobal({ ...env(), token: "tab-a" });
  assert.equal(a.ok, true);
  assert.equal(a.cara, "lease");
  assert.equal(a.terjamin, false);
  const b = await api.ambilKunciZipGlobal({ ...env(), token: "tab-b" });
  assert.equal(b.ok, false);
  assert.equal(b.pesan, api.PESAN_ZIP_TAB_LAIN);
  // Heartbeat memperpanjang lease melewati kedaluwarsa awal.
  kini += api.KUNCI_ZIP_LEASE_MS - 1000;
  await tidur(20);
  const lease = api.parseLeaseZip(storage.getItem(api.KUNCI_ZIP_NAMA));
  assert.equal(lease.token, "tab-a");
  assert.ok(lease.sampai > kini, "heartbeat memperpanjang lease");
  // Token diganti tab lain: lepas milik A tidak menghapus punya B,
  // dan onKehilangan terpanggil lewat heartbeat.
  let hilang = 0;
  const a2storage = storagePalsu();
  const a2 = await api.ambilKunciZipGlobal({ locks: null,
    storage: a2storage, sekarang: () => kini, heartbeatMs: 5,
    token: "tab-a2", onKehilangan: () => { hilang++; } });
  a2storage.setItem(api.KUNCI_ZIP_NAMA,
    JSON.stringify({ token: "tab-lain", sampai: kini + 99999 }));
  await tidur(20);
  assert.equal(hilang, 1);
  await a2.lepas();
  assert.equal(
    api.parseLeaseZip(a2storage.getItem(api.KUNCI_ZIP_NAMA)).token,
    "tab-lain", "lepas tidak menghapus lease pemilik lain");
  await a.lepas();
  assert.equal(storage.getItem(api.KUNCI_ZIP_NAMA), null);
});

test("lease basi sesudah crash tidak memblokir; data rusak diabaikan", async () => {
  const storage = storagePalsu();
  let kini = 5_000_000;
  storage.setItem(api.KUNCI_ZIP_NAMA,
    JSON.stringify({ token: "tab-mati", sampai: kini - 1 }));
  const a = await api.ambilKunciZipGlobal({ locks: null, storage,
    sekarang: () => kini, token: "tab-baru", heartbeatMs: 5 });
  assert.equal(a.ok, true);
  await a.lepas();
  storage.setItem(api.KUNCI_ZIP_NAMA, "{rusak");
  assert.equal(api.parseLeaseZip("{rusak"), null);
  assert.equal(api.leaseZipAktif(null, kini), false);
  const b = await api.ambilKunciZipGlobal({ locks: null, storage,
    sekarang: () => kini, token: "tab-baru-2", heartbeatMs: 5 });
  assert.equal(b.ok, true);
  await b.lepas();
});

test("tanpa Web Locks dan tanpa storage: ditolak jujur", async () => {
  const a = await api.ambilKunciZipGlobal({ locks: null, storage: null });
  assert.equal(a.ok, false);
  assert.equal(a.alasan, "tidak-tersedia");
});
