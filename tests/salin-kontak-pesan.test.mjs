// Harness salin kontak saja dari pesan (gelembung,
// berbintang, sematan). Menjalankan potongan asli
// public/index.html di antara penanda FORMAT-TEKS,
// lokasiSah/kontakSah asli, SALIN-TAUTAN-PESAN,
// BAGIKAN-KONTAK-PESAN (parser kontak yang sama), dan
// SALIN-KONTAK-PESAN, bukan salinan logikanya. Permukaan
// tombol/dialog/PIN/berbintang/sematan dicek dari teks
// halaman.
// Jalan: node --test tests/salin-kontak-pesan.test.mjs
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
  potong("/* BAGIKAN-KONTAK-PESAN-MULAI */", "/* BAGIKAN-KONTAK-PESAN-SELESAI */") +
  potong("/* SALIN-KONTAK-PESAN-MULAI */", "/* SALIN-KONTAK-PESAN-SELESAI */");
const api = new Function(kode + `
  return { MAKS_SALIN_KONTAK, kontakSalinPesan,
    nilaiSalinKontak, jenisSalinKontak,
    daftarTampilSalinKontak, labelTampilSalinKontak,
    labelPilihanSalinKontak, labelAksesSalinKontak,
    salinKontakDipilih };`)();

const pesan = (text, lebih = {}) => ({
  id: "m1", from: "pasangan", ts: 1767052800000, text,
  quote: { name: "Dia", text: "mailto:kutipan@contoh.id" },
  forwarded: 2, ...lebih,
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
    toast: (t) => catat.toast.push(t),
  };
  return { env, catat };
}

test("satu kontak: alamat persis saja tanpa skema yang tersalin", async () => {
  const daftar = api.kontakSalinPesan(
    pesan("hubungi *segera* mailto:budi.santoso@contoh.id ya"), false);
  assert.equal(daftar.length, 1);
  assert.equal(api.nilaiSalinKontak(daftar[0]),
    "budi.santoso@contoh.id");
  assert.equal(api.jenisSalinKontak(daftar[0]), "email");
  assert.equal(api.labelTampilSalinKontak(daftar), "Salin kontak");
  assert.equal(api.labelAksesSalinKontak(daftar[0], 0, 1),
    "Salin kontak email budi.santoso@contoh.id " +
    "ke clipboard perangkat ini");
  const { env, catat } = lingkungan();
  assert.equal(await api.salinKontakDipilih(daftar[0], env),
    "tersalin");
  // persis alamatnya: tanpa mailto:, nama, subjek, teks lain
  assert.deepEqual(catat.clipboard, ["budi.santoso@contoh.id"]);
  assert.deepEqual(catat.toast, ["Email disalin"]);
});

test("nomor telepon: persis seperti diketik, ekstensi ikut", async () => {
  const daftar = api.kontakSalinPesan(
    pesan("tel:+62-812-3456-7890 atau tel:0215551234;ext=89"), false);
  assert.deepEqual(daftar.map(api.nilaiSalinKontak),
    ["+62-812-3456-7890", "0215551234 ext. 89"]);
  assert.equal(api.jenisSalinKontak(daftar[0]), "nomor telepon");
  const { env, catat } = lingkungan();
  assert.equal(await api.salinKontakDipilih(daftar[1], env),
    "tersalin");
  assert.deepEqual(catat.clipboard, ["0215551234 ext. 89"]);
  assert.deepEqual(catat.toast, ["Nomor telepon disalin"]);
});

test("hanya mailto/tel bisa diketuk: query/monospace/http tidak", () => {
  const daftar = api.kontakSalinPesan(pesan(
    "https://contoh.id/a ```mailto:code@contoh.id``` " +
    "mailto:ada@contoh.id?subject=Halo " +
    "mailto:ada@contoh.id?body=isi " +
    "mailto:ada@contoh.id?cc=jahat@contoh.id " +
    "mailto:ada@contoh.id?bcc=jahat@contoh.id " +
    "mailto:satu@contoh.id,dua@contoh.id " +
    "budi@contoh.id 08123456789 tel:*123# " +
    "mailto:nyata@contoh.id"), false);
  assert.deepEqual(daftar.map(api.nilaiSalinKontak),
    ["nyata@contoh.id"]);
});

