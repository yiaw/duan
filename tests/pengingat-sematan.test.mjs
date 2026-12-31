// Harness pasang/batalkan pengingat dari banner sematan.
// Menjalankan potongan asli public/index.html: penanda
// dokumen, labelTeruskan, lokasiSah/kontakSah asli,
// labelCuplikanPesan/starLabel asli, BINTANG-PENCARIAN
// (sidik + media yang dipakai ulang), PENGINGAT-PENCARIAN
// (aturan boleh/menu waktu/rencana yang dipakai ulang),
// dan PENGINGAT-SEMATAN, bukan salinan logikanya.
// Permukaan banner/dialog/PIN/fokus dicek dari teks
// halaman dan README.
// Jalan: node --test tests/pengingat-sematan.test.mjs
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
  potong("/* PENGINGAT-PENCARIAN-MULAI */",
    "/* PENGINGAT-PENCARIAN-SELESAI */") +
  potong("/* PENGINGAT-SEMATAN-MULAI */",
    "/* PENGINGAT-SEMATAN-SELESAI */");
const api = new Function(kode + `
  return { MAKS_PENGINGAT_PENCARIAN,
    bolehPengingatPencarian, waktuPengingatPencarian,
    labelTampilPengingatSematan,
    labelAksesPengingatSematan,
    labelAksesBatalPengingatSematan,
    tampilPengingatSematan, rencanaPengingatSematan,
    sidikBintangPencarian, punyaMediaBintang,
    starLabel };`)();

const pesan = (text, lebih = {}) => ({
  id: "m1", from: "pasangan", ts: 1767052800000, text,
  ...lebih,
});
const AT = 1767060000000;
const rencana = (asli, lebih = {}) =>
  api.rencanaPengingatSematan({
    aksi: "pasang", id: "m1", at: AT, asli,
    ruanganSama: true, daftar: [], atBaris: null,
    sidikBaris: asli ? api.sidikBintangPencarian(asli) : "",
    mediaBaris: api.punyaMediaBintang(asli),
    masihTersemat: true,
    terkunci: false, buatCuplikan: api.starLabel, ...lebih,
  });

test("label penanda sematan + tampil tombol/batalkan", () => {
  assert.equal(api.MAKS_PENGINGAT_PENCARIAN, 50);
  assert.equal(api.labelTampilPengingatSematan(null, ""),
    "🔔 Ingatkan saya");
  assert.equal(
    api.labelTampilPengingatSematan(AT, "besok 08.00"),
    "🔔 Pengingat besok 08.00");
  assert.equal(api.labelAksesPengingatSematan(null, ""),
    "Pasang pengingat pesan disematkan ini");
  assert.equal(
    api.labelAksesPengingatSematan(AT, "besok 08.00"),
    "Pengingat pesan disematkan ini sudah terpasang " +
    "untuk besok 08.00. Ketuk untuk mengganti waktunya");
  assert.equal(api.labelAksesBatalPengingatSematan(),
    "Batalkan pengingat pesan disematkan ini");
  for (const m of [
    pesan("halo"),
    pesan("keterangan foto", { imgId: "foto1" }),
    pesan("keterangan berkas",
      { fileName: "a.pdf", fileSize: 10, imgId: "f1" }),
    pesan("keterangan suara", { voice: true, imgId: "v1" }),
    pesan("", { sticker: "🙂" }),
  ]) assert.equal(api.tampilPengingatSematan(m, null,
    false), true, JSON.stringify(m));
  for (const m of [
    pesan("x", { sekaliLihat: true, imgId: "foto1" }),
    pesan("x", { sekaliDengar: true, voice: true }),
    pesan("x", { sekaliBaca: true }),
    pesan("x", { deleted: true }),
    pesan("x", { system: true }),
    pesan("x", { status: "terjadwal" }),
    null, undefined, {},
  ]) assert.equal(api.tampilPengingatSematan(m, null,
    false), false, JSON.stringify(m));
  assert.equal(api.tampilPengingatSematan(
    pesan("halo"), null, true), false);
  // pengingat sudah ada: penanda + batalkan tetap tampil
  // walau aslinya hilang/berubah jadi sekali-lihat, tapi
  // tidak saat PIN terkunci
  assert.equal(api.tampilPengingatSematan(null, AT,
    false), true);
  assert.equal(api.tampilPengingatSematan(
    pesan("x", { sekaliLihat: true, imgId: "f" }), AT,
    false), true);
  assert.equal(api.tampilPengingatSematan(null, AT,
    true), false);
  assert.equal(api.tampilPengingatSematan(null, 0,
    false), false);
});

