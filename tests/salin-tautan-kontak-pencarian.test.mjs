// Harness salin tautan/kontak dari baris hasil pencarian.
// Menjalankan potongan asli public/index.html di antara
// penanda FORMAT-TEKS, lokasiSah/kontakSah asli,
// SALIN-TEKS-PESAN (pesanTeksBiasa), SALIN-TAUTAN-PESAN,
// BAGIKAN-KONTAK-PESAN (parser kontak yang sama),
// SALIN-KONTAK-PESAN, dan SALIN-TAUTAN-KONTAK-PENCARIAN,
// bukan salinan logikanya. Permukaan tombol/dialog
// pencarian/PIN/fokus dicek dari teks halaman.
// Jalan: node --test tests/salin-tautan-kontak-pencarian.test.mjs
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
  potong("/* SALIN-TAUTAN-PESAN-MULAI */", "/* SALIN-TAUTAN-PESAN-SELESAI */") +
  potong("/* BAGIKAN-KONTAK-PESAN-MULAI */", "/* BAGIKAN-KONTAK-PESAN-SELESAI */") +
  potong("/* SALIN-KONTAK-PESAN-MULAI */", "/* SALIN-KONTAK-PESAN-SELESAI */") +
  potong("/* SALIN-TAUTAN-KONTAK-PENCARIAN-MULAI */",
    "/* SALIN-TAUTAN-KONTAK-PENCARIAN-SELESAI */");
const api = new Function(kode + `
  return { MAKS_SALIN_TAUTAN, MAKS_SALIN_KONTAK,
    daftarSalinTautanPencarian, daftarSalinKontakPencarian,
    jenisTautanPencarian, labelTampilSalinTautanPencarian,
    labelTampilSalinKontakPencarian,
    daftarTampilSalinTautan, daftarTampilSalinKontak,
    labelTampilSalinTautan, labelTampilSalinKontak,
    nilaiSalinKontak, rencanaPeringatanSalinTautan,
    salinTautanDipilih, salinKontakDipilih };`)();

const pesan = (text, lebih = {}) => ({
  id: "m1", from: "pasangan", ts: 1767052800000, text,
  quote: { name: "Dia", text: "https://kutipan.contoh.id/ mailto:kutipan@contoh.id" },
  forwarded: 2, ...lebih,
});
function lingkungan({ terkunci = false, clipboardGagal = false,
  cadanganOk = true } = {}) {
  const catat = { clipboard: [], cadangan: [], toast: [] };
  const env = {
    terkunci: () => terkunci,
    tulisClipboard: async (teks) => {
      catat.clipboard.push(teks);
      if (clipboardGagal) throw new Error("clipboard ditolak");
    },
    salinCadangan: (teks) => { catat.cadangan.push(teks); return cadanganOk; },
    toast: (t) => catat.toast.push(t),
  };
  return { env, catat };
}

test("satu tautan/kontak: langsung, persis, kontak tanpa skema", async () => {
  const m = pesan("lihat https://contoh.id/artikel?a=1 hubungi mailto:budi@contoh.id");
  const tautan = api.daftarSalinTautanPencarian(m, false);
  // kutipan tidak ikut: hanya tautan teks pesan sendiri
  assert.deepEqual(tautan.map((s) => s.teks),
    ["https://contoh.id/artikel?a=1", "mailto:budi@contoh.id"]);
  assert.equal(api.labelTampilSalinTautan(
    api.daftarSalinTautanPencarian(
      pesan("https://contoh.id/a"), false)), "Salin tautan");
  const kontak = api.daftarSalinKontakPencarian(m, false);
  assert.equal(kontak.length, 1);
  assert.equal(api.labelTampilSalinKontak(kontak), "Salin kontak");
  assert.equal(api.nilaiSalinKontak(kontak[0]), "budi@contoh.id");
  const a = lingkungan();
  assert.equal(await api.salinTautanDipilih(tautan[0], a.env), "tersalin");
  assert.deepEqual(a.catat.clipboard, ["https://contoh.id/artikel?a=1"]);
  const b = lingkungan();
  assert.equal(await api.salinKontakDipilih(kontak[0], b.env), "tersalin");
  // persis alamatnya: tanpa mailto:, nama, subjek, teks lain
  assert.deepEqual(b.catat.clipboard, ["budi@contoh.id"]);
  assert.deepEqual(b.catat.toast, ["Email disalin"]);
  const tel = api.daftarSalinKontakPencarian(
    pesan("tel:+62-812-3456-7890"), false);
  assert.equal(api.nilaiSalinKontak(tel[0]), "+62-812-3456-7890");
});