test("sekali-lihat/media tidak, keterangan media biasa ikut, PIN tidak", () => {
  const teks = "mailto:budi@contoh.id";
  for (const lebih of [
    { sekaliLihat: true }, { sekaliDengar: true },
    { sekaliBaca: true }, { deleted: true }, { system: true },
    { poll: { q: "?", options: ["a", "b"] } },
    { lokasi: { lat: -6.9, lon: 106.9, akurasi: 10 } },
    { kontak: { nama: "Dia", nomor: "08123456789" } },
    { sticker: "🙂" }, { stickerPhoto: true, imgId: "s1" },
  ]) {
    assert.deepEqual(
      api.kontakSalinPesan(pesan(teks, lebih), false), [],
      JSON.stringify(lebih));
  }
  // keterangan foto/berkas yang kontaknya bisa diketuk ikut
  assert.equal(api.kontakSalinPesan(
    pesan(teks, { imgId: "foto1" }), false).length, 1);
  assert.equal(api.kontakSalinPesan(
    pesan(teks, { fileName: "a.pdf", imgId: "f1" }), false).length, 1);
  assert.deepEqual(api.kontakSalinPesan(pesan(teks), true), []);
});

test("banyak kontak: label elipsis, pilihan jenis+nilai, dobel sekali", () => {
  const daftar = api.kontakSalinPesan(pesan(
    "mailto:a@contoh.id tel:+628123456789 mailto:a@contoh.id"),
    false);
  assert.equal(daftar.length, 2);
  assert.equal(api.labelTampilSalinKontak(daftar), "Salin kontak…");
  assert.equal(api.labelPilihanSalinKontak(daftar[0], 0, 2),
    "Salin kontak 1 dari 2: email a@contoh.id");
  assert.equal(api.labelPilihanSalinKontak(daftar[1], 1, 2),
    "Salin kontak 2 dari 2: nomor telepon +628123456789");
  assert.equal(api.labelAksesSalinKontak(daftar[1], 1, 2),
    "Salin kontak 2 dari 2: nomor telepon +628123456789 " +
    "ke clipboard perangkat ini");
});

test("daftar maksimal 20 unik urut kemunculan, sisa dicatat", () => {
  const banyak = Array.from({ length: 25 },
    (_, i) => "mailto:u" + i + "@contoh.id").join(" ");
  const daftar = api.kontakSalinPesan(pesan(banyak), false);
  const rencana = api.daftarTampilSalinKontak(daftar);
  assert.equal(api.MAKS_SALIN_KONTAK, 20);
  assert.equal(rencana.tampil.length, 20);
  assert.equal(rencana.total, 25);
  assert.equal(rencana.sisa, 5);
  assert.equal(api.nilaiSalinKontak(rencana.tampil[0]),
    "u0@contoh.id");
  assert.equal(api.nilaiSalinKontak(rencana.tampil[19]),
    "u19@contoh.id");
});

test("PIN terkunci: clipboard tidak disentuh, toast jujur", async () => {
  const seg = api.kontakSalinPesan(
    pesan("mailto:budi@contoh.id"), false)[0];
  const { env, catat } = lingkungan({ terkunci: true });
  assert.equal(await api.salinKontakDipilih(seg, env), "terkunci");
  assert.deepEqual(catat.clipboard, []);
  assert.deepEqual(catat.cadangan, []);
  assert.deepEqual(catat.toast, [
    "PIN terkunci, kontak tidak bisa disalin. Buka kunci dulu ya."]);
});

test("clipboard ditolak: cadangan; dua-duanya gagal toast jujur", async () => {
  const seg = api.kontakSalinPesan(
    pesan("tel:+628123456789"), false)[0];
  const satu = lingkungan({ clipboardGagal: true });
  assert.equal(await api.salinKontakDipilih(seg, satu.env),
    "tersalin");
  assert.deepEqual(satu.catat.cadangan, ["+628123456789"]);
  assert.deepEqual(satu.catat.toast, ["Nomor telepon disalin"]);
  const dua = lingkungan(
    { clipboardGagal: true, cadanganOk: false });
  assert.equal(await api.salinKontakDipilih(seg, dua.env), "gagal");
  assert.deepEqual(dua.catat.toast, ["Gagal menyalin kontak"]);
});

