// Harness bagikan teks lengkap dari berbintang/sematan.
// Menjalankan potongan asli public/index.html di antara
// penanda SALIN-TEKS-PESAN dan BAGIKAN-TEKS-PESAN.
// Jalan: node --test tests/bagikan-teks-permukaan.test.mjs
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
  return { bolehTampilBagikanTeksPermukaan,
    bagikanTeksPermukaan };`)();

const LENGKAP = "*tebal* " + "isi lengkap ".repeat(30) +
  "https://contoh.id/rahasia";
const CUPLIKAN = LENGKAP.slice(0, 160);
const asli = (lebih = {}) => ({
  id: "m1", from: "pasangan", ts: 1767052800000,
  text: LENGKAP, forwarded: 2, ...lebih });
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

test("yang dibagikan teks lengkap asli, bukan cuplikan", async () => {
  const { env, catat } = lingkungan();
  assert.equal(api.bolehTampilBagikanTeksPermukaan(
    asli(), CUPLIKAN, false, true), true);
  assert.equal(await api.bagikanTeksPermukaan(
    asli(), CUPLIKAN, env), "selesai");
  assert.deepEqual(catat.bagikan, [LENGKAP]);
});

test("pesan asli hilang: tombol tidak tampil, cuplikan tidak dibagikan", async () => {
  const { env, catat } = lingkungan();
  assert.equal(api.bolehTampilBagikanTeksPermukaan(
    null, CUPLIKAN, false, true), false);
  assert.equal(api.bolehTampilBagikanTeksPermukaan(
    undefined, CUPLIKAN, false, true), false);
  assert.equal(await api.bagikanTeksPermukaan(
    null, CUPLIKAN, env), "asli-hilang");
  assert.deepEqual(catat.bagikan, []);
  assert.match(catat.toast[0], /Cuplikannya tidak dibagikan/);
});

test("PIN terkunci dan tanpa dukungan menahan total", async () => {
  assert.equal(api.bolehTampilBagikanTeksPermukaan(
    asli(), CUPLIKAN, true, true), false);
  assert.equal(api.bolehTampilBagikanTeksPermukaan(
    asli(), CUPLIKAN, false, false), false);
  const { env, catat } = lingkungan({ terkunci: true });
  assert.equal(await api.bagikanTeksPermukaan(
    asli(), CUPLIKAN, env), "terkunci");
  assert.deepEqual(catat.bagikan, []);
});

test("sekali-lihat dan media tidak dapat, diteruskan ikut", async () => {
  for (const lebih of [{ sekaliLihat: true },
      { sekaliDengar: true }, { sekaliBaca: true },
      { imgId: "foto1" }, { voice: true },
      { fileName: "a.pdf" }, { deleted: true }]) {
    assert.equal(api.bolehTampilBagikanTeksPermukaan(
      asli(lebih), CUPLIKAN, false, true), false);
  }
  const { env, catat } = lingkungan();
  assert.equal(await api.bagikanTeksPermukaan(
    asli({ sekaliLihat: true }), CUPLIKAN, env), "bukan-teks");
  assert.deepEqual(catat.bagikan, []);
});

test("lebih 4.000 ditolak jelas tidak dipotong", async () => {
  const panjang = asli({ text: "a".repeat(4001) });
  assert.equal(api.bolehTampilBagikanTeksPermukaan(
    panjang, CUPLIKAN, false, true), true);
  const { env, catat } = lingkungan();
  assert.equal(await api.bagikanTeksPermukaan(
    panjang, CUPLIKAN, env), "terlalu-panjang");
  assert.deepEqual(catat.bagikan, []);
  assert.match(catat.toast[0], /tidak dipotong/);
});

test("AbortError diam, galat lain toast jujur", async () => {
  const batal = lingkungan({
    galat: Object.assign(new Error("batal"),
      { name: "AbortError" }) });
  assert.equal(await api.bagikanTeksPermukaan(
    asli(), CUPLIKAN, batal.env), "dibatalkan");
  assert.deepEqual(batal.catat.toast, []);
  const gagal = lingkungan({ galat: new Error("gagal") });
  assert.equal(await api.bagikanTeksPermukaan(
    asli(), CUPLIKAN, gagal.env), "gagal");
  assert.deepEqual(gagal.catat.toast,
    ["Teks belum dibagikan. Coba lagi."]);
});

test("permukaan tombol dan urutan di halaman", () => {
  assert.ok(html.includes('id="pinBagikanTeks"'));
  assert.ok(html.includes(
    'aria-label="Bagikan teks lengkap pesan disematkan ' +
    'lewat aplikasi lain di perangkat ini" hidden>Bagikan teks</button>'));
  assert.ok(html.indexOf('id="pinBagikanKontak"') <
    html.indexOf('id="pinBagikanTeks"'));
  assert.ok(html.includes('bagikanTeksBintang.textContent = "Bagikan teks"'));
  assert.ok(html.includes(
    '"Bagikan teks lengkap pesan berbintang ini lewat "'));
  assert.ok(html.indexOf("if (kontakBintang) row.append(kontakBintang);") <
    html.indexOf("if (bagikanTeksBintang) row.append(bagikanTeksBintang);"));
  assert.ok(html.includes('$("pinBagikanTeks").hidden = true;'));
  assert.ok(html.includes("messages.get(menunggu.permukaanId)"));
});
