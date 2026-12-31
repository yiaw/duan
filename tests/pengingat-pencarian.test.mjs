// Harness pasang/batalkan pengingat dari baris hasil
// pencarian. Menjalankan potongan asli public/index.html:
// penanda dokumen (ekstensiBerkas..penandaDokumen,
// dokumenVideo), labelTeruskan, lokasiSah/kontakSah asli,
// labelCuplikanPesan/starLabel asli, BINTANG-PENCARIAN
// (sidik + media yang dipakai ulang), dan
// PENGINGAT-PENCARIAN, bukan salinan logikanya. Permukaan
// tombol/dialog pengingat/pencarian/PIN/fokus dicek dari
// teks halaman dan README.
// Jalan: node --test tests/pengingat-pencarian.test.mjs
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
    "/* PENGINGAT-PENCARIAN-SELESAI */");
const api = new Function(kode + `
  return { MAKS_PENGINGAT_PENCARIAN,
    bolehPengingatPencarian, pengingatUntukPencarian,
    labelTampilPengingatPencarian,
    labelAksesPengingatPencarian,
    waktuPengingatPencarian, rencanaPengingatPencarian,
    sidikBintangPencarian, punyaMediaBintang,
    starLabel };`)();

const pesan = (text, lebih = {}) => ({
  id: "m1", from: "pasangan", ts: 1767052800000, text,
  ...lebih,
});
const AT = 1767060000000;
const rencana = (asli, lebih = {}) =>
  api.rencanaPengingatPencarian({
    aksi: "pasang", id: "m1", at: AT, asli,
    ruanganSama: true, daftar: [], atBaris: null,
    sidikBaris: asli ? api.sidikBintangPencarian(asli) : "",
    mediaBaris: api.punyaMediaBintang(asli),
    terkunci: false, buatCuplikan: api.starLabel, ...lebih,
  });

test("label penanda + yang boleh mengikuti aturan lama", () => {
  assert.equal(api.MAKS_PENGINGAT_PENCARIAN, 50);
  assert.equal(api.labelTampilPengingatPencarian(null, ""),
    "🔔 Ingatkan saya");
  assert.equal(api.labelTampilPengingatPencarian(AT, "besok 08.00"),
    "🔔 Pengingat besok 08.00");
  assert.equal(api.labelAksesPengingatPencarian(null, ""),
    "Pasang pengingat untuk pesan ini");
  assert.equal(api.labelAksesPengingatPencarian(AT, "besok 08.00"),
    "Pengingat pesan ini sudah terpasang untuk besok " +
    "08.00. Ketuk untuk mengganti waktunya");
  assert.deepEqual(api.pengingatUntukPencarian(
    [{ id: "m1", at: AT, text: "x" }], "m1"),
    { id: "m1", at: AT, text: "x" });
  assert.equal(api.pengingatUntukPencarian(
    [{ id: "m1", at: 0 }], "m1"), null);
  assert.equal(api.pengingatUntukPencarian(null, "m1"), null);
  // boleh: teks, media biasa + keterangan, stiker, jajak,
  // lokasi, kontak, media dibersihkan, antre (aturan
  // pengingat yang sudah ada)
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
  ]) assert.equal(api.bolehPengingatPencarian(m, false),
    true, JSON.stringify(m));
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
  ]) assert.equal(api.bolehPengingatPencarian(m, false),
    false, JSON.stringify(m));
  assert.equal(api.bolehPengingatPencarian(pesan("halo"),
    true), false);
});

test("menu waktu persis tekan lama, pilihan lain ditolak", () => {
  const now = new Date(2026, 11, 30, 16, 1, 0).getTime();
  assert.equal(api.waktuPengingatPencarian("3600000", now),
    now + 3600000);
  assert.equal(api.waktuPengingatPencarian("10800000", now),
    now + 10800000);
  const besok = new Date(api.waktuPengingatPencarian(
    "besok", now));
  assert.equal(besok.getDate(), 31);
  assert.equal(besok.getHours(), 8);
  assert.equal(besok.getMinutes(), 0);
  for (const pilihan of ["", "0", "-1", "60000", "besok2",
      null, undefined, 3600000])
    assert.equal(api.waktuPengingatPencarian(pilihan, now),
      null, String(pilihan));
  // at tidak sah tidak pernah menulis
  for (const at of [null, 0, -1, NaN, "besok"]) {
    const r = rencana(pesan("halo"), { at });
    assert.equal(r.kode, "waktu-tidak-sah", String(at));
    assert.equal(r.tulis, false);
  }
});

