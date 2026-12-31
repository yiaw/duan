// Harness beri/hapus bintang dari banner sematan.
// Menjalankan potongan asli public/index.html: penanda
// dokumen, labelTeruskan, lokasiSah/kontakSah asli,
// labelCuplikanPesan/starLabel asli, BINTANG-PENCARIAN
// (aturan boleh/sidik/media/batas yang dipakai ulang),
// dan BINTANG-SEMATAN, bukan salinan logikanya.
// Permukaan banner/PIN/fokus dicek dari teks halaman
// dan README.
// Jalan: node --test tests/bintang-sematan.test.mjs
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
  potong("/* BINTANG-SEMATAN-MULAI */",
    "/* BINTANG-SEMATAN-SELESAI */");
const api = new Function(kode + `
  return { MAKS_BINTANG_PENCARIAN,
    labelTampilBintangSematan, labelAksesBintangSematan,
    tampilBintangSematan, rencanaBintangSematan,
    sidikBintangPencarian, punyaMediaBintang,
    starLabel };`)();

const pesan = (text, lebih = {}) => ({
  id: "m1", from: "pasangan", ts: 1767052800000, text,
  ...lebih,
});
const rencana = (asli, lebih = {}) =>
  api.rencanaBintangSematan({
    id: "m1", asli, ruanganSama: true,
    masihTersemat: true, statusBaris: false,
    sidikBaris: asli ? api.sidikBintangPencarian(asli) : "",
    mediaBaris: api.punyaMediaBintang(asli),
    daftar: [], terkunci: false,
    buatCuplikan: api.starLabel, ...lebih,
  });
const bintangLama = (n) => Array.from({ length: n },
  (_, i) => ({ id: "lama" + i, ts: i, from: "saya",
    text: "lama " + i }));

test("label ikon dua keadaan + tampil tombol banner", () => {
  assert.equal(api.labelTampilBintangSematan(false), "☆");
  assert.equal(api.labelTampilBintangSematan(true), "★");
  assert.equal(api.labelAksesBintangSematan(false),
    "Bintangi pesan disematkan ini");
  assert.equal(api.labelAksesBintangSematan(true),
    "Lepas bintang pesan disematkan ini");
  for (const m of [
    pesan("halo"),
    pesan("keterangan foto", { imgId: "foto1" }),
    pesan("keterangan berkas",
      { fileName: "a.pdf", fileSize: 10, imgId: "f1" }),
    pesan("keterangan suara", { voice: true, imgId: "v1" }),
    pesan("", { sticker: "🙂" }),
    pesan("pilih?", { poll: { q: "pilih?",
      options: ["a", "b"] } }),
  ]) assert.equal(api.tampilBintangSematan(m, false,
    false), true, JSON.stringify(m));
  for (const m of [
    pesan("x", { sekaliLihat: true, imgId: "foto1" }),
    pesan("x", { sekaliDengar: true, voice: true }),
    pesan("x", { sekaliBaca: true }),
    pesan("x", { deleted: true }),
    pesan("x", { system: true }),
    pesan("x", { status: "terjadwal" }),
    null, undefined, {},
  ]) assert.equal(api.tampilBintangSematan(m, false,
    false), false, JSON.stringify(m));
  assert.equal(api.tampilBintangSematan(
    pesan("halo"), false, true), false);
  // bintang sudah ada: lepas tetap tampil walau aslinya
  // hilang/berubah jadi sekali-lihat, tapi tidak saat
  // PIN terkunci
  assert.equal(api.tampilBintangSematan(null, true,
    false), true);
  assert.equal(api.tampilBintangSematan(
    pesan("x", { sekaliLihat: true, imgId: "f" }), true,
    false), true);
  assert.equal(api.tampilBintangSematan(null, true,
    true), false);
});

