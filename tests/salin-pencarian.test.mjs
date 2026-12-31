// Harness salin teks/keterangan dari baris hasil
// pencarian. Menjalankan potongan asli public/index.html
// di antara penanda SALIN-TEKS-PESAN dan FILTER-PENCARIAN
// (plus lokasiSah/kontakSah dan kawan-kawannya asli),
// bukan salinan logikanya. Permukaan hasil pencarian
// dicek dari teks halaman.
// Jalan: node --test tests/salin-pencarian.test.mjs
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
  potong("function ekstensiBerkas(nama) {",
    "function formatUkuranDokumen(byte) {") +
  potong("function dokumenVideo(m) {", "/* DOKUMEN-SELESAI */") +
  potong("function labelTeruskan(m) {",
    "/* ---------- penyimpanan lokal ruangan ini ---------- */") +
  potong("function lokasiSah(lokasi) {", "function fmtKoordinat(v) {") +
  potong("function bersihKontak(v) {", "function teksCadanganKontak(kontak) {") +
  potong("/* SALIN-TEKS-PESAN-MULAI */", "/* SALIN-TEKS-PESAN-SELESAI */") +
  potong("/* FILTER-PENCARIAN-MULAI */", "/* FILTER-PENCARIAN-SELESAI */");
const api = new Function(kode + `
  return { jenisSalinPencarian, labelTampilSalinPencarian,
    labelAksesSalinPencarian, salinPencarian,
    jenisCariPesan, teksCariPesan, saringPencarianChat };`)();

const KETERANGAN = "  kode gerbang *4821* 📸\n" +
  "baris dua https://contoh.id/undangan?a=1  ";
const CUPLIKAN = "…kode gerbang 4821… (cuplikan pencarian)";
const pesan = (lebih = {}) => ({
  id: "m1", from: "pasangan", ts: 1767052800000,
  text: KETERANGAN, imgId: "foto1", ...lebih,
});
function lingkungan({ terkunci = false, clipboardGagal = false,
  cadanganOk = true, abort = false, jenisAwal = "keterangan" } = {}) {
  const catat = { clipboard: [], cadangan: [], toast: [], manual: [] };
  const env = {
    terkunci: () => terkunci,
    jenisAwal,
    tulisClipboard: async (teks) => {
      catat.clipboard.push(teks);
      if (abort) {
        const e = new Error("dibatalkan"); e.name = "AbortError";
        throw e;
      }
      if (clipboardGagal) throw new Error("clipboard ditolak");
    },
    salinCadangan: (teks) => { catat.cadangan.push(teks); return cadanganOk; },
    toast: (pesanToast) => catat.toast.push(pesanToast),
    tampilManual: (teks, jenis) => catat.manual.push([teks, jenis]),
  };
  return { env, catat };
}

test("jenis: teks biasa teks, media berketerangan keterangan", () => {
  assert.equal(api.jenisSalinPencarian(
    pesan({ imgId: undefined }), false), "teks");
  for (const lebih of [
    { imgId: "foto1" }, { imgData: "data:," },
    { fileName: "dokumen.pdf", imgId: "berkas1" },
    { voice: true, imgId: "suara1" }, { audioData: "data:," },
  ]) {
    assert.equal(api.jenisSalinPencarian(pesan(lebih), false),
      "keterangan", JSON.stringify(lebih));
  }
  assert.equal(api.labelTampilSalinPencarian("teks"),
    "Salin teks lengkap");
  assert.equal(api.labelTampilSalinPencarian("keterangan"),
    "Salin keterangan");
  assert.equal(api.labelAksesSalinPencarian("teks"),
    "Salin teks lengkap pesan dari hasil pencarian ini " +
    "ke clipboard perangkat ini");
  assert.equal(api.labelAksesSalinPencarian("keterangan"),
    "Salin keterangan media hasil pencarian ini " +
    "ke clipboard perangkat ini");
});

test("jenis: sekali-lihat, tanpa keterangan, PIN tidak dapat", () => {
  const tidak = [
    ["sekali lihat berketerangan", { sekaliLihat: true }],
    ["sekali dengar", { voice: true, sekaliDengar: true }],
    ["sekali baca", { sekaliBaca: true }],
    ["media tanpa keterangan", { text: "" }],
    ["berkas tanpa keterangan", { fileName: "a.pdf", text: "" }],
    ["stiker", { sticker: "🙂" }],
    ["stiker foto", { stickerPhoto: true }],
    ["jajak", { poll: { q: "?", options: ["a"] } }],
    ["lokasi", { lokasi: { lat: -6.9, lon: 106.9, akurasi: 10 } }],
    ["kontak", { kontak: { nama: "Dia", nomor: "08123456789" } }],
    ["terhapus", { deleted: true }],
    ["sistem", { system: true }],
    ["media dibersihkan", { mediaDibersihkan: true }],
    ["keterangan bukan string", { text: 42 }],
  ];
  for (const [nama, lebih] of tidak) {
    assert.equal(api.jenisSalinPencarian(pesan(lebih), false),
      null, nama);
  }
  for (const m of [null, undefined, "teks", 7]) {
    assert.equal(api.jenisSalinPencarian(m, false), null);
  }
  assert.equal(api.jenisSalinPencarian(pesan(), true), null);
});