test("pasang/ganti/batal: cuplikan pesan asli terakhir", () => {
  const panjang = "kata ".repeat(60).trim();
  const m = pesan(panjang, { forwarded: 1 });
  const pasang = rencana(m);
  assert.equal(pasang.kode, "pasang");
  assert.equal(pasang.tulis, true);
  assert.equal(pasang.atBaru, AT);
  assert.equal(pasang.daftarBaru.length, 1);
  assert.equal(pasang.daftarBaru[0].id, "m1");
  assert.equal(pasang.daftarBaru[0].at, AT);
  // cuplikan pengingat yang sudah ada: label diteruskan +
  // isi asli, dipotong 160 huruf, bukan cuplikan pencarian
  assert.equal(pasang.daftarBaru[0].text.length, 160);
  assert.ok(pasang.daftarBaru[0].text.startsWith(
    "Diteruskan: kata kata"));
  // keterangan media ikut, lokasi/kontak generik tanpa
  // koordinat/nomor
  assert.equal(rencana(pesan("foto liburan",
    { imgId: "foto1" })).daftarBaru[0].text, "foto liburan");
  assert.equal(rencana(pesan("",
    { lokasi: { lat: -6.9, lon: 106.9 } }))
    .daftarBaru[0].text, "Lokasi");
  assert.equal(rencana(pesan("",
    { kontak: { nama: "Dia", nomor: "08123456789" } }))
    .daftarBaru[0].text, "Kontak");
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
  assert.equal(batal.tulis, true);
  assert.equal(batal.atBaru, null);
  assert.deepEqual(batal.daftarBaru, [lain]);
  assert.equal(batal.toast, "Pengingat dibatalkan");
  // batal padahal sudah tidak ada: jujur, tidak menulis
  const tidakAda = rencana(m, { aksi: "batal", at: null });
  assert.equal(tidakAda.kode, "tidak-ada");
  assert.equal(tidakAda.tulis, false);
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
  // 49 masih bisa, hasilnya tepat 50
  const muat = rencana(pesan("baru"),
    { daftar: penuh.slice(0, 49) });
  assert.equal(muat.kode, "pasang");
  assert.equal(muat.daftarBaru.length, 50);
  // mengganti waktu saat penuh tidak memakai slot baru
  const daftarIni = [...penuh.slice(0, 49),
    { id: "m1", at: AT, text: "halo" }];
  const ganti = rencana(pesan("halo"),
    { daftar: daftarIni, atBaris: AT, at: AT + 1000 });
  assert.equal(ganti.kode, "ganti");
  assert.equal(ganti.daftarBaru.length, 50);
  // entri rusak tidak dihitung dan tidak ikut tersimpan
  const rusak = rencana(pesan("halo"), { daftar: [
    null, {}, { id: "", at: AT }, { id: "x", at: 0 },
    { id: "y", at: "besok" }] });
  assert.equal(rusak.kode, "pasang");
  assert.deepEqual(rusak.daftarBaru.map((x) => x.id),
    ["m1"]);
});

test("status berubah dari baris: sinkron saja", () => {
  const m = pesan("halo");
  const ada = [{ id: "m1", at: AT, text: "halo" }];
  for (const [aksi, daftar, atBaris, atBaru] of [
    ["pasang", ada, null, AT],
    ["pasang", [], AT, null],
    ["pasang", ada, AT + 999, AT],
    ["batal", ada, null, AT],
    ["batal", [], AT, null],
    ["batal", ada, AT + 999, AT],
  ]) {
    const r = rencana(m, { aksi, daftar, atBaris,
      at: aksi === "batal" ? null : AT + 3600000 });
    assert.equal(r.kode, "status-berubah",
      JSON.stringify([aksi, atBaris]));
    assert.equal(r.tulis, false);
    assert.equal(r.atBaru, atBaru);
    assert.equal(r.toast,
      "Pengingat pesan ini sudah berubah; baris " +
      "diperbarui, ketuk lagi bila ingin mengubahnya.");
  }
});

