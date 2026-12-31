// Harness sematkan/lepas sematan/ganti sematan dari baris
// hasil pencarian. Menjalankan potongan asli
// public/index.html: penanda dokumen
// (ekstensiBerkas..penandaDokumen, dokumenVideo),
// labelTeruskan, lokasiSah/kontakSah asli,
// labelCuplikanPesan/starLabel asli, BINTANG-PENCARIAN
// (sidik + media yang dipakai ulang), dan
// SEMAT-PENCARIAN, bukan salinan logikanya. Permukaan
// tombol/dialog pencarian/konfirmasi/PIN/fokus/banner
// dicek dari teks halaman dan README.
// Jalan: node --test tests/semat-pencarian.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(
  new URL("../public/index.html", import.meta.url), "utf8");
const readme = readFileSync(
  new URL("../README.md", import.meta.url), "utf8");
function potong(mulai, selesai) {
  const a = html.indexOf(mulai), b = html.indexOf(selesai);
  assert.ok(a >= 0 && b > a, "penanda tidak ketemu: " + mulai);
  return html.slice(a, b);
}
const kode =
  potong("function ekstensiBerkas(nama) {",
    "function jenisDokumenLabel(nama) {") +
  potong("function dokumenVideo(m) {",
    "/* DOKUMEN-SELESAI */") +
  potong("function labelTeruskan(m) {",
    "/* ---------- penyimpanan lokal ruangan ini") +
  potong("function lokasiSah(lokasi) {",
    "function fmtKoordinat(v) {") +
  potong("function bersihKontak(v) {",
    "function teksCadanganKontak(kontak) {") +
  potong("// Cuplikan satu baris buat bintang/semat/kutipan:",
    "function toggleStar(m) {") +
  potong("/* BINTANG-PENCARIAN-MULAI */",
    "/* BINTANG-PENCARIAN-SELESAI */") +
  potong("/* SEMAT-PENCARIAN-MULAI */",
    "/* SEMAT-PENCARIAN-SELESAI */");
const api = new Function(kode + `
  return { bolehSematPencarian, keadaanSematPencarian,
    labelTampilSematPencarian, labelAksesSematPencarian,
    teksKonfirmasiGantiSemat, rencanaSematPencarian,
    sidikBintangPencarian, punyaMediaBintang,
    starLabel };`)();

const pesan = (text, lebih = {}) => ({
  id: "m1", from: "pasangan", ts: 1767052800000, text,
  ...lebih,
});
const sematanLama = { id: "lama", ts: 1, from: "saya",
  text: "sematan lama" };
const rencana = (asli, lebih = {}) =>
  api.rencanaSematPencarian({
    asli, ruanganSama: true, sematanBarisId: null,
    sematan: null,
    sidikBaris: asli ? api.sidikBintangPencarian(asli) : "",
    mediaBaris: api.punyaMediaBintang(asli),
    terkunci: false, konfirmasiUntukId: null,
    buatCuplikan: api.starLabel, ...lebih,
  });

