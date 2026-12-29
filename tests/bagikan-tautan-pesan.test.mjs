// Harness bagikan tautan saja dari pesan (gelembung,
// berbintang, sematan). Menjalankan potongan asli
// public/index.html di antara penanda FORMAT-TEKS,
// lokasiSah/kontakSah asli, SALIN-TAUTAN-PESAN, dan
// BAGIKAN-TAUTAN-PESAN, bukan salinan logikanya.
// Permukaan tombol/dialog/PIN dicek dari teks halaman.
// Jalan: node --test tests/bagikan-tautan-pesan.test.mjs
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
  potong("/* BAGIKAN-TAUTAN-PESAN-MULAI */", "/* BAGIKAN-TAUTAN-PESAN-SELESAI */");
const api = new Function(kode + `
  return { MAKS_BAGIKAN_TAUTAN, tautanBagikanPesan,
    daftarTampilBagikanTautan, labelTampilBagikanTautan,
    labelPilihanBagikanTautan, labelAksesBagikanTautan,
    rencanaPeringatanBagikanTautan, dukunganBagikanTautan,
    bagikanTautanDipilih };`)();

const pesan = (text, lebih = {}) => ({
  id: "m1", from: "pasangan", ts: 1767052800000, text,
  quote: { name: "Dia", text: "https://kutipan.example/x" },
  forwarded: 2, ...lebih,
});
const teksTautan = (daftar) => daftar.map((s) => s.teks);
function lingkungan({ terkunci = false, didukung = true,
  galat = null } = {}) {
  const catat = { bagikan: [], toast: [] };
  let kiniTerkunci = terkunci;
  const env = {
    terkunci: () => kiniTerkunci,
    didukung: () => didukung,
    bagikan: async (url) => {
      catat.bagikan.push(url);
      if (galat) throw galat;
    },
    toast: (pesanToast) => catat.toast.push(pesanToast),
  };
  return { env, catat, kunci: () => { kiniTerkunci = true; } };
}

test("satu tautan: alamat mentah persis saja yang dibagikan", async () => {
  const mentah = "HTTPS://Contoh.ID/Jalur%20A?x=%40y&z=1#frag";
  const daftar = api.tautanBagikanPesan(
    pesan("lihat *penting* " + mentah + " ya, jangan lupa"), false);
  assert.deepEqual(teksTautan(daftar), [mentah]);
  assert.equal(api.labelTampilBagikanTautan(daftar),
    "Bagikan tautan");
  assert.equal(api.rencanaPeringatanBagikanTautan(daftar[0]), null);
  const { env, catat } = lingkungan();
  assert.equal(await api.bagikanTautanDipilih(daftar[0], env),
    "selesai");
  // persis alamatnya: tanpa teks pesan, nama, kutipan, label
  assert.deepEqual(catat.bagikan, [mentah]);
  assert.deepEqual(catat.toast, [
    "Bagikan selesai di perangkat ini. Duan tidak tahu " +
    "apakah tautan benar-benar terkirim."]);
});

test("hanya http/https bisa diketuk: mailto/tel/monospace/kutipan tidak", () => {
  const daftar = api.tautanBagikanPesan(pesan(
    "*https://tebal.example/a* _https://miring.example/b_ " +
    "mailto:budi@contoh.id tel:+62-812-3456-7890 " +
    "```https://kode.example/c``` www.contoh.id " +
    "javascript:alert(1)"), false);
  assert.deepEqual(teksTautan(daftar), [
    "https://tebal.example/a", "https://miring.example/b"]);
  // kutipan pesan tidak pernah ikut (quote bukan teks pesan)
  assert.ok(!teksTautan(daftar).some(
    (t) => t.includes("kutipan.example")));
});

test("sekali-lihat dan jenis bukan-tautan tidak dapat pilihan", () => {
  const teks = "https://contoh.id/a";
  for (const lebih of [
    { sekaliLihat: true }, { sekaliDengar: true },
    { sekaliBaca: true }, { deleted: true }, { system: true },
    { sticker: "🙂" }, { poll: { q: "?", options: ["a"] } },
  ]) {
    assert.deepEqual(
      api.tautanBagikanPesan(pesan(teks, lebih), false), [],
      JSON.stringify(lebih));
  }
  assert.deepEqual(api.tautanBagikanPesan(pesan(teks), true), []);
  // keterangan foto yang tautannya bisa diketuk ikut, sama
  // seperti salin tautan
  assert.deepEqual(teksTautan(api.tautanBagikanPesan(
    pesan(teks, { imgId: "foto1" }), false)), [teks]);
});

