// Harness salin teks pesan dari menu tekan lama.
// Menjalankan potongan asli public/index.html di antara
// penanda SALIN-TEKS-PESAN (plus lokasiSah/kontakSah asli
// yang dipakai penentu pesan teks biasa), bukan salinan
// logikanya. Permukaan tombol/dialog dicek dari teks halaman.
// Jalan: node --test tests/salin-teks-pesan.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
function potong(mulai, selesai) {
  const a = html.indexOf(mulai), b = html.indexOf(selesai);
  assert.ok(a >= 0 && b > a, "penanda tidak ketemu: " + mulai);
  return html.slice(a, b);
}
const kode =
  potong("function lokasiSah(lokasi) {", "function fmtKoordinat(v) {") +
  potong("function bersihKontak(v) {", "function teksCadanganKontak(kontak) {") +
  potong("/* SALIN-TEKS-PESAN-MULAI */", "/* SALIN-TEKS-PESAN-SELESAI */");
const api = new Function(kode + `
  return { pesanTeksBiasa, teksSalinPesan, bolehTampilSalinPesan,
    salinTeksPesan };`)();

const MENTAH = "  *tebal* _miring_ ~coret~ ```kode```\nbaris kedua\n\nbaris keempat  ";
const pesanTeks = (lebih = {}) => ({
  id: "m1", from: "pasangan", ts: 1767052800000, text: MENTAH,
  quote: { name: "Dia", text: "kutipan lama" }, forwarded: 2,
  ...lebih,
});
function lingkungan({ terkunci = false, clipboardGagal = false,
  cadanganOk = true, kunciSesudahClipboard = false } = {}) {
  const catat = { clipboard: [], cadangan: [], toast: [] };
  let kiniTerkunci = terkunci;
  const env = {
    terkunci: () => kiniTerkunci,
    tulisClipboard: async (teks) => {
      catat.clipboard.push(teks);
      if (kunciSesudahClipboard) kiniTerkunci = true;
      if (clipboardGagal) throw new Error("clipboard ditolak");
    },
    salinCadangan: (teks) => { catat.cadangan.push(teks); return cadanganOk; },
    toast: (pesan) => catat.toast.push(pesan),
  };
  return { env, catat };
}

test("teks tersalin persis mentah: penanda, baris baru, spasi tepi", async () => {
  const m = pesanTeks();
  const sebelum = JSON.stringify(m);
  assert.equal(api.teksSalinPesan(m, false), MENTAH);
  const { env, catat } = lingkungan();
  assert.equal(await api.salinTeksPesan(m, env), "tersalin");
  // persis isi teks: tanpa nama, jam, kutipan, label diteruskan
  assert.deepEqual(catat.clipboard, [MENTAH]);
  assert.deepEqual(catat.cadangan, []);
  assert.deepEqual(catat.toast,
    ["Teks pesan tersalin ke clipboard perangkat ini."]);
  assert.equal(JSON.stringify(m), sebelum, "data tersimpan tidak berubah");
});

test("hanya pesan teks biasa yang dapat pilihan salin", () => {
  assert.equal(api.bolehTampilSalinPesan(pesanTeks(), false), true);
  const bukanTeks = [
    ["foto berketerangan", { imgId: "foto1" }],
    ["pesan suara", { voice: true, imgId: "suara1" }],
    ["berkas", { fileName: "dokumen.pdf", imgId: "berkas1" }],
    ["stiker emoji", { sticker: "🙂" }],
    ["stiker foto", { stickerPhoto: true, imgId: "stiker1" }],
    ["jajak", { poll: { q: "pilih?", options: ["a", "b"] } }],
    ["lokasi", { lokasi: { lat: -6.9, lon: 106.9, akurasi: 10 } }],
    ["kontak", { kontak: { nama: "Dia", nomor: "08123456789" } }],
    ["sekali lihat", { sekaliLihat: true }],
    ["sekali dengar", { sekaliDengar: true }],
    ["sekali baca", { sekaliBaca: true }],
    ["terhapus", { deleted: true }],
    ["sistem", { system: true }],
    ["media dibersihkan", { mediaDibersihkan: true }],
    ["teks kosong", { text: "" }],
    ["teks bukan string", { text: 42 }],
  ];
  for (const [nama, lebih] of bukanTeks) {
    const m = pesanTeks(lebih);
    assert.equal(api.pesanTeksBiasa(m), false, nama);
    assert.equal(api.bolehTampilSalinPesan(m, false), false, nama);
    assert.equal(api.teksSalinPesan(m, false), null, nama);
  }
  for (const m of [null, undefined, "teks", 7]) {
    assert.equal(api.bolehTampilSalinPesan(m, false), false);
  }
  // muatan lokasi/kontak rusak tampil sebagai teks biasa,
  // jadi teks cadangannya tetap bisa disalin apa adanya
  assert.equal(api.bolehTampilSalinPesan(
    pesanTeks({ lokasi: { lat: "x" }, kontak: { nama: "" } }), false), true);
});