test("banyak: urutan kemunculan, duplikat digabung, maks 20 + sisa", () => {
  const tautan = api.daftarSalinTautanPencarian(pesan(
    "https://b.contoh.id/2 https://a.contoh.id/1 " +
    "https://b.contoh.id/2 mailto:a@contoh.id " +
    "mailto:a@contoh.id tel:+628123456789"), false);
  assert.deepEqual(tautan.map((s) => s.teks), [
    "https://b.contoh.id/2", "https://a.contoh.id/1",
    "mailto:a@contoh.id", "tel:+628123456789"]);
  assert.equal(api.labelTampilSalinTautan(tautan), "Salin tautan…");
  const kontak = api.daftarSalinKontakPencarian(pesan(
    "mailto:a@contoh.id tel:+628123456789 mailto:a@contoh.id"), false);
  assert.deepEqual(kontak.map(api.nilaiSalinKontak),
    ["a@contoh.id", "+628123456789"]);
  assert.equal(api.labelTampilSalinKontak(kontak), "Salin kontak…");

  const banyakTautan = api.daftarSalinTautanPencarian(pesan(
    Array.from({ length: 25 },
      (_, i) => "https://contoh.id/" + i).join(" ")), false);
  const rencanaT = api.daftarTampilSalinTautan(banyakTautan);
  assert.equal(api.MAKS_SALIN_TAUTAN, 20);
  assert.equal(rencanaT.tampil.length, 20);
  assert.equal(rencanaT.total, 25);
  assert.equal(rencanaT.sisa, 5);
  assert.equal(rencanaT.tampil[0].teks, "https://contoh.id/0");
  assert.equal(rencanaT.tampil[19].teks, "https://contoh.id/19");

  const banyakKontak = api.daftarSalinKontakPencarian(pesan(
    Array.from({ length: 25 },
      (_, i) => "mailto:u" + i + "@contoh.id").join(" ")), false);
  const rencanaK = api.daftarTampilSalinKontak(banyakKontak);
  assert.equal(api.MAKS_SALIN_KONTAK, 20);
  assert.equal(rencanaK.tampil.length, 20);
  assert.equal(rencanaK.sisa, 5);
  assert.equal(api.nilaiSalinKontak(rencanaK.tampil[19]),
    "u19@contoh.id");
});

test("userinfo/lokal-privat: konfirmasi tujuan sebenarnya, lalu boleh disalin teks", async () => {
  const userinfo = api.daftarSalinTautanPencarian(
    pesan("https://bank.contoh.id@jahat.contoh.id/login"), false)[0];
  const rencana = api.rencanaPeringatanSalinTautan(userinfo);
  assert.ok(rencana);
  assert.ok(rencana.isi.includes("jahat.contoh.id"));
  assert.equal(rencana.tombolBatal, "Batal");
  assert.equal(rencana.tombolSalin, "Tetap salin");
  const lokal = api.daftarSalinTautanPencarian(
    pesan("http://192.168.1.10:8080/admin"), false)[0];
  const rencanaLokal = api.rencanaPeringatanSalinTautan(lokal);
  assert.ok(rencanaLokal);
  assert.ok(rencanaLokal.isi.includes("192.168.1.10"));
  // sesudah konfirmasi eksplisit, menyalin teksnya saja
  // tidak menghubungi tujuan (Freyr)
  const { env, catat } = lingkungan();
  assert.equal(await api.salinTautanDipilih(lokal, env), "tersalin");
  assert.deepEqual(catat.clipboard, ["http://192.168.1.10:8080/admin"]);
  const biasa = api.daftarSalinTautanPencarian(
    pesan("https://contoh.id/a"), false)[0];
  assert.equal(api.rencanaPeringatanSalinTautan(biasa), null);
});