test("label tiga keadaan + yang boleh mengikuti aturan lama", () => {
  assert.equal(api.keadaanSematPencarian(null, "m1"),
    "kosong");
  assert.equal(api.keadaanSematPencarian(
    { id: "m1" }, "m1"), "ini");
  assert.equal(api.keadaanSematPencarian(
    sematanLama, "m1"), "lain");
  assert.equal(api.labelTampilSematPencarian("kosong"),
    "📌 Sematkan");
  assert.equal(api.labelTampilSematPencarian("ini"),
    "📌 Lepas sematan");
  assert.equal(api.labelTampilSematPencarian("lain"),
    "📌 Ganti sematan");
  assert.equal(api.labelAksesSematPencarian("kosong"),
    "Sematkan pesan ini");
  assert.equal(api.labelAksesSematPencarian("ini"),
    "Lepas sematan pesan ini");
  assert.equal(api.labelAksesSematPencarian("lain"),
    "Ganti sematan ruangan dengan pesan ini");
  // boleh: teks, media biasa + keterangan, stiker, jajak,
  // lokasi, kontak, media dibersihkan, antre (aturan
  // sematan yang sudah ada)
  for (const m of [
    pesan("halo"),
    pesan("keterangan foto", { imgId: "foto1" }),
    pesan("keterangan berkas",
      { fileName: "a.pdf", fileSize: 10, imgId: "f1" }),
    pesan("keterangan suara", { voice: true, imgId: "v1" }),
    pesan("", { sticker: "🙂" }),
    pesan("", { stickerPhoto: true, imgId: "s1" }),
    pesan("pilih?", { poll: { q: "pilih?",
      options: ["a", "b"] } }),
    pesan("", { lokasi: { lat: -6.9, lon: 106.9 } }),
    pesan("", { kontak: { nama: "Dia",
      nomor: "08123456789" } }),
    pesan("sisa keterangan", { mediaDibersihkan: true }),
    pesan("antre", { status: "antre" }),
  ]) assert.equal(api.bolehSematPencarian(m, false), true,
    JSON.stringify(m));
  // tidak boleh: sekali-lihat/dengar/baca, terhapus,
  // sistem, terjadwal, kosong, PIN terkunci
  for (const m of [
    pesan("x", { sekaliLihat: true, imgId: "foto1" }),
    pesan("x", { sekaliDengar: true, voice: true }),
    pesan("x", { sekaliBaca: true }),
    pesan("x", { deleted: true }),
    pesan("x", { system: true }),
    pesan("x", { status: "terjadwal" }),
    null, undefined, {}, { id: "" },
  ]) assert.equal(api.bolehSematPencarian(m, false), false,
    JSON.stringify(m));
  assert.equal(api.bolehSematPencarian(pesan("halo"), true),
    false);
});

test("semat kosong/lepas: cuplikan pesan asli terakhir", () => {
  const panjang = "kata ".repeat(60).trim();
  const m = pesan(panjang, { forwarded: 1 });
  const semat = rencana(m);
  assert.equal(semat.kode, "semat");
  assert.equal(semat.tulis, true);
  assert.equal(semat.sematanIdBaru, "m1");
  assert.deepEqual(
    { id: semat.sematanBaru.id, ts: semat.sematanBaru.ts,
      from: semat.sematanBaru.from },
    { id: "m1", ts: 1767052800000, from: "pasangan" });
  // cuplikan sematan yang sudah ada: label diteruskan +
  // isi asli, dipotong 160 huruf, bukan cuplikan pencarian
  assert.equal(semat.sematanBaru.text.length, 160);
  assert.ok(semat.sematanBaru.text.startsWith(
    "Diteruskan: kata kata"));
  assert.equal(semat.toast,
    "Disematkan di perangkat ini. Pasanganmu tidak " +
    "melihat sematan ini.");
  // keterangan media ikut jadi cuplikan, lokasi/kontak
  // generik tanpa koordinat/nomor
  assert.equal(rencana(pesan("foto liburan",
    { imgId: "foto1" })).sematanBaru.text, "foto liburan");
  assert.equal(rencana(pesan("",
    { lokasi: { lat: -6.9, lon: 106.9 } }))
    .sematanBaru.text, "Lokasi");
  assert.equal(rencana(pesan("",
    { kontak: { nama: "Dia", nomor: "08123456789" } }))
    .sematanBaru.text, "Kontak");
  // lepas hanya sematan ini, hasilnya kosong
  const lepas = rencana(m, { sematanBarisId: "m1",
    sematan: semat.sematanBaru });
  assert.equal(lepas.kode, "lepas");
  assert.equal(lepas.tulis, true);
  assert.equal(lepas.sematanBaru, null);
  assert.equal(lepas.sematanIdBaru, null);
  assert.equal(lepas.toast,
    "Sematan dilepas dari perangkat ini.");
});

