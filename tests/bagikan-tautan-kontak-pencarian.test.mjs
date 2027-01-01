// Harness bagikan tautan/kontak dari baris hasil
// pencarian. Menjalankan potongan asli public/index.html
// di antara penanda FORMAT-TEKS, lokasiSah/kontakSah
// asli, SALIN-TEKS-PESAN (pesanTeksBiasa),
// SALIN-TAUTAN-PESAN, BAGIKAN-TAUTAN-PESAN,
// BAGIKAN-KONTAK-PESAN, SALIN-KONTAK-PESAN,
// SALIN-TAUTAN-KONTAK-PENCARIAN, dan
// BAGIKAN-TAUTAN-KONTAK-PENCARIAN, bukan salinan
// logikanya. Permukaan tombol/dialog pencarian/PIN/fokus
// dicek dari teks halaman.
// Jalan: node --test tests/bagikan-tautan-kontak-pencarian.test.mjs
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
  potong("/* BAGIKAN-TAUTAN-PESAN-MULAI */", "/* BAGIKAN-TAUTAN-PESAN-SELESAI */") +
  potong("/* BAGIKAN-KONTAK-PESAN-MULAI */", "/* BAGIKAN-KONTAK-PESAN-SELESAI */") +
  potong("/* SALIN-KONTAK-PESAN-MULAI */", "/* SALIN-KONTAK-PESAN-SELESAI */") +
  potong("/* SALIN-TAUTAN-KONTAK-PENCARIAN-MULAI */",
    "/* SALIN-TAUTAN-KONTAK-PENCARIAN-SELESAI */") +
  potong("/* BAGIKAN-TAUTAN-KONTAK-PENCARIAN-MULAI */",
    "/* BAGIKAN-TAUTAN-KONTAK-PENCARIAN-SELESAI */");
const api = new Function(kode + `
  return { MAKS_BAGIKAN_TAUTAN, MAKS_BAGIKAN_KONTAK,
    daftarBagikanTautanPencarian, daftarBagikanKontakPencarian,
    segarBagikanTautanPencarian, segarBagikanKontakPencarian,
    daftarTampilBagikanTautan, daftarTampilBagikanKontak,
    labelTampilBagikanTautan, labelTampilBagikanKontak,
    nilaiBagikanKontak, rencanaPeringatanBagikanTautan,
    rencanaPeringatanBagikanKontak,
    bagikanTautanDipilih, bagikanKontakDipilih };`)();

const pesan = (text, lebih = {}) => ({
  id: "m1", from: "pasangan", ts: 1767052800000, text,
  quote: { name: "Dia",
    text: "https://kutipan.contoh.id/ mailto:kutipan@contoh.id" },
  forwarded: 2, ...lebih,
});
function lingkungan({ terkunci = false, didukung = true,
  galat = null } = {}) {
  const catat = { bagikan: [], toast: [] };
  const env = {
    terkunci: () => terkunci,
    didukung: () => didukung,
    bagikan: async (nilai) => {
      catat.bagikan.push(nilai);
      if (galat) throw galat;
    },
    toast: (t) => catat.toast.push(t),
  };
  return { env, catat };
}

test("satu tautan/kontak: persis, kontak polos tanpa skema", async () => {
  const m = pesan(
    "lihat https://contoh.id/artikel?a=1 hubungi " +
    "mailto:budi@contoh.id atau tel:+62-812-3456-7890");
  const tautan = api.daftarBagikanTautanPencarian(m, false);
  // kutipan tidak ikut, mailto/tel tidak ikut tautan
  assert.deepEqual(tautan.map((s) => s.teks),
    ["https://contoh.id/artikel?a=1"]);
  assert.equal(api.labelTampilBagikanTautan(tautan),
    "Bagikan tautan");
  const kontak = api.daftarBagikanKontakPencarian(m, false);
  assert.deepEqual(kontak.map(api.nilaiBagikanKontak),
    ["budi@contoh.id", "+62-812-3456-7890"]);
  assert.equal(api.labelTampilBagikanKontak(kontak),
    "Bagikan kontak…");
  const a = lingkungan();
  assert.equal(await api.bagikanTautanDipilih(tautan[0], a.env),
    "selesai");
  assert.deepEqual(a.catat.bagikan,
    ["https://contoh.id/artikel?a=1"]);
  const b = lingkungan();
  assert.equal(await api.bagikanKontakDipilih(kontak[0], b.env),
    "selesai");
  // persis alamatnya: tanpa mailto:, nama, subjek, teks lain
  assert.deepEqual(b.catat.bagikan, ["budi@contoh.id"]);
  // mailto bersubjek tidak ikut parser yang sama (Var)
  assert.deepEqual(api.daftarBagikanKontakPencarian(
    pesan("mailto:a@contoh.id?subject=Halo"), false), []);
  assert.deepEqual(api.daftarBagikanTautanPencarian(pesan(
    "```https://kode.contoh.id``` www.contoh.id"), false), []);
});

