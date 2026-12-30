// Harness bagikan kontak saja dari pesan (gelembung,
// berbintang, sematan). Menjalankan potongan asli
// public/index.html di antara penanda FORMAT-TEKS,
// lokasiSah/kontakSah asli, SALIN-TAUTAN-PESAN, dan
// BAGIKAN-KONTAK-PESAN, bukan salinan logikanya.
// Jalan: node --test tests/bagikan-kontak-pesan.test.mjs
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
  potong("/* FORMAT-TEKS-MULAI */", "/* FORMAT-TEKS-SELESAI */") +
  potong("function lokasiSah(lokasi) {", "function fmtKoordinat(v) {") +
  potong("function bersihKontak(v) {", "function teksCadanganKontak(kontak) {") +
  potong("/* SALIN-TAUTAN-PESAN-MULAI */", "/* SALIN-TAUTAN-PESAN-SELESAI */") +
  potong("/* BAGIKAN-KONTAK-PESAN-MULAI */", "/* BAGIKAN-KONTAK-PESAN-SELESAI */");
const api = new Function(kode + `
  return { MAKS_BAGIKAN_KONTAK, kontakBagikanPesan,
    nilaiBagikanKontak, daftarTampilBagikanKontak,
    labelTampilBagikanKontak, labelPilihanBagikanKontak,
    labelAksesBagikanKontak, rencanaPeringatanBagikanKontak,
    bagikanKontakDipilih };`)();

const pesan = (text, lebih = {}) => ({
  id: "m1", from: "pasangan", ts: 1767052800000, text,
  quote: { name: "Dia", text: "mailto:kutipan@contoh.id" },
  forwarded: 2, ...lebih,
});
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
    toast: (t) => catat.toast.push(t),
  };
  return { env, catat };
}

test("satu kontak: alamat persis saja tanpa skema yang dibagikan", async () => {
  const daftar = api.kontakBagikanPesan(
    pesan("hubungi *segera* mailto:budi.santoso@contoh.id ya"), false);
  assert.equal(daftar.length, 1);
  assert.equal(api.nilaiBagikanKontak(daftar[0]),
    "budi.santoso@contoh.id");
  assert.equal(api.labelTampilBagikanKontak(daftar),
    "Bagikan kontak");
  const rencana = api.rencanaPeringatanBagikanKontak(daftar[0]);
  assert.ok(rencana.isi.includes("budi.santoso@contoh.id"));
  assert.ok(rencana.isi.includes("keluar dari Duan"));
  assert.equal(rencana.tombolBatal, "Batal");
  const { env, catat } = lingkungan();
  assert.equal(await api.bagikanKontakDipilih(daftar[0], env),
    "selesai");
  assert.deepEqual(catat.bagikan, ["budi.santoso@contoh.id"]);
  assert.deepEqual(catat.toast, [
    "Bagikan selesai di perangkat ini. Duan tidak tahu " +
    "apakah kontak benar-benar terkirim."]);
});

test("nomor telepon: persis seperti diketik, ekstensi ikut", async () => {
  const daftar = api.kontakBagikanPesan(
    pesan("tel:+62-812-3456-7890 atau tel:0215551234;ext=89"), false);
  assert.deepEqual(daftar.map(api.nilaiBagikanKontak),
    ["+62-812-3456-7890", "0215551234 ext. 89"]);
  const { env, catat } = lingkungan();
  await api.bagikanKontakDipilih(daftar[1], env);
  assert.deepEqual(catat.bagikan, ["0215551234 ext. 89"]);
});

test("hanya mailto/tel bisa diketuk: http/monospace/subjek tidak", () => {
  const daftar = api.kontakBagikanPesan(pesan(
    "https://contoh.id/a ```mailto:code@contoh.id``` " +
    "mailto:ada@contoh.id?subject=Halo budi@contoh.id " +
    "tel:*123# mailto:nyata@contoh.id"), false);
  assert.deepEqual(daftar.map(api.nilaiBagikanKontak),
    ["nyata@contoh.id"]);
});

test("sekali-lihat dan PIN terkunci tidak dapat pilihan", () => {
  const teks = "mailto:budi@contoh.id";
  for (const lebih of [
    { sekaliLihat: true }, { sekaliDengar: true },
    { sekaliBaca: true }, { deleted: true }, { system: true },
  ]) {
    assert.deepEqual(
      api.kontakBagikanPesan(pesan(teks, lebih), false), [],
      JSON.stringify(lebih));
  }
  assert.deepEqual(api.kontakBagikanPesan(pesan(teks), true), []);
});