test("ganti sematan lain: konfirmasi jujur dulu, lalu cek ulang", () => {
  const m = pesan("pesan baru");
  const minta = rencana(m, { sematanBarisId: "lama",
    sematan: sematanLama });
  assert.equal(minta.kode, "perlu-konfirmasi");
  assert.equal(minta.tulis, false);
  assert.equal(minta.toast, null);
  assert.equal(minta.sematanIdBaru, "lama");
  assert.equal(minta.konfirmasi,
    "Ganti sematan? Sematan lama di ruangan ini akan " +
    "dilepas, pesan ini yang disematkan. Hanya di " +
    "perangkat ini.\n\nSematan lama: sematan lama");
  assert.equal(api.teksKonfirmasiGantiSemat(
    { id: "x", text: "" }),
    "Ganti sematan? Sematan lama di ruangan ini akan " +
    "dilepas, pesan ini yang disematkan. Hanya di " +
    "perangkat ini.");
  // konfirmasi buat id yang bukan sematan sekarang tidak
  // pernah menulis: minta konfirmasi yang benar lagi
  const salahId = rencana(m, { sematanBarisId: "lama",
    sematan: sematanLama, konfirmasiUntukId: "lain" });
  assert.equal(salahId.kode, "perlu-konfirmasi");
  assert.equal(salahId.tulis, false);
  // disetujui + sematan masih yang sama: ganti beneran
  const ganti = rencana(m, { sematanBarisId: "lama",
    sematan: sematanLama, konfirmasiUntukId: "lama" });
  assert.equal(ganti.kode, "ganti");
  assert.equal(ganti.tulis, true);
  assert.equal(ganti.sematanBaru.id, "m1");
  assert.equal(ganti.sematanBaru.text, "pesan baru");
  assert.equal(ganti.toast,
    "Sematan diganti. Sematan lama sudah dilepas.");
  // sematan berubah saat konfirmasi terbuka: tidak
  // mengganti yang bukan ditampilkan, sinkron saja
  const berubah = rencana(m, { sematanBarisId: "lama",
    sematan: { id: "baru", ts: 2, from: "saya",
      text: "baru" },
    konfirmasiUntukId: "lama" });
  assert.equal(berubah.kode, "status-berubah");
  assert.equal(berubah.tulis, false);
  assert.equal(berubah.sematanIdBaru, "baru");
});

test("status berubah dari baris: sinkron saja, tidak dibalik", () => {
  const m = pesan("halo");
  for (const [barisId, sematan, idBaru] of [
    [null, sematanLama, "lama"],
    ["m1", null, null],
    ["m1", sematanLama, "lama"],
    [null, { id: "m1", ts: 1, from: "saya", text: "x" },
      "m1"],
  ]) {
    const r = rencana(m, { sematanBarisId: barisId,
      sematan });
    assert.equal(r.kode, "status-berubah",
      JSON.stringify([barisId, sematan]));
    assert.equal(r.tulis, false);
    assert.equal(r.sematanIdBaru, idBaru);
    assert.equal(r.toast,
      "Sematan ruangan sudah berubah; baris diperbarui, " +
      "ketuk lagi bila ingin mengubahnya.");
  }
});

test("hilang/sekali-lihat/media hilang: sematan lama utuh", () => {
  const awal = pesan("versi lama yang ketemu pencarian");
  const sidikAwal = api.sidikBintangPencarian(awal);
  // hilang/terhapus/sistem/ruangan lain: jujur, tidak
  // menulis, sematan lama tidak digusur
  for (const lebih of [
    { asli: null }, { asli: pesan("x", { deleted: true }) },
    { asli: pesan("x", { system: true }) },
    { asli: awal, ruanganSama: false },
  ]) {
    const r = rencana(lebih.asli, {
      sidikBaris: sidikAwal, sematanBarisId: "lama",
      sematan: sematanLama,
      ruanganSama: lebih.ruanganSama !== false });
    assert.equal(r.kode, "tidak-tersedia");
    assert.equal(r.tulis, false);
    assert.equal(r.sematanIdBaru, "lama");
    assert.equal(r.toast,
      "Pesan asli sudah tidak tersedia, jadi sematan " +
      "tidak diubah.");
  }
  // berubah jadi sekali-lihat/dengar/baca: toast sendiri,
  // sematan lama tetap
  for (const asli of [
    pesan("x", { sekaliLihat: true, imgId: "foto1" }),
    pesan("x", { sekaliDengar: true, voice: true }),
    pesan("x", { sekaliBaca: true }),
  ]) {
    const r = rencana(asli, { sidikBaris: sidikAwal,
      sematanBarisId: "lama", sematan: sematanLama });
    assert.equal(r.kode, "sekali-lihat");
    assert.equal(r.tulis, false);
    assert.equal(r.sematanIdBaru, "lama");
    assert.equal(r.toast,
      "Pesan sekali-lihat, sekali dengar, atau sekali " +
      "baca tidak bisa disematkan.");
  }
  // media ada saat baris tampil lalu hilang: semat/ganti
  // batal, lepas tetap boleh
  const foto = pesan("keterangan", { imgId: "foto1" });
  const bersih = pesan("keterangan",
    { mediaDibersihkan: true });
  for (const [barisId, sematan] of [
    [null, null], ["lama", sematanLama],
  ]) {
    const r = rencana(bersih, {
      sidikBaris: api.sidikBintangPencarian(foto),
      mediaBaris: true, sematanBarisId: barisId, sematan,
      konfirmasiUntukId: barisId });
    assert.equal(r.kode, "media-hilang");
    assert.equal(r.tulis, false);
    assert.equal(r.toast,
      "Media asli sudah tidak tersedia di perangkat, " +
      "jadi pesan tidak disematkan.");
  }
  const lepasBersih = rencana(bersih, {
    sidikBaris: api.sidikBintangPencarian(foto),
    mediaBaris: true, sematanBarisId: "m1",
    sematan: { id: "m1", ts: 1, from: "pasangan",
      text: "keterangan" } });
  assert.equal(lepasBersih.kode, "lepas");
  assert.equal(lepasBersih.tulis, true);
  // media sudah dibersihkan sejak baris tampil: keterangan
  // tetap boleh disematkan seperti sematan biasa
  assert.equal(rencana(bersih).kode, "semat");
});

