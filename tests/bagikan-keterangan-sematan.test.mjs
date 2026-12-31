// Harness bagikan keterangan media dari banner sematan.
// Menjalankan potongan asli public/index.html di antara
// penanda SALIN-TEKS-PESAN dan BAGIKAN-TEKS-PESAN.
// Jalan: node --test tests/bagikan-keterangan-sematan.test.mjs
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
  return { jenisBagikanSematan, labelTampilBagikanSematan,
    labelAksesBagikanSematan, bagikanKeteranganSematan,
    PERINGATAN_BAGIKAN_KETERANGAN };`)();

const KETERANGAN = "Foto gerbang 4821\nhttps://contoh.id/undangan";
const CUPLIKAN = "📌 Foto: Foto gerbang…";
const media = (lebih = {}) => ({
  id: "m1", from: "pasangan", ts: 1767052800000,
  text: KETERANGAN, imgId: "foto1", fileName: "gerbang.jpg",
  ...lebih });
function lingkungan({ terkunci = false, didukung = true,
    galat = null } = {}) {
  const catat = { bagikan: [], toast: [] };
  const env = {
    terkunci: () => terkunci,
    didukung: () => didukung,
    bagikan: async (teks) => {
      catat.bagikan.push(teks);
      if (galat) throw galat;
    },
    toast: (pesan) => catat.toast.push(pesan),
  };
  return { env, catat };
}

test("keterangan persis pesan asli dibagikan, berkas tidak ikut", async () => {
  const { env, catat } = lingkungan();
  assert.equal(api.jenisBagikanSematan(media(), false, true),
    "keterangan");
  assert.equal(api.labelTampilBagikanSematan("keterangan"),
    "Bagikan keterangan");
  assert.match(api.labelAksesBagikanSematan("keterangan"),
    /keterangan lengkap media disematkan/);
  assert.match(api.PERINGATAN_BAGIKAN_KETERANGAN,
    /Berkas media, nama berkas/);
  assert.equal(await api.bagikanKeteranganSematan(
    media(), CUPLIKAN, env), "selesai");
  assert.deepEqual(catat.bagikan, [KETERANGAN]);
});

test("teks biasa tetap jenis teks, bukan keterangan", () => {
  const teks = { id: "m2", text: "halo" };
  assert.equal(api.jenisBagikanSematan(teks, false, true),
    "teks");
  assert.equal(api.labelTampilBagikanSematan("teks"),
    "Bagikan teks");
});

test("sekali-lihat, tanpa keterangan, stiker, jajak tidak dapat", async () => {
  for (const lebih of [{ sekaliLihat: true },
      { sekaliDengar: true }, { sekaliBaca: true },
      { text: "" }, { sticker: true }, { poll: {} },
      { deleted: true }, { mediaDibersihkan: true }]) {
    assert.equal(api.jenisBagikanSematan(
      media(lebih), false, true), null);
  }
  const { env, catat } = lingkungan();
  assert.equal(await api.bagikanKeteranganSematan(
    media({ sekaliLihat: true }), CUPLIKAN, env),
    "bukan-keterangan");
  assert.deepEqual(catat.bagikan, []);
});

test("pesan asli hilang: cuplikan tidak dibagikan", async () => {
  const { env, catat } = lingkungan();
  assert.equal(api.jenisBagikanSematan(null, false, true),
    null);
  assert.equal(await api.bagikanKeteranganSematan(
    null, CUPLIKAN, env), "asli-hilang");
  assert.deepEqual(catat.bagikan, []);
  assert.match(catat.toast[0], /Cuplikannya tidak dibagikan/);
});

test("PIN terkunci dan tanpa dukungan menahan total", async () => {
  assert.equal(api.jenisBagikanSematan(media(), true, true),
    null);
  assert.equal(api.jenisBagikanSematan(media(), false, false),
    null);
  const kunci = lingkungan({ terkunci: true });
  assert.equal(await api.bagikanKeteranganSematan(
    media(), CUPLIKAN, kunci.env), "terkunci");
  const tanpa = lingkungan({ didukung: false });
  assert.equal(await api.bagikanKeteranganSematan(
    media(), CUPLIKAN, tanpa.env), "tidak-didukung");
  assert.deepEqual(kunci.catat.bagikan, []);
  assert.deepEqual(tanpa.catat.bagikan, []);
});

test("tepat 4.000 lolos, lebih ditolak utuh tidak dipotong", async () => {
  const pas = lingkungan();
  assert.equal(await api.bagikanKeteranganSematan(
    media({ text: "a".repeat(4000) }), CUPLIKAN, pas.env),
    "selesai");
  assert.equal(pas.catat.bagikan[0].length, 4000);
  const lebih = lingkungan();
  assert.equal(await api.bagikanKeteranganSematan(
    media({ text: "a".repeat(4001) }), CUPLIKAN, lebih.env),
    "terlalu-panjang");
  assert.deepEqual(lebih.catat.bagikan, []);
  assert.match(lebih.catat.toast[0], /tidak dipotong/);
});

test("AbortError diam, galat lain toast jujur", async () => {
  const batal = lingkungan({
    galat: Object.assign(new Error("batal"),
      { name: "AbortError" }) });
  assert.equal(await api.bagikanKeteranganSematan(
    media(), CUPLIKAN, batal.env), "dibatalkan");
  assert.deepEqual(batal.catat.toast, []);
  const gagal = lingkungan({ galat: new Error("gagal") });
  assert.equal(await api.bagikanKeteranganSematan(
    media(), CUPLIKAN, gagal.env), "gagal");
  assert.deepEqual(gagal.catat.toast,
    ["Keterangan belum dibagikan. Coba lagi."]);
});

test("berkas, suara, dan media data berketerangan ikut", () => {
  for (const lebih of [{ imgId: undefined, fileData: "x" },
      { imgId: undefined, voice: true },
      { imgId: undefined, mediaData: "x" }]) {
    assert.equal(api.jenisBagikanSematan(
      media(lebih), false, true), "keterangan");
  }
});
