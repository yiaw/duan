// Harness salin keterangan media biasa langsung dari
// gelembung pesan (tekan lama). Menjalankan potongan asli
// public/index.html di antara penanda SALIN-TEKS-PESAN
// (plus lokasiSah/kontakSah asli), bukan salinan logikanya.
// Permukaan menu dicek dari teks halaman.
// Jalan: node --test tests/salin-keterangan-gelembung.test.mjs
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
  potong("function lokasiSah(lokasi) {", "function fmtKoordinat(v) {") +
  potong("function bersihKontak(v) {",
    "function teksCadanganKontak(kontak) {") +
  potong("/* SALIN-TEKS-PESAN-MULAI */",
    "/* SALIN-TEKS-PESAN-SELESAI */");
const api = new Function(kode + `
  return { jenisSalinGelembung, labelTampilSalinGelembung,
    labelAksesSalinGelembung, salinGelembung };`)();

const KETERANGAN = "  kode gerbang *4821* 📸\n" +
  "baris dua https://contoh.id/undangan?a=1  ";
const SNAPSHOT_MENU = "kode gerbang lama (snapshot menu basi)";
const pesan = (lebih = {}) => ({
  id: "m1", from: "pasangan", ts: 1767052800000,
  text: KETERANGAN, imgId: "foto1", ...lebih,
});
function lingkungan({ terkunci = false, clipboardGagal = false,
  cadanganOk = true, abort = false, jenisAwal = "keterangan",
  kunciSesudahClipboard = false } = {}) {
  const catat = { clipboard: [], cadangan: [], toast: [], manual: [] };
  let kiniTerkunci = terkunci;
  const env = {
    terkunci: () => kiniTerkunci,
    jenisAwal,
    tulisClipboard: async (teks) => {
      catat.clipboard.push(teks);
      if (kunciSesudahClipboard) kiniTerkunci = true;
      if (abort) {
        const e = new Error("dibatalkan"); e.name = "AbortError";
        throw e;
      }
      if (clipboardGagal) throw new Error("clipboard ditolak");
    },
    salinCadangan: (teks) => {
      catat.cadangan.push(teks); return cadanganOk;
    },
    toast: (pesanToast) => catat.toast.push(pesanToast),
    tampilManual: (teks, jenis) => catat.manual.push([teks, jenis]),
  };
  return { env, catat };
}

test("jenis: teks biasa teks, media berketerangan keterangan", () => {
  assert.equal(api.jenisSalinGelembung(
    pesan({ imgId: undefined }), false), "teks");
  for (const lebih of [
    { imgId: "foto1" }, { imgData: "data:," },
    { fileName: "dokumen.pdf", imgId: "berkas1" },
    { fileData: "data:,", fileName: "a.pdf" },
    { voice: true, imgId: "suara1" }, { audioData: "data:," },
    { mediaData: "data:," },
  ]) {
    assert.equal(api.jenisSalinGelembung(pesan(lebih), false),
      "keterangan", JSON.stringify(lebih));
  }
  assert.equal(api.labelTampilSalinGelembung("teks"),
    "Salin teks pesan");
  assert.equal(api.labelTampilSalinGelembung("keterangan"),
    "Salin keterangan");
  assert.equal(api.labelAksesSalinGelembung("teks"),
    "Salin teks pesan ini ke clipboard perangkat ini");
  assert.equal(api.labelAksesSalinGelembung("keterangan"),
    "Salin keterangan lengkap media ini " +
    "ke clipboard perangkat ini");
});

test("jenis: sekali-lihat/dengar/baca, tanpa keterangan, PIN tidak dapat", () => {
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
    assert.equal(api.jenisSalinGelembung(pesan(lebih), false),
      null, nama);
  }
  for (const m of [null, undefined, "teks", 7]) {
    assert.equal(api.jenisSalinGelembung(m, false), null);
  }
  assert.equal(api.jenisSalinGelembung(pesan(), true), null);
});

test("keterangan tersalin persis lengkap, bukan snapshot/nama berkas", async () => {
  for (const lebih of [
    { imgId: "foto1" }, { fileName: "rahasia.pdf", imgId: "b1" },
    { voice: true, imgId: "suara1" },
  ]) {
    const m = pesan(lebih);
    const sebelum = JSON.stringify(m);
    const { env, catat } = lingkungan();
    assert.equal(await api.salinGelembung(
      m, SNAPSHOT_MENU, env), "tersalin");
    // multiline, emoji, tautan, spasi tepi utuh; tanpa
    // berkas/nama berkas/URL/metadata/snapshot menu
    assert.deepEqual(catat.clipboard, [KETERANGAN]);
    assert.notEqual(catat.clipboard[0], SNAPSHOT_MENU);
    assert.deepEqual(catat.toast, ["Keterangan tersalin (" +
      [...KETERANGAN].length +
      " karakter) ke clipboard perangkat ini."]);
    assert.deepEqual(catat.cadangan, []);
    assert.deepEqual(catat.manual, []);
    assert.equal(JSON.stringify(m), sebelum,
      "data tersimpan tidak berubah");
  }
});

