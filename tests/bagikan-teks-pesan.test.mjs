// Harness bagikan teks pesan dari menu tekan lama.
// Menjalankan potongan asli public/index.html di antara
// penanda SALIN-TEKS-PESAN (penentu pesan teks biasa) dan
// BAGIKAN-TEKS-PESAN, bukan salinan logikanya. Permukaan
// tombol/dialog/PIN dicek dari teks halaman.
// Jalan: node --test tests/bagikan-teks-pesan.test.mjs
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
  potong("/* SALIN-TEKS-PESAN-MULAI */", "/* SALIN-TEKS-PESAN-SELESAI */") +
  potong("/* BAGIKAN-TEKS-PESAN-MULAI */", "/* BAGIKAN-TEKS-PESAN-SELESAI */");
const api = new Function(kode + `
  return { BATAS_BAGIKAN_TEKS, PERINGATAN_BAGIKAN_TEKS,
    dukunganBagikanTeks, bolehTampilBagikanPesan,
    pesanTolakBagikanPanjang, bagikanTeksPesan };`)();

const MENTAH = "  *tebal* _miring_ ~coret~ ```kode```\n" +
  "https://contoh.id/a?token=rahasia 😀  ";
const pesanTeks = (lebih = {}) => ({
  id: "m1", from: "pasangan", ts: 1767052800000, text: MENTAH,
  quote: { name: "Dia", text: "kutipan lama" }, forwarded: 2,
  ...lebih,
});
function lingkungan({ terkunci = false, didukung = true,
  galat = null, kunciSaatBagikan = false } = {}) {
  const catat = { bagikan: [], toast: [] };
  let kiniTerkunci = terkunci;
  const env = {
    terkunci: () => kiniTerkunci,
    didukung: () => didukung,
    bagikan: async (teks) => {
      catat.bagikan.push(teks);
      if (kunciSaatBagikan) kiniTerkunci = true;
      if (galat) throw galat;
    },
    toast: (pesan) => catat.toast.push(pesan),
  };
  return { env, catat, kunci: () => { kiniTerkunci = true; } };
}

test("teks dibagikan persis mentah, toast selesai jujur", async () => {
  const m = pesanTeks();
  const sebelum = JSON.stringify(m);
  const { env, catat } = lingkungan();
  assert.equal(await api.bagikanTeksPesan(m, env), "selesai");
  // persis isi teks: penanda format, tautan, spasi tepi ikut;
  // tanpa nama, jam, kutipan, label diteruskan
  assert.deepEqual(catat.bagikan, [MENTAH]);
  assert.deepEqual(catat.toast, [
    "Bagikan selesai di perangkat ini. Duan tidak tahu " +
    "apakah teks benar-benar terkirim."]);
  assert.equal(JSON.stringify(m), sebelum,
    "data tersimpan tidak berubah");
});

test("hanya pesan teks biasa yang dapat pilihan bagikan", () => {
  assert.equal(api.bolehTampilBagikanPesan(pesanTeks(), false, true), true);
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
    ["teks kosong", { text: "" }],
  ];
  for (const [nama, lebih] of bukanTeks) {
    assert.equal(api.bolehTampilBagikanPesan(
      pesanTeks(lebih), false, true), false, nama);
  }
  for (const m of [null, undefined, "teks", 7]) {
    assert.equal(api.bolehTampilBagikanPesan(m, false, true), false);
  }
});

test("pesan bukan teks tidak membuka lembar bagikan", async () => {
  const { env, catat } = lingkungan();
  assert.equal(await api.bagikanTeksPesan(
    pesanTeks({ sekaliLihat: true }), env), "bukan-teks");
  assert.deepEqual(catat.bagikan, []);
});

test("batas 4.000: pas boleh, lebih ditolak jelas tanpa potong", async () => {
  assert.equal(api.BATAS_BAGIKAN_TEKS, 4000);
  const pas = pesanTeks({ text: "a".repeat(4000) });
  const satu = lingkungan();
  assert.equal(await api.bagikanTeksPesan(pas, satu.env), "selesai");
  assert.equal(satu.catat.bagikan[0].length, 4000);

  const lebih = pesanTeks({ text: "a".repeat(4001) });
  // pilihan tetap tampil supaya penolakannya jelas, bukan hilang
  assert.equal(api.bolehTampilBagikanPesan(lebih, false, true), true);
  const dua = lingkungan();
  assert.equal(await api.bagikanTeksPesan(lebih, dua.env),
    "terlalu-panjang");
  assert.deepEqual(dua.catat.bagikan, []);
  assert.deepEqual(dua.catat.toast, [
    "Teks pesan ini 4001 karakter, melebihi batas bagikan " +
    "4.000 karakter, jadi tidak dibagikan dan tidak dipotong."]);
});

test("tanpa dukungan share teks pilihan disembunyikan", () => {
  assert.equal(api.dukunganBagikanTeks(null), false);
  assert.equal(api.dukunganBagikanTeks({}), false);
  assert.equal(api.dukunganBagikanTeks({ share: "bukan fungsi" }), false);
  assert.equal(api.dukunganBagikanTeks({ share: async () => {} }), true);
  assert.equal(api.dukunganBagikanTeks({
    share: async () => {}, canShare: (d) => typeof d.text === "string",
  }), true);
  assert.equal(api.dukunganBagikanTeks({
    share: async () => {}, canShare: () => false,
  }), false);
  assert.equal(api.dukunganBagikanTeks({
    share: async () => {},
    canShare: () => { throw new Error("ditolak"); },
  }), false);
  assert.equal(api.bolehTampilBagikanPesan(pesanTeks(), false, false),
    false);
});