test("tambah/lepas: cuplikan pesan asli terakhir", () => {
  const m = pesan("halo dari banner sematan");
  const tambah = rencana(m);
  assert.equal(tambah.kode, "tambah");
  assert.equal(tambah.statusBaru, true);
  assert.deepEqual(tambah.daftarBaru,
    [{ id: "m1", ts: 1767052800000, from: "pasangan",
      text: "halo dari banner sematan" }]);
  assert.equal(tambah.toast,
    "Pesan dibintangi. Lihat di Pengaturan, " +
    "Pesan berbintang.");
  assert.equal(rencana(pesan("foto liburan",
    { imgId: "foto1" })).daftarBaru[0].text, "foto liburan");
  const lain = { id: "lain", ts: 1, from: "saya",
    text: "x" };
  const lepas = rencana(m, { statusBaris: true,
    daftar: [lain, ...tambah.daftarBaru,
      { ...tambah.daftarBaru[0] }] });
  assert.equal(lepas.kode, "lepas");
  assert.equal(lepas.statusBaru, false);
  assert.deepEqual(lepas.daftarBaru, [lain]);
  assert.equal(lepas.toast,
    "Bintang dilepas dari pesan ini.");
  // berubah, status sama: diterapkan ke versi terakhir,
  // dua arah
  const sidikAwal = api.sidikBintangPencarian(m);
  const diedit = pesan("versi baru sesudah diedit",
    { editedAt: 1767052900000 });
  const berubah = rencana(diedit, { sidikBaris: sidikAwal });
  assert.equal(berubah.kode, "tambah");
  assert.equal(berubah.daftarBaru[0].text,
    "versi baru sesudah diedit");
  assert.equal(berubah.toast,
    "Pesan berubah sejak banner tampil; bintang " +
    "diterapkan ke versi terakhir.");
  const lepasBerubah = rencana(diedit, {
    sidikBaris: sidikAwal, statusBaris: true,
    daftar: tambah.daftarBaru });
  assert.equal(lepasBerubah.kode, "lepas");
  assert.equal(lepasBerubah.toast,
    "Pesan berubah sejak banner tampil; bintang " +
    "dilepas dari versi terakhirnya.");
});

test("hilang/sekali-lihat/media hilang: tambah ditolak", () => {
  const awal = pesan("cuplikan sematan lama");
  const sidikAwal = api.sidikBintangPencarian(awal);
  for (const lebih of [
    { asli: null }, { asli: pesan("x", { deleted: true }) },
    { asli: pesan("x", { system: true }) },
    { asli: pesan("x", { status: "terjadwal" }) },
    { asli: pesan("x", { id: "lain" }) },
    { asli: awal, ruanganSama: false },
  ]) {
    const r = rencana(lebih.asli, {
      sidikBaris: sidikAwal,
      ruanganSama: lebih.ruanganSama !== false });
    assert.equal(r.kode, "tidak-tersedia");
    assert.equal(r.daftarBaru, null);
    assert.equal(r.toast,
      "Pesan asli sudah tidak tersedia di perangkat " +
      "ini, jadi bintang tidak diubah. " +
      "Cuplikannya tidak dipakai.");
  }
  for (const asli of [
    pesan("x", { sekaliLihat: true, imgId: "foto1" }),
    pesan("x", { sekaliDengar: true, voice: true }),
    pesan("x", { sekaliBaca: true }),
  ]) {
    const r = rencana(asli, { sidikBaris: sidikAwal });
    assert.equal(r.kode, "sekali-lihat");
    assert.equal(r.daftarBaru, null);
    assert.equal(r.toast,
      "Pesan sekali-lihat, sekali dengar, atau " +
      "sekali baca tidak bisa dibintangi.");
  }
  const foto = pesan("keterangan", { imgId: "foto1" });
  const bersih = pesan("keterangan",
    { mediaDibersihkan: true });
  const mediaHilang = rencana(bersih, {
    sidikBaris: api.sidikBintangPencarian(foto),
    mediaBaris: true });
  assert.equal(mediaHilang.kode, "media-hilang");
  assert.equal(mediaHilang.daftarBaru, null);
  // lepas tetap boleh walau asli hilang/sekali-lihat/media
  // hilang: rujukan rusak harus bisa dibersihkan
  for (const asli of [null, bersih,
      pesan("x", { sekaliLihat: true, imgId: "f" })]) {
    const r = rencana(asli, { statusBaris: true,
      daftar: [{ id: "m1", ts: 1, from: "pasangan",
        text: "keterangan" }],
      sidikBaris: api.sidikBintangPencarian(foto),
      mediaBaris: true });
    assert.equal(r.kode, "lepas");
    assert.deepEqual(r.daftarBaru, []);
  }
});