test("menu waktu sama persis tekan lama/pencarian", () => {
  const now = new Date(2026, 11, 31, 20, 1, 0).getTime();
  assert.equal(api.waktuPengingatPencarian("3600000", now),
    now + 3600000);
  assert.equal(api.waktuPengingatPencarian("10800000", now),
    now + 10800000);
  const besok = new Date(api.waktuPengingatPencarian(
    "besok", now));
  assert.equal(besok.getDate(), 1);
  assert.equal(besok.getHours(), 8);
  assert.equal(besok.getMinutes(), 0);
  for (const pilihan of ["", "0", "60000", "besok2", null])
    assert.equal(api.waktuPengingatPencarian(pilihan, now),
      null, String(pilihan));
});

test("pasang/ganti/batal: cuplikan pesan asli terakhir", () => {
  const m = pesan("halo dari banner sematan");
  const pasang = rencana(m);
  assert.equal(pasang.kode, "pasang");
  assert.equal(pasang.tulis, true);
  assert.deepEqual(pasang.daftarBaru,
    [{ id: "m1", at: AT, text: "halo dari banner sematan" }]);
  assert.equal(rencana(pesan("foto liburan",
    { imgId: "foto1" })).daftarBaru[0].text, "foto liburan");
  const ganti = rencana(m, {
    daftar: pasang.daftarBaru, atBaris: AT,
    at: AT + 3600000 });
  assert.equal(ganti.kode, "ganti");
  assert.equal(ganti.daftarBaru.length, 1);
  assert.equal(ganti.daftarBaru[0].at, AT + 3600000);
  const lain = { id: "lain", at: AT, text: "lain" };
  const batal = rencana(m, { aksi: "batal", at: null,
    daftar: [lain, ...pasang.daftarBaru], atBaris: AT });
  assert.equal(batal.kode, "batal");
  assert.equal(batal.atBaru, null);
  assert.deepEqual(batal.daftarBaru, [lain]);
  assert.equal(batal.toast, "Pengingat dibatalkan");
  const sidikAwal = api.sidikBintangPencarian(m);
  const diedit = pesan("versi baru sesudah diedit",
    { editedAt: 1767052900000 });
  const berubah = rencana(diedit, { sidikBaris: sidikAwal });
  assert.equal(berubah.kode, "pasang");
  assert.equal(berubah.berubah, true);
  assert.equal(berubah.daftarBaru[0].text,
    "versi baru sesudah diedit");
});

test("hilang/sekali-lihat/media hilang: tidak dipasang", () => {
  const awal = pesan("cuplikan sematan lama");
  const sidikAwal = api.sidikBintangPencarian(awal);
  for (const lebih of [
    { asli: null }, { asli: pesan("x", { deleted: true }) },
    { asli: pesan("x", { system: true }) },
    { asli: pesan("x", { id: "lain" }) },
    { asli: awal, ruanganSama: false },
  ]) {
    const r = rencana(lebih.asli, {
      sidikBaris: sidikAwal,
      ruanganSama: lebih.ruanganSama !== false });
    assert.equal(r.kode, "tidak-tersedia");
    assert.equal(r.tulis, false);
    assert.equal(r.toast,
      "Pesan asli sudah tidak tersedia di perangkat " +
      "ini, jadi pengingat tidak dipasang. " +
      "Cuplikannya tidak dipakai.");
  }
  for (const asli of [
    pesan("x", { sekaliLihat: true, imgId: "foto1" }),
    pesan("x", { sekaliDengar: true, voice: true }),
    pesan("x", { sekaliBaca: true }),
  ]) {
    const r = rencana(asli, { sidikBaris: sidikAwal });
    assert.equal(r.kode, "sekali-lihat");
    assert.equal(r.tulis, false);
  }
  const foto = pesan("keterangan", { imgId: "foto1" });
  const bersih = pesan("keterangan",
    { mediaDibersihkan: true });
  const mediaHilang = rencana(bersih, {
    sidikBaris: api.sidikBintangPencarian(foto),
    mediaBaris: true });
  assert.equal(mediaHilang.kode, "media-hilang");
  assert.equal(mediaHilang.tulis, false);
  // batal tetap boleh walau asli hilang/sekali-lihat/media
  // hilang: rujukan rusak harus bisa dibersihkan
  for (const asli of [null, bersih,
      pesan("x", { sekaliLihat: true, imgId: "f" })]) {
    const r = rencana(asli, { aksi: "batal", at: null,
      daftar: [{ id: "m1", at: AT, text: "k" }],
      atBaris: AT,
      sidikBaris: api.sidikBintangPencarian(foto),
      mediaBaris: true });
    assert.equal(r.kode, "batal");
    assert.equal(r.tulis, true);
  }
});