test("banyak kontak: label elipsis, pilihan bernomor, dobel sekali", () => {
  const daftar = api.kontakBagikanPesan(pesan(
    "mailto:a@contoh.id tel:+628123456789 mailto:a@contoh.id"),
    false);
  assert.equal(daftar.length, 2);
  assert.equal(api.labelTampilBagikanKontak(daftar),
    "Bagikan kontak…");
  assert.equal(api.labelPilihanBagikanKontak(daftar[0], 0, 2),
    "Bagikan kontak 1 dari 2: a@contoh.id");
  assert.equal(api.labelPilihanBagikanKontak(daftar[1], 1, 2),
    "Bagikan kontak 2 dari 2: +628123456789");
});

test("daftar maksimal 20 unik, sisa dicatat tidak ditampilkan", () => {
  const banyak = Array.from({ length: 25 },
    (_, i) => "mailto:u" + i + "@contoh.id").join(" ");
  const daftar = api.kontakBagikanPesan(pesan(banyak), false);
  const rencana = api.daftarTampilBagikanKontak(daftar);
  assert.equal(api.MAKS_BAGIKAN_KONTAK, 20);
  assert.equal(rencana.tampil.length, 20);
  assert.equal(rencana.total, 25);
  assert.equal(rencana.sisa, 5);
});

test("tanpa dukungan, AbortError, galat, PIN: jujur Ve/Hlin", async () => {
  const daftar = api.kontakBagikanPesan(
    pesan("mailto:budi@contoh.id"), false);
  const mati = lingkungan({ didukung: false });
  assert.equal(await api.bagikanKontakDipilih(daftar[0], mati.env),
    "tidak-didukung");
  assert.deepEqual(mati.catat.bagikan, []);
  assert.deepEqual(mati.catat.toast, [
    "Bagikan tidak tersedia di perangkat ini. " +
    "Kontak tidak disalin."]);
  const batal = new Error("batal"); batal.name = "AbortError";
  const satu = lingkungan({ galat: batal });
  assert.equal(await api.bagikanKontakDipilih(daftar[0], satu.env),
    "dibatalkan");
  assert.deepEqual(satu.catat.toast, []);
  const dua = lingkungan({ galat: new Error("gagal") });
  assert.equal(await api.bagikanKontakDipilih(daftar[0], dua.env),
    "gagal");
  assert.deepEqual(dua.catat.toast, [
    "Gagal membuka lembar bagikan. Kontak belum dibagikan " +
    "dan tidak disalin."]);
  const kunci = lingkungan({ terkunci: true });
  assert.equal(await api.bagikanKontakDipilih(daftar[0], kunci.env),
    "terkunci");
  assert.deepEqual(kunci.catat.bagikan, []);
  assert.deepEqual(kunci.catat.toast, ["Terkunci"]);
});

test("permukaan halaman: gelembung, berbintang, sematan, PIN", () => {
  assert.ok(html.includes('id="actShareContact"'));
  assert.ok(html.includes('id="pinBagikanKontak"'));
  assert.ok(html.includes('<dialog id="bagikanKontakDlg"'));
  assert.ok(html.includes(
    "#bagikanKontakIsi .btn{min-height:48px;"));
  assert.ok(html.includes("daftarBagikanKontakCuplikan(x.id, x.text)"));
  assert.ok(html.includes("daftarBagikanKontakCuplikan(p.id, p.text)"));
  // tombol berbintang ada di renderStarred, bukan renderJadwal
  const bintang = potong("function renderStarred() {",
    "$(\"starredClearAll\")");
  assert.ok(bintang.includes("bagikanBintang"));
  assert.ok(bintang.includes("kontakBintang"));
  const jadwal = potong("function renderJadwal() {",
    "async function checkJadwal() {");
  assert.ok(!jadwal.includes("bagikanBintang"));
  const alur = potong("function bukaBagikanKontak(daftar, pemicu, segarkan) {",
    "function salinPesanTerkunciPin() {");
  assert.ok(alur.includes(
    "bagikan: (teks) => navigator.share({ text: teks })"));
  for (const dilarang of ["clipboard", "sendSignal", "fetch(",
    "title:", "url:"]) {
    assert.ok(!alur.includes(dilarang), dilarang);
  }
  assert.ok(alur.includes("batal.focus();"));
  const kunci = potong("function pinKunci() {",
    "function pinBukaLayar() {");
  assert.ok(kunci.includes("bersihkanBagikanKontak(false);"));
  assert.ok(kunci.includes('$("actShareContact").hidden = true;'));
  assert.ok(kunci.includes('$("pinBagikanKontak").hidden = true;'));
});