test("batas 200: tambah ditolak utuh, lama utuh, lepas bisa", () => {
  assert.equal(api.MAKS_BINTANG_PENCARIAN, 200);
  const penuh = bintangLama(200);
  const tolak = rencana(pesan("baru"), { daftar: penuh });
  assert.equal(tolak.kode, "penuh");
  assert.equal(tolak.daftarBaru, null);
  assert.equal(tolak.statusBaru, false);
  assert.equal(tolak.toast,
    "Batas 200 pesan berbintang tercapai. Lepas bintang " +
    "dari pesan lain dulu untuk menambah yang ini.");
  assert.equal(penuh.length, 200);
  assert.equal(penuh[0].id, "lama0");
  const pas = rencana(pesan("baru"),
    { daftar: bintangLama(199) });
  assert.equal(pas.kode, "tambah");
  assert.equal(pas.daftarBaru.length, 200);
  assert.equal(pas.daftarBaru[0].id, "lama0");
  const daftarIni = [...penuh.slice(0, 199),
    { id: "m1", ts: 1, from: "pasangan", text: "halo" }];
  const lepas = rencana(pesan("halo"),
    { statusBaris: true, daftar: daftarIni });
  assert.equal(lepas.kode, "lepas");
  assert.equal(lepas.daftarBaru.length, 199);
});

test("sematan/status berubah/PIN: urutan jujur", () => {
  const m = pesan("halo");
  const ada = [{ id: "m1", ts: 1, from: "pasangan",
    text: "halo" }];
  const tolak = rencana(m, { masihTersemat: false });
  assert.equal(tolak.kode, "tidak-tersemat");
  assert.equal(tolak.daftarBaru, null);
  assert.equal(tolak.statusBaru, false);
  assert.equal(tolak.toast,
    "Pesan ini sudah tidak tersemat, jadi bintang " +
    "tidak diubah.");
  const tolakLepas = rencana(m, { masihTersemat: false,
    statusBaris: true, daftar: ada });
  assert.equal(tolakLepas.kode, "tidak-tersemat");
  assert.equal(tolakLepas.daftarBaru, null);
  assert.equal(tolakLepas.statusBaru, true);
  // status sudah berubah dari banner: sinkron saja,
  // dua arah, tidak langsung dibalik
  for (const [statusBaris, daftar, statusBaru] of [
    [false, ada, true],
    [true, [], false],
  ]) {
    const r = rencana(m, { statusBaris, daftar });
    assert.equal(r.kode, "status-berubah");
    assert.equal(r.daftarBaru, null);
    assert.equal(r.statusBaru, statusBaru);
    assert.equal(r.toast,
      "Status bintang sudah berubah; banner " +
      "diperbarui, ketuk lagi bila ingin mengubahnya.");
  }
  for (const lebih of [
    { masihTersemat: false },
    { statusBaris: true, daftar: ada },
  ]) {
    const r = rencana(m, { terkunci: true, ...lebih });
    assert.equal(r.kode, "terkunci");
    assert.equal(r.daftarBaru, null);
    assert.equal(r.toast, null);
  }
});