test("pesan berubah: diterapkan ke versi terakhir", () => {
  const awal = pesan("versi lama yang ketemu pencarian");
  const sidikAwal = api.sidikBintangPencarian(awal);
  const diedit = pesan("versi baru sesudah diedit",
    { editedAt: 1767052900000 });
  const semat = rencana(diedit, { sidikBaris: sidikAwal });
  assert.equal(semat.kode, "semat");
  assert.equal(semat.sematanBaru.text,
    "versi baru sesudah diedit");
  assert.equal(semat.toast,
    "Pesan berubah sejak pencarian; sematan diterapkan " +
    "ke versi terakhir.");
  const lepas = rencana(diedit, { sidikBaris: sidikAwal,
    sematanBarisId: "m1",
    sematan: { id: "m1", ts: 1, from: "pasangan",
      text: "versi lama yang ketemu pencarian" } });
  assert.equal(lepas.kode, "lepas");
  assert.equal(lepas.toast,
    "Pesan berubah sejak pencarian; sematan dilepas " +
    "dari versi terakhirnya.");
  // antre terkirim bukan pesan berubah
  const antre = pesan("halo", { status: "antre" });
  assert.equal(api.sidikBintangPencarian(antre),
    api.sidikBintangPencarian(pesan("halo",
      { status: "terkirim" })));
});

test("PIN terkunci: rencana diam, tidak menulis apa pun", () => {
  for (const lebih of [
    {}, { sematanBarisId: "m1",
      sematan: { id: "m1", ts: 1, from: "saya",
        text: "x" } },
    { sematanBarisId: "lama", sematan: sematanLama,
      konfirmasiUntukId: "lama" },
  ]) {
    const r = rencana(pesan("halo"),
      { terkunci: true, ...lebih });
    assert.equal(r.kode, "terkunci");
    assert.equal(r.tulis, false);
    assert.equal(r.toast, null);
    assert.equal(r.konfirmasi, null);
  }
});