test("PIN mengunci selagi clipboard menunggu: cadangan tidak jalan", async () => {
  const seg = api.kontakSalinPesan(
    pesan("mailto:budi@contoh.id"), false)[0];
  const { env, catat } = lingkungan(
    { clipboardGagal: true, kunciSesudahClipboard: true });
  assert.equal(await api.salinKontakDipilih(seg, env), "terkunci");
  assert.deepEqual(catat.cadangan, []);
});

test("bukan kontak (http/kosong): ditolak jujur, clipboard utuh", async () => {
  for (const seg of [{ skema: "https", teks: "https://contoh.id" },
      null, undefined, {}]) {
    const { env, catat } = lingkungan();
    assert.equal(await api.salinKontakDipilih(seg, env),
      "bukan-kontak");
    assert.deepEqual(catat.clipboard, []);
    assert.deepEqual(catat.toast, ["Gagal menyalin kontak"]);
  }
});

test("permukaan halaman: gelembung, berbintang, sematan, PIN", () => {
  assert.ok(html.includes(
    '<button class="btn ghost" id="actCopyContact" ' +
    'aria-label="Salin kontak dari pesan ini ke clipboard ' +
    'perangkat ini" hidden>Salin kontak</button>'));
  assert.ok(html.includes('id="pinSalinKontak"'));
  assert.ok(html.includes(
    '<dialog id="salinKontakDlg" role="dialog" ' +
    'aria-modal="true" aria-labelledby="salinKontakTitle"'));
  assert.ok(html.includes('id="salinKontakManualInput" readonly'));
  assert.ok(html.includes(
    "#salinKontakIsi .btn{min-height:48px;"));
  assert.ok(html.includes(
    "body.terkunci #salinKontakDlg{display:none}"));
  assert.ok(html.includes("daftarSalinKontakCuplikan(x.id, x.text)"));
  assert.ok(html.includes("daftarSalinKontakCuplikan(p.id, p.text)"));
  // tombol berbintang ada di renderStarred, bukan renderJadwal
  const bintang = potong("function renderStarred() {",
    "$(\"starredClearAll\")");
  assert.ok(bintang.includes("salinKontakBintang"));
  const jadwal = potong("function renderJadwal() {",
    "async function checkJadwal() {");
  assert.ok(!jadwal.includes("salinKontakBintang"));
  // alur dialog: clipboard saja + kolom manual, tanpa
  // membuka/bagikan/fetch/sinyal ke tujuan, server, pasangan
  const alur = potong("function bukaSalinKontak(daftar, pemicu) {",
    "// Alur bagikan tautan:");
  assert.ok(alur.includes("salinKontakDipilih("));
  assert.ok(alur.includes(
    "manualInput.value = nilaiSalinKontak(seg);"));
  assert.ok(alur.includes("manualInput.focus(); manualInput.select();"));
  assert.ok(alur.includes("pertama.focus();"));
  for (const dilarang of ["sendSignal", "fetch(", "window.open",
      "navigator.share"]) {
    assert.ok(!alur.includes(dilarang), dilarang);
  }
  // PIN mengunci: dialog ditutup+dikosongkan, tombol direset
  const kunci = potong("function pinKunci() {",
    "function pinBukaLayar() {");
  assert.ok(kunci.includes(
    'if ($("salinKontakDlg").open) $("salinKontakDlg").close();'));
  assert.ok(kunci.includes("bersihkanSalinKontak(false);"));
  assert.ok(kunci.includes('$("actCopyContact").hidden = true;'));
  assert.ok(kunci.includes('$("pinSalinKontak").hidden = true;'));
  // ekspor tetap teks: tidak ada tombol salin kontak di ekspor
  assert.ok(!html.includes("eksporSalinKontak"));
});
