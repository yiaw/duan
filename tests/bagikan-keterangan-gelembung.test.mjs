// Harness bagikan keterangan media dari gelembung pesan tekan lama.
// Menjalankan potongan asli public/index.html di antara
// penanda SALIN-TEKS-PESAN dan BAGIKAN-TEKS-PESAN; wiring
// baris gelembung + dialog peringatan dicek dari teks
// halaman.
// Jalan: node --test tests/bagikan-keterangan-gelembung.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(
  new URL("../public/index.html", import.meta.url), "utf8");
function potong(mulai, selesai) {
  const a = html.indexOf(mulai), b = html.indexOf(selesai);
  assert.ok(a >= 0 && b > a, "penanda tidak ketemu: " + mulai);
  return html.slice(a, b);
}
const kode =
  potong("function lokasiSah(lokasi) {",
    "function fmtKoordinat(v) {") +
  potong("function bersihKontak(v) {",
    "function teksCadanganKontak(kontak) {") +
  potong("/* SALIN-TEKS-PESAN-MULAI */",
    "/* SALIN-TEKS-PESAN-SELESAI */") +
  potong("/* BAGIKAN-TEKS-PESAN-MULAI */",
    "/* BAGIKAN-TEKS-PESAN-SELESAI */");
const api = new Function(kode + `
  return { jenisBagikanGelembung,
    labelTampilBagikanGelembung,
    labelAksesBagikanGelembung,
    bagikanKeteranganGelembung,
    PERINGATAN_BAGIKAN_KETERANGAN };`)();

const KETERANGAN =
  "  kode gerbang 4821 📸\nhttps://contoh.id/undangan  ";
const CUPLIKAN = "kode gerbang lama (snapshot menu basi)";
const media = (lebih = {}) => ({
  id: "m1", from: "pasangan", ts: 1767052800000,
  text: KETERANGAN, imgId: "foto1", fileName: "gerbang.jpg",
  ...lebih });
function lingkungan({ terkunci = false, didukung = true,
    galat = null, disetujui = KETERANGAN } = {}) {
  const catat = { bagikan: [], toast: [] };
  const env = {
    terkunci: () => terkunci,
    didukung: () => didukung,
    keteranganDisetujui: disetujui,
    bagikan: async (teks) => {
      catat.bagikan.push(teks);
      if (galat) throw galat;
    },
    toast: (pesan) => catat.toast.push(pesan),
  };
  return { env, catat };
}

test("keterangan persis pesan asli dibagikan, bukan cuplikan, berkas tidak ikut", async () => {
  const { env, catat } = lingkungan();
  assert.equal(api.jenisBagikanGelembung(media(), false, true),
    "keterangan");
  assert.equal(api.labelTampilBagikanGelembung("keterangan"),
    "Bagikan keterangan");
  assert.match(api.labelAksesBagikanGelembung("keterangan"),
    /keterangan lengkap media ini/);
  assert.match(api.PERINGATAN_BAGIKAN_KETERANGAN,
    /Berkas media, nama berkas/);
  assert.equal(await api.bagikanKeteranganGelembung(
    media(), CUPLIKAN, env), "selesai");
  assert.deepEqual(catat.bagikan, [KETERANGAN]);
});

test("teks biasa tetap jenis teks lengkap, bukan keterangan", () => {
  const teks = { id: "m2", text: "halo" };
  assert.equal(api.jenisBagikanGelembung(teks, false, true),
    "teks");
  assert.equal(api.labelTampilBagikanGelembung("teks"),
    "Bagikan teks pesan…");
  assert.match(api.labelAksesBagikanGelembung("teks"),
    /Bagikan teks pesan ini/);
});

test("keterangan berubah sesudah peringatan: peringatan baru, lalu versi baru lolos", async () => {
  const lama = lingkungan({ disetujui: "kode lama" });
  assert.equal(await api.bagikanKeteranganGelembung(
    media(), CUPLIKAN, lama.env), "berubah");
  assert.deepEqual(lama.catat.bagikan, []);
  assert.match(lama.catat.toast[0], /berubah sejak peringatan/);
  const baru = lingkungan({ disetujui: KETERANGAN });
  assert.equal(await api.bagikanKeteranganGelembung(
    media(), CUPLIKAN, baru.env), "selesai");
  assert.deepEqual(baru.catat.bagikan, [KETERANGAN]);
});