test("permukaan pencarian: urutan, konfirmasi, dialog tetap", () => {
  const cari = potong("function runSearch() {",
    '$("callBtn").addEventListener("click"');
  // urutan Hermes: Bintangi -> Sematkan -> Salin teks ->
  // Salin tautan -> Salin kontak -> Bagikan tautan ->
  // Bagikan kontak -> Bagikan teks
  const urutan = ["bintangCari", "sematCari",
    "salinTeksCari", "salinTautanCari", "salinKontakCari",
    "bagikanTautanCari", "bagikanKontakCari",
    "bagikanTeksCari"]
    .map((n) => cari.indexOf("barisHasil.append(" + n + ");"));
  assert.ok(urutan.every((i) => i >= 0), urutan.join(","));
  assert.deepEqual(urutan, [...urutan].sort((a, b) => a - b));
  const segmen = cari.slice(
    cari.indexOf("// Sematkan/Lepas sematan/Ganti sematan hasil"),
    cari.indexOf("// Salin teks/keterangan hasil pencarian"));
  // tampil hanya bila boleh + PIN tidak terkunci, label
  // aksesibel per keadaan + aria-pressed
  assert.ok(segmen.includes(
    "bolehSematPencarian(asliRenderSemat,"));
  assert.ok(segmen.includes("salinPesanTerkunciPin()"));
  assert.ok(segmen.includes(
    "labelAksesSematPencarian(keadaan)"));
  assert.ok(segmen.includes('"aria-pressed"'));
  // klik diam saat PIN terkunci/klik ganda, lalu cari
  // ulang pesan asli per id di ruangan yang sama +
  // sematan segar di dalam Web Lock, PIN dicek lagi di
  // rencana dan tepat sebelum menulis
  assert.ok(segmen.includes(
    "if (sematSibuk || salinPesanTerkunciPin()) return;"));
  assert.ok(segmen.includes("asli: messages.get(m.id),"));
  assert.ok(segmen.includes(
    "ruanganSama: roomId === ruanganSemat,"));
  assert.ok(segmen.includes("sematan: loadPinned(),"));
  assert.ok(segmen.includes(
    "terkunci: salinPesanTerkunciPin(),"));
  assert.ok(segmen.includes("buatCuplikan: starLabel,"));
  assert.ok(segmen.includes("navigator.locks.request("));
  assert.ok(segmen.includes('"duan-semat:" + ruanganSemat'));
  assert.ok(segmen.includes(
    "// PIN dicek ulang tepat sebelum perubahan"));
  assert.ok(segmen.includes(
    "localStorage.setItem(pinnedKey(),"));
  assert.ok(segmen.includes(
    "localStorage.removeItem(pinnedKey());"));
  // konfirmasi ganti di luar kunci; batal tanpa toast
  // sukses dan fokus kembali, disetujui dicek ulang
  assert.ok(segmen.includes("confirm(rencana.konfirmasi)"));
  assert.ok(segmen.includes(
    "buatRencanaSemat(rencana.sematanIdBaru)"));
  const batal = segmen.slice(
    segmen.indexOf("if (!confirm(rencana.konfirmasi))"),
    segmen.indexOf("await denganKunciSemat", 
      segmen.indexOf("if (!confirm(rencana.konfirmasi))")));
  assert.ok(batal.includes("sematCari.focus();"));
  assert.ok(!batal.includes("toast("));
  // hilang/sekali-lihat: baris nonaktif tanpa cuplikan lama
  assert.ok(segmen.includes(
    'tidakAda.textContent = "Pesan tidak tersedia";'));
  assert.ok(segmen.includes(
    "barisHasil.replaceChildren(tidakAda);"));
  assert.ok(segmen.includes("tidakAda.focus();"));
  // banner selaras + fokus kembali, dialog/kata kunci/
  // hasil tidak disentuh, tidak menghubungi siapa pun
  assert.ok(segmen.includes("renderPinned();"));
  assert.ok(segmen.includes("sematCari.focus();"));
  for (const dilarang of ['$("searchDlg").close()',
      "runSearch()", 'searchInput")', "sendSignal", "fetch(",
      "window.open", "navigator.share", "clipboard"]) {
    assert.ok(!segmen.includes(dilarang), dilarang);
  }
  // banner memakai pesan asli versi terakhir yang sama
  const banner = potong("function renderPinned() {",
    "function unpin() {");
  assert.ok(banner.includes("const asliPin = messages.get(p.id);"));
  assert.ok(banner.includes(
    "if (asliPin) p = { ...p, text: starLabel(asliPin) };"));
  // ikut terhapus bareng riwayat perangkat (pinnedKey sama)
  assert.ok(html.includes(
    "localStorage.removeItem(starredKey()); " +
    "localStorage.removeItem(pinnedKey());"));
  // PIN mengunci menutup + membersihkan pencarian
  const kunci = potong("function pinKunci() {",
    "function pinBukaLayar() {");
  assert.ok(kunci.includes(
    'if ($("searchDlg").open) $("searchDlg").close();'));
  assert.ok(kunci.includes("bersihkanPencarian();"));
  // README menyebut permukaan ini apa adanya
  assert.ok(readme.includes(
    'tap "Sematkan"/"Lepas sematan"/"Ganti sematan" on a ' +
    "chat-search result row, after"));
  assert.ok(readme.includes(
    "cancelling changes nothing and shows no success " +
    "message"));
  assert.ok(readme.includes(
    "View-once results do not get the star, pin, or " +
    "copy/share buttons"));
});