test("keterangan versi terakhir menang atas snapshot menu basi", async () => {
  const { env, catat } = lingkungan();
  const versiBaru = "kode gerbang sudah diganti";
  assert.equal(await api.salinGelembung(
    pesan({ text: versiBaru }), SNAPSHOT_MENU, env), "tersalin");
  assert.deepEqual(catat.clipboard, [versiBaru]);
});

test("teks biasa tetap tersalin seperti sebelumnya", async () => {
  const { env, catat } = lingkungan({ jenisAwal: "teks" });
  assert.equal(await api.salinGelembung(
    pesan({ imgId: undefined, text: "halo lengkap" }),
    SNAPSHOT_MENU, env), "tersalin");
  assert.deepEqual(catat.clipboard, ["halo lengkap"]);
  assert.deepEqual(catat.toast,
    ["Teks pesan tersalin ke clipboard perangkat ini."]);
});

test("asli hilang/terhapus: toast jujur, snapshot tidak disalin", async () => {
  for (const asli of [null, pesan({ deleted: true })]) {
    const { env, catat } = lingkungan();
    assert.equal(await api.salinGelembung(
      asli, SNAPSHOT_MENU, env), "asli-hilang");
    assert.deepEqual(catat.clipboard, []);
    assert.deepEqual(catat.cadangan, []);
    assert.deepEqual(catat.manual, []);
    assert.deepEqual(catat.toast, [
      "Pesan asli tidak tersedia di perangkat ini, jadi " +
      "keterangannya tidak bisa disalin. " +
      "Cuplikannya tidak disalin."]);
  }
  const teks = lingkungan({ jenisAwal: "teks" });
  assert.equal(await api.salinGelembung(
    null, SNAPSHOT_MENU, teks.env), "asli-hilang");
  assert.deepEqual(teks.catat.toast, [
    "Pesan asli sudah tidak ada di riwayat perangkat ini, " +
    "jadi teks lengkapnya tidak bisa disalin. " +
    "Cuplikannya tidak disalin."]);
});

test("berubah jadi sekali-lihat/kosong ditolak, clipboard utuh", async () => {
  const sekali = lingkungan();
  assert.equal(await api.salinGelembung(
    pesan({ sekaliLihat: true }), SNAPSHOT_MENU, sekali.env),
    "bukan-teks");
  assert.deepEqual(sekali.catat.clipboard, []);
  assert.deepEqual(sekali.catat.cadangan, []);
  assert.deepEqual(sekali.catat.manual, []);
  assert.deepEqual(sekali.catat.toast,
    ["Pesan sekali-lihat tidak bisa disalin."]);
  const kosong = lingkungan();
  assert.equal(await api.salinGelembung(
    pesan({ text: "" }), SNAPSHOT_MENU, kosong.env), "bukan-teks");
  assert.deepEqual(kosong.catat.clipboard, []);
  assert.deepEqual(kosong.catat.toast,
    ["Media ini tidak punya keterangan untuk disalin."]);
});

test("PIN terkunci dicek ulang: tidak ada jalan salin", async () => {
  for (const asli of [pesan(), pesan({ imgId: undefined })]) {
    const { env, catat } = lingkungan({ terkunci: true });
    assert.equal(await api.salinGelembung(
      asli, SNAPSHOT_MENU, env), "terkunci");
    assert.deepEqual(catat.clipboard, []);
    assert.deepEqual(catat.cadangan, []);
    assert.deepEqual(catat.manual, []);
  }
});

test("PIN mengunci selagi clipboard menunggu: cadangan/manual tidak jalan", async () => {
  const { env, catat } = lingkungan(
    { clipboardGagal: true, kunciSesudahClipboard: true });
  assert.equal(await api.salinGelembung(
    pesan(), SNAPSHOT_MENU, env), "terkunci");
  assert.deepEqual(catat.cadangan, []);
  assert.deepEqual(catat.manual, []);
});

