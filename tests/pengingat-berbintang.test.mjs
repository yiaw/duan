// Harness pasang/batalkan pengingat dari baris daftar
// pesan berbintang. Menjalankan potongan asli
// public/index.html: penanda dokumen (ekstensiBerkas..
// penandaDokumen, dokumenVideo), labelTeruskan,
// lokasiSah/kontakSah asli, labelCuplikanPesan/starLabel
// asli, BINTANG-PENCARIAN (sidik + media yang dipakai
// ulang), PENGINGAT-PENCARIAN (aturan boleh/menu waktu/
// rencana yang dipakai ulang), dan PENGINGAT-BERBINTANG,
// bukan salinan logikanya. Permukaan tombol/dialog
// pengingat/berbintang/PIN/fokus dicek dari teks halaman
// dan README.
// Jalan: node --test tests/pengingat-berbintang.test.mjs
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
  potong("/* PENGINGAT-BERBINTANG-MULAI */",
    "/* PENGINGAT-BERBINTANG-SELESAI */");
const api = new Function(kode + `
  return { MAKS_PENGINGAT_PENCARIAN,
    bolehPengingatPencarian, waktuPengingatPencarian,
    labelTampilPengingatBerbintang,
    labelAksesPengingatBerbintang,
    labelAksesBatalPengingatBerbintang,
    tampilPengingatBerbintang,
    rencanaPengingatBerbintang,
    sidikBintangPencarian, punyaMediaBintang,
    starLabel };`)();

const pesan = (text, lebih = {}) => ({
  id: "m1", from: "pasangan", ts: 1767052800000, text,
  ...lebih,
});
const AT = 1767060000000;
const rencana = (asli, lebih = {}) =>
  api.rencanaPengingatBerbintang({
    aksi: "pasang", id: "m1", at: AT, asli,
    ruanganSama: true, daftar: [], atBaris: null,
    sidikBaris: asli ? api.sidikBintangPencarian(asli) : "",
    mediaBaris: api.punyaMediaBintang(asli),
    masihBerbintang: true,
    terkunci: false, buatCuplikan: api.starLabel, ...lebih,
  });

test("label penanda berbintang + tampil tombol/batalkan", () => {
  assert.equal(api.MAKS_PENGINGAT_PENCARIAN, 50);
  assert.equal(api.labelTampilPengingatBerbintang(null, ""),
    "🔔 Ingatkan saya");
  assert.equal(
    api.labelTampilPengingatBerbintang(AT, "besok 08.00"),
    "🔔 Pengingat besok 08.00");
  assert.equal(api.labelAksesPengingatBerbintang(null, ""),
    "Pasang pengingat pesan berbintang ini");
  assert.equal(
    api.labelAksesPengingatBerbintang(AT, "besok 08.00"),
    "Pengingat pesan berbintang ini sudah terpasang " +
    "untuk besok 08.00. Ketuk untuk mengganti waktunya");
  assert.equal(api.labelAksesBatalPengingatBerbintang(),
    "Batalkan pengingat pesan berbintang ini");
  // tampil: teks + media biasa boleh, sekali-lihat tidak,
  // PIN terkunci tidak pernah
  for (const m of [
    pesan("halo"),
    pesan("keterangan foto", { imgId: "foto1" }),
    pesan("keterangan berkas",
      { fileName: "a.pdf", fileSize: 10, imgId: "f1" }),
    pesan("keterangan suara", { voice: true, imgId: "v1" }),
    pesan("", { sticker: "🙂" }),
  ]) assert.equal(api.tampilPengingatBerbintang(m, null,
    false), true, JSON.stringify(m));
  for (const m of [
    pesan("x", { sekaliLihat: true, imgId: "foto1" }),
    pesan("x", { sekaliDengar: true, voice: true }),
    pesan("x", { sekaliBaca: true }),
    pesan("x", { deleted: true }),
    pesan("x", { system: true }),
    pesan("x", { status: "terjadwal" }),
    null, undefined, {},
  ]) assert.equal(api.tampilPengingatBerbintang(m, null,
    false), false, JSON.stringify(m));
  assert.equal(api.tampilPengingatBerbintang(
    pesan("halo"), null, true), false);
  // pengingat sudah ada: penanda + batalkan tetap tampil
  // walau aslinya hilang/berubah jadi sekali-lihat, tapi
  // tidak saat PIN terkunci
  assert.equal(api.tampilPengingatBerbintang(null, AT,
    false), true);
  assert.equal(api.tampilPengingatBerbintang(
    pesan("x", { sekaliLihat: true, imgId: "f" }), AT,
    false), true);
  assert.equal(api.tampilPengingatBerbintang(null, AT,
    true), false);
  assert.equal(api.tampilPengingatBerbintang(null, 0,
    false), false);
});

