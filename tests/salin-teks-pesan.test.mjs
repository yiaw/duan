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
    salinTeksPesan, teksSalinTeksPermukaan,
    bolehTampilSalinTeksPermukaan, salinTeksPermukaan };`)();

const MENTAH = "  *tebal* _miring_ ~coret~ ```kode```\nbaris kedua\n\nbaris keempat  ";
const pesanTeks = (lebih = {}) => ({
  id: "m1", from: "pasangan", ts: 1767052800000, text: MENTAH,
  quote: { name: "Dia", text: "kutipan lama" }, forwarded: 2,
  ...lebih,
});
function lingkungan({ terkunci = false, clipboardGagal = false,
  cadanganOk = true, kunciSesudahClipboard = false } = {}) {
  const catat = { clipboard: [], cadangan: [], toast: [],
    manual: [] };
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
    tampilManual: (teks) => catat.manual.push(teks),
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
  // label dinamis: teks biasa "Salin teks pesan", media
  // biasa berketerangan "Salin keterangan" (lihat
  // salin-keterangan-gelembung.test.mjs)
  assert.ok(html.includes("jenisSalinGelembung(m,"));
  assert.ok(html.includes('$("actCopy").hidden = !jenisSalinBub;'));
  assert.ok(html.includes("labelTampilSalinGelembung(jenisSalinBub)"));
  // dialog aksi ikut tertutup saat PIN mengunci
  const kunci = potong("function pinKunci() {", "function pinBukaLayar() {");
  assert.ok(kunci.includes('if ($("msgActions").open) $("msgActions").close();'));
  // penangan klik: clipboard perangkat ini saja, tanpa label
  // diteruskan, tanpa sinyal/jaringan
  const klik = potong('$("actCopy").addEventListener("click"',
    '$("actStar").addEventListener("click"');
  // klik mencari ulang pesan asli per id lewat alur bersama
  // (clipboard + cadangan ada di lingkunganSalinTautan)
  assert.ok(klik.includes("bukaSalinTeksPermukaan(m.id, m.text, baris,"));
  assert.ok(klik.includes('"gelembung", jenisAwal)'));
  const lingkungan = potong("function lingkunganSalinTautan() {",
    "// Alur salin tautan:");
  assert.ok(lingkungan.includes("navigator.clipboard.writeText(teks)"));
  assert.ok(lingkungan.includes('document.execCommand("copy")'));
  assert.ok(!klik.includes("labelTeruskan"));
  assert.ok(!klik.includes("sendSignal"));
  assert.ok(!klik.includes("fetch("));
});

// --- permukaan berbintang & sematan (30 Des 07.01) ---
// Teks lengkap jauh di atas cuplikan berbintang 160 huruf,
// dengan penanda format, tautan, kontak, dan baris baru.
const PANJANG = "*penting* " + "isi lengkap ".repeat(30) +
  "https://contoh.id/jalur mailto:budi@contoh.id\n" +
  "baris terakhir _miring_";
const CUPLIKAN_BINTANG = PANJANG.slice(0, 160);
const CUPLIKAN_SEMAT = PANJANG.split("\n")[0].slice(0, 160);

test("berbintang/sematan: salinan lengkap >160, bukan cuplikan", async () => {
  assert.ok(PANJANG.length > 160);
  assert.equal(CUPLIKAN_BINTANG.length, 160);
  const asli = pesanTeks({ text: PANJANG });
  for (const cuplikan of [CUPLIKAN_BINTANG, CUPLIKAN_SEMAT]) {
    assert.equal(api.bolehTampilSalinTeksPermukaan(
      asli, cuplikan, false), true);
    assert.equal(api.teksSalinTeksPermukaan(
      asli, cuplikan, false), PANJANG);
    const { env, catat } = lingkungan();
    assert.equal(await api.salinTeksPermukaan(
      asli, cuplikan, env), "tersalin");
    // persis lengkap: penanda ikut, tanpa nama/waktu, dan
    // jelas bukan cuplikan terpotongnya
    assert.deepEqual(catat.clipboard, [PANJANG]);
    assert.notEqual(catat.clipboard[0], cuplikan);
    assert.ok(catat.clipboard[0].endsWith("baris terakhir _miring_"));
  }
  // versi terakhir yang tersimpan yang disalin, bukan
  // cuplikan lama dari sebelum pesan diedit
  const sesudahEdit = pesanTeks({ text: PANJANG + " (revisi)" });
  const { env, catat } = lingkungan();
  assert.equal(await api.salinTeksPermukaan(
    sesudahEdit, CUPLIKAN_BINTANG, env), "tersalin");
  assert.deepEqual(catat.clipboard, [PANJANG + " (revisi)"]);
});

test("pesan asli hilang: tombol tidak tampil, cuplikan tidak disalin", async () => {
  for (const cuplikan of [CUPLIKAN_BINTANG, CUPLIKAN_SEMAT,
      "cuplikan pendek", ""]) {
    assert.equal(api.bolehTampilSalinTeksPermukaan(
      null, cuplikan, false), false);
    assert.equal(api.teksSalinTeksPermukaan(
      null, cuplikan, false), null);
    const { env, catat } = lingkungan();
    assert.equal(await api.salinTeksPermukaan(
      null, cuplikan, env), "asli-hilang");
    assert.deepEqual(catat.clipboard, []);
    assert.deepEqual(catat.cadangan, []);
    assert.deepEqual(catat.manual, []);
    assert.deepEqual(catat.toast, [
      "Pesan asli sudah tidak ada di riwayat perangkat ini, " +
      "jadi teks lengkapnya tidak bisa disalin. " +
      "Cuplikannya tidak disalin."]);
  }
});

test("permukaan: sekali-lihat/media dan PIN tidak dapat", async () => {
  for (const lebih of [
    { sekaliLihat: true }, { sekaliDengar: true },
    { sekaliBaca: true }, { imgId: "foto1" },
    { voice: true }, { fileName: "a.pdf" },
    { sticker: "🙂" },
  ]) {
    const asli = pesanTeks({ text: PANJANG, ...lebih });
    assert.equal(api.bolehTampilSalinTeksPermukaan(
      asli, CUPLIKAN_BINTANG, false), false, JSON.stringify(lebih));
    const { env, catat } = lingkungan();
    assert.equal(await api.salinTeksPermukaan(
      asli, CUPLIKAN_BINTANG, env), "bukan-teks");
    assert.deepEqual(catat.clipboard, []);
    assert.deepEqual(catat.manual, []);
  }
  const asli = pesanTeks({ text: PANJANG });
  assert.equal(api.bolehTampilSalinTeksPermukaan(
    asli, CUPLIKAN_SEMAT, true), false);
  const { env, catat } = lingkungan({ terkunci: true });
  assert.equal(await api.salinTeksPermukaan(
    asli, CUPLIKAN_SEMAT, env), "terkunci");
  assert.deepEqual(catat.clipboard, []);
  assert.deepEqual(catat.cadangan, []);
  assert.deepEqual(catat.manual, []);
});

test("permukaan: clipboard gagal, kolom manual teks lengkap + toast", async () => {
  const asli = pesanTeks({ text: PANJANG });
  const { env, catat } = lingkungan(
    { clipboardGagal: true, cadanganOk: false });
  assert.equal(await api.salinTeksPermukaan(
    asli, CUPLIKAN_BINTANG, env), "gagal");
  // kolom manual menerima teks lengkap, bukan cuplikan
  assert.deepEqual(catat.manual, [PANJANG]);
  assert.deepEqual(catat.toast, [
    "Teks pesan gagal disalin, clipboard ditolak browser. Coba lagi ya."]);
  // PIN mengunci selagi clipboard menunggu: tidak ada
  // cadangan dan tidak ada kolom manual yang bocor
  const kunci = lingkungan(
    { clipboardGagal: true, kunciSesudahClipboard: true });
  assert.equal(await api.salinTeksPermukaan(
    asli, CUPLIKAN_SEMAT, kunci.env), "terkunci");
  assert.deepEqual(kunci.catat.cadangan, []);
  assert.deepEqual(kunci.catat.manual, []);
});

test("permukaan halaman: urutan tombol, dialog tetap, PIN", () => {
  // banner sematan: satu tombol ringkas sebelum tautan/kontak
  const pin = html.indexOf('id="pinSalinTeks"');
  assert.ok(pin > 0 && pin < html.indexOf('id="pinSalinTautan"'));
  assert.ok(pin < html.indexOf('id="pinSalinKontak"'));
  assert.ok(html.includes(
    'id="pinSalinTeks" aria-label="Salin teks lengkap pesan ' +
    'disematkan ke clipboard perangkat ini" hidden>Salin teks</button>'));
  assert.ok(html.includes("@media(max-width:600px){.pinbar{"));
  // renderPinned: tampil hanya dari pesan asli, bukan cuplikan
  const renderPin = potong("function renderPinned() {",
    "function unpin() {");
  assert.ok(renderPin.includes("jenisSalinSematan("));
  assert.ok(renderPin.includes(
    '$("pinSalinTeks").hidden = !jenisPinSalin;'));
  assert.ok(renderPin.includes("messages.get(p.id)"));
  // klik sematan mencari ulang pesan asli lewat id
  const klikPin = potong('$("pinSalinTeks").addEventListener',
    '$("pinSalinTautan").addEventListener');
  assert.ok(klikPin.includes(
    'bukaSalinTeksPermukaan(p.id, p.text, tombol, "sematan")'));
  assert.ok(klikPin.includes("e.stopPropagation()"));
  // berbintang: tombol sebelum salin tautan/kontak di baris
  // yang sama, label membedakan dari tautan/kontak
  const bintang = potong("function renderStarred() {",
    '$("starredClearAll")');
  assert.ok(bintang.includes(
    "labelTampilSalinBerbintang(jenisSalinBintang)"));
  assert.ok(bintang.indexOf("if (salinTeksBintang) row.append") <
    bintang.indexOf("if (salinBintang) row.append"));
  assert.ok(bintang.indexOf("if (salinTeksBintang) row.append") <
    bintang.indexOf("if (salinKontakBintang) row.append"));
  assert.ok(bintang.includes(
    'bukaSalinTeksPermukaan(x.id, x.text,'));
  // alur permukaan tidak menutup dialog berbintang dan
  // mengembalikan fokus ke tombol pemicu
  const alur = potong("async function bukaSalinTeksPermukaan",
    '$("salinTeksDlg").addEventListener("close"');
  assert.ok(!alur.includes('$("starredDlg").close()'));
  assert.ok(alur.includes("messages.get(id) || null"));
  assert.ok(alur.includes("bersihkanSalinTeks(true)"));
  assert.ok(!alur.includes("sendSignal"));
  assert.ok(!alur.includes("fetch("));
  // kolom manual + penjaga PIN
  assert.ok(html.includes(
    '<textarea id="salinTeksManualInput" readonly'));
  assert.ok(html.includes(
    "body.terkunci #salinTeksDlg{display:none}"));
  const kunci = potong("function pinKunci() {",
    "function pinBukaLayar() {");
  assert.ok(kunci.includes(
    'if ($("salinTeksDlg").open) $("salinTeksDlg").close();'));
  assert.ok(kunci.includes("bersihkanSalinTeks(false);"));
  assert.ok(kunci.includes('$("pinSalinTeks").hidden = true;'));
});

// --- permukaan hasil pencarian (30 Des 09.01) ---
// Cuplikan hasil pencarian hanya di sekitar kata kunci dan
// bisa berlabel diteruskan; yang disalin tetap teks mentah
// lengkap versi terakhir pesan asli, bukan cuplikan itu.
const CUPLIKAN_CARI = "diteruskan: …isi lengkap isi lengkap " +
  "kata-kunci-di-tengah…";

test("hasil pencarian: salinan lengkap terbaru, bukan cuplikan", async () => {
  const asli = pesanTeks({ text: PANJANG });
  assert.equal(api.bolehTampilSalinTeksPermukaan(
    asli, CUPLIKAN_CARI, false), true);
  assert.equal(api.teksSalinTeksPermukaan(
    asli, CUPLIKAN_CARI, false), PANJANG);
  const { env, catat } = lingkungan();
  assert.equal(await api.salinTeksPermukaan(
    asli, CUPLIKAN_CARI, env), "tersalin");
  assert.deepEqual(catat.clipboard, [PANJANG]);
  assert.notEqual(catat.clipboard[0], CUPLIKAN_CARI);
  // pesan mengutip pesan lain: yang disalin teks pesannya
  // sendiri persis, tanpa kutipan, nama, atau waktu
  const berkutip = pesanTeks({ text: "*balasan* saya\nbaris dua",
    quote: { name: "Dia", text: "kutipan lama sekali" } });
  const q = lingkungan();
  assert.equal(await api.salinTeksPermukaan(
    berkutip, "…balasan saya…", q.env), "tersalin");
  assert.deepEqual(q.catat.clipboard, ["*balasan* saya\nbaris dua"]);
  // pesan diedit sesudah hasil pencarian tampil: klik
  // mengambil ulang per id, jadi versi terakhir yang tersalin
  const sesudahEdit = pesanTeks({ text: PANJANG + " (revisi cari)" });
  const e = lingkungan();
  assert.equal(await api.salinTeksPermukaan(
    sesudahEdit, CUPLIKAN_CARI, e.env), "tersalin");
  assert.deepEqual(e.catat.clipboard, [PANJANG + " (revisi cari)"]);
});

test("hasil pencarian: asli hilang/terhapus, cuplikan tidak disalin", async () => {
  const hilang = [null,
    pesanTeks({ text: "", deleted: true }),
    pesanTeks({ text: PANJANG, deleted: true })];
  for (const asli of hilang) {
    assert.equal(api.bolehTampilSalinTeksPermukaan(
      asli, CUPLIKAN_CARI, false), false);
    const { env, catat } = lingkungan();
    assert.equal(await api.salinTeksPermukaan(
      asli, CUPLIKAN_CARI, env), "asli-hilang");
    assert.deepEqual(catat.clipboard, []);
    assert.deepEqual(catat.cadangan, []);
    assert.deepEqual(catat.manual, []);
    assert.deepEqual(catat.toast, [
      "Pesan asli sudah tidak ada di riwayat perangkat ini, " +
      "jadi teks lengkapnya tidak bisa disalin. " +
      "Cuplikannya tidak disalin."]);
  }
});

test("hasil pencarian: sekali-lihat/media dan PIN tidak dapat", async () => {
  for (const lebih of [
    { sekaliLihat: true }, { sekaliDengar: true },
    { sekaliBaca: true }, { imgId: "foto1" },
    { voice: true, imgId: "suara1" }, { fileName: "a.pdf" },
    { sticker: "🙂" }, { stickerPhoto: true, imgId: "st1" },
    { poll: { q: "pilih?", options: ["a", "b"] } },
    { lokasi: { lat: -6.9, lon: 106.9, akurasi: 10 } },
    { kontak: { nama: "Dia", nomor: "08123456789" } },
    { mediaDibersihkan: true }, { system: true },
  ]) {
    // keterangan media ikut tercari, tapi tombol salin teks
    // lengkap tidak tampil dan klik balapan tidak menyalin
    const asli = pesanTeks({ text: PANJANG, ...lebih });
    assert.equal(api.bolehTampilSalinTeksPermukaan(
      asli, CUPLIKAN_CARI, false), false, JSON.stringify(lebih));
    const { env, catat } = lingkungan();
    assert.equal(await api.salinTeksPermukaan(
      asli, CUPLIKAN_CARI, env), "bukan-teks");
    assert.deepEqual(catat.clipboard, []);
    assert.deepEqual(catat.manual, []);
  }
  const asli = pesanTeks({ text: PANJANG });
  assert.equal(api.bolehTampilSalinTeksPermukaan(
    asli, CUPLIKAN_CARI, true), false);
  const { env, catat } = lingkungan({ terkunci: true });
  assert.equal(await api.salinTeksPermukaan(
    asli, CUPLIKAN_CARI, env), "terkunci");
  assert.deepEqual(catat.clipboard, []);
  assert.deepEqual(catat.cadangan, []);
  assert.deepEqual(catat.manual, []);
});

test("hasil pencarian: clipboard gagal, manual lengkap + toast", async () => {
  const asli = pesanTeks({ text: PANJANG });
  const { env, catat } = lingkungan(
    { clipboardGagal: true, cadanganOk: false });
  assert.equal(await api.salinTeksPermukaan(
    asli, CUPLIKAN_CARI, env), "gagal");
  assert.deepEqual(catat.manual, [PANJANG]);
  assert.deepEqual(catat.toast, [
    "Teks pesan gagal disalin, clipboard ditolak browser. Coba lagi ya."]);
  // PIN mengunci selagi clipboard menunggu: cadangan dan
  // kolom manual sama-sama ditahan
  const kunci = lingkungan(
    { clipboardGagal: true, kunciSesudahClipboard: true });
  assert.equal(await api.salinTeksPermukaan(
    asli, CUPLIKAN_CARI, kunci.env), "terkunci");
  assert.deepEqual(kunci.catat.cadangan, []);
  assert.deepEqual(kunci.catat.manual, []);
});

test("hasil pencarian halaman: tombol, dialog tetap, PIN", () => {
  const cari = potong("function runSearch() {",
    '$("callBtn").addEventListener');
  // tombol terpisah di baris hasil, label persis dan
  // aria-label menyebut permukaan hasil pencarian
  assert.ok(cari.includes(
    "labelTampilSalinPencarian(jenisSalinCari)"));
  assert.ok(cari.includes(
    "labelAksesSalinPencarian(jenisSalinCari)"));
  assert.ok(cari.includes("barisHasil.append(b);"));
  assert.ok(cari.includes("barisHasil.append(salinTeksCari);"));
  assert.ok(cari.includes("box.append(barisHasil);"));
  // tampil hanya dari pesan asli + PIN tidak terkunci,
  // bukan dari cuplikan hay
  assert.ok(cari.includes(
    "jenisSalinPencarian(\n" +
    "      messages.get(m.id), salinPesanTerkunciPin())"));
  // klik mencari ulang per id lewat alur permukaan yang
  // sama, tanpa menutup dialog pencarian, tanpa mengubah
  // kata kunci/hasil, tanpa peringatan modal (Amun)
  const klik = potong("salinTeksCari.addEventListener",
    "box.append(barisHasil);");
  assert.ok(klik.includes(
    "bukaSalinTeksPermukaan(m.id, hay,\n" +
    "              salinTeksCari, \"pencarian\", jenisSalinCari)"));
  assert.ok(klik.includes("e.stopPropagation()"));
  assert.ok(!klik.includes('$("searchDlg").close()'));
  assert.ok(!klik.includes("runSearch"));
  assert.ok(!klik.includes("searchInput"));
  assert.ok(!klik.includes("confirm("));
  assert.ok(!klik.includes("sendSignal"));
  assert.ok(!klik.includes("fetch("));
  // alur bersama: ambil ulang per id, PIN dicek sebelum
  // salin dan sebelum kolom manual tampil, dialog
  // pencarian tidak ditutup, fokus kembali ke tombol
  const alur = potong("async function bukaSalinTeksPermukaan",
    '$("salinTeksDlg").addEventListener("close"');
  assert.ok(alur.includes("messages.get(id) || null"));
  assert.ok(alur.includes(
    "if (salinPesanTerkunciPin()) { toast(\"Terkunci\"); return; }"));
  assert.ok(alur.includes(
    "tampilManual: (teks, jenis) => {\n" +
    "      if (salinPesanTerkunciPin()) return;"));
  assert.ok(!alur.includes('$("searchDlg").close()'));
  assert.ok(!alur.includes("confirm("));
  assert.ok(alur.includes("bersihkanSalinTeks(true)"));
  const bersih = potong("function bersihkanSalinTeks",
    "async function bukaSalinTeksPermukaan");
  assert.ok(bersih.includes("pemicu.focus()"));
  assert.ok(bersih.includes("!salinPesanTerkunciPin()"));
  // PIN mengunci: dialog pencarian + salin manual tertutup
  // dan dibersihkan, tidak ada tombol/cuplikan tertinggal
  const kunci = potong("function pinKunci() {",
    "function pinBukaLayar() {");
  assert.ok(kunci.includes(
    'if ($("searchDlg").open) $("searchDlg").close();'));
  assert.ok(kunci.includes("bersihkanPencarian();"));
  assert.ok(kunci.includes(
    'if ($("salinTeksDlg").open) $("salinTeksDlg").close();'));
  assert.ok(html.includes(
    "body.terkunci #salinTeksDlg{display:none}"));
});