test("sekali-lihat/PIN tidak dapat, media berketerangan dapat dari keterangan", () => {
  const teks = "https://contoh.id/a mailto:budi@contoh.id";
  for (const lebih of [
    { sekaliLihat: true }, { sekaliDengar: true },
    { sekaliBaca: true }, { deleted: true }, { system: true },
    { sticker: "🙂" }, { stickerPhoto: true, imgId: "s1" },
    { mediaDibersihkan: true },
    { poll: { q: "?", options: ["a", "b"] } },
    { lokasi: { lat: -6.9, lon: 106.9, akurasi: 10 } },
    { kontak: { nama: "Dia", nomor: "08123456789" } },
  ]) {
    assert.deepEqual(
      api.daftarSalinTautanPencarian(pesan(teks, lebih), false), [],
      JSON.stringify(lebih));
    assert.deepEqual(
      api.daftarSalinKontakPencarian(pesan(teks, lebih), false), [],
      JSON.stringify(lebih));
  }
  // media biasa berketerangan: tautan/kontak dari
  // keterangannya, label menyebut dari keterangan
  for (const lebih of [{ imgId: "foto1" },
      { fileName: "a.pdf", imgId: "f1" },
      { voice: true, imgId: "suara1" }]) {
    const m = pesan(teks, lebih);
    assert.equal(api.jenisTautanPencarian(m, false),
      "keterangan");
    assert.deepEqual(
      api.daftarSalinTautanPencarian(m, false)
        .map((x) => x.teks),
      ["https://contoh.id/a", "mailto:budi@contoh.id"]);
    assert.equal(api.daftarSalinKontakPencarian(m, false)
      .length, 1);
  }
  assert.equal(api.jenisTautanPencarian(pesan(teks), false),
    "teks");
  assert.equal(api.labelTampilSalinTautanPencarian(
    api.daftarSalinTautanPencarian(
      pesan("https://contoh.id/a", { imgId: "f" }), false),
    "keterangan"), "Salin tautan dari keterangan");
  assert.equal(api.labelTampilSalinKontakPencarian(
    api.daftarSalinKontakPencarian(
      pesan("mailto:a@contoh.id mailto:b@contoh.id",
        { imgId: "f" }), false),
    "keterangan"), "Salin kontak dari keterangan…");
  assert.deepEqual(api.daftarSalinTautanPencarian(pesan(teks), true), []);
  assert.deepEqual(api.daftarSalinKontakPencarian(pesan(teks), true), []);
  assert.deepEqual(api.daftarSalinTautanPencarian(null, false), []);
  // monospace/query mailto/tel tidak sah tidak ikut parser
  assert.deepEqual(api.daftarSalinTautanPencarian(pesan(
    "```https://kode.contoh.id``` mailto:a@contoh.id?subject=Halo " +
    "tel:*123# www.contoh.id budi@contoh.id"), false), []);
});

test("PIN dicek ulang dan clipboard ditolak: cadangan lalu gagal jujur", async () => {
  const tautan = api.daftarSalinTautanPencarian(
    pesan("https://contoh.id/a"), false)[0];
  const kontak = api.daftarSalinKontakPencarian(
    pesan("mailto:budi@contoh.id"), false)[0];
  for (const [fn, seg] of [[api.salinTautanDipilih, tautan],
      [api.salinKontakDipilih, kontak]]) {
    const kunci = lingkungan({ terkunci: true });
    assert.equal(await fn(seg, kunci.env), "terkunci");
    assert.deepEqual(kunci.catat.clipboard, []);
    assert.deepEqual(kunci.catat.cadangan, []);
    const gagal = lingkungan(
      { clipboardGagal: true, cadanganOk: false });
    assert.equal(await fn(seg, gagal.env), "gagal");
    assert.equal(gagal.catat.cadangan.length, 1);
  }
});

