// Harness salin teks/keterangan dari banner sematan.
// Menjalankan potongan asli public/index.html di antara
// penanda SALIN-TEKS-PESAN (plus lokasiSah/kontakSah asli),
// bukan salinan logikanya. Permukaan banner dicek dari teks
// halaman. Jalan: node --test tests/salin-sematan.test.mjs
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
  return { jenisSalinSematan, labelTampilSalinSematan,
    labelAksesSalinSematan, salinSematan };`)();

const PANJANG = "*penting* " + "isi lengkap ".repeat(30) +
  "\nbaris terakhir _miring_";
const CUPLIKAN = PANJANG.split("\n")[0].slice(0, 160);
const pesan = (lebih = {}) => ({
  id: "m1", from: "pasangan", ts: 1767052800000, text: PANJANG,
  ...lebih,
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
  assert.equal(api.jenisSalinSematan(pesan(), false), "teks");
  for (const lebih of [
    { imgId: "foto1" }, { imgData: "data:," },
    { fileName: "dokumen.pdf", imgId: "berkas1" },
    { voice: true, imgId: "suara1" }, { audioData: "data:," },
  ]) {
    assert.equal(api.jenisSalinSematan(pesan(lebih), false),
      "keterangan", JSON.stringify(lebih));
  }
  assert.equal(api.labelTampilSalinSematan("teks"), "Salin teks");
  assert.equal(api.labelTampilSalinSematan("keterangan"),
    "Salin keterangan");
  assert.equal(api.labelAksesSalinSematan("teks"),
    "Salin teks lengkap pesan disematkan ke clipboard perangkat ini");
  assert.equal(api.labelAksesSalinSematan("keterangan"),
    "Salin keterangan lengkap pesan disematkan ke clipboard perangkat ini");
});

test("jenis: sekali-lihat, tanpa keterangan, PIN tidak dapat", () => {
  const tidak = [
    ["sekali lihat berketerangan", { imgId: "f", sekaliLihat: true }],
    ["sekali dengar", { voice: true, sekaliDengar: true }],
    ["sekali baca", { sekaliBaca: true }],
    ["media tanpa keterangan", { imgId: "f", text: "" }],
    ["berkas tanpa keterangan", { fileName: "a.pdf", text: "" }],
    ["stiker", { sticker: "🙂" }],
    ["stiker foto", { stickerPhoto: true, imgId: "s" }],
    ["jajak", { poll: { q: "?", options: ["a"] } }],
    ["lokasi", { lokasi: { lat: -6.9, lon: 106.9, akurasi: 10 } }],
    ["kontak", { kontak: { nama: "Dia", nomor: "08123456789" } }],
    ["terhapus", { deleted: true }],
    ["sistem", { system: true }],
    ["media dibersihkan", { mediaDibersihkan: true, imgId: "f" }],
    ["keterangan bukan string", { imgId: "f", text: 42 }],
  ];
  for (const [nama, lebih] of tidak) {
    assert.equal(api.jenisSalinSematan(pesan(lebih), false),
      null, nama);
  }
  for (const m of [null, undefined, "teks", 7]) {
    assert.equal(api.jenisSalinSematan(m, false), null);
  }
  assert.equal(api.jenisSalinSematan(pesan(), true), null);
  assert.equal(api.jenisSalinSematan(
    pesan({ imgId: "f" }), true), null);
});

test("teks sematan tersalin lengkap persis + jumlah karakter", async () => {
  const { env, catat } = lingkungan();
  assert.equal(await api.salinSematan(pesan(), CUPLIKAN, env),
    "tersalin");
  // lengkap, bukan cuplikan banner; tanpa nama/waktu/label
  assert.deepEqual(catat.clipboard, [PANJANG]);
  assert.notEqual(catat.clipboard[0], CUPLIKAN);
  assert.deepEqual(catat.toast, ["Teks tersalin (" +
    [...PANJANG].length + " karakter) ke clipboard perangkat ini."]);
  assert.deepEqual(catat.cadangan, []);
  assert.deepEqual(catat.manual, []);
});

test("keterangan media tersalin persis, berkasnya tidak ikut", async () => {
  const keterangan = "  foto *liburan* kemarin\nbaris dua  ";
  for (const lebih of [
    { imgId: "foto1" }, { fileName: "rahasia.pdf", imgId: "b1" },
    { voice: true, imgId: "suara1" },
  ]) {
    const { env, catat } = lingkungan();
    assert.equal(await api.salinSematan(
      pesan({ text: keterangan, ...lebih }), "cuplikan", env),
      "tersalin");
    // hanya keterangan persis: tanpa nama berkas/URL/metadata
    assert.deepEqual(catat.clipboard, [keterangan]);
    assert.deepEqual(catat.toast, ["Keterangan tersalin (" +
      [...keterangan].length +
      " karakter) ke clipboard perangkat ini."]);
  }
});

test("asli hilang/terhapus: toast jujur, cuplikan tidak disalin", async () => {
  for (const asli of [null, pesan({ deleted: true })]) {
    const { env, catat } = lingkungan();
    assert.equal(await api.salinSematan(asli, CUPLIKAN, env),
      "asli-hilang");
    assert.deepEqual(catat.clipboard, []);
    assert.deepEqual(catat.cadangan, []);
    assert.deepEqual(catat.manual, []);
    assert.deepEqual(catat.toast, [
      "Teks lengkap tidak disalin karena pesan asli tidak " +
      "tersedia di perangkat ini. Cuplikannya tidak disalin."]);
  }
});

test("sekali-lihat dan media tanpa keterangan ditolak jujur", async () => {
  const sekali = lingkungan();
  assert.equal(await api.salinSematan(
    pesan({ imgId: "f", sekaliLihat: true }), CUPLIKAN,
    sekali.env), "bukan-teks");
  assert.deepEqual(sekali.catat.clipboard, []);
  assert.deepEqual(sekali.catat.toast,
    ["Pesan sekali-lihat tidak bisa disalin."]);
  const kosong = lingkungan();
  assert.equal(await api.salinSematan(
    pesan({ imgId: "f", text: "" }), "foto", kosong.env),
    "bukan-teks");
  assert.deepEqual(kosong.catat.clipboard, []);
  assert.deepEqual(kosong.catat.toast,
    ["Media ini tidak punya teks untuk disalin."]);
});

test("PIN terkunci dicek ulang: tidak ada jalan salin", async () => {
  for (const asli of [pesan(), pesan({ imgId: "f" })]) {
    const { env, catat } = lingkungan({ terkunci: true });
    assert.equal(await api.salinSematan(asli, CUPLIKAN, env),
      "terkunci");
    assert.deepEqual(catat.clipboard, []);
    assert.deepEqual(catat.cadangan, []);
    assert.deepEqual(catat.manual, []);
  }
});

test("AbortError diam: tanpa cadangan, toast, atau manual", async () => {
  for (const asli of [pesan(), pesan({ imgId: "f" })]) {
    const { env, catat } = lingkungan({ abort: true });
    assert.equal(await api.salinSematan(asli, CUPLIKAN, env),
      "batal");
    assert.deepEqual(catat.cadangan, []);
    assert.deepEqual(catat.toast, []);
    assert.deepEqual(catat.manual, []);
  }
});

test("clipboard ditolak: cadangan, lalu manual lengkap per jenis", async () => {
  const cadangan = lingkungan({ clipboardGagal: true });
  assert.equal(await api.salinSematan(
    pesan({ imgId: "f" }), CUPLIKAN, cadangan.env), "tersalin");
  assert.deepEqual(cadangan.catat.cadangan, [PANJANG]);
  const manual = lingkungan(
    { clipboardGagal: true, cadanganOk: false });
  assert.equal(await api.salinSematan(
    pesan({ imgId: "f" }), CUPLIKAN, manual.env), "gagal");
  // kolom manual menerima keterangan lengkap + jenisnya,
  // bukan cuplikan, sesudah toast gagal yang jujur
  assert.deepEqual(manual.catat.manual, [[PANJANG, "keterangan"]]);
  assert.deepEqual(manual.catat.toast, [
    "Keterangan gagal disalin, clipboard ditolak browser. Coba lagi ya."]);
});

test("halaman: urutan banner, 44px, klik tidak lompat, PIN", () => {
  const urutan = ["pinBintang", "pinPengingat",
    "pinBatalPengingat", "pinSalinTeks", "pinSalinTautan",
    "pinLihat", "pinX"].map((id) => html.indexOf('id="' + id + '"'));
  assert.ok(urutan.every((i) => i > 0));
  assert.deepEqual([...urutan].sort((a, b) => a - b), urutan);
  // tombol aksi banner setinggi 44px, cuplikan yang menyusut
  assert.ok(html.includes(
    ".pinbar .pinlihat{flex:none;min-height:44px;"));
  assert.ok(html.includes(".pinbar .pintext{flex:1;min-width:0;"));
  assert.ok(html.includes(
    ".pinbar .pinlihat:disabled{opacity:.55;cursor:default}"));
  const renderPin = potong("function renderPinned() {",
    "function unpin() {");
  assert.ok(renderPin.includes("jenisSalinSematan("));
  assert.ok(renderPin.includes("messages.get(p.id)"));
  assert.ok(renderPin.includes("salinPesanTerkunciPin()"));
  assert.ok(renderPin.includes("labelTampilSalinSematan("));
  assert.ok(renderPin.includes("labelAksesSalinSematan("));
  const klik = potong('$("pinSalinTeks").addEventListener',
    '$("pinSalinTautan").addEventListener');
  assert.ok(klik.includes("e.stopPropagation()"));
  assert.ok(klik.includes("if (tombol.disabled) return;"));
  assert.ok(klik.includes("tombol.disabled = true;"));
  assert.ok(klik.includes("tombol.disabled = false;"));
  assert.ok(klik.includes(
    'bukaSalinTeksPermukaan(p.id, p.text, tombol, "sematan")'));
  assert.ok(klik.includes("tombol.focus()"));
  assert.ok(!klik.includes("sendSignal"));
  assert.ok(!klik.includes("fetch("));
  // alur sematan mencari ulang per id, manual per jenis,
  // fokus kembali sesudah dialog manual ditutup
  const alur = potong("async function bukaSalinTeksPermukaan",
    '$("salinTeksDlg").addEventListener("close"');
  assert.ok(alur.includes("messages.get(id) || null"));
  assert.ok(alur.includes('mode === "sematan"'));
  assert.ok(alur.includes("salinSematan"));
  assert.ok(alur.includes("tampilManual: (teks, jenis) => {"));
  assert.ok(alur.includes('"Salin keterangan pesan"'));
  assert.ok(alur.includes("bersihkanSalinTeks(true)"));
  assert.ok(!alur.includes("sendSignal"));
  assert.ok(!alur.includes("fetch("));
  const kunci = potong("function pinKunci() {",
    "function pinBukaLayar() {");
  assert.ok(kunci.includes('$("pinSalinTeks").hidden = true;'));
  assert.ok(html.includes("body.terkunci #salinTeksDlg{display:none}"));
});
