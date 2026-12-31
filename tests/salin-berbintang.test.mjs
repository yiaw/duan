// Harness salin teks/keterangan dari daftar berbintang.
// Menjalankan potongan asli public/index.html di antara
// penanda SALIN-TEKS-PESAN (plus lokasiSah/kontakSah asli),
// bukan salinan logikanya. Permukaan daftar berbintang
// dicek dari teks halaman.
// Jalan: node --test tests/salin-berbintang.test.mjs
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
  return { jenisSalinBerbintang, labelTampilSalinBerbintang,
    labelAksesSalinBerbintang, salinBerbintang };`)();

const KETERANGAN = "  foto *liburan* 📸 kemarin\n" +
  "baris dua https://contoh.id/undangan?a=1  ";
const CUPLIKAN = "★ foto liburan kemarin (cuplikan basi)";
const pesan = (lebih = {}) => ({
  id: "m1", from: "pasangan", ts: 1767052800000,
  text: KETERANGAN, imgId: "foto1", ...lebih,
});
function lingkungan({ terkunci = false, clipboardGagal = false,
  cadanganOk = true, abort = false } = {}) {
  const catat = { clipboard: [], cadangan: [], toast: [], manual: [] };
  const env = {
    terkunci: () => terkunci,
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
  assert.equal(api.jenisSalinBerbintang(
    pesan({ imgId: undefined }), false), "teks");
  for (const lebih of [
    { imgId: "foto1" }, { imgData: "data:," },
    { fileName: "dokumen.pdf", imgId: "berkas1" },
    { voice: true, imgId: "suara1" }, { audioData: "data:," },
  ]) {
    assert.equal(api.jenisSalinBerbintang(pesan(lebih), false),
      "keterangan", JSON.stringify(lebih));
  }
  assert.equal(api.labelTampilSalinBerbintang("teks"),
    "Salin teks pesan");
  assert.equal(api.labelTampilSalinBerbintang("keterangan"),
    "Salin keterangan");
  assert.equal(api.labelAksesSalinBerbintang("teks"),
    "Salin teks lengkap pesan berbintang ini ke clipboard perangkat ini");
  assert.equal(api.labelAksesSalinBerbintang("keterangan"),
    "Salin keterangan lengkap pesan berbintang ini ke clipboard perangkat ini");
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
    assert.equal(api.jenisSalinBerbintang(pesan(lebih), false),
      null, nama);
  }
  for (const m of [null, undefined, "teks", 7]) {
    assert.equal(api.jenisSalinBerbintang(m, false), null);
  }
  assert.equal(api.jenisSalinBerbintang(pesan(), true), null);
});

test("keterangan tersalin persis lengkap, bukan cuplikan/nama berkas", async () => {
  for (const lebih of [
    { imgId: "foto1" }, { fileName: "rahasia.pdf", imgId: "b1" },
    { voice: true, imgId: "suara1" },
  ]) {
    const { env, catat } = lingkungan();
    assert.equal(await api.salinBerbintang(
      pesan(lebih), CUPLIKAN, env), "tersalin");
    // multiline, emoji, tautan, spasi tepi utuh; tanpa
    // nama berkas/URL berkas/metadata/cuplikan basi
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
  const versiBaru = "alamat baru sesudah diedit";
  assert.equal(await api.salinBerbintang(
    pesan({ text: versiBaru }), CUPLIKAN, env), "tersalin");
  assert.deepEqual(catat.clipboard, [versiBaru]);
});

test("teks biasa tetap tersalin seperti sebelumnya", async () => {
  const { env, catat } = lingkungan();
  assert.equal(await api.salinBerbintang(
    pesan({ imgId: undefined, text: "halo lengkap" }),
    CUPLIKAN, env), "tersalin");
  assert.deepEqual(catat.clipboard, ["halo lengkap"]);
  assert.deepEqual(catat.toast,
    ["Teks pesan tersalin ke clipboard perangkat ini."]);
});

test("asli hilang/terhapus: toast jujur, cuplikan tidak disalin", async () => {
  for (const asli of [null, pesan({ deleted: true })]) {
    const { env, catat } = lingkungan();
    assert.equal(await api.salinBerbintang(asli, CUPLIKAN, env),
      "asli-hilang");
    assert.deepEqual(catat.clipboard, []);
    assert.deepEqual(catat.cadangan, []);
    assert.deepEqual(catat.manual, []);
    assert.deepEqual(catat.toast, [
      "Pesan asli tidak tersedia di perangkat ini, jadi " +
      "teks lengkapnya tidak bisa disalin. Cuplikannya tidak disalin."]);
  }
});

test("sekali-lihat dan tanpa keterangan ditolak, clipboard utuh", async () => {
  const sekali = lingkungan();
  assert.equal(await api.salinBerbintang(
    pesan({ sekaliLihat: true }), CUPLIKAN, sekali.env),
    "bukan-teks");
  assert.deepEqual(sekali.catat.clipboard, []);
  assert.deepEqual(sekali.catat.toast,
    ["Pesan sekali-lihat tidak bisa disalin."]);
  const kosong = lingkungan();
  assert.equal(await api.salinBerbintang(
    pesan({ text: "" }), CUPLIKAN, kosong.env), "bukan-teks");
  assert.deepEqual(kosong.catat.clipboard, []);
  assert.deepEqual(kosong.catat.cadangan, []);
  assert.deepEqual(kosong.catat.toast,
    ["Media ini tidak punya keterangan untuk disalin."]);
});

test("PIN terkunci dicek ulang: tidak ada jalan salin", async () => {
  for (const asli of [pesan(), pesan({ imgId: undefined })]) {
    const { env, catat } = lingkungan({ terkunci: true });
    assert.equal(await api.salinBerbintang(asli, CUPLIKAN, env),
      "terkunci");
    assert.deepEqual(catat.clipboard, []);
    assert.deepEqual(catat.cadangan, []);
    assert.deepEqual(catat.manual, []);
  }
});

test("AbortError diam: tanpa cadangan, toast, atau manual", async () => {
  const { env, catat } = lingkungan({ abort: true });
  assert.equal(await api.salinBerbintang(pesan(), CUPLIKAN, env),
    "batal");
  assert.deepEqual(catat.cadangan, []);
  assert.deepEqual(catat.toast, []);
  assert.deepEqual(catat.manual, []);
});

test("clipboard ditolak: cadangan, lalu manual keterangan lengkap", async () => {
  const cadangan = lingkungan({ clipboardGagal: true });
  assert.equal(await api.salinBerbintang(
    pesan(), CUPLIKAN, cadangan.env), "tersalin");
  assert.deepEqual(cadangan.catat.cadangan, [KETERANGAN]);
  const manual = lingkungan(
    { clipboardGagal: true, cadanganOk: false });
  assert.equal(await api.salinBerbintang(
    pesan(), CUPLIKAN, manual.env), "gagal");
  assert.deepEqual(manual.catat.manual,
    [[KETERANGAN, "keterangan"]]);
  assert.deepEqual(manual.catat.toast, [
    "Keterangan gagal disalin, clipboard ditolak browser. Coba lagi ya."]);
});

test("halaman: baris berbintang, urutan, fokus, PIN, lokal saja", () => {
  const bintang = potong("function renderStarred() {",
    '$("starredClearAll")');
  // jenis dari pesan asli per id + PIN, label per jenis,
  // target sentuh 48px, penanda baris buat fokus
  assert.ok(bintang.includes("jenisSalinBerbintang("));
  assert.ok(bintang.includes("messages.get(x.id)"));
  assert.ok(bintang.includes("salinPesanTerkunciPin()"));
  assert.ok(bintang.includes(
    "labelTampilSalinBerbintang(jenisSalinBintang)"));
  assert.ok(bintang.includes(
    "labelAksesSalinBerbintang(jenisSalinBintang)"));
  assert.ok(bintang.includes(
    "salinTeksBintang.dataset.salinBerbintang = x.id;"));
  assert.ok(bintang.includes(
    '"padding:12px 10px;min-height:48px"'));
  // klik: tidak lompat, anti dobel, mode berbintang,
  // fokus kembali bila dialog manual tidak terbuka
  assert.ok(bintang.includes("e.stopPropagation();"));
  assert.ok(bintang.includes(
    "if (salinTeksBintang.disabled) return;"));
  assert.ok(bintang.includes(
    "salinTeksBintang.disabled = true;"));
  assert.ok(bintang.includes(
    "salinTeksBintang.disabled = false;"));
  assert.ok(bintang.includes(
    'salinTeksBintang, "berbintang")'));
  assert.ok(bintang.includes("salinTeksBintang.focus()"));
  // urutan baris: salin teks/keterangan sebelum salin tautan
  assert.ok(bintang.indexOf("if (salinTeksBintang) row.append") <
    bintang.indexOf("if (salinBintang) row.append"));
  // alur bersama mencari ulang per id, mode berbintang,
  // manual per jenis, dialog berbintang tidak ditutup
  const alur = potong("async function bukaSalinTeksPermukaan",
    '$("salinTeksDlg").addEventListener("close"');
  assert.ok(alur.includes("messages.get(id) || null"));
  assert.ok(alur.includes('mode === "berbintang"'));
  assert.ok(alur.includes("salinBerbintang"));
  assert.ok(alur.includes('"Salin keterangan pesan"'));
  assert.ok(!alur.includes('$("starredDlg").close()'));
  assert.ok(alur.includes("bersihkanSalinTeks(true)"));
  assert.ok(!alur.includes("sendSignal"));
  assert.ok(!alur.includes("fetch("));
  // PIN mengunci menutup+membersihkan dialog manual
  const kunci = potong("function pinKunci() {",
    "function pinBukaLayar() {");
  assert.ok(kunci.includes(
    'if ($("salinTeksDlg").open) $("salinTeksDlg").close();'));
  assert.ok(html.includes(
    "body.terkunci #salinTeksDlg{display:none}"));
});