test("dukungan hilang sebelum share: gagal jujur, tanpa salin", async () => {
  const { env, catat } = lingkungan({ didukung: false });
  assert.equal(await api.bagikanTeksPesan(pesanTeks(), env),
    "tidak-didukung");
  assert.deepEqual(catat.bagikan, []);
  assert.deepEqual(catat.toast, ["Teks belum dibagikan. Coba lagi."]);
});

test("AbortError batal diam tanpa toast", async () => {
  const batal = new Error("batal");
  batal.name = "AbortError";
  const { env, catat } = lingkungan({ galat: batal });
  assert.equal(await api.bagikanTeksPesan(pesanTeks(), env),
    "dibatalkan");
  assert.deepEqual(catat.toast, []);
});

test("galat lain toast belum dibagikan", async () => {
  const { env, catat } = lingkungan({ galat: new Error("gagal") });
  assert.equal(await api.bagikanTeksPesan(pesanTeks(), env), "gagal");
  assert.deepEqual(catat.toast, ["Teks belum dibagikan. Coba lagi."]);
});

test("PIN terkunci: pilihan sembunyi dan lembar tidak dibuka", async () => {
  const m = pesanTeks();
  assert.equal(api.bolehTampilBagikanPesan(m, true, true), false);
  const { env, catat } = lingkungan({ terkunci: true });
  assert.equal(await api.bagikanTeksPesan(m, env), "terkunci");
  assert.deepEqual(catat.bagikan, []);
  assert.deepEqual(catat.toast, [
    "PIN terkunci, teks pesan tidak bisa dibagikan. " +
    "Buka kunci dulu ya."]);
});

test("ketuk dobel: hanya satu lembar bagikan", async () => {
  let lepas;
  const catat = { bagikan: [], toast: [] };
  const env = {
    terkunci: () => false,
    didukung: () => true,
    bagikan: (teks) => {
      catat.bagikan.push(teks);
      return new Promise((selesai) => { lepas = selesai; });
    },
    toast: (pesan) => catat.toast.push(pesan),
  };
  const pertama = api.bagikanTeksPesan(pesanTeks(), env);
  assert.equal(await api.bagikanTeksPesan(pesanTeks(), env), "sibuk");
  lepas();
  assert.equal(await pertama, "selesai");
  assert.deepEqual(catat.bagikan, [MENTAH]);
  // sesudah selesai boleh bagikan lagi
  const lagi = lingkungan();
  assert.equal(await api.bagikanTeksPesan(pesanTeks(), lagi.env),
    "selesai");
});

test("peringatan menyebut teks mentah keluar, nama/waktu tidak", () => {
  assert.match(api.PERINGATAN_BAGIKAN_TEKS, /Teks mentah/);
  assert.match(api.PERINGATAN_BAGIKAN_TEKS, /penanda format/);
  assert.match(api.PERINGATAN_BAGIKAN_TEKS, /tautan/);
  assert.match(api.PERINGATAN_BAGIKAN_TEKS, /kata sandi apa adanya/);
  assert.match(api.PERINGATAN_BAGIKAN_TEKS,
    /keluar dari Duan ke aplikasi yang kamu pilih/);
  assert.match(api.PERINGATAN_BAGIKAN_TEKS,
    /Nama pengirim dan waktu tidak ikut dibagikan/);
});

test("permukaan halaman: label, aria, dialog, PIN, tanpa kirim", () => {
  assert.ok(html.includes(
    '<button class="btn ghost" id="actShare" ' +
    'aria-label="Bagikan teks pesan ini lewat aplikasi lain ' +
    'di perangkat ini" hidden>Bagikan teks pesan…</button>'));
  assert.ok(html.includes('<dialog id="bagikanTeksDlg"'));
  assert.ok(html.includes(
    'id="bagikanTeksJalan">Bagikan apa adanya</button>'));
  // dukungan dicek saat menu tampil, bukan sesudah diketuk
  assert.ok(html.includes(
    "$(\"actShare\").hidden = !bolehTampilBagikanPesan(m,"));
  assert.ok(html.includes("dukunganBagikanTeks(navigator)"));
  // peringatan tampil sebelum navigator.share dipanggil:
  // klik pilihan hanya membuka dialog, share di tombol jalan
  const klik = potong('$("actShare").addEventListener("click"',
    '$("bagikanTeksBatal").addEventListener("click"');
  assert.ok(klik.includes(
    '$("bagikanTeksNote").textContent = PERINGATAN_BAGIKAN_TEKS;'));
  assert.ok(klik.includes('$("bagikanTeksDlg").showModal();'));
  assert.ok(!klik.includes("navigator.share"));
  const jalan = potong('$("bagikanTeksJalan").addEventListener("click"',
    '$("actStar").addEventListener("click"');
  assert.ok(jalan.includes(
    "bagikan: (teks) => navigator.share({ text: teks })"));
  // hanya di dialog aksi gelembung: tidak di berbintang/sematan
  assert.ok(!html.includes("starShare"));
  assert.ok(!html.includes("pinShare"));
  // dialog dikosongkan + tombol disembunyikan saat PIN mengunci
  const kunci = potong("function pinKunci() {",
    "function pinBukaLayar() {");
  assert.ok(kunci.includes(
    'if ($("bagikanTeksDlg").open) $("bagikanTeksDlg").close();'));
  assert.ok(kunci.includes("bersihkanBagikanTeks();"));
  assert.ok(kunci.includes('$("actShare").hidden = true;'));
  // tanpa AI/server/pasangan/salin cadangan di alur bagikan
  for (const potongan of [klik, jalan]) {
    assert.ok(!potongan.includes("sendSignal"));
    assert.ok(!potongan.includes("fetch("));
    assert.ok(!potongan.includes("clipboard"));
    assert.ok(!potongan.includes("labelTeruskan"));
  }
});