test("sekali-lihat/dengar/baca, tanpa keterangan, stiker, jajak tidak dapat", async () => {
  for (const lebih of [{ sekaliLihat: true },
      { sekaliDengar: true }, { sekaliBaca: true },
      { text: "" }, { sticker: true }, { poll: {} },
      { deleted: true }, { mediaDibersihkan: true }]) {
    assert.equal(api.jenisBagikanGelembung(
      media(lebih), false, true), null);
  }
  const { env, catat } = lingkungan();
  assert.equal(await api.bagikanKeteranganGelembung(
    media({ sekaliLihat: true }), CUPLIKAN, env),
    "bukan-keterangan");
  assert.deepEqual(catat.bagikan, []);
});

test("pesan asli hilang: cuplikan gelembung tidak dibagikan", async () => {
  const { env, catat } = lingkungan();
  assert.equal(api.jenisBagikanGelembung(null, false, true),
    null);
  assert.equal(await api.bagikanKeteranganGelembung(
    null, CUPLIKAN, env), "asli-hilang");
  assert.deepEqual(catat.bagikan, []);
  assert.match(catat.toast[0], /Cuplikannya tidak dibagikan/);
});

test("PIN terkunci dan tanpa dukungan menahan total, tanpa salin diam-diam", async () => {
  assert.equal(api.jenisBagikanGelembung(media(), true, true),
    null);
  assert.equal(api.jenisBagikanGelembung(media(), false, false),
    null);
  const kunci = lingkungan({ terkunci: true });
  assert.equal(await api.bagikanKeteranganGelembung(
    media(), CUPLIKAN, kunci.env), "terkunci");
  const tanpa = lingkungan({ didukung: false });
  assert.equal(await api.bagikanKeteranganGelembung(
    media(), CUPLIKAN, tanpa.env), "tidak-didukung");
  assert.deepEqual(kunci.catat.bagikan, []);
  assert.deepEqual(tanpa.catat.bagikan, []);
});

test("tepat 4.000 lolos, lebih ditolak utuh tidak dipotong", async () => {
  const pasTeks = "a".repeat(4000);
  const pas = lingkungan({ disetujui: pasTeks });
  assert.equal(await api.bagikanKeteranganGelembung(
    media({ text: pasTeks }), CUPLIKAN, pas.env), "selesai");
  assert.equal(pas.catat.bagikan[0].length, 4000);
  const lebih = lingkungan({ disetujui: "a".repeat(4001) });
  assert.equal(await api.bagikanKeteranganGelembung(
    media({ text: "a".repeat(4001) }), CUPLIKAN, lebih.env),
    "terlalu-panjang");
  assert.deepEqual(lebih.catat.bagikan, []);
  assert.match(lebih.catat.toast[0], /tidak dipotong/);
});

test("AbortError diam, galat lain toast jujur, tidak menyalin", async () => {
  const batal = lingkungan({
    galat: Object.assign(new Error("batal"),
      { name: "AbortError" }) });
  assert.equal(await api.bagikanKeteranganGelembung(
    media(), CUPLIKAN, batal.env), "dibatalkan");
  assert.deepEqual(batal.catat.toast, []);
  const gagal = lingkungan({ galat: new Error("gagal") });
  assert.equal(await api.bagikanKeteranganGelembung(
    media(), CUPLIKAN, gagal.env), "gagal");
  assert.deepEqual(gagal.catat.toast,
    ["Keterangan belum dibagikan. Coba lagi."]);
});

test("wiring: pilihan tekan lama, pratinjau persis, PIN reset label", () => {
  const buka = potong("function openActions(m) {",
    '$("actCopy").addEventListener');
  assert.match(buka, /jenisBagikanGelembung\(m,/);
  assert.match(buka, /labelTampilBagikanGelembung/);
  assert.match(buka, /labelAksesBagikanGelembung/);
  const klik = potong('$("actShare").addEventListener("click"',
    "function bukaBagikanTeksPermukaan(");
  assert.match(klik,
    /bukaBagikanKeteranganPermukaan\(m\.id, null, baris,\s*"gelembung"\)/);
  assert.match(html, /keterangan-gelembung/);
  assert.match(html,
    /bagikanKeteranganGelembung\(\s*messages\.get\(menunggu\.permukaanId\)/);
  assert.match(html,
    /menunggu\.keteranganDisetujui = asliKini\.text/);
  assert.match(html,
    /Tekan lama gelembung media biasa berketerangan juga ada pilihan Bagikan keterangan/);
  assert.match(html,
    /bukan snapshot menu, media tanpa keterangan/);
});
