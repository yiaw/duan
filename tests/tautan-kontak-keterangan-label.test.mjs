// Harness label "dari keterangan" tautan/kontak di
// gelembung/banner sematan/daftar berbintang (paritas
// pencarian) + media dibersihkan ditolak di semua
// permukaan. Menjalankan potongan asli public/index.html,
// bukan salinan logikanya.
// Jalan: node --test tests/tautan-kontak-keterangan-label.test.mjs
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
  potong("/* FORMAT-TEKS-MULAI */", "/* FORMAT-TEKS-SELESAI */") +
  potong("function lokasiSah(lokasi) {",
    "function fmtKoordinat(v) {") +
  potong("function bersihKontak(v) {",
    "function teksCadanganKontak(kontak) {") +
  potong("/* SALIN-TEKS-PESAN-MULAI */",
    "/* SALIN-TEKS-PESAN-SELESAI */") +
  potong("/* SALIN-TAUTAN-PESAN-MULAI */",
    "/* SALIN-TAUTAN-PESAN-SELESAI */") +
  potong("/* BAGIKAN-TAUTAN-PESAN-MULAI */",
    "function labelAksesBagikanTautan(") +
  potong("function kontakBagikanDariDaftar(daftar) {",
    "function labelAksesBagikanKontak(") +
  potong("/* BAGIKAN-KONTAK-PESAN-MULAI */",
    "/* BAGIKAN-KONTAK-PESAN-SELESAI */") +
  potong("/* SALIN-KONTAK-PESAN-MULAI */",
    "/* SALIN-KONTAK-PESAN-SELESAI */") +
  potong("/* SALIN-TAUTAN-KONTAK-PENCARIAN-MULAI */",
    "/* SALIN-TAUTAN-KONTAK-PENCARIAN-SELESAI */");
const api = new Function(kode + `
  return { tautanSalinPesan, kontakSalinPesan,
    tautanBagikanPesan, kontakBagikanPesan,
    labelTampilSalinTautanKeterangan,
    labelTampilSalinKontakKeterangan,
    labelTampilBagikanTautanKeterangan,
    labelTampilBagikanKontakKeterangan };`)();

const media = (text, lebih = {}) => ({
  id: "m1", from: "pasangan", ts: 1767052800000, text,
  imgId: "img1", ...lebih,
});
const teks = "lihat https://contoh.id/a hubungi mailto:budi@contoh.id";

test("media biasa berketerangan: tautan/kontak ada, label dari keterangan", () => {
  const m = media(teks);
  const tautan = api.tautanSalinPesan(m, false);
  assert.ok(tautan.length >= 1);
  assert.equal(api.labelTampilSalinTautanKeterangan(
    tautan, "keterangan"), "Salin tautan dari keterangan…");
  assert.equal(api.labelTampilSalinKontakKeterangan(
    api.kontakSalinPesan(m, false), "keterangan"),
    "Salin kontak dari keterangan");
  assert.equal(api.labelTampilBagikanTautanKeterangan(
    api.tautanBagikanPesan(m, false), "keterangan"),
    "Bagikan tautan dari keterangan");
  assert.equal(api.labelTampilBagikanKontakKeterangan(
    api.kontakBagikanPesan(m, false), "keterangan"),
    "Bagikan kontak dari keterangan");
});

test("pesan teks biasa: label tetap persis tanpa dari keterangan", () => {
  const m = { id: "m2", text: "https://contoh.id/a" };
  assert.equal(api.labelTampilSalinTautanKeterangan(
    api.tautanSalinPesan(m, false), "teks"), "Salin tautan");
  assert.equal(api.labelTampilBagikanKontakKeterangan(
    api.kontakBagikanPesan({ id: "m3", text: "mailto:budi@contoh.id" }, false), null), "Bagikan kontak");
});

test("banyak tautan: elipsis sesudah dari keterangan", () => {
  const m = media("https://contoh.id/a https://contoh.id/b");
  assert.equal(api.labelTampilSalinTautanKeterangan(
    api.tautanSalinPesan(m, false), "keterangan"),
    "Salin tautan dari keterangan…");
});

test("media dibersihkan dan sekali-lihat: tidak dapat tautan/kontak", () => {
  for (const lebih of [{ mediaDibersihkan: true },
      { sekaliLihat: true }, { sekaliDengar: true },
      { sekaliBaca: true }]) {
    const m = media(teks, lebih);
    assert.deepEqual(api.tautanSalinPesan(m, false), []);
    assert.deepEqual(api.kontakSalinPesan(m, false), []);
    assert.deepEqual(api.tautanBagikanPesan(m, false), []);
    assert.deepEqual(api.kontakBagikanPesan(m, false), []);
  }
});

test("permukaan gelembung/sematan/berbintang memakai label keterangan", () => {
  for (const potongan of [
    "labelTampilSalinTautanKeterangan(daftarTautan, jenisSalinBub)",
    "labelTampilSalinTautanKeterangan(daftarPin, jenisPinSalin)",
    "labelTampilSalinTautanKeterangan(daftarBintang,",
    "labelTampilBagikanKontakKeterangan(daftarKontak,",
    "labelTampilBagikanKontakKeterangan(daftarPinKontak,",
    "labelTampilBagikanKontakKeterangan(",
  ]) assert.ok(html.includes(potongan),
    "permukaan belum memakai: " + potongan);
});