test("banyak tautan: label elipsis, pilihan bernomor host/path", () => {
  const daftar = api.tautanBagikanPesan(pesan(
    "a https://satu.example/jalur/ke?x=1 b " +
    "https://dua.example/lain lagi https://satu.example/jalur/ke?x=1 " +
    "beda query https://satu.example/jalur/ke?x=2"), false);
  // duplikat persis sekali, beda query tetap beda
  assert.equal(daftar.length, 3);
  assert.equal(api.labelTampilBagikanTautan(daftar),
    "Bagikan tautan…");
  assert.equal(api.labelPilihanBagikanTautan(daftar[0], 0, 3),
    "Bagikan tautan 1 dari 3: satu.example/jalur/ke?x=1");
  assert.equal(api.labelPilihanBagikanTautan(daftar[1], 1, 3),
    "Bagikan tautan 2 dari 3: dua.example/lain");
});

test("daftar maksimal 20 unik, sisa dicatat tidak ditampilkan", () => {
  const banyak = Array.from({ length: 25 },
    (_, i) => "https://contoh.id/" + i).join(" ");
  const daftar = api.tautanBagikanPesan(pesan(banyak), false);
  assert.equal(daftar.length, 25);
  const rencana = api.daftarTampilBagikanTautan(daftar);
  assert.equal(api.MAKS_BAGIKAN_TAUTAN, 20);
  assert.equal(rencana.tampil.length, 20);
  assert.equal(rencana.total, 25);
  assert.equal(rencana.sisa, 5);
  assert.equal(rencana.tampil[19].teks, "https://contoh.id/19");
});

test("userinfo/privat/localhost: konfirmasi host asli persis Vidar", () => {
  const kasus = [
    ["https://bank.example@jahat.example/masuk", "jahat.example"],
    ["https://pengguna:sandi@contoh.id/a", "contoh.id"],
    ["http://192.168.1.10:8080/admin", "192.168.1.10:8080"],
    ["http://localhost:3000/x", "localhost:3000"],
    ["http://printer.local/x", "printer.local"],
  ];
  for (const [teks, host] of kasus) {
    const daftar = api.tautanBagikanPesan(pesan(teks), false);
    const rencana = api.rencanaPeringatanBagikanTautan(daftar[0]);
    assert.ok(rencana, teks);
    assert.equal(rencana.isi,
      "Tautan ini sebenarnya menuju " + host +
      ". Ini alamat lokal/privat atau berisi info sebelum " +
      "tanda @, jadi bisa membocorkan jaringan internal " +
      "atau tidak bisa dibuka penerima. Bagikan tetap?");
    assert.equal(rencana.tombolBatal, "Batal");
    assert.equal(rencana.tombolBagikan, "Bagikan tetap");
    // label pilihan tidak membocorkan userinfo/kata sandi
    const label = api.labelPilihanBagikanTautan(daftar[0], 0, 2);
    assert.ok(!label.includes("sandi"), label);
    assert.ok(!label.includes("bank.example@"), label);
  }
  // IP publik tanpa konfirmasi, cukup catatan tujuan yang ada
  const publik = api.tautanBagikanPesan(
    pesan("https://8.8.8.8/a"), false);
  assert.equal(api.rencanaPeringatanBagikanTautan(publik[0]), null);
});

test("tanpa dukungan share: toast jujur Var, tidak disalin", async () => {
  assert.equal(api.dukunganBagikanTautan(null), false);
  assert.equal(api.dukunganBagikanTautan({}), false);
  assert.equal(api.dukunganBagikanTautan(
    { share: async () => {} }), true);
  assert.equal(api.dukunganBagikanTautan({
    share: async () => {},
    canShare: (d) => typeof d.url === "string",
  }), true);
  assert.equal(api.dukunganBagikanTautan({
    share: async () => {}, canShare: () => false,
  }), false);
  assert.equal(api.dukunganBagikanTautan({
    share: async () => {},
    canShare: () => { throw new Error("ditolak"); },
  }), false);
  const daftar = api.tautanBagikanPesan(
    pesan("https://contoh.id/a"), false);
  const { env, catat } = lingkungan({ didukung: false });
  assert.equal(await api.bagikanTautanDipilih(daftar[0], env),
    "tidak-didukung");
  assert.deepEqual(catat.bagikan, []);
  assert.deepEqual(catat.toast, [
    "Bagikan tidak tersedia di perangkat ini. " +
    "Tautan tidak disalin."]);
});