test("keterangan tersalin persis lengkap, bukan cuplikan/nama berkas", async () => {
  for (const lebih of [
    { imgId: "foto1" }, { fileName: "rahasia.pdf", imgId: "b1" },
    { voice: true, imgId: "suara1" },
  ]) {
    const { env, catat } = lingkungan();
    assert.equal(await api.salinPencarian(
      pesan(lebih), CUPLIKAN, env), "tersalin");
    // multiline, emoji, tautan, spasi tepi utuh; tanpa
    // nama berkas/URL berkas/metadata/cuplikan pencarian
    assert.deepEqual(catat.clipboard, [KETERANGAN]);
    assert.notEqual(catat.clipboard[0], CUPLIKAN);
    assert.deepEqual(catat.toast, ["Keterangan tersalin (" +
      [...KETERANGAN].length +
      " karakter) ke clipboard perangkat ini."]);
    assert.deepEqual(catat.cadangan, []);
    assert.deepEqual(catat.manual, []);
  }
});

test("keterangan versi terakhir menang atas cuplikan basi", async () => {
  const { env, catat } = lingkungan();
  const versiBaru = "kode gerbang sudah diganti";
  assert.equal(await api.salinPencarian(
    pesan({ text: versiBaru }), CUPLIKAN, env), "tersalin");
  assert.deepEqual(catat.clipboard, [versiBaru]);
});

test("teks biasa tetap tersalin seperti sebelumnya", async () => {
  const { env, catat } = lingkungan({ jenisAwal: "teks" });
  assert.equal(await api.salinPencarian(
    pesan({ imgId: undefined, text: "halo lengkap" }),
    CUPLIKAN, env), "tersalin");
  assert.deepEqual(catat.clipboard, ["halo lengkap"]);
  assert.deepEqual(catat.toast,
    ["Teks pesan tersalin ke clipboard perangkat ini."]);
});

test("asli hilang/terhapus: toast jujur, cuplikan tidak disalin", async () => {
  for (const asli of [null, pesan({ deleted: true })]) {
    const { env, catat } = lingkungan();
    assert.equal(await api.salinPencarian(asli, CUPLIKAN, env),
      "asli-hilang");
    assert.deepEqual(catat.clipboard, []);
    assert.deepEqual(catat.cadangan, []);
    assert.deepEqual(catat.manual, []);
    assert.deepEqual(catat.toast, [
      "Pesan asli tidak tersedia di perangkat ini, jadi " +
      "keterangannya tidak bisa disalin. " +
      "Cuplikannya tidak disalin."]);
  }
  const teks = lingkungan({ jenisAwal: "teks" });
  assert.equal(await api.salinPencarian(null, CUPLIKAN, teks.env),
    "asli-hilang");
  assert.deepEqual(teks.catat.toast, [
    "Pesan asli sudah tidak ada di riwayat perangkat ini, " +
    "jadi teks lengkapnya tidak bisa disalin. " +
    "Cuplikannya tidak disalin."]);
});

test("berubah jadi sekali-lihat/kosong ditolak, clipboard utuh", async () => {
  const sekali = lingkungan();
  assert.equal(await api.salinPencarian(
    pesan({ sekaliLihat: true }), CUPLIKAN, sekali.env),
    "bukan-teks");
  assert.deepEqual(sekali.catat.clipboard, []);
  assert.deepEqual(sekali.catat.cadangan, []);
  assert.deepEqual(sekali.catat.manual, []);
  assert.deepEqual(sekali.catat.toast,
    ["Pesan sekali-lihat tidak bisa disalin."]);
  const kosong = lingkungan();
  assert.equal(await api.salinPencarian(
    pesan({ text: "" }), CUPLIKAN, kosong.env), "bukan-teks");
  assert.deepEqual(kosong.catat.clipboard, []);
  assert.deepEqual(kosong.catat.toast,
    ["Media ini tidak punya keterangan untuk disalin."]);
});

test("PIN terkunci dicek ulang: tidak ada jalan salin", async () => {
  for (const asli of [pesan(), pesan({ imgId: undefined })]) {
    const { env, catat } = lingkungan({ terkunci: true });
    assert.equal(await api.salinPencarian(asli, CUPLIKAN, env),
      "terkunci");
    assert.deepEqual(catat.clipboard, []);
    assert.deepEqual(catat.cadangan, []);
    assert.deepEqual(catat.manual, []);
  }
});

test("AbortError diam: tanpa cadangan, toast, atau manual", async () => {
  const { env, catat } = lingkungan({ abort: true });
  assert.equal(await api.salinPencarian(pesan(), CUPLIKAN, env),
    "batal");
  assert.deepEqual(catat.cadangan, []);
  assert.deepEqual(catat.toast, []);
  assert.deepEqual(catat.manual, []);
});

