// Harness salin tautan pesan dari menu tekan lama.
// Menjalankan potongan asli public/index.html di antara
// penanda FORMAT-TEKS (parser format + tautan),
// lokasiSah/kontakSah asli, SALIN-TEKS-PESAN, dan
// SALIN-TAUTAN-PESAN, bukan salinan logikanya. Permukaan
// tombol/dialog/PIN/berbintang/sematan dicek dari teks
// halaman.
// Jalan: node --test tests/salin-tautan-pesan.test.mjs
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
  potong("/* SALIN-TEKS-PESAN-MULAI */", "/* SALIN-TEKS-PESAN-SELESAI */") +
  potong("/* SALIN-TAUTAN-PESAN-MULAI */", "/* SALIN-TAUTAN-PESAN-SELESAI */");
const api = new Function(kode + `
  return { tautanSalinDariTeks, tautanSalinPesan,
    labelTampilSalinTautan, labelAksesSalinTautan,
    rencanaPeringatanSalinTautan, salinTautanDipilih };`)();

const pesan = (text, lebih = {}) => ({
  id: "m1", from: "pasangan", ts: 1767052800000, text,
  quote: { name: "Dia", text: "https://kutipan.example/x" },
  forwarded: 2, ...lebih,
});
const teksTautan = (daftar) => daftar.map((s) => s.teks);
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
    toast: (pesanToast) => catat.toast.push(pesanToast),
  };
  return { env, catat };
}

test("satu tautan: alamat mentah persis, tanda baca kalimat tidak ikut", async () => {
  const mentah = "HTTPS://Contoh.ID/Jalur%20A?x=%40y&z=1.";
  const daftar = api.tautanSalinPesan(
    pesan("lihat " + mentah + " ya"), false);
  assert.deepEqual(teksTautan(daftar),
    ["HTTPS://Contoh.ID/Jalur%20A?x=%40y&z=1"]);
  assert.equal(api.labelTampilSalinTautan(daftar), "Salin tautan");
  assert.equal(api.labelAksesSalinTautan(daftar[0], 0, 1),
    "Salin tautan ke contoh.id ke clipboard perangkat ini");
  assert.equal(api.rencanaPeringatanSalinTautan(daftar[0]), null);
  const { env, catat } = lingkungan();
  assert.equal(await api.salinTautanDipilih(daftar[0], env),
    "tersalin");
  // persis alamatnya: tanpa label diteruskan/kutipan/teks lain
  assert.deepEqual(catat.clipboard,
    ["HTTPS://Contoh.ID/Jalur%20A?x=%40y&z=1"]);
  assert.deepEqual(catat.toast, ["Tautan disalin"]);
});

test("banyak tautan: pilihan per tautan, duplikat persis sekali", () => {
  const daftar = api.tautanSalinPesan(pesan(
    "a https://satu.example/a b https://satu.example/b " +
    "lagi https://satu.example/a dan mailto:budi@contoh.id " +
    "tel:+62-812-3456-7890"), false);
  assert.deepEqual(teksTautan(daftar), [
    "https://satu.example/a", "https://satu.example/b",
    "mailto:budi@contoh.id", "tel:+62-812-3456-7890"]);
  assert.equal(api.labelTampilSalinTautan(daftar),
    "Salin tautan…");
  // host sama path beda dibedakan nomor urut (Syn)
  assert.match(api.labelAksesSalinTautan(daftar[0], 0, 4),
    /^Salin tautan 1 ke satu\.example /);
  assert.match(api.labelAksesSalinTautan(daftar[1], 1, 4),
    /^Salin tautan 2 ke satu\.example /);
  assert.match(api.labelAksesSalinTautan(daftar[2], 2, 4),
    /^Salin tautan 3 ke budi@contoh\.id /);
  assert.match(api.labelAksesSalinTautan(daftar[3], 3, 4),
    /^Salin tautan 4 ke \+62-812-3456-7890 /);
});

test("hanya skema bisa-diketuk; monospace dan skema lain tidak", () => {
  const daftar = api.tautanSalinPesan(pesan(
    "javascript:alert(1) data:text/plain,x file:///etc/passwd " +
    "blob:https://contoh.id/x intent://x www.contoh.id " +
    "budi@contoh.id 08123456789 ```https://kode.example/x``` " +
    "*https://tebal.example/y*"), false);
  assert.deepEqual(teksTautan(daftar),
    ["https://tebal.example/y"]);
  assert.deepEqual(api.tautanSalinDariTeks(
    "```\nhttps://blok.example/z\n```"), []);
});