test("permukaan banner: urutan, 44px, cari ulang, fokus", () => {
  const banner = potong('<div class="pinbar" id="pinBar">',
    '<main class="thread"');
  const urutan = ["pinText", "pinBintang", "pinPengingat",
    "pinBatalPengingat", "pinSalinTeks", "pinSalinTautan",
    "pinSalinKontak", "pinBagikanTautan",
    "pinBagikanKontak", "pinBagikanTeks", "pinLihat",
    "pinX"].map((n) => banner.indexOf('id="' + n + '"'));
  assert.ok(urutan.every((i) => i >= 0), urutan.join(","));
  assert.deepEqual(urutan, [...urutan].sort((a, b) => a - b));
  assert.ok(banner.includes(
    'aria-label="Bintangi pesan disematkan ini"'));
  assert.ok(banner.includes('aria-pressed="false"'));
  // target sentuh 44px, ikon ~20px, tombol lama utuh
  const css = potong(".pinbar .pinbintang{",
    "@media(max-width:600px){.pinbar");
  assert.ok(css.includes("width:44px;min-width:44px"));
  assert.ok(css.includes("font-size:1.25rem"));
  assert.ok(html.includes(
    ".pinbar .pinx{flex:none;width:44px;height:44px"));
  // render banner: status segar dari daftar berbintang
  // lokal, tampil hanya bila boleh/bintang ada + PIN
  // terbuka, label dua keadaan + aria-pressed
  const render = potong("let pinBintangState =",
    "function unpin() {");
  assert.ok(render.includes("isStarred(p.id)"));
  assert.ok(render.includes("tampilBintangSematan("));
  assert.ok(render.includes("salinPesanTerkunciPin()"));
  assert.ok(render.includes(
    "labelTampilBintangSematan(pinBintangState.berbintang)"));
  assert.ok(render.includes(
    "labelAksesBintangSematan(pinBintangState.berbintang)"));
  assert.ok(render.includes('"aria-pressed"'));
  // klik tersendiri (tidak ikut lompat banner), diam
  // saat PIN terkunci, lalu cari ulang sematan + pesan
  // asli per id + daftar segar di dalam Web Lock bintang
  // yang sama, PIN dicek lagi tepat sebelum menulis
  const handler = potong(
    '$("pinBintang").addEventListener("click"',
    '$("pinBar").addEventListener("click"');
  assert.ok(handler.includes("e.stopPropagation();"));
  assert.ok(handler.includes(
    "if (salinPesanTerkunciPin()) return;"));
  assert.ok(handler.includes("const p = loadPinned();"));
  assert.ok(handler.includes("asli: messages.get(p.id),"));
  assert.ok(handler.includes(
    "masihTersemat: loadPinned()?.id === p.id,"));
  assert.ok(handler.includes(
    "ruanganSama: roomId === ruanganBintang,"));
  assert.ok(handler.includes("daftar: loadStarred(),"));
  assert.ok(handler.includes(
    "terkunci: salinPesanTerkunciPin(),"));
  assert.ok(handler.includes("buatCuplikan: starLabel,"));
  assert.ok(handler.includes("navigator.locks.request("));
  assert.ok(handler.includes(
    '"duan-bintang:" + ruanganBintang'));
  assert.ok(handler.includes(
    "saveStarred(rencana.daftarBaru);"));
  assert.ok(handler.includes('$("pinBintang").focus();'));
  for (const dilarang of ["sendSignal", "fetch(",
      "window.open", "navigator.share", "clipboard",
      "scrollIntoView",
      "localStorage.removeItem(pinnedKey())"]) {
    assert.ok(!handler.includes(dilarang), dilarang);
  }
  // PIN mengunci menyembunyikan + menggenerikkan tombol
  const kunci = potong("function pinKunci() {",
    "function pinBukaLayar() {");
  assert.ok(kunci.includes('$("pinBintang").hidden = true;'));
  assert.ok(kunci.includes(
    '"Bintangi pesan disematkan ini"'));
  // catatan pengaturan + README menyebut permukaan ini
  assert.ok(html.includes(
    "Bintang juga bisa diberi atau dilepas langsung " +
    "dari banner sematan lewat tombol bintang sesudah " +
    "cuplikan sematan dan sebelum tombol pengingat"));
  assert.ok(html.includes(
    "tanpa ikut lompat ke pesannya"));
  assert.ok(readme.includes(
    "The same star toggle also appears on the " +
    "pinned-message banner, as its own star button " +
    "after the pinned snippet and before the reminder " +
    "button, without jumping to the message"));
  assert.ok(readme.includes(
    "never the pinned snippet, so a gone message is " +
    "refused honestly while unstarring an existing " +
    "star still works"));
  assert.ok(readme.includes(
    "focus returns to the banner star button"));
});
