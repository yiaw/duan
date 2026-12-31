// Harness bagikan teks lengkap dari berbintang/sematan.
// Menjalankan potongan asli public/index.html di antara
// penanda SALIN-TEKS-PESAN dan BAGIKAN-TEKS-PESAN.
// Jalan: node --test tests/bagikan-teks-permukaan.test.mjs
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
  potong("function lokasiSah(lokasi) {",
    "function fmtKoordinat(v) {") +
  potong("function bersihKontak(v) {",
    "function teksCadanganKontak(kontak) {") +
  potong("/* SALIN-TEKS-PESAN-MULAI */",
    "/* SALIN-TEKS-PESAN-SELESAI */") +
  potong("/* BAGIKAN-TEKS-PESAN-MULAI */",
    "/* BAGIKAN-TEKS-PESAN-SELESAI */");
const api = new Function(kode + `
  return { bolehTampilBagikanTeksPermukaan,
    bagikanTeksPermukaan };`)();

const LENGKAP = "*tebal* " + "isi lengkap ".repeat(30) +
  "https://contoh.id/rahasia";
const CUPLIKAN = LENGKAP.slice(0, 160);
const asli = (lebih = {}) => ({
  id: "m1", from: "pasangan", ts: 1767052800000,
  text: LENGKAP, forwarded: 2, ...lebih });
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
    toast: (pesan) => catat.toast.push(pesan),
  };
  return { env, catat };
}

test("yang dibagikan teks lengkap asli, bukan cuplikan", async () => {
  const { env, catat } = lingkungan();
  assert.equal(api.bolehTampilBagikanTeksPermukaan(
    asli(), CUPLIKAN, false, true), true);
  assert.equal(await api.bagikanTeksPermukaan(
    asli(), CUPLIKAN, env), "selesai");
  assert.deepEqual(catat.bagikan, [LENGKAP]);
});

test("pesan asli hilang: tombol tidak tampil, cuplikan tidak dibagikan", async () => {
  const { env, catat } = lingkungan();
  assert.equal(api.bolehTampilBagikanTeksPermukaan(
    null, CUPLIKAN, false, true), false);
  assert.equal(api.bolehTampilBagikanTeksPermukaan(
    undefined, CUPLIKAN, false, true), false);
  assert.equal(await api.bagikanTeksPermukaan(
    null, CUPLIKAN, env), "asli-hilang");
  assert.deepEqual(catat.bagikan, []);
  assert.match(catat.toast[0], /Cuplikannya tidak dibagikan/);
});

test("PIN terkunci dan tanpa dukungan menahan total", async () => {
  assert.equal(api.bolehTampilBagikanTeksPermukaan(
    asli(), CUPLIKAN, true, true), false);
  assert.equal(api.bolehTampilBagikanTeksPermukaan(
    asli(), CUPLIKAN, false, false), false);
  const { env, catat } = lingkungan({ terkunci: true });
  assert.equal(await api.bagikanTeksPermukaan(
    asli(), CUPLIKAN, env), "terkunci");
  assert.deepEqual(catat.bagikan, []);
});

test("sekali-lihat dan media tidak dapat, diteruskan ikut", async () => {
  for (const lebih of [{ sekaliLihat: true },
      { sekaliDengar: true }, { sekaliBaca: true },
      { imgId: "foto1" }, { voice: true },
      { fileName: "a.pdf" }, { deleted: true }]) {
    assert.equal(api.bolehTampilBagikanTeksPermukaan(
      asli(lebih), CUPLIKAN, false, true), false);
  }
  const { env, catat } = lingkungan();
  assert.equal(await api.bagikanTeksPermukaan(
    asli({ sekaliLihat: true }), CUPLIKAN, env), "bukan-teks");
  assert.deepEqual(catat.bagikan, []);
});

test("lebih 4.000 ditolak jelas tidak dipotong", async () => {
  const panjang = asli({ text: "a".repeat(4001) });
  assert.equal(api.bolehTampilBagikanTeksPermukaan(
    panjang, CUPLIKAN, false, true), true);
  const { env, catat } = lingkungan();
  assert.equal(await api.bagikanTeksPermukaan(
    panjang, CUPLIKAN, env), "terlalu-panjang");
  assert.deepEqual(catat.bagikan, []);
  assert.match(catat.toast[0], /tidak dipotong/);
});

test("AbortError diam, galat lain toast jujur", async () => {
  const batal = lingkungan({
    galat: Object.assign(new Error("batal"),
      { name: "AbortError" }) });
  assert.equal(await api.bagikanTeksPermukaan(
    asli(), CUPLIKAN, batal.env), "dibatalkan");
  assert.deepEqual(batal.catat.toast, []);
  const gagal = lingkungan({ galat: new Error("gagal") });
  assert.equal(await api.bagikanTeksPermukaan(
    asli(), CUPLIKAN, gagal.env), "gagal");
  assert.deepEqual(gagal.catat.toast,
    ["Teks belum dibagikan. Coba lagi."]);
});