test("penuh 50: ditolak tanpa hapus lama, ganti tetap bisa", () => {
  const penuh = Array.from({ length: 50 }, (_, i) => ({
    id: "lama" + i, at: AT + i, text: "lama " + i }));
  const tolak = rencana(pesan("baru"), { daftar: penuh });
  assert.equal(tolak.kode, "penuh");
  assert.equal(tolak.tulis, false);
  assert.equal(tolak.daftarBaru, null);
  assert.equal(tolak.toast,
    "pengingat sudah 50, batalkan yang lama dulu");
  const muat = rencana(pesan("baru"),
    { daftar: penuh.slice(0, 49) });
  assert.equal(muat.kode, "pasang");
  assert.equal(muat.daftarBaru.length, 50);
  const daftarIni = [...penuh.slice(0, 49),
    { id: "m1", at: AT, text: "halo" }];
  const ganti = rencana(pesan("halo"),
    { daftar: daftarIni, atBaris: AT, at: AT + 1000 });
  assert.equal(ganti.kode, "ganti");
  assert.equal(ganti.daftarBaru.length, 50);
});

test("sematan dilepas/status berubah/PIN: urutan jujur", () => {
  const m = pesan("halo");
  const ada = [{ id: "m1", at: AT, text: "halo" }];
  const tolak = rencana(m, { masihTersemat: false });
  assert.equal(tolak.kode, "tidak-tersemat");
  assert.equal(tolak.tulis, false);
  assert.equal(tolak.atBaru, null);
  assert.equal(tolak.toast,
    "Pesan ini sudah tidak tersemat, jadi pengingat " +
    "tidak diubah.");
  const tolakGanti = rencana(m, { masihTersemat: false,
    daftar: ada, atBaris: AT, at: AT + 1000 });
  assert.equal(tolakGanti.kode, "tidak-tersemat");
  assert.equal(tolakGanti.atBaru, AT);
  const batal = rencana(m, { masihTersemat: false,
    aksi: "batal", at: null, daftar: ada, atBaris: AT });
  assert.equal(batal.kode, "batal");
  assert.equal(batal.tulis, true);
  for (const [aksi, daftar, atBaris, atBaru] of [
    ["pasang", ada, null, AT],
    ["pasang", [], AT, null],
    ["batal", ada, AT + 999, AT],
  ]) {
    const r = rencana(m, { aksi, daftar, atBaris,
      masihTersemat: false,
      at: aksi === "batal" ? null : AT + 3600000 });
    assert.equal(r.kode, "status-berubah");
    assert.equal(r.tulis, false);
    assert.equal(r.atBaru, atBaru);
  }
  for (const lebih of [
    { masihTersemat: false },
    { aksi: "batal", at: null, daftar: ada, atBaris: AT },
  ]) {
    const r = rencana(m, { terkunci: true, ...lebih });
    assert.equal(r.kode, "terkunci");
    assert.equal(r.tulis, false);
    assert.equal(r.toast, null);
  }
});