test("hilang/sekali-lihat/media hilang: tidak dipasang", () => {
  const awal = pesan("versi lama yang ketemu pencarian");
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
    assert.equal(r.toast,
      "Pesan sekali-lihat, sekali dengar, atau sekali " +
      "baca tidak bisa dipasangi pengingat.");
  }
  // media ada saat baris tampil lalu hilang: pasang batal,
  // batalkan pengingat yang sudah ada tetap boleh
  const foto = pesan("keterangan", { imgId: "foto1" });
  const bersih = pesan("keterangan",
    { mediaDibersihkan: true });
  const mediaHilang = rencana(bersih, {
    sidikBaris: api.sidikBintangPencarian(foto),
    mediaBaris: true });
  assert.equal(mediaHilang.kode, "media-hilang");
  assert.equal(mediaHilang.tulis, false);
  const batalBersih = rencana(bersih, { aksi: "batal",
    at: null, daftar: [{ id: "m1", at: AT, text: "k" }],
    atBaris: AT,
    sidikBaris: api.sidikBintangPencarian(foto),
    mediaBaris: true });
  assert.equal(batalBersih.kode, "batal");
  assert.equal(batalBersih.tulis, true);
  // batal tetap boleh walau pesan asli hilang/sekali-lihat:
  // rujukan rusak harus bisa dibersihkan
  for (const asli of [null,
      pesan("x", { sekaliLihat: true, imgId: "f" })]) {
    const r = rencana(asli, { aksi: "batal", at: null,
      daftar: [{ id: "m1", at: AT, text: "k" }],
      atBaris: AT });
    assert.equal(r.kode, "batal");
    assert.equal(r.tulis, true);
  }
  // media sudah dibersihkan sejak baris tampil: keterangan
  // tetap boleh dipasangi seperti pengingat biasa
  assert.equal(rencana(bersih).kode, "pasang");
});

test("pesan berubah: diterapkan ke versi terakhir", () => {
  const awal = pesan("versi lama yang ketemu pencarian");
  const sidikAwal = api.sidikBintangPencarian(awal);
  const diedit = pesan("versi baru sesudah diedit",
    { editedAt: 1767052900000 });
  const pasang = rencana(diedit, { sidikBaris: sidikAwal });
  assert.equal(pasang.kode, "pasang");
  assert.equal(pasang.berubah, true);
  assert.equal(pasang.daftarBaru[0].text,
    "versi baru sesudah diedit");
  const sama = rencana(awal, { sidikBaris: sidikAwal });
  assert.equal(sama.berubah, false);
});

test("PIN terkunci: rencana diam, tidak menulis apa pun", () => {
  for (const lebih of [
    {},
    { aksi: "batal", at: null,
      daftar: [{ id: "m1", at: AT, text: "x" }],
      atBaris: AT },
  ]) {
    const r = rencana(pesan("halo"),
      { terkunci: true, ...lebih });
    assert.equal(r.kode, "terkunci");
    assert.equal(r.tulis, false);
    assert.equal(r.toast, null);
  }
});