test("menu waktu sama persis tekan lama/pencarian", () => {
  const now = new Date(2026, 11, 30, 17, 1, 0).getTime();
  assert.equal(api.waktuPengingatPencarian("3600000", now),
    now + 3600000);
  assert.equal(api.waktuPengingatPencarian("10800000", now),
    now + 10800000);
  const besok = new Date(api.waktuPengingatPencarian(
    "besok", now));
  assert.equal(besok.getDate(), 31);
  assert.equal(besok.getHours(), 8);
  assert.equal(besok.getMinutes(), 0);
  for (const pilihan of ["", "0", "60000", "besok2", null])
    assert.equal(api.waktuPengingatPencarian(pilihan, now),
      null, String(pilihan));
});

test("pasang/ganti/batal: cuplikan pesan asli terakhir", () => {
  const m = pesan("halo dari daftar berbintang");
  const pasang = rencana(m);
  assert.equal(pasang.kode, "pasang");
  assert.equal(pasang.tulis, true);
  assert.deepEqual(pasang.daftarBaru,
    [{ id: "m1", at: AT,
      text: "halo dari daftar berbintang" }]);
  // media biasa + keterangan boleh, cuplikan dari aslinya
  assert.equal(rencana(pesan("foto liburan",
    { imgId: "foto1" })).daftarBaru[0].text,
    "foto liburan");
  // ganti waktu pesan yang sama: satu entri, waktu baru
  const ganti = rencana(m, {
    daftar: pasang.daftarBaru, atBaris: AT,
    at: AT + 3600000 });
  assert.equal(ganti.kode, "ganti");
  assert.equal(ganti.daftarBaru.length, 1);
  assert.equal(ganti.daftarBaru[0].at, AT + 3600000);
  // batal hanya pengingat ini, yang lain utuh
  const lain = { id: "lain", at: AT, text: "lain" };
  const batal = rencana(m, { aksi: "batal", at: null,
    daftar: [lain, ...pasang.daftarBaru], atBaris: AT });
  assert.equal(batal.kode, "batal");
  assert.equal(batal.atBaru, null);
  assert.deepEqual(batal.daftarBaru, [lain]);
  assert.equal(batal.toast, "Pengingat dibatalkan");
  // pesan berubah sejak daftar dibuka: versi terakhir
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
  const awal = pesan("cuplikan berbintang lama");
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

test("bintang dilepas/status berubah/PIN: urutan jujur", () => {
  const m = pesan("halo");
  const ada = [{ id: "m1", at: AT, text: "halo" }];
  // bintang sudah dilepas di tab lain: pasang/ganti
  // ditolak, batal tetap boleh
  const tolak = rencana(m, { masihBerbintang: false });
  assert.equal(tolak.kode, "tidak-berbintang");
  assert.equal(tolak.tulis, false);
  assert.equal(tolak.atBaru, null);
  assert.equal(tolak.toast,
    "Pesan ini sudah tidak berbintang, jadi pengingat " +
    "tidak diubah.");
  const tolakGanti = rencana(m, { masihBerbintang: false,
    daftar: ada, atBaris: AT, at: AT + 1000 });
  assert.equal(tolakGanti.kode, "tidak-berbintang");
  assert.equal(tolakGanti.atBaru, AT);
  const batal = rencana(m, { masihBerbintang: false,
    aksi: "batal", at: null, daftar: ada, atBaris: AT });
  assert.equal(batal.kode, "batal");
  assert.equal(batal.tulis, true);
  // status pengingat berubah dari baris: sinkron saja,
  // didahulukan dari cek bintang
  for (const [aksi, daftar, atBaris, atBaru] of [
    ["pasang", ada, null, AT],
    ["pasang", [], AT, null],
    ["batal", ada, AT + 999, AT],
  ]) {
    const r = rencana(m, { aksi, daftar, atBaris,
      masihBerbintang: false,
      at: aksi === "batal" ? null : AT + 3600000 });
    assert.equal(r.kode, "status-berubah");
    assert.equal(r.tulis, false);
    assert.equal(r.atBaru, atBaru);
  }
  // PIN terkunci: diam, tidak menulis, didahulukan semua
  for (const lebih of [
    { masihBerbintang: false },
    { aksi: "batal", at: null, daftar: ada, atBaris: AT },
  ]) {
    const r = rencana(m, { terkunci: true, ...lebih });
    assert.equal(r.kode, "terkunci");
    assert.equal(r.tulis, false);
    assert.equal(r.toast, null);
  }
});

test("permukaan berbintang: urutan, dialog sama, fokus", () => {
  const daftar = potong("function renderStarred() {",
    '$("starredClearAll").addEventListener("click"');
  // urutan Hermes sejauh baris yang ada: Lepas bintang ->
  // Sematkan -> Pengingat -> Batalkan pengingat -> Salin
  // teks -> Salin tautan -> Salin kontak -> Bagikan
  // tautan -> Bagikan kontak -> Bagikan teks
  const urutan = ["del", "sematBintang",
    "pengingatBintang", "batalPengingatBintang",
    "salinTeksBintang", "salinBintang",
    "salinKontakBintang", "bagikanBintang",
    "kontakBintang", "bagikanTeksBintang"]
    .map((n) => daftar.indexOf("row.append(" + n + ");"));
  assert.ok(urutan.every((i) => i >= 0), urutan.join(","));
  assert.deepEqual(urutan, [...urutan].sort((a, b) => a - b));
  const segmen = daftar.slice(
    daftar.indexOf("// Pasang/batalkan pengingat baris"),
    daftar.indexOf("let salinTeksBintang = null;"));
  // tampil hanya bila boleh/pengingat ada + PIN terbuka,
  // penanda waktu + tombol batalkan tersendiri (Var)
  assert.ok(segmen.includes(
    "tampilPengingatBerbintang("));
  assert.ok(segmen.includes("salinPesanTerkunciPin()"));
  assert.ok(segmen.includes(
    "labelTampilPengingatBerbintang("));
  assert.ok(segmen.includes(
    "labelAksesPengingatBerbintang("));
  assert.ok(segmen.includes(
    "labelAksesBatalPengingatBerbintang()"));
  assert.ok(segmen.includes('"aria-pressed"'));
  assert.ok(segmen.includes(
    'batalPengingatBintang.textContent =\n' +
    '        "Batalkan pengingat";'));
  assert.ok(segmen.includes(
    "batalPengingatBintang.hidden =\n" +
    "          !atPengingatBintang;"));
  // klik mencari ulang pesan asli + bintang per id,
  // hilang/sekali-lihat/tidak berbintang toast jujur
  // tanpa membuka menu; menu waktunya dialog yang sama
  assert.ok(segmen.includes(
    "const asli = messages.get(x.id);"));
  assert.ok(segmen.includes(
    "loadStarred().some((y) => y.id === x.id)"));
  assert.ok(segmen.includes(
    'jenis: "berbintang",'));
  assert.ok(segmen.includes('$("remindDlg").showModal();'));
  assert.ok(segmen.includes(
    '$("remindCancel").hidden = !atPengingatBintang;'));
  // batalkan dari baris lewat rencana + kunci yang sama,
  // fokus kembali ke tombol pengingat baris itu
  assert.ok(segmen.includes(
    "await terapkanPengingatPencarian({"));
  assert.ok(segmen.includes('}, "batal", null);'));
  assert.ok(segmen.includes("pengingatBintang.focus();"));
  for (const dilarang of ['$(\"starredDlg\").close()',
      "renderStarred()", "sendSignal", "fetch(",
      "window.open", "navigator.share", "clipboard",
      "saveStarred"]) {
    assert.ok(!segmen.includes(dilarang), dilarang);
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
  // pilihan waktu berbintang: cari ulang per id + bintang
  // segar di dalam kunci yang sama, PIN dicek ulang tepat
  // sebelum menulis, penuh dialog tetap terbuka, fokus
  // kembali lewat penutup dialog (Kagutsuchi)
  const handler = potong(
    "let pengingatPencarianTarget = null;",
    '$("infoClose").addEventListener("click"');
  assert.ok(handler.includes(
    'target.jenis === "berbintang"'));
  assert.ok(handler.includes(
    "rencanaPengingatBerbintang({ ...opsiRencana,"));
  assert.ok(handler.includes(
    "masihBerbintang: loadStarred()"));
  assert.ok(handler.includes(
    "asli: messages.get(target.id),"));
  assert.ok(handler.includes(
    "ruanganSama: roomId === target.ruangan,"));
  assert.ok(handler.includes("daftar: loadReminders(),"));
  assert.ok(handler.includes(
    "terkunci: salinPesanTerkunciPin(),"));
  assert.ok(handler.includes("buatCuplikan: starLabel,"));
  assert.ok(handler.includes("navigator.locks.request("));
  assert.ok(handler.includes(
    '"duan-pengingat:" + target.ruangan'));
  assert.ok(handler.includes(
    "PIN dicek ulang tepat sebelum"));
  assert.ok(handler.includes(
    "saveReminders(rencana.daftarBaru);"));
  assert.ok(handler.includes(
    'if (rencana.kode === "penuh")'));
  assert.ok(handler.includes(
    '"daftar berbintang dibuka"'));
  assert.ok(handler.includes(
    '"banner sematan dibuka" : "pencarian"'));
  assert.ok(handler.includes(
    '$("remindDlg").addEventListener("close"'));
  assert.ok(handler.includes("target.tombol.focus();"));
  assert.ok(!handler.includes('$("starredDlg").close()'));
  assert.ok(!handler.includes("sendSignal"));
  assert.ok(!handler.includes("fetch("));
  // PIN mengunci menutup dialog pengingat, target dibuang
  const kunci = potong("function pinKunci() {",
    "function pinBukaLayar() {");
  assert.ok(kunci.includes(
    'if ($("remindDlg").open) $("remindDlg").close();'));
  // catatan pengaturan + README menyebut permukaan ini
  assert.ok(html.includes(
    "Pengingat pesan juga bisa dipasang atau " +
    "dibatalkan dari baris daftar berbintang sesudah " +
    "tombol sematan dan sebelum Salin teks pesan"));
  assert.ok(readme.includes(
    "The same reminder button also appears on a " +
    "starred-message row in the starred list, after"));
  assert.ok(readme.includes(
    'before "Salin teks pesan", with the same time ' +
    "menu and rules"));
  assert.ok(readme.includes(
    "never the starred snippet, so a gone message is " +
    "refused honestly without removing its star"));
  assert.ok(readme.includes(
    "the starred list stays open under the reminder " +
    "dialog, and focus returns to the button on the " +
    "same row"));
});