test("permukaan tombol dan urutan di halaman", () => {
  assert.ok(html.includes('id="pinBagikanTeks"'));
  assert.ok(html.includes(
    'aria-label="Bagikan teks lengkap pesan disematkan ' +
    'lewat aplikasi lain di perangkat ini" hidden>Bagikan teks</button>'));
  assert.ok(html.indexOf('id="pinBagikanKontak"') <
    html.indexOf('id="pinBagikanTeks"'));
  // Label tombol baris berbintang kini dari jenisnya:
  // teks biasa tetap "Bagikan teks" (media berketerangan
  // "Bagikan keterangan", lihat bagikan-keterangan-
  // berbintang.test.mjs).
  assert.ok(html.includes(
    "labelTampilBagikanBerbintang(jenisBagikanBintang)"));
  assert.ok(html.includes(
    '"Bagikan teks lengkap pesan berbintang ini lewat "'));
  assert.ok(html.indexOf("if (kontakBintang) row.append(kontakBintang);") <
    html.indexOf("if (bagikanTeksBintang) row.append(bagikanTeksBintang);"));
  assert.ok(html.includes('$("pinBagikanTeks").hidden = true;'));
  assert.ok(html.includes("messages.get(menunggu.permukaanId)"));
});

// --- permukaan hasil pencarian (30 Des 10.01) ---
// Cuplikan hasil pencarian hanya di sekitar kata kunci dan
// bisa berlabel diteruskan; yang dibagikan tetap teks
// mentah lengkap versi terakhir pesan asli, penanda format
// ikut apa adanya, bukan cuplikan itu dan bukan pratinjau.
const CUPLIKAN_CARI = "diteruskan: …isi lengkap " +
  "kata-kunci-di-tengah…";

test("hasil pencarian: bagikan lengkap terbaru, bukan cuplikan", async () => {
  const berkutip = asli({
    text: "*balasan* saya\nkata sandi: rahasia123\n" +
      "https://contoh.id/x",
    quote: { id: "q1", text: "kutipan orang lain" } });
  assert.equal(api.bolehTampilBagikanTeksPermukaan(
    berkutip, CUPLIKAN_CARI, false, true), true);
  const satu = lingkungan();
  assert.equal(await api.bagikanTeksPermukaan(
    berkutip, CUPLIKAN_CARI, satu.env), "selesai");
  // hanya teks pesan sendiri mentah persis: penanda, tautan,
  // dan kata sandi ikut, tanpa nama/waktu/kutipan/diteruskan
  assert.deepEqual(satu.catat.bagikan, [berkutip.text]);
  // pesan diedit sesudah hasil pencarian tampil: klik dan
  // persetujuan peringatan mengambil ulang per id, jadi
  // versi terakhir yang dibagikan
  const sesudahEdit = asli({ text: LENGKAP + " (revisi cari)" });
  const dua = lingkungan();
  assert.equal(await api.bagikanTeksPermukaan(
    sesudahEdit, CUPLIKAN_CARI, dua.env), "selesai");
  assert.deepEqual(dua.catat.bagikan, [LENGKAP + " (revisi cari)"]);
});

test("hasil pencarian: asli hilang/terhapus/media, cuplikan tidak dibagikan", async () => {
  for (const hilang of [null, undefined,
      asli({ text: "", deleted: true }),
      asli({ deleted: true })]) {
    const { env, catat } = lingkungan();
    assert.equal(api.bolehTampilBagikanTeksPermukaan(
      hilang, CUPLIKAN_CARI, false, true), false);
    assert.equal(await api.bagikanTeksPermukaan(
      hilang, CUPLIKAN_CARI, env), "asli-hilang");
    assert.deepEqual(catat.bagikan, []);
    assert.match(catat.toast[0], /Cuplikannya tidak dibagikan/);
  }
  // berubah jadi media sesudah hasil tampil: toast jujur,
  // cuplikan pencarian tidak dibagikan diam-diam
  for (const lebih of [{ imgId: "foto1" },
      { fileName: "a.pdf" }, { sekaliLihat: true }]) {
    const { env, catat } = lingkungan();
    assert.equal(api.bolehTampilBagikanTeksPermukaan(
      asli(lebih), CUPLIKAN_CARI, false, true), false);
    assert.equal(await api.bagikanTeksPermukaan(
      asli(lebih), CUPLIKAN_CARI, env), "bukan-teks");
    assert.deepEqual(catat.bagikan, []);
    assert.deepEqual(catat.toast,
      ["Teks pesan ini tidak bisa dibagikan."]);
  }
});