test("permukaan pencarian: urutan, dialog sama, fokus", () => {
  const cari = potong("function runSearch() {",
    '$("callBtn").addEventListener("click"');
  // urutan Hermes: Bintangi -> Sematkan -> Pengingat ->
  // Batalkan pengingat -> Salin teks -> ... -> Bagikan teks
  const urutan = ["bintangCari", "sematCari",
    "pengingatCari", "batalPengingatCari", "salinTeksCari",
    "salinTautanCari", "salinKontakCari",
    "bagikanTautanCari", "bagikanKontakCari",
    "bagikanTeksCari"]
    .map((n) => cari.indexOf("barisHasil.append(" + n + ");"));
  assert.ok(urutan.every((i) => i >= 0), urutan.join(","));
  assert.deepEqual(urutan, [...urutan].sort((a, b) => a - b));
  const segmen = cari.slice(
    cari.indexOf("// Pasang/batalkan pengingat hasil"),
    cari.indexOf("// Salin teks/keterangan hasil pencarian"));
  // tampil hanya bila boleh + PIN tidak terkunci, penanda
  // waktu + tombol batalkan tersendiri (Var)
  assert.ok(segmen.includes(
    "bolehPengingatPencarian(asliRenderPengingat,"));
  assert.ok(segmen.includes("salinPesanTerkunciPin()"));
  assert.ok(segmen.includes(
    "labelTampilPengingatPencarian("));
  assert.ok(segmen.includes(
    "labelAksesPengingatPencarian("));
  assert.ok(segmen.includes('"aria-pressed"'));
  assert.ok(segmen.includes(
    'batalPengingatCari.textContent =\n        "Batalkan pengingat";'));
  assert.ok(segmen.includes(
    "batalPengingatCari.hidden = !atPengingatBaris;"));
  // klik mencari ulang pesan asli per id, hilang/sekali-
  // lihat toast jujur tanpa membuka menu, status berubah
  // sinkron saja; menu waktunya dialog yang sama (Sobek)
  assert.ok(segmen.includes("const asli = messages.get(m.id);"));
  assert.ok(segmen.includes(
    "pengingat tidak \" +\n            \"dipasang. Cuplikannya tidak dipakai.\""));
  assert.ok(segmen.includes(
    "pengingatPencarianTarget = {"));
  assert.ok(segmen.includes('$("remindDlg").showModal();'));
  assert.ok(segmen.includes(
    '$("remindCancel").hidden = !atPengingatBaris;'));
  // batalkan dari baris lewat rencana + kunci yang sama
  assert.ok(segmen.includes(
    "await terapkanPengingatPencarian({"));
  assert.ok(segmen.includes('}, "batal", null);'));
  assert.ok(segmen.includes("pengingatCari.focus();"));
  for (const dilarang of ['$(\"searchDlg\").close()',
      "runSearch()", 'searchInput")', "sendSignal", "fetch(",
      "window.open", "navigator.share", "clipboard"]) {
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
  // pilihan waktu: cari ulang per id + PIN dicek ulang
  // tepat sebelum menulis, penuh dialog tetap terbuka,
  // fokus kembali lewat penutup dialog (Kagutsuchi)
  const handler = potong(
    "let pengingatPencarianTarget = null;",
    '$("infoClose").addEventListener("click"');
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
    '$("remindDlg").addEventListener("close"'));
  assert.ok(handler.includes("target.tombol.focus();"));
  assert.ok(!handler.includes('$("searchDlg").close()'));
  assert.ok(!handler.includes("sendSignal"));
  assert.ok(!handler.includes("fetch("));
  // ikut terhapus bareng riwayat perangkat (key sama)
  assert.ok(html.includes(
    "localStorage.removeItem(pinnedKey()); " +
    "localStorage.removeItem(remindersKey());"));
  // PIN mengunci menutup pencarian + dialog pengingat
  const kunci = potong("function pinKunci() {",
    "function pinBukaLayar() {");
  assert.ok(kunci.includes(
    'if ($("searchDlg").open) $(\"searchDlg\").close();'));
  assert.ok(kunci.includes("bersihkanPencarian();"));
  assert.ok(kunci.includes(
    'if ($("remindDlg").open) $("remindDlg").close();'));
  // README menyebut permukaan ini apa adanya
  assert.ok(readme.includes(
    "tap the reminder button on a chat-search result " +
    "row, after"));
  assert.ok(readme.includes(
    'a separate "Batalkan pengingat" button'));
  assert.ok(readme.includes(
    "at the cap a new reminder is refused honestly and " +
    "no old reminder is silently removed"));
});