test("pesan bukan teks tidak menyentuh clipboard", async () => {
  const { env, catat } = lingkungan();
  assert.equal(await api.salinTeksPesan(
    pesanTeks({ imgId: "foto1" }), env), "bukan-teks");
  assert.deepEqual(catat.clipboard, []);
  assert.deepEqual(catat.cadangan, []);
});

test("PIN terkunci: pilihan disembunyikan dan tidak ada jalan salin", async () => {
  const m = pesanTeks();
  assert.equal(api.bolehTampilSalinPesan(m, true), false);
  assert.equal(api.teksSalinPesan(m, true), null);
  const { env, catat } = lingkungan({ terkunci: true });
  assert.equal(await api.salinTeksPesan(m, env), "terkunci");
  assert.deepEqual(catat.clipboard, []);
  assert.deepEqual(catat.cadangan, []);
  assert.deepEqual(catat.toast,
    ["PIN terkunci, teks pesan tidak bisa disalin. Buka kunci dulu ya."]);
});

test("clipboard ditolak: cadangan textarea menyalin teks persis", async () => {
  const { env, catat } = lingkungan({ clipboardGagal: true });
  assert.equal(await api.salinTeksPesan(pesanTeks(), env), "tersalin");
  assert.deepEqual(catat.clipboard, [MENTAH]);
  assert.deepEqual(catat.cadangan, [MENTAH]);
  assert.deepEqual(catat.toast,
    ["Teks pesan tersalin ke clipboard perangkat ini."]);
});

test("clipboard dan cadangan ditolak: toast gagal jujur", async () => {
  const { env, catat } = lingkungan(
    { clipboardGagal: true, cadanganOk: false });
  assert.equal(await api.salinTeksPesan(pesanTeks(), env), "gagal");
  assert.deepEqual(catat.toast,
    ["Teks pesan gagal disalin, clipboard ditolak browser. Coba lagi ya."]);
});

test("PIN mengunci selagi clipboard menunggu: cadangan tidak jalan", async () => {
  const { env, catat } = lingkungan(
    { clipboardGagal: true, kunciSesudahClipboard: true });
  assert.equal(await api.salinTeksPesan(pesanTeks(), env), "terkunci");
  assert.deepEqual(catat.cadangan, []);
});

test("permukaan halaman: label, aria-label, penjaga PIN, tanpa kirim", () => {
  assert.ok(html.includes(
    '<button class="btn ghost" id="actCopy" ' +
    'aria-label="Salin teks pesan ini ke clipboard perangkat ini">' +
    "Salin teks pesan</button>"));
  assert.ok(html.includes(
    '$("actCopy").hidden = !bolehTampilSalinPesan(m, salinPesanTerkunciPin());'));
  // dialog aksi ikut tertutup saat PIN mengunci
  const kunci = potong("function pinKunci() {", "function pinBukaLayar() {");
  assert.ok(kunci.includes('if ($("msgActions").open) $("msgActions").close();'));
  // penangan klik: clipboard perangkat ini saja, tanpa label
  // diteruskan, tanpa sinyal/jaringan
  const klik = potong('$("actCopy").addEventListener("click"',
    '$("actStar").addEventListener("click"');
  assert.ok(klik.includes("salinTeksPesan(m, {"));
  assert.ok(klik.includes("navigator.clipboard.writeText(teks)"));
  assert.ok(klik.includes('document.execCommand("copy")'));
  assert.ok(!klik.includes("labelTeruskan"));
  assert.ok(!klik.includes("sendSignal"));
  assert.ok(!klik.includes("fetch("));
});