test("AbortError diam: tanpa cadangan, toast, atau manual", async () => {
  const { env, catat } = lingkungan({ abort: true });
  assert.equal(await api.salinGelembung(
    pesan(), SNAPSHOT_MENU, env), "batal");
  assert.deepEqual(catat.cadangan, []);
  assert.deepEqual(catat.toast, []);
  assert.deepEqual(catat.manual, []);
});

test("clipboard ditolak: cadangan, lalu manual keterangan lengkap", async () => {
  const cadangan = lingkungan({ clipboardGagal: true });
  assert.equal(await api.salinGelembung(
    pesan(), SNAPSHOT_MENU, cadangan.env), "tersalin");
  assert.deepEqual(cadangan.catat.cadangan, [KETERANGAN]);
  const manual = lingkungan(
    { clipboardGagal: true, cadanganOk: false });
  assert.equal(await api.salinGelembung(
    pesan(), SNAPSHOT_MENU, manual.env), "gagal");
  assert.deepEqual(manual.catat.manual,
    [[KETERANGAN, "keterangan"]]);
  assert.deepEqual(manual.catat.toast, [
    "Keterangan gagal disalin, clipboard ditolak browser. " +
    "Coba lagi ya."]);
});

test("halaman: menu gelembung, cari ulang per id, PIN, lokal saja", () => {
  // tombol menu yang sama, label dinamis per jenis
  assert.ok(html.includes(
    '<button class="btn ghost" id="actCopy" ' +
    'aria-label="Salin teks pesan ini ke clipboard perangkat ini">' +
    "Salin teks pesan</button>"));
  const buka = potong("function openActions(m) {",
    "for (const e of EMOJI_REAKSI)");
  assert.ok(buka.includes("jenisSalinGelembung(m,"));
  assert.ok(buka.includes("salinPesanTerkunciPin()"));
  assert.ok(buka.includes('$("actCopy").hidden = !jenisSalinBub;'));
  assert.ok(buka.includes('$("actCopy").disabled = false;'));
  assert.ok(buka.includes(
    "labelTampilSalinGelembung(jenisSalinBub)"));
  assert.ok(buka.includes(
    "labelAksesSalinGelembung(jenisSalinBub)"));
  // urutan menu: salin teks/keterangan sebelum salin tautan
  assert.ok(html.indexOf('id="actCopy"') <
    html.indexOf('id="actCopyLink"'));
  // klik: anti dobel, jenis awal dari snapshot menu, alur
  // bersama mencari ulang pesan asli per id (bukan snapshot),
  // fokus pemicu baris gelembung, tanpa kirim apa pun
  const klik = potong('$("actCopy").addEventListener("click"',
    '$("actCopyLink").addEventListener("click"');
  assert.ok(klik.includes('if (!m || $("actCopy").disabled) return;'));
  assert.ok(klik.includes('$("actCopy").disabled = true;'));
  assert.ok(klik.includes('$("actCopy").disabled = false;'));
  assert.ok(klik.includes("jenisSalinGelembung(m, false)"));
  assert.ok(klik.includes("bukaSalinTeksPermukaan(m.id, m.text, baris,"));
  assert.ok(klik.includes('"gelembung", jenisAwal)'));
  assert.ok(!klik.includes("sendSignal"));
  assert.ok(!klik.includes("fetch("));
  const alur = potong("async function bukaSalinTeksPermukaan",
    '$("salinTeksDlg").addEventListener("close"');
  assert.ok(alur.includes("messages.get(id) || null"));
  assert.ok(alur.includes('mode === "gelembung" ? salinGelembung'));
  assert.ok(alur.includes('"Salin keterangan pesan"'));
  assert.ok(alur.includes("bersihkanSalinTeks(true)"));
  assert.ok(!alur.includes("sendSignal"));
  assert.ok(!alur.includes("fetch("));
  // PIN mengunci menutup menu + dialog manual dan mereset
  // tombol salin gelembung ke label generik tersembunyi
  const kunci = potong("function pinKunci() {",
    "function pinBukaLayar() {");
  assert.ok(kunci.includes(
    'if ($("msgActions").open) $("msgActions").close();'));
  assert.ok(kunci.includes(
    'if ($("salinTeksDlg").open) $("salinTeksDlg").close();'));
  assert.ok(kunci.includes('$("actCopy").hidden = true;'));
  assert.ok(kunci.includes(
    '$("actCopy").textContent = "Salin teks pesan";'));
  assert.ok(html.includes(
    "body.terkunci #salinTeksDlg{display:none}"));
  // catatan bantuan di halaman menyebut pilihan gelembung ini
  assert.ok(html.includes(
    "Tekan lama gelembung media biasa berketerangan juga " +
    "ada pilihan Salin keterangan"));
});