test("hasil pencarian: batas 4.000, tanpa dukungan, PIN dicek ulang", async () => {
  const pas = asli({ text: "a".repeat(4000) });
  const satu = lingkungan();
  assert.equal(await api.bagikanTeksPermukaan(
    pas, CUPLIKAN_CARI, satu.env), "selesai");
  assert.deepEqual(satu.catat.bagikan, ["a".repeat(4000)]);
  const lebih = asli({ text: "a".repeat(4001) });
  const dua = lingkungan();
  assert.equal(await api.bagikanTeksPermukaan(
    lebih, CUPLIKAN_CARI, dua.env), "terlalu-panjang");
  assert.deepEqual(dua.catat.bagikan, []);
  assert.match(dua.catat.toast[0], /tidak dipotong/);
  // tanpa dukungan bagikan teks: tombol disembunyikan dan
  // klik balapan tidak jatuh ke salin/bagikan diam-diam
  assert.equal(api.bolehTampilBagikanTeksPermukaan(
    asli(), CUPLIKAN_CARI, false, false), false);
  const tiga = lingkungan({ didukung: false });
  assert.equal(await api.bagikanTeksPermukaan(
    asli(), CUPLIKAN_CARI, tiga.env), "tidak-didukung");
  assert.deepEqual(tiga.catat.bagikan, []);
  // PIN mengunci sesudah peringatan disetujui, tepat
  // sebelum lembar dibuka: ditahan, tidak dibagikan
  let cekPin = 0;
  const empat = lingkungan();
  empat.env.terkunci = () => ++cekPin >= 3;
  assert.equal(await api.bagikanTeksPermukaan(
    asli(), CUPLIKAN_CARI, empat.env), "terkunci");
  assert.deepEqual(empat.catat.bagikan, []);
  assert.match(empat.catat.toast[0], /PIN terkunci/);
});

test("hasil pencarian halaman: tombol di samping salin, dialog tetap", () => {
  const cari = potong("function runSearch() {",
    '$("callBtn").addEventListener');
  // tombol terpisah di baris hasil, label persis dan
  // aria-label menyebut permukaan hasil pencarian
  assert.ok(cari.includes(
    'bagikanTeksCari.textContent = "Bagikan teks lengkap"'));
  assert.ok(cari.includes(
    '"Bagikan teks lengkap pesan dari hasil pencarian ini "'));
  // urutan: sesudah Salin teks lengkap di baris yang sama
  assert.ok(cari.indexOf("barisHasil.append(salinTeksCari);") <
    cari.indexOf("barisHasil.append(bagikanTeksCari);"));
  assert.ok(cari.indexOf("barisHasil.append(bagikanTeksCari);") <
    cari.indexOf("box.append(barisHasil);"));
  // tampil hanya dari pesan asli + PIN terbuka + dukungan
  // bagikan teks, bukan dari cuplikan hay
  assert.ok(cari.includes(
    "bolehTampilBagikanTeksPermukaan(\n" +
    "        messages.get(m.id), hay, salinPesanTerkunciPin(),\n" +
    "        dukunganBagikanTeks(navigator))"));
  // klik mencari ulang per id lewat alur permukaan yang
  // sama dan menyerahkan tombolnya buat fokus kembali,
  // tanpa menutup dialog pencarian atau mengubah kata
  // kunci/hasil dari penangan klik itu
  assert.ok(cari.includes(
    "bukaBagikanTeksPermukaan(m.id, hay, bagikanTeksCari);"));
  const klikCari = cari.slice(
    cari.indexOf("bagikanTeksCari.addEventListener"));
  assert.ok(!klikCari.includes('$("searchDlg").close()'));
  assert.ok(!klikCari.includes("runSearch()"));
  assert.ok(!klikCari.includes('$("searchInput")'));
  // peringatan wajib pola lama tiap kali, tanpa pratinjau
  // persis: dialog hanya diisi teks peringatan tetap
  const buka = potong("function bukaBagikanTeksPermukaan(",
    '$("bagikanTeksDlg").addEventListener("close"');
  assert.ok(buka.includes(
    '$("bagikanTeksNote").textContent = PERINGATAN_BAGIKAN_TEKS;'));
  assert.ok(buka.includes("messages.get(id)"));
  assert.ok(buka.includes("salinPesanTerkunciPin()"));
  assert.ok(!buka.includes('$("searchDlg").close()'));
  assert.ok(html.includes('"dan kata sandi apa adanya, akan keluar dari Duan ke "'));
  // persetujuan peringatan mencari ulang per id, PIN
  // dicek lagi di dalam bagikanTeksPermukaan/Pesan, dan
  // fokus pulang ke pemicu termasuk sesudah AbortError
  const jalan = potong(
    '$("bagikanTeksJalan").addEventListener("click"',
    '$("actStar").addEventListener');
  assert.ok(jalan.includes("messages.get(menunggu.permukaanId)"));
  assert.ok(jalan.includes("kembalikanFokusBagikanTeks(pemicu);"));
  assert.ok(!jalan.includes('$("searchDlg").close()'));
  assert.ok(html.includes("bersihkanBagikanTeks(true)"));
  // catatan fitur di halaman menyebut permukaan ini
  assert.ok(html.includes(
    "tombol Bagikan teks lengkap ada di hasil pencarian " +
    "sesudah Salin teks/tautan/kontak dan Bagikan " +
    "tautan/kontak"));
});
