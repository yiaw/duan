// Harness bagikan keterangan media dari daftar berbintang.
// Menjalankan potongan asli public/index.html di antara
// penanda SALIN-TEKS-PESAN dan BAGIKAN-TEKS-PESAN; wiring
// baris berbintang + dialog peringatan dicek dari teks
// halaman.
// Jalan: node --test tests/bagikan-keterangan-berbintang.test.mjs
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
  return { jenisBagikanBerbintang,
    labelTampilBagikanBerbintang,
    labelAksesBagikanBerbintang,
    bagikanKeteranganBerbintang,
    PERINGATAN_BAGIKAN_KETERANGAN };`)();

const KETERANGAN =
  "  alamat baru, kode gerbang 4821 📸\n" +
  "https://contoh.id/undangan  ";
const CUPLIKAN = "★ alamat lama (cuplikan basi)";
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

test("keterangan persis yang disetujui dibagikan, berkas tidak ikut", async () => {
  const { env, catat } = lingkungan();
  assert.equal(api.jenisBagikanBerbintang(media(), false, true),
    "keterangan");
  assert.equal(api.labelTampilBagikanBerbintang("keterangan"),
    "Bagikan keterangan");
  assert.match(api.labelAksesBagikanBerbintang("keterangan"),
    /keterangan lengkap media berbintang ini/);
  assert.match(api.PERINGATAN_BAGIKAN_KETERANGAN,
    /Berkas media, nama berkas/);
  assert.equal(await api.bagikanKeteranganBerbintang(
    media(), CUPLIKAN, env), "selesai");
  assert.deepEqual(catat.bagikan, [KETERANGAN]);
});

test("teks biasa tetap jenis teks, bukan keterangan", () => {
  const teks = { id: "m2", text: "halo" };
  assert.equal(api.jenisBagikanBerbintang(teks, false, true),
    "teks");
  assert.equal(api.labelTampilBagikanBerbintang("teks"),
    "Bagikan teks");
  assert.match(api.labelAksesBagikanBerbintang("teks"),
    /teks lengkap pesan berbintang ini/);
});

test("keterangan berubah sesudah peringatan: tidak dibagikan", async () => {
  const { env, catat } = lingkungan({
    disetujui: "alamat lama" });
  assert.equal(await api.bagikanKeteranganBerbintang(
    media(), CUPLIKAN, env), "berubah");
  assert.deepEqual(catat.bagikan, []);
  assert.match(catat.toast[0], /berubah sejak peringatan/);
});

test("sekali-lihat, tanpa keterangan, stiker, jajak tidak dapat", async () => {
  for (const lebih of [{ sekaliLihat: true },
      { sekaliDengar: true }, { sekaliBaca: true },
      { text: "" }, { sticker: true }, { poll: {} },
      { deleted: true }, { mediaDibersihkan: true }]) {
    assert.equal(api.jenisBagikanBerbintang(
      media(lebih), false, true), null);
  }
  const { env, catat } = lingkungan();
  assert.equal(await api.bagikanKeteranganBerbintang(
    media({ sekaliLihat: true }), CUPLIKAN, env),
    "bukan-keterangan");
  assert.deepEqual(catat.bagikan, []);
});

test("pesan asli hilang: cuplikan berbintang tidak dibagikan", async () => {
  const { env, catat } = lingkungan();
  assert.equal(api.jenisBagikanBerbintang(null, false, true),
    null);
  assert.equal(await api.bagikanKeteranganBerbintang(
    null, CUPLIKAN, env), "asli-hilang");
  assert.deepEqual(catat.bagikan, []);
  assert.match(catat.toast[0], /Cuplikannya tidak dibagikan/);
});

test("PIN terkunci dan tanpa dukungan menahan total", async () => {
  assert.equal(api.jenisBagikanBerbintang(media(), true, true),
    null);
  assert.equal(api.jenisBagikanBerbintang(media(), false, false),
    null);
  const kunci = lingkungan({ terkunci: true });
  assert.equal(await api.bagikanKeteranganBerbintang(
    media(), CUPLIKAN, kunci.env), "terkunci");
  const tanpa = lingkungan({ didukung: false });
  assert.equal(await api.bagikanKeteranganBerbintang(
    media(), CUPLIKAN, tanpa.env), "tidak-didukung");
  assert.deepEqual(kunci.catat.bagikan, []);
  assert.deepEqual(tanpa.catat.bagikan, []);
});

test("tepat 4.000 lolos, lebih ditolak utuh tidak dipotong", async () => {
  const pasTeks = "a".repeat(4000);
  const pas = lingkungan({ disetujui: pasTeks });
  assert.equal(await api.bagikanKeteranganBerbintang(
    media({ text: pasTeks }), CUPLIKAN, pas.env), "selesai");
  assert.equal(pas.catat.bagikan[0].length, 4000);
  const lebih = lingkungan({ disetujui: "a".repeat(4001) });
  assert.equal(await api.bagikanKeteranganBerbintang(
    media({ text: "a".repeat(4001) }), CUPLIKAN, lebih.env),
    "terlalu-panjang");
  assert.deepEqual(lebih.catat.bagikan, []);
  assert.match(lebih.catat.toast[0], /tidak dipotong/);
});

test("AbortError diam, galat lain toast jujur, tidak menyalin", async () => {
  const batal = lingkungan({
    galat: Object.assign(new Error("batal"),
      { name: "AbortError" }) });
  assert.equal(await api.bagikanKeteranganBerbintang(
    media(), CUPLIKAN, batal.env), "dibatalkan");
  assert.deepEqual(batal.catat.toast, []);
  const gagal = lingkungan({ galat: new Error("gagal") });
  assert.equal(await api.bagikanKeteranganBerbintang(
    media(), CUPLIKAN, gagal.env), "gagal");
  assert.deepEqual(gagal.catat.toast,
    ["Keterangan belum dibagikan. Coba lagi."]);
});

test("wiring: tombol baris, pratinjau persis, konfirmasi ulang", () => {
  // Tombol baris berbintang dari jenis bagikan berbintang,
  // klik mencari ulang pesan asli per id.
  assert.match(html, /jenisBagikanBerbintang\(\s*messages\.get\(x\.id\)/);
  assert.match(html, /dataset\.bagikanBerbintang = x\.id/);
  assert.match(html,
    /bukaBagikanKeteranganBerbintang\(x\.id, x\.text,/);
  // Peringatan menampilkan keterangan persis lengkap di
  // pratinjau pre-wrap, dibersihkan saat dialog tutup/PIN.
  assert.match(html, /id="bagikanTeksPratinjau" hidden/);
  assert.match(html, /white-space:pre-wrap/);
  assert.match(html,
    /\$\("bagikanTeksPratinjau"\)\.textContent =\s*berbintang \? asli\.text : ""/);
  assert.match(html,
    /\$\("bagikanTeksPratinjau"\)\.hidden = true/);
  // Berubah sesudah peringatan: peringatan baru tetap
  // terbuka, persetujuan diperbarui ke keterangan terbaru.
  assert.match(html, /keterangan-berbintang/);
  assert.match(html,
    /menunggu\.keteranganDisetujui = asliKini\.text/);
  assert.match(html, /bagikanKeteranganBerbintang\(\s*messages\.get\(menunggu\.permukaanId\)/);
  // Teks bantuan jujur menyebut permukaan berbintang ini.
  assert.match(html,
    /daftar berbintang juga ada tombol Bagikan keterangan/);
  assert.match(html,
    /peringatan wajib tiap kali menampilkan keterangan lengkap persis/);
});