test("permukaan pencarian: urutan tombol, cari ulang asli, dialog tetap terbuka", () => {
  const cari = potong("function runSearch() {",
    '$("callBtn").addEventListener("click"');
  const iTeks = cari.indexOf("salinTeksCari");
  const iTautan = cari.indexOf("salinTautanCari");
  const iKontak = cari.indexOf("salinKontakCari");
  const iBagikan = cari.indexOf("bagikanTeksCari");
  assert.ok(iTeks >= 0 && iTeks < iTautan &&
    iTautan < iKontak && iKontak < iBagikan);
  assert.ok(cari.includes("daftarSalinTautanPencarian(\n      messages.get(m.id)"));
  assert.ok(cari.includes("daftarSalinKontakPencarian(\n          messages.get(m.id)"));
  assert.ok(cari.includes("bukaSalinTautan(segar, salinTautanCari)"));
  assert.ok(cari.includes("bukaSalinKontak(segar, salinKontakCari)"));
  assert.ok(cari.includes("labelTampilSalinTautanPencarian(daftarTautanCari,"));
  assert.ok(cari.includes("labelTampilSalinKontakPencarian(daftarKontakCari,"));
  assert.ok(cari.includes("Cuplikannya tidak disalin."));
  // segmen salin tautan/kontak pencarian tidak menutup
  // dialog pencarian dan tidak menghubungi siapa pun
  const segmen = cari.slice(
    cari.indexOf("// Salin tautan/kontak hasil pencarian"),
    cari.indexOf("// Bagikan teks lengkap hasil pencarian"));
  assert.ok(!segmen.includes('$("searchDlg").close()'));
  for (const dilarang of ["sendSignal", "fetch(", "window.open",
      "navigator.share", "searchInput\")"]) {
    assert.ok(!segmen.includes(dilarang), dilarang);
  }
  // alur dialog bersama: kolom manual + fokus kembali ke
  // pemicu, bersih total saat ditutup
  const alurTautan = potong("function bukaSalinTautan(daftar, pemicu) {",
    "// Alur salin kontak:");
  assert.ok(alurTautan.includes("daftarTampilSalinTautan(daftar)"));
  assert.ok(alurTautan.includes("manualInput.value = seg.teks;"));
  assert.ok(alurTautan.includes("bersihkanSalinTautan(true)"));
  assert.ok(alurTautan.includes("pertama.focus();"));
  const alurKontak = potong("function bukaSalinKontak(daftar, pemicu) {",
    "// Alur salin teks permukaan");
  assert.ok(alurKontak.includes(
    "manualInput.value = nilaiSalinKontak(seg);"));
  assert.ok(alurKontak.includes("bersihkanSalinKontak(true)"));
  for (const alur of [alurTautan, alurKontak]) {
    for (const dilarang of ["sendSignal", "fetch(", "window.open",
        "navigator.share"]) {
      assert.ok(!alur.includes(dilarang), dilarang);
    }
  }
  // PIN mengunci: kedua dialog ditutup+dikosongkan
  const kunci = potong("function pinKunci() {",
    "function pinBukaLayar() {");
  assert.ok(kunci.includes(
    'if ($("salinTautanDlg").open) $("salinTautanDlg").close();'));
  assert.ok(kunci.includes("bersihkanSalinTautan(false);"));
  assert.ok(kunci.includes(
    'if ($("salinKontakDlg").open) $("salinKontakDlg").close();'));
  assert.ok(kunci.includes("bersihkanSalinKontak(false);"));
  assert.ok(kunci.includes(
    'if ($("searchDlg").open) $("searchDlg").close();'));
  // catatan fitur UI menyebut permukaan pencarian ini
  assert.equal(html.split(
    "baris hasil pencarian buat pesan teks biasa").length - 1, 2);
});