test("banyak: urutan kemunculan pertama, duplikat digabung, maks 20", () => {
  const tautan = api.daftarBagikanTautanPencarian(pesan(
    "https://b.contoh.id/2 https://a.contoh.id/1 " +
    "https://b.contoh.id/2 mailto:a@contoh.id"), false);
  assert.deepEqual(tautan.map((s) => s.teks),
    ["https://b.contoh.id/2", "https://a.contoh.id/1"]);
  assert.equal(api.labelTampilBagikanTautan(tautan),
    "Bagikan tautan…");
  const kontak = api.daftarBagikanKontakPencarian(pesan(
    "mailto:a@contoh.id tel:+628123456789 mailto:a@contoh.id"),
    false);
  assert.deepEqual(kontak.map(api.nilaiBagikanKontak),
    ["a@contoh.id", "+628123456789"]);

  const banyakTautan = api.daftarBagikanTautanPencarian(pesan(
    Array.from({ length: 25 },
      (_, i) => "https://contoh.id/" + i).join(" ")), false);
  const rencanaT = api.daftarTampilBagikanTautan(banyakTautan);
  assert.equal(api.MAKS_BAGIKAN_TAUTAN, 20);
  assert.equal(rencanaT.tampil.length, 20);
  assert.equal(rencanaT.sisa, 5);
  assert.equal(rencanaT.tampil[19].teks, "https://contoh.id/19");

  const banyakKontak = api.daftarBagikanKontakPencarian(pesan(
    Array.from({ length: 25 },
      (_, i) => "mailto:u" + i + "@contoh.id").join(" ")), false);
  const rencanaK = api.daftarTampilBagikanKontak(banyakKontak);
  assert.equal(api.MAKS_BAGIKAN_KONTAK, 20);
  assert.equal(rencanaK.tampil.length, 20);
  assert.equal(rencanaK.sisa, 5);
});

test("userinfo/privat konfirmasi host asli, kontak peringatan wajib", () => {
  const userinfo = api.daftarBagikanTautanPencarian(
    pesan("https://bank.contoh.id@jahat.contoh.id/login"),
    false)[0];
  const rencana = api.rencanaPeringatanBagikanTautan(userinfo);
  assert.ok(rencana);
  assert.ok(rencana.isi.includes("jahat.contoh.id"));
  assert.equal(rencana.tombolBatal, "Batal");
  assert.equal(rencana.tombolBagikan, "Bagikan tetap");
  const lokal = api.daftarBagikanTautanPencarian(
    pesan("http://192.168.1.10:8080/admin"), false)[0];
  assert.ok(api.rencanaPeringatanBagikanTautan(lokal)
    .isi.includes("192.168.1.10"));
  const biasa = api.daftarBagikanTautanPencarian(
    pesan("https://contoh.id/a"), false)[0];
  assert.equal(api.rencanaPeringatanBagikanTautan(biasa), null);
  // peringatan kontak selalu ada, menyebut nilai polosnya
  const kontak = api.daftarBagikanKontakPencarian(
    pesan("mailto:budi@contoh.id"), false)[0];
  const peringatan = api.rencanaPeringatanBagikanKontak(kontak);
  assert.ok(peringatan.isi.includes("budi@contoh.id"));
  assert.ok(peringatan.isi.includes("keluar dari Duan"));
  assert.equal(peringatan.tombolBatal, "Batal");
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
      api.daftarBagikanTautanPencarian(pesan(teks, lebih), false),
      [], JSON.stringify(lebih));
    assert.deepEqual(
      api.daftarBagikanKontakPencarian(pesan(teks, lebih), false),
      [], JSON.stringify(lebih));
  }
  for (const lebih of [{ imgId: "foto1" },
      { fileName: "a.pdf", imgId: "f1" },
      { voice: true, imgId: "suara1" }]) {
    assert.deepEqual(
      api.daftarBagikanTautanPencarian(
        pesan(teks, lebih), false).map((x) => x.teks),
      ["https://contoh.id/a"]);
    assert.equal(api.daftarBagikanKontakPencarian(
      pesan(teks, lebih), false).length, 1);
  }
  assert.deepEqual(
    api.daftarBagikanTautanPencarian(pesan(teks), true), []);
  assert.deepEqual(
    api.daftarBagikanKontakPencarian(pesan(teks), true), []);
  assert.deepEqual(api.daftarBagikanTautanPencarian(null, false), []);
});