test("permukaan banner: urutan, dialog sama, fokus", () => {
  const banner = potong('<div class="pinbar" id="pinBar">',
    '<main class="thread"');
  const urutan = ["pinText", "pinPengingat",
    "pinBatalPengingat", "pinSalinTeks", "pinSalinTautan",
    "pinSalinKontak", "pinBagikanTautan",
    "pinBagikanKontak", "pinBagikanTeks", "pinLihat",
    "pinX"].map((n) => banner.indexOf('id="' + n + '"'));
  assert.ok(urutan.every((i) => i >= 0), urutan.join(","));
  assert.deepEqual(urutan, [...urutan].sort((a, b) => a - b));
  assert.ok(banner.includes(
    'aria-label="Pasang pengingat pesan disematkan ini"'));
  assert.ok(banner.includes(
    'aria-label="Batalkan pengingat pesan disematkan ini"'));
  assert.ok(banner.includes('aria-pressed="false"'));
  // render banner: tampil hanya bila boleh/pengingat ada
  // + PIN terbuka, penanda waktu + batalkan tersendiri
  const render = potong("let pinPengingatState =",
    "function unpin() {");
  assert.ok(render.includes("tampilPengingatSematan("));
  assert.ok(render.includes("salinPesanTerkunciPin()"));
  assert.ok(render.includes(
    "labelTampilPengingatSematan(at, teksWaktu)"));
  assert.ok(render.includes(
    "labelAksesPengingatSematan(at, teksWaktu)"));
  assert.ok(render.includes('"aria-pressed"'));
  assert.ok(render.includes(
    '$("pinBatalPengingat").hidden = !at ||'));
  assert.ok(render.includes("reminderFor(p.id)?.at"));
  // klik mencari ulang sematan + pesan asli per id,
  // hilang/sekali-lihat toast jujur tanpa membuka menu;
  // menu waktunya dialog pengingat yang sama persis
  const handler = potong(
    '$("pinPengingat").addEventListener("click"',
    '$("pinBar").addEventListener("click"');
  assert.ok(handler.includes("const p = loadPinned();"));
  assert.ok(handler.includes(
    "const asli = messages.get(p.id);"));
  assert.ok(handler.includes('jenis: "sematan",'));
  assert.ok(handler.includes('$("remindDlg").showModal();'));
  assert.ok(handler.includes(
    '$("remindCancel").hidden = !pinPengingatState.at;'));
  assert.ok(handler.includes(
    "await terapkanPengingatPencarian({"));
  assert.ok(handler.includes('}, "batal", null);'));
  assert.ok(handler.includes(
    '$("pinPengingat").focus();'));
  for (const dilarang of ["sendSignal", "fetch(",
      "window.open", "navigator.share", "clipboard",
      "localStorage.removeItem(pinnedKey())"]) {
    assert.ok(!handler.includes(dilarang), dilarang);
  }
  // dialog pengingat: menu waktu sama persis tekan lama
  const dlg = potong('<dialog id="remindDlg"',
    '<dialog id="infoDlg"');
  for (const label of ["1 jam lagi", "3 jam lagi",
      "Besok 08.00", "Batalkan pengingat", "Tutup"])
    assert.ok(dlg.includes(label), label);
  assert.ok(dlg.includes('data-remind="3600000"'));
  assert.ok(dlg.includes('data-remind="10800000"'));
  assert.ok(dlg.includes('data-remind="besok"'));
  // pilihan waktu sematan: sematan segar dicek di dalam
  // kunci yang sama, PIN dicek ulang tepat sebelum
  // menulis, penuh dialog tetap terbuka, fokus kembali
  // lewat penutup dialog
  const terapkan = potong(
    "let pengingatPencarianTarget = null;",
    '$("infoClose").addEventListener("click"');
  assert.ok(terapkan.includes(
    'target.jenis === "sematan"'));
  assert.ok(terapkan.includes(
    "rencanaPengingatSematan({ ...opsiRencana,"));
  assert.ok(terapkan.includes(
    "loadPinned()?.id === target.id"));
  assert.ok(terapkan.includes(
    "asli: messages.get(target.id),"));
  assert.ok(terapkan.includes(
    "ruanganSama: roomId === target.ruangan,"));
  assert.ok(terapkan.includes("daftar: loadReminders(),"));
  assert.ok(terapkan.includes(
    "terkunci: salinPesanTerkunciPin(),"));
  assert.ok(terapkan.includes("buatCuplikan: starLabel,"));
  assert.ok(terapkan.includes("navigator.locks.request("));
  assert.ok(terapkan.includes(
    '"duan-pengingat:" + target.ruangan'));
  assert.ok(terapkan.includes(
    "saveReminders(rencana.daftarBaru);"));
  assert.ok(terapkan.includes("render(); renderPinned();"));
  assert.ok(terapkan.includes(
    'if (rencana.kode === "penuh")'));
  assert.ok(terapkan.includes(
    '"banner sematan dibuka" : "pencarian"'));
  assert.ok(terapkan.includes(
    '$("remindDlg").addEventListener("close"'));
  assert.ok(terapkan.includes("target.tombol.focus();"));
  assert.ok(!terapkan.includes("sendSignal"));
  assert.ok(!terapkan.includes("fetch("));
  // PIN mengunci menutup dialog pengingat, target dibuang
  const kunci = potong("function pinKunci() {",
    "function pinBukaLayar() {");
  assert.ok(kunci.includes(
    'if ($("remindDlg").open) $("remindDlg").close();'));
  // catatan pengaturan + README menyebut permukaan ini
  assert.ok(html.includes(
    "Pengingat pesan juga bisa dipasang atau " +
    "dibatalkan dari banner sematan sesudah tombol " +
    "bintang cuplikan sematan dan sebelum Salin teks"));
  assert.ok(readme.includes(
    "The same reminder button also appears on the " +
    "pinned-message banner, after the pinned snippet's " +
    'star button and before "Salin teks"'));
  assert.ok(readme.includes(
    "never the pinned snippet, so a gone message is " +
    "refused honestly"));
  assert.ok(readme.includes(
    "focus returns to the banner reminder button"));
});
