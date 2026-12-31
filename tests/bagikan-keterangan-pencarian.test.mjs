// Harness bagikan keterangan media dari hasil pencarian.
// Menjalankan potongan asli public/index.html di antara
// penanda SALIN-TEKS-PESAN dan BAGIKAN-TEKS-PESAN; wiring
// baris pencarian + dialog peringatan dicek dari teks
// halaman.
// Jalan: node --test tests/bagikan-keterangan-pencarian.test.mjs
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
  return { jenisBagikanPencarian,
    labelTampilBagikanPencarian,
    labelAksesBagikanPencarian,
    bagikanKeteranganPencarian,
    PERINGATAN_BAGIKAN_KETERANGAN };`)();

const KETERANGAN =
  "  kode gerbang 4821 📸\nhttps://contoh.id/undangan  ";
const CUPLIKAN = "…gerbang 4821… (cuplikan pencarian)";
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
  assert.equal(api.jenisBagikanPencarian(media(), false, true),
    "keterangan");
  assert.equal(api.labelTampilBagikanPencarian("keterangan"),
    "Bagikan keterangan");
  assert.match(api.labelAksesBagikanPencarian("keterangan"),
    /keterangan lengkap media hasil pencarian ini/);
  assert.match(api.PERINGATAN_BAGIKAN_KETERANGAN,
    /Berkas media, nama berkas/);
  assert.equal(await api.bagikanKeteranganPencarian(
    media(), CUPLIKAN, env), "selesai");
  assert.deepEqual(catat.bagikan, [KETERANGAN]);
});

test("teks biasa tetap jenis teks lengkap, bukan keterangan", () => {
  const teks = { id: "m2", text: "halo" };
  assert.equal(api.jenisBagikanPencarian(teks, false, true),
    "teks");
  assert.equal(api.labelTampilBagikanPencarian("teks"),
    "Bagikan teks lengkap");
  assert.match(api.labelAksesBagikanPencarian("teks"),
    /teks lengkap pesan dari hasil pencarian ini/);
});

test("keterangan berubah sesudah peringatan: peringatan baru, lalu versi baru lolos", async () => {
  const lama = lingkungan({ disetujui: "kode lama" });
  assert.equal(await api.bagikanKeteranganPencarian(
    media(), CUPLIKAN, lama.env), "berubah");
  assert.deepEqual(lama.catat.bagikan, []);
  assert.match(lama.catat.toast[0], /berubah sejak peringatan/);
  const baru = lingkungan({ disetujui: KETERANGAN });
  assert.equal(await api.bagikanKeteranganPencarian(
    media(), CUPLIKAN, baru.env), "selesai");
  assert.deepEqual(baru.catat.bagikan, [KETERANGAN]);
});

test("sekali-lihat/dengar/baca, tanpa keterangan, stiker, jajak tidak dapat", async () => {
  for (const lebih of [{ sekaliLihat: true },
      { sekaliDengar: true }, { sekaliBaca: true },
      { text: "" }, { sticker: true }, { poll: {} },
      { deleted: true }, { mediaDibersihkan: true }]) {
    assert.equal(api.jenisBagikanPencarian(
      media(lebih), false, true), null);
  }
  const { env, catat } = lingkungan();
  assert.equal(await api.bagikanKeteranganPencarian(
    media({ sekaliLihat: true }), CUPLIKAN, env),
    "bukan-keterangan");
  assert.deepEqual(catat.bagikan, []);
});

test("pesan asli hilang: cuplikan pencarian tidak dibagikan", async () => {
  const { env, catat } = lingkungan();
  assert.equal(api.jenisBagikanPencarian(null, false, true),
    null);
  assert.equal(await api.bagikanKeteranganPencarian(
    null, CUPLIKAN, env), "asli-hilang");
  assert.deepEqual(catat.bagikan, []);
  assert.match(catat.toast[0], /Cuplikannya tidak dibagikan/);
});

test("PIN terkunci dan tanpa dukungan menahan total, tanpa salin diam-diam", async () => {
  assert.equal(api.jenisBagikanPencarian(media(), true, true),
    null);
  assert.equal(api.jenisBagikanPencarian(media(), false, false),
    null);
  const kunci = lingkungan({ terkunci: true });
  assert.equal(await api.bagikanKeteranganPencarian(
    media(), CUPLIKAN, kunci.env), "terkunci");
  const tanpa = lingkungan({ didukung: false });
  assert.equal(await api.bagikanKeteranganPencarian(
    media(), CUPLIKAN, tanpa.env), "tidak-didukung");
  assert.deepEqual(kunci.catat.bagikan, []);
  assert.deepEqual(tanpa.catat.bagikan, []);
});

test("tepat 4.000 lolos, lebih ditolak utuh tidak dipotong", async () => {
  const pasTeks = "a".repeat(4000);
  const pas = lingkungan({ disetujui: pasTeks });
  assert.equal(await api.bagikanKeteranganPencarian(
    media({ text: pasTeks }), CUPLIKAN, pas.env), "selesai");
  assert.equal(pas.catat.bagikan[0].length, 4000);
  const lebih = lingkungan({ disetujui: "a".repeat(4001) });
  assert.equal(await api.bagikanKeteranganPencarian(
    media({ text: "a".repeat(4001) }), CUPLIKAN, lebih.env),
    "terlalu-panjang");
  assert.deepEqual(lebih.catat.bagikan, []);
  assert.match(lebih.catat.toast[0], /tidak dipotong/);
});

test("AbortError diam, galat lain toast jujur, tidak menyalin", async () => {
  const batal = lingkungan({
    galat: Object.assign(new Error("batal"),
      { name: "AbortError" }) });
  assert.equal(await api.bagikanKeteranganPencarian(
    media(), CUPLIKAN, batal.env), "dibatalkan");
  assert.deepEqual(batal.catat.toast, []);
  const gagal = lingkungan({ galat: new Error("gagal") });
  assert.equal(await api.bagikanKeteranganPencarian(
    media(), CUPLIKAN, gagal.env), "gagal");
  assert.deepEqual(gagal.catat.toast,
    ["Keterangan belum dibagikan. Coba lagi."]);
});

test("wiring: tombol baris pencarian, pratinjau persis, dialog tetap terbuka", () => {
  const cari = potong("function runSearch() {",
    '$("callBtn").addEventListener');
  // Tombol baris dari jenis bagikan pencarian pesan asli,
  // sesudah Salin keterangan dan Bagikan teks lengkap,
  // klik mencari ulang per id menyerahkan tombolnya buat
  // fokus kembali, tanpa menutup dialog pencarian.
  assert.match(cari, /jenisBagikanPencarian\(\s*messages\.get\(m\.id\)/);
  assert.match(cari, /dataset\.bagikanPencarian = m\.id/);
  assert.match(cari,
    /bukaBagikanKeteranganPencarian\(m\.id, hay,/);
  assert.ok(cari.indexOf("barisHasil.append(salinTeksCari);") <
    cari.indexOf("barisHasil.append(bagikanKeteranganCari);"));
  assert.ok(cari.indexOf(
    "barisHasil.append(bagikanKeteranganCari);") <
    cari.indexOf("box.append(barisHasil);"));
  assert.ok(!cari.includes('$("searchDlg").close()'));
  // Peringatan menampilkan keterangan persis lengkap di
  // pratinjau, PIN dicek saat ketuk dan saat disetujui.
  assert.match(html,
    /\$\("bagikanTeksPratinjau"\)\.textContent =\s*pratinjau \? asli\.text : ""/);
  assert.match(html, /keterangan-pencarian/);
  assert.match(html,
    /menunggu\.keteranganDisetujui = asliKini\.text/);
  assert.match(html, /bagikanKeteranganPencarian\(\s*messages\.get\(menunggu\.permukaanId\)/);
  const buka = potong(
    "function bukaBagikanKeteranganPermukaan(",
    '$("bagikanTeksDlg").addEventListener("close"');
  assert.ok(buka.includes("salinPesanTerkunciPin()"));
  assert.ok(buka.includes("messages.get(id)"));
  assert.ok(!buka.includes('$("searchDlg").close()'));
  // Teks bantuan jujur menyebut permukaan pencarian ini.
  assert.match(html,
    /hasil pencarian juga ada tombol Bagikan keterangan/);
  assert.match(html,
    /bukan cuplikan hasil pencarian di sekitar kata kunci, berkas dan nama berkasnya tidak ikut/);
});