test("kelayakan pesan: sekali-lihat/terhapus/dll tidak, keterangan ikut", () => {
  const teks = "cek https://contoh.id/a";
  assert.equal(api.tautanSalinPesan(pesan(teks), false).length, 1);
  for (const lebih of [
    { sekaliLihat: true }, { sekaliDengar: true },
    { sekaliBaca: true }, { deleted: true }, { system: true },
    { poll: { q: "?", options: ["a", "b"] } },
    { lokasi: { lat: -6.9, lon: 106.9, akurasi: 10 } },
    { kontak: { nama: "Dia", nomor: "08123456789" } },
    { sticker: "🙂" }, { stickerPhoto: true, imgId: "s1" },
    { text: "" }, { text: 42 },
  ]) {
    assert.deepEqual(
      api.tautanSalinPesan(pesan(teks, lebih), false), [],
      JSON.stringify(lebih));
  }
  // keterangan foto/berkas tautannya bisa diketuk di gelembung
  assert.equal(api.tautanSalinPesan(
    pesan(teks, { imgId: "foto1" }), false).length, 1);
  assert.equal(api.tautanSalinPesan(
    pesan(teks, { fileName: "a.pdf", imgId: "f1" }), false).length, 1);
  for (const m of [null, undefined, "teks", 7])
    assert.deepEqual(api.tautanSalinPesan(m, false), []);
});

test("userinfo: label host sebenarnya + peringatan sebelum salin", () => {
  const daftar = api.tautanSalinPesan(pesan(
    "https://bank.example@jahat.example/masuk"), false);
  assert.equal(daftar.length, 1);
  const label = api.labelAksesSalinTautan(daftar[0], 0, 1);
  assert.match(label, /^Salin tautan ke jahat\.example /);
  assert.match(label, /bagian sebelum @ bukan alamat tujuan/);
  const rencana = api.rencanaPeringatanSalinTautan(daftar[0]);
  assert.equal(rencana.judul, "Salin tautan ke jahat.example?");
  assert.match(rencana.isi, /Tujuan sebenarnya: jahat\.example/);
  assert.equal(rencana.tombolBatal, "Batal");
  assert.equal(rencana.tombolSalin, "Tetap salin");
  // kata sandi di userinfo disebut eksplisit ikut tersalin
  const berSandi = api.tautanSalinDariTeks(
    "https://budi:rahasia@contoh.id/x")[0];
  assert.match(api.rencanaPeringatanSalinTautan(berSandi).isi,
    /termasuk kata sandi bila ada/);
  // %40 di path bukan userinfo: tanpa peringatan
  const persen = api.tautanSalinDariTeks(
    "https://contoh.id/a%40b?u=x%40y")[0];
  assert.equal(api.rencanaPeringatanSalinTautan(persen), null);
});

test("jaringan privat: label khusus + peringatan; IP publik tidak", () => {
  const privat = api.tautanSalinPesan(
    pesan("http://192.168.1.1/admin"), false);
  assert.equal(api.labelTampilSalinTautan(privat),
    "Salin tautan jaringan privat");
  assert.match(api.labelAksesSalinTautan(privat[0], 0, 1),
    /Tautan jaringan privat/);
  assert.match(
    api.rencanaPeringatanSalinTautan(privat[0]).isi,
    /Tujuan sebenarnya: 192\.168\.1\.1/);
  for (const alamat of ["http://localhost:8080/x",
      "http://printer.local/x", "http://[::1]/x"]) {
    const seg = api.tautanSalinDariTeks(alamat)[0];
    assert.ok(api.rencanaPeringatanSalinTautan(seg), alamat);
  }
  const publik = api.tautanSalinDariTeks("http://8.8.8.8/x")[0];
  assert.equal(api.rencanaPeringatanSalinTautan(publik), null);
  assert.equal(api.labelTampilSalinTautan([publik]),
    "Salin tautan");
});