test("AbortError diam, galat lain toast jujur Var", async () => {
  const daftar = api.tautanBagikanPesan(
    pesan("https://contoh.id/a"), false);
  const batal = new Error("batal");
  batal.name = "AbortError";
  const satu = lingkungan({ galat: batal });
  assert.equal(await api.bagikanTautanDipilih(daftar[0], satu.env),
    "dibatalkan");
  assert.deepEqual(satu.catat.toast, []);
  const dua = lingkungan({ galat: new Error("gagal") });
  assert.equal(await api.bagikanTautanDipilih(daftar[0], dua.env),
    "gagal");
  assert.deepEqual(dua.catat.toast, [
    "Gagal membuka lembar bagikan. Tautan belum dibagikan " +
    "dan tidak disalin."]);
});

test("PIN terkunci: generik Terkunci, lembar tidak dibuka", async () => {
  const daftar = api.tautanBagikanPesan(
    pesan("https://contoh.id/rahasia"), false);
  const { env, catat } = lingkungan({ terkunci: true });
  assert.equal(await api.bagikanTautanDipilih(daftar[0], env),
    "terkunci");
  assert.deepEqual(catat.bagikan, []);
  assert.deepEqual(catat.toast, ["Terkunci"]);
});

test("ketuk dobel: hanya satu lembar bagikan", async () => {
  const daftar = api.tautanBagikanPesan(
    pesan("https://contoh.id/a"), false);
  let lepas;
  const catat = { bagikan: [], toast: [] };
  const env = {
    terkunci: () => false,
    didukung: () => true,
    bagikan: (url) => {
      catat.bagikan.push(url);
      return new Promise((selesai) => { lepas = selesai; });
    },
    toast: (pesanToast) => catat.toast.push(pesanToast),
  };
  const pertama = api.bagikanTautanDipilih(daftar[0], env);
  assert.equal(await api.bagikanTautanDipilih(daftar[0], env),
    "sibuk");
  lepas();
  assert.equal(await pertama, "selesai");
  assert.deepEqual(catat.bagikan, ["https://contoh.id/a"]);
});

test("permukaan halaman: gelembung, berbintang, sematan, PIN", () => {
  assert.ok(html.includes(
    '<button class="btn ghost" id="actShareLink" ' +
    'aria-label="Bagikan tautan dari pesan ini lewat ' +
    'aplikasi lain di perangkat ini" hidden>' +
    'Bagikan tautan</button>'));
  assert.ok(html.includes('id="pinBagikanTautan"'));
  assert.ok(html.includes('<dialog id="bagikanTautanDlg"'));
  assert.ok(html.includes(
    'aria-labelledby="bagikanTautanTitle"'));
  // baris pilihan minimal 48px, host tidak dipotong
  assert.ok(html.includes(
    "#bagikanTautanIsi .btn{min-height:48px;" +
    "overflow-wrap:anywhere;text-align:left}"));
  // menu dibuka: daftar dari pesan asli, cek PIN di sana
  assert.ok(html.includes(
    "const daftarBagikan = tautanBagikanPesan(m,"));
  // berbintang + sematan memakai cuplikan yang sama seperti salin
  assert.ok(html.includes("daftarBagikanTautanCuplikan(x.id, x.text)"));
  assert.ok(html.includes("daftarBagikanTautanCuplikan(p.id, p.text)"));
  // share hanya url mentah, tanpa judul/teks/salin/server/AI
  const alur = potong("function bukaBagikanTautan(daftar, pemicu) {",
    "function salinPesanTerkunciPin() {");
  assert.ok(alur.includes(
    "bagikan: (url) => navigator.share({ url })"));
  for (const dilarang of ["clipboard", "sendSignal", "fetch(",
    "title:", "text:"]) {
    assert.ok(!alur.includes(dilarang), dilarang);
  }
  // Batal terfokus pada konfirmasi userinfo/privat
  assert.ok(alur.includes("batal.focus();"));
  // tanpa dukungan: toast jujur sebelum daftar, salin eksplisit
  assert.ok(alur.includes(
    '"Bagikan tidak tersedia di perangkat ini. "'));
  // PIN mengunci: dialog ditutup, dibersihkan, label generik
  const kunci = potong("function pinKunci() {",
    "function pinBukaLayar() {");
  assert.ok(kunci.includes(
    'if ($("bagikanTautanDlg").open) ' +
    '$("bagikanTautanDlg").close();'));
  assert.ok(kunci.includes("bersihkanBagikanTautan(false);"));
  assert.ok(kunci.includes('$("actShareLink").hidden = true;'));
  assert.ok(kunci.includes('$("pinBagikanTautan").hidden = true;'));
  // keyboard/switch tanpa tekan lama: baris pesan fokusable
  assert.ok(html.includes("row.tabIndex = 0;"));
  assert.ok(html.includes('e.key !== "Enter"'));
  assert.ok(html.includes('e.key !== "ContextMenu"'));
});