test("cari ulang versi terakhir saat persetujuan, bukan cuplikan", () => {
  const awal = pesan(
    "https://contoh.id/lama mailto:budi@contoh.id");
  const segTautan = api.daftarBagikanTautanPencarian(awal, false)[0];
  const segKontak = api.daftarBagikanKontakPencarian(awal, false)[0];
  // suntingan terakhir masih memuat segmen yang sama:
  // segmen segar dari versi terakhir yang dipakai
  const diedit = pesan(
    "diubah https://contoh.id/lama dan mailto:budi@contoh.id ya");
  assert.equal(
    api.segarBagikanTautanPencarian(diedit, segTautan, false).teks,
    "https://contoh.id/lama");
  assert.equal(api.nilaiBagikanKontak(
    api.segarBagikanKontakPencarian(diedit, segKontak, false)),
    "budi@contoh.id");
  // tautan/kontak sudah diganti suntingan: segmen basi
  // tidak dibagikan
  const diganti = pesan(
    "https://contoh.id/baru mailto:lain@contoh.id");
  assert.equal(
    api.segarBagikanTautanPencarian(diganti, segTautan, false),
    null);
  assert.equal(
    api.segarBagikanKontakPencarian(diganti, segKontak, false),
    null);
  // berubah jadi media berketerangan yang keterangannya
  // masih memuat segmen sama: tetap segar dari keterangan
  assert.equal(api.segarBagikanTautanPencarian(
    pesan("https://contoh.id/lama", { imgId: "foto1" }),
    segTautan, false).teks, "https://contoh.id/lama");
  // hilang/terhapus/berubah sekali-lihat/PIN terkunci: null
  for (const asli of [null, pesan("x", { deleted: true }),
      pesan("https://contoh.id/lama",
        { imgId: "foto1", mediaDibersihkan: true }),
      pesan("https://contoh.id/lama", { sekaliLihat: true })]) {
    assert.equal(
      api.segarBagikanTautanPencarian(asli, segTautan, false),
      null);
    assert.equal(
      api.segarBagikanKontakPencarian(asli, segKontak, false),
      null);
  }
  assert.equal(
    api.segarBagikanTautanPencarian(awal, segTautan, true), null);
  assert.equal(
    api.segarBagikanKontakPencarian(awal, segKontak, true), null);
});

test("tanpa dukungan/AbortError/PIN: jujur, tidak disalin diam-diam", async () => {
  const tautan = api.daftarBagikanTautanPencarian(
    pesan("https://contoh.id/a"), false)[0];
  const kontak = api.daftarBagikanKontakPencarian(
    pesan("mailto:budi@contoh.id"), false)[0];
  for (const [fn, seg, kata] of [
      [api.bagikanTautanDipilih, tautan, "Tautan"],
      [api.bagikanKontakDipilih, kontak, "Kontak"]]) {
    const mati = lingkungan({ didukung: false });
    assert.equal(await fn(seg, mati.env), "tidak-didukung");
    assert.deepEqual(mati.catat.bagikan, []);
    assert.deepEqual(mati.catat.toast, [
      "Bagikan tidak tersedia di perangkat ini. " +
      kata + " tidak disalin."]);
    const batal = new Error("batal"); batal.name = "AbortError";
    const satu = lingkungan({ galat: batal });
    assert.equal(await fn(seg, satu.env), "dibatalkan");
    assert.deepEqual(satu.catat.toast, []);
    const kunci = lingkungan({ terkunci: true });
    assert.equal(await fn(seg, kunci.env), "terkunci");
    assert.deepEqual(kunci.catat.bagikan, []);
    assert.deepEqual(kunci.catat.toast, ["Terkunci"]);
  }
});