test("PIN terkunci: tidak ditawarkan dan clipboard tidak disentuh", async () => {
  const m = pesan("cek https://contoh.id/a");
  assert.deepEqual(api.tautanSalinPesan(m, true), []);
  const seg = api.tautanSalinPesan(m, false)[0];
  const { env, catat } = lingkungan({ terkunci: true });
  assert.equal(await api.salinTautanDipilih(seg, env), "terkunci");
  assert.deepEqual(catat.clipboard, []);
  assert.deepEqual(catat.cadangan, []);
});

test("clipboard ditolak: cadangan; dua-duanya gagal toast jujur", async () => {
  const seg = api.tautanSalinDariTeks("https://contoh.id/a")[0];
  const satu = lingkungan({ clipboardGagal: true });
  assert.equal(await api.salinTautanDipilih(seg, satu.env),
    "tersalin");
  assert.deepEqual(satu.catat.cadangan, ["https://contoh.id/a"]);
  assert.deepEqual(satu.catat.toast, ["Tautan disalin"]);
  const dua = lingkungan(
    { clipboardGagal: true, cadanganOk: false });
  assert.equal(await api.salinTautanDipilih(seg, dua.env),
    "gagal");
  assert.deepEqual(dua.catat.toast, ["Gagal menyalin tautan"]);
});

test("PIN mengunci selagi clipboard menunggu: cadangan tidak jalan", async () => {
  const seg = api.tautanSalinDariTeks("https://contoh.id/a")[0];
  const { env, catat } = lingkungan(
    { clipboardGagal: true, kunciSesudahClipboard: true });
  assert.equal(await api.salinTautanDipilih(seg, env),
    "terkunci");
  assert.deepEqual(catat.cadangan, []);
});

test("permukaan halaman: tombol, dialog, PIN, bintang/semat, tanpa kirim", () => {
  assert.ok(html.includes(
    '<button class="btn ghost" id="actCopyLink" ' +
    'aria-label="Salin tautan dari pesan ini ke clipboard ' +
    'perangkat ini" hidden>Salin tautan</button>'));
  assert.ok(html.includes('<dialog id="salinTautanDlg"'));
  assert.ok(html.includes('id="salinTautanManualInput" readonly'));
  assert.ok(html.includes(
    'const daftarTautan = tautanSalinPesan(m, salinPesanTerkunciPin());'));
  // dialog pilihan/konfirmasi + label host direset saat PIN
  // mengunci, alamat tidak tertinggal di layar kunci
  const kunci = potong("function pinKunci() {",
    "function pinBukaLayar() {");
  assert.ok(kunci.includes(
    'if ($("salinTautanDlg").open) $("salinTautanDlg").close();'));
  assert.ok(kunci.includes('$("salinTautanManualInput").value = "";'));
  assert.ok(kunci.includes('$("actCopyLink").hidden = true;'));
  assert.ok(kunci.includes('$("pinSalinTautan").hidden = true;'));
  assert.ok(kunci.includes(
    'if ($("starredDlg").open) $("starredDlg").close();'));
  // berbintang + sematan ikut, dari pesan asli/cuplikan utuh
  assert.ok(html.includes('id="pinSalinTautan"'));
  assert.ok(html.includes(
    "daftarSalinTautanCuplikan(x.id, x.text)"));
  assert.ok(html.includes(
    "daftarSalinTautanCuplikan(p.id, p.text)"));
  assert.ok(html.includes("cuplikan.length >= 160"));
  // penangan klik + alur dialog: clipboard saja, tanpa
  // membuka/fetch/sinyal ke tujuan, server, atau pasangan
  const klik = potong('$("actCopyLink").addEventListener("click"',
    '$("actStar").addEventListener("click"');
  assert.ok(klik.includes("bukaSalinTautan(tautanSalinPesan(m,"));
  const alur = potong("function bukaSalinTautan(daftar, pemicu) {",
    '$("salinTautanClose").addEventListener("click"');
  assert.ok(alur.includes("salinTautanDipilih("));
  assert.ok(alur.includes("manualInput.value = seg.teks;"));
  for (const potongan of [klik, alur]) {
    assert.ok(!potongan.includes("sendSignal"));
    assert.ok(!potongan.includes("fetch("));
    assert.ok(!potongan.includes("window.open"));
  }
  // ekspor tetap teks: tidak ada tombol salin di jalur ekspor
  assert.ok(!html.includes("eksporSalinTautan"));
});