test("clipboard ditolak: cadangan, lalu manual keterangan lengkap", async () => {
  const cadangan = lingkungan({ clipboardGagal: true });
  assert.equal(await api.salinPencarian(
    pesan(), CUPLIKAN, cadangan.env), "tersalin");
  assert.deepEqual(cadangan.catat.cadangan, [KETERANGAN]);
  const manual = lingkungan(
    { clipboardGagal: true, cadanganOk: false });
  assert.equal(await api.salinPencarian(
    pesan(), CUPLIKAN, manual.env), "gagal");
  assert.deepEqual(manual.catat.manual,
    [[KETERANGAN, "keterangan"]]);
  assert.deepEqual(manual.catat.toast, [
    "Keterangan gagal disalin, clipboard ditolak browser. Coba lagi ya."]);
});

test("sekali-lihat/baca tidak cocok dan tidak tampil di pencarian", () => {
  const daftar = [
    pesan({ id: "biasa" }),
    pesan({ id: "sl", sekaliLihat: true, ts: 1767052801000 }),
    pesan({ id: "sb", imgId: undefined, sekaliBaca: true,
      ts: 1767052802000 }),
    pesan({ id: "sd", voice: true, sekaliDengar: true,
      ts: 1767052803000 }),
  ];
  for (const m of daftar.slice(1)) {
    assert.equal(api.jenisCariPesan(m), null, m.id);
    assert.equal(api.teksCariPesan(m), "", m.id);
  }
  const hits = api.saringPencarianChat(
    daftar, "kode gerbang", "semua", "semua", "saya");
  assert.deepEqual(hits.map((h) => h.m.id), ["biasa"]);
  assert.ok(!JSON.stringify(hits).includes('"sl"'));
  // filter jenis saja juga tidak memunculkannya
  const foto = api.saringPencarianChat(
    daftar, "", "foto", "semua", "saya");
  assert.deepEqual(foto.map((h) => h.m.id), ["biasa"]);
});

test("halaman: baris pencarian, urutan, fokus, PIN, lokal saja", () => {
  const cari = potong("function runSearch() {",
    '$("callBtn").addEventListener');
  // jenis dari pesan asli per id + PIN, label per jenis,
  // target sentuh 48px, penanda baris buat fokus
  assert.ok(cari.includes("jenisSalinPencarian("));
  assert.ok(cari.includes("messages.get(m.id)"));
  assert.ok(cari.includes("salinPesanTerkunciPin()"));
  assert.ok(cari.includes(
    "labelTampilSalinPencarian(jenisSalinCari)"));
  assert.ok(cari.includes(
    "labelAksesSalinPencarian(jenisSalinCari)"));
  assert.ok(cari.includes(
    "salinTeksCari.dataset.salinPencarian = m.id;"));
  assert.ok(cari.includes(
    '"padding:12px 10px;min-height:48px"'));
  // klik: tidak lompat, anti dobel, mode pencarian,
  // fokus kembali bila dialog manual tidak terbuka
  assert.ok(cari.includes("e.stopPropagation();"));
  assert.ok(cari.includes("if (salinTeksCari.disabled) return;"));
  assert.ok(cari.includes("salinTeksCari.disabled = true;"));
  assert.ok(cari.includes("salinTeksCari.disabled = false;"));
  assert.ok(cari.includes(
    'salinTeksCari, "pencarian", jenisSalinCari)'));
  assert.ok(cari.includes("salinTeksCari.focus()"));
  assert.ok(!cari.includes('$("searchDlg").close()'));
  // urutan baris: salin teks/keterangan sebelum salin tautan
  assert.ok(cari.indexOf("barisHasil.append(salinTeksCari)") <
    cari.indexOf("barisHasil.append(salinTautanCari)"));
  // alur bersama mencari ulang per id, mode pencarian,
  // manual per jenis, dialog pencarian tidak ditutup
  const alur = potong("async function bukaSalinTeksPermukaan",
    '$("salinTeksDlg").addEventListener("close"');
  assert.ok(alur.includes("messages.get(id) || null"));
  assert.ok(alur.includes("salinPencarian"));
  assert.ok(alur.includes('"Salin keterangan pesan"'));
  assert.ok(!alur.includes('$("searchDlg").close()'));
  assert.ok(alur.includes("bersihkanSalinTeks(true)"));
  assert.ok(!alur.includes("sendSignal"));
  assert.ok(!alur.includes("fetch("));
  // PIN mengunci menutup+membersihkan dialog manual dan
  // dialog pencarian, jadi tombol tidak tampil terkunci
  const kunci = potong("function pinKunci() {",
    "function pinBukaLayar() {");
  assert.ok(kunci.includes(
    'if ($("salinTeksDlg").open) $("salinTeksDlg").close();'));
  assert.ok(kunci.includes(
    'if ($("searchDlg").open) $("searchDlg").close();'));
  assert.ok(html.includes(
    "body.terkunci #salinTeksDlg{display:none}"));
});