test("permukaan pencarian: urutan tombol, cari ulang, dialog tetap", () => {
  const cari = potong("function runSearch() {",
    '$("callBtn").addEventListener("click"');
  // urutan Hermes: Salin teks -> Salin tautan -> Salin
  // kontak -> Bagikan tautan -> Bagikan kontak ->
  // Bagikan teks
  const urutan = ["salinTeksCari", "salinTautanCari",
    "salinKontakCari", "bagikanTautanCari",
    "bagikanKontakCari", "bagikanTeksCari"]
    .map((n) => cari.indexOf("barisHasil.append(" + n + ");"));
  assert.ok(urutan.every((i) => i >= 0), urutan.join(","));
  assert.deepEqual(urutan, [...urutan].sort((a, b) => a - b));
  // label + aria-label membedakan permukaan hasil pencarian
  assert.ok(cari.includes(
    "labelTampilBagikanTautanPencarian("));
  assert.ok(cari.includes(
    "labelTampilBagikanKontakPencarian("));
  assert.ok(cari.includes('"dari keterangan media "'));
  assert.ok(cari.includes(
    '"dari hasil pencarian ini " +'));
  assert.equal(cari.split(
    '". Tombol ini di hasil pencarian."').length - 1, 2);
  // klik mencari ulang pesan asli per id, persetujuan
  // mencari ulang lagi lewat callback segarkan
  assert.ok(cari.includes(
    "daftarBagikanTautanPencarian(\n          messages.get(m.id)"));
  assert.ok(cari.includes(
    "daftarBagikanKontakPencarian(\n          messages.get(m.id)"));
  assert.ok(cari.includes(
    "bukaBagikanTautan(segar, bagikanTautanCari, (seg) => {"));
  assert.ok(cari.includes(
    "bukaBagikanKontak(segar, bagikanKontakCari, (seg) => {"));
  assert.ok(cari.includes("segarBagikanTautanPencarian("));
  assert.ok(cari.includes("segarBagikanKontakPencarian("));
  assert.ok(cari.includes("Cuplikannya tidak dibagikan."));
  // segmen bagikan pencarian tidak menutup dialog
  // pencarian dan tidak menghubungi siapa pun
  const segmen = cari.slice(
    cari.indexOf("// Bagikan tautan/kontak hasil pencarian"),
    cari.indexOf("// Bagikan teks lengkap hasil pencarian"));
  assert.ok(!segmen.includes('$("searchDlg").close()'));
  for (const dilarang of ["sendSignal", "fetch(", "window.open",
      "navigator.share", "searchInput\")", "runSearch()"]) {
    assert.ok(!segmen.includes(dilarang), dilarang);
  }
  // alur dialog bersama: segarkan di titik persetujuan,
  // share persis url/teks, fokus kembali ke pemicu,
  // tanpa clipboard/server
  const alurTautan = potong(
    "function bukaBagikanTautan(daftar, pemicu, segarkan) {",
    "// Alur bagikan kontak:");
  assert.ok(alurTautan.includes("const segar = segarkan(seg);"));
  assert.ok(alurTautan.includes(
    "bagikan: (url) => navigator.share({ url })"));
  assert.ok(alurTautan.includes("batal.focus();"));
  const alurKontak = potong(
    "function bukaBagikanKontak(daftar, pemicu, segarkan) {",
    "function salinPesanTerkunciPin() {");
  assert.ok(alurKontak.includes("const segar = segarkan(seg);"));
  assert.ok(alurKontak.includes(
    "bagikan: (teks) => navigator.share({ text: teks })"));
  assert.ok(alurKontak.includes("batal.focus();"));
  for (const alur of [alurTautan, alurKontak]) {
    for (const dilarang of ["clipboard", "sendSignal",
        "fetch(", "window.open"]) {
      assert.ok(!alur.includes(dilarang), dilarang);
    }
  }
  // PIN mengunci: kedua dialog + pencarian ditutup
  const kunci = potong("function pinKunci() {",
    "function pinBukaLayar() {");
  assert.ok(kunci.includes(
    'if ($("bagikanTautanDlg").open) ' +
    '$("bagikanTautanDlg").close();'));
  assert.ok(kunci.includes("bersihkanBagikanTautan(false);"));
  assert.ok(kunci.includes(
    'if ($("bagikanKontakDlg").open) ' +
    '$("bagikanKontakDlg").close();'));
  assert.ok(kunci.includes("bersihkanBagikanKontak(false);"));
  assert.ok(kunci.includes(
    'if ($("searchDlg").open) $("searchDlg").close();'));
  // catatan fitur UI menyebut permukaan pencarian ini
  assert.equal(html.split(
    "tombol yang sama ada di hasil pencarian buat pesan " +
    "teks biasa").length - 1, 2);
});
