// Harness bintangi/lepas bintang dari baris hasil
// pencarian. Menjalankan potongan asli public/index.html:
// penanda dokumen (ekstensiBerkas..penandaDokumen,
// dokumenVideo), labelTeruskan, lokasiSah/kontakSah asli,
// labelCuplikanPesan/starLabel asli, dan
// BINTANG-PENCARIAN, bukan salinan logikanya. Permukaan
// tombol/dialog pencarian/PIN/fokus dicek dari teks
// halaman, catatan Pengaturan, dan README.
// Jalan: node --test tests/bintang-pencarian.test.mjs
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
    "/* BINTANG-PENCARIAN-SELESAI */");
const api = new Function(kode + `
  return { MAKS_BINTANG_PENCARIAN, bolehBintangPencarian,
    punyaMediaBintang, sidikBintangPencarian,
    labelTampilBintangPencarian, labelAksesBintangPencarian,
    rencanaBintangPencarian, starLabel };`)();

const pesan = (text, lebih = {}) => ({
  id: "m1", from: "pasangan", ts: 1767052800000, text,
  ...lebih,
});
const rencana = (asli, lebih = {}) =>
  api.rencanaBintangPencarian({
    asli, statusBaris: false,
    sidikBaris: asli ? api.sidikBintangPencarian(asli) : "",
    mediaBaris: api.punyaMediaBintang(asli),
    daftar: [], terkunci: false,
    buatCuplikan: api.starLabel, ...lebih,
  });
const bintangLama = (n) => Array.from({ length: n },
  (_, i) => ({ id: "lama" + i, ts: i, from: "saya",
    text: "lama " + i }));

test("label dua keadaan + yang boleh mengikuti aturan lama", () => {
  assert.equal(api.labelTampilBintangPencarian(false),
    "☆ Bintangi");
  assert.equal(api.labelTampilBintangPencarian(true),
    "★ Lepas bintang");
  assert.equal(api.labelAksesBintangPencarian(false),
    "Bintangi pesan ini");
  assert.equal(api.labelAksesBintangPencarian(true),
    "Lepas bintang pesan ini");
  // boleh: teks, media biasa + keterangan, stiker, jajak,
  // lokasi, kontak, media dibersihkan (aturan yang sudah ada)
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
  ]) assert.equal(api.bolehBintangPencarian(m, false), true,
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
  ]) assert.equal(api.bolehBintangPencarian(m, false), false,
    JSON.stringify(m));
  assert.equal(api.bolehBintangPencarian(pesan("halo"), true),
    false);
});

test("tambah/lepas: cuplikan pesan asli terakhir, batas 160", () => {
  const panjang = "kata ".repeat(60).trim();
  const m = pesan(panjang, { forwarded: 1 });
  const tambah = rencana(m);
  assert.equal(tambah.kode, "tambah");
  assert.equal(tambah.statusBaru, true);
  assert.equal(tambah.daftarBaru.length, 1);
  assert.deepEqual(
    { id: tambah.daftarBaru[0].id, ts: tambah.daftarBaru[0].ts,
      from: tambah.daftarBaru[0].from },
    { id: "m1", ts: 1767052800000, from: "pasangan" });
  // cuplikan berbintang yang sudah ada: label diteruskan +
  // isi asli, dipotong 160 huruf, bukan cuplikan pencarian
  assert.equal(tambah.daftarBaru[0].text.length, 160);
  assert.ok(tambah.daftarBaru[0].text.startsWith(
    "Diteruskan: kata kata"));
  assert.equal(tambah.toast,
    "Pesan dibintangi. Lihat di Pengaturan, Pesan berbintang.");
  // keterangan media ikut jadi cuplikan, lokasi/kontak
  // generik tanpa koordinat/nomor
  assert.equal(rencana(pesan("foto liburan",
    { imgId: "foto1" })).daftarBaru[0].text, "foto liburan");
  assert.equal(rencana(pesan("",
    { lokasi: { lat: -6.9, lon: 106.9 } }))
    .daftarBaru[0].text, "Lokasi");
  assert.equal(rencana(pesan("",
    { kontak: { nama: "Dia", nomor: "08123456789" } }))
    .daftarBaru[0].text, "Kontak");
  // lepas hanya id itu, duplikat id sama ikut lepas
  const lepas = rencana(m, { statusBaris: true,
    daftar: [{ id: "lain", ts: 1, from: "saya", text: "x" },
      tambah.daftarBaru[0], { ...tambah.daftarBaru[0] }] });
  assert.equal(lepas.kode, "lepas");
  assert.equal(lepas.statusBaru, false);
  assert.deepEqual(lepas.daftarBaru.map((x) => x.id), ["lain"]);
  assert.equal(lepas.toast, "Bintang dilepas dari pesan ini.");
});

test("berubah/status berubah/hilang: tidak membintangi cuplikan", () => {
  const awal = pesan("versi lama yang ketemu pencarian");
  const sidikAwal = api.sidikBintangPencarian(awal);
  // berubah, status sama: diterapkan ke versi terakhir
  const diedit = pesan("versi baru sesudah diedit",
    { editedAt: 1767052900000 });
  const berubah = rencana(diedit, { sidikBaris: sidikAwal });
  assert.equal(berubah.kode, "tambah");
  assert.equal(berubah.daftarBaru[0].text,
    "versi baru sesudah diedit");
  assert.equal(berubah.toast,
    "Pesan berubah sejak pencarian; bintang diterapkan " +
    "ke versi terakhir.");
  // antre terkirim bukan pesan berubah
  const antre = pesan("halo", { status: "antre" });
  assert.equal(api.sidikBintangPencarian(antre),
    api.sidikBintangPencarian(pesan("halo",
      { status: "terkirim" })));
  // status sudah berubah dari baris: sinkron saja, dua arah
  for (const [statusBaris, daftar, statusBaru] of [
    [false, [{ id: "m1", ts: 1, from: "saya", text: "x" }],
      true],
    [true, [], false],
  ]) {
    const r = rencana(awal, { statusBaris, daftar });
    assert.equal(r.kode, "status-berubah");
    assert.equal(r.daftarBaru, null);
    assert.equal(r.statusBaru, statusBaru);
    assert.equal(r.toast,
      "Status bintang sudah berubah; baris diperbarui, " +
      "ketuk lagi bila ingin mengubahnya.");
  }
  // hilang/terhapus/berubah jadi sekali-lihat: jujur,
  // bintang tidak diubah
  for (const asli of [null, pesan("x", { deleted: true }),
      pesan("x", { sekaliLihat: true, imgId: "foto1" }),
      pesan("x", { sekaliBaca: true }),
      pesan("x", { system: true })]) {
    const r = rencana(asli, { sidikBaris: sidikAwal,
      daftar: bintangLama(3) });
    assert.equal(r.kode, "tidak-tersedia");
    assert.equal(r.daftarBaru, null);
    assert.equal(r.toast,
      "Pesan asli sudah tidak tersedia, jadi bintang " +
      "tidak diubah.");
  }
  // media ada saat baris tampil lalu hilang: tambah batal,
  // lepas tetap boleh
  const foto = pesan("keterangan", { imgId: "foto1" });
  const bersih = pesan("keterangan",
    { mediaDibersihkan: true });
  const mediaHilang = rencana(bersih, {
    sidikBaris: api.sidikBintangPencarian(foto),
    mediaBaris: true });
  assert.equal(mediaHilang.kode, "media-hilang");
  assert.equal(mediaHilang.daftarBaru, null);
  assert.equal(mediaHilang.toast,
    "Media pesan ini sudah tidak tersedia, jadi bintang " +
    "tidak diubah.");
  const lepasBersih = rencana(bersih, {
    sidikBaris: api.sidikBintangPencarian(foto),
    mediaBaris: true, statusBaris: true,
    daftar: [{ id: "m1", ts: 1, from: "pasangan",
      text: "keterangan" }] });
  assert.equal(lepasBersih.kode, "lepas");
  assert.deepEqual(lepasBersih.daftarBaru, []);
});

test("batas 200: tambah ditolak jujur, lama utuh, lepas boleh", () => {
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
  // 199 -> 200 pas, tidak ada yang terbuang
  const pas = rencana(pesan("baru"),
    { daftar: bintangLama(199) });
  assert.equal(pas.kode, "tambah");
  assert.equal(pas.daftarBaru.length, 200);
  assert.equal(pas.daftarBaru[0].id, "lama0");
  // lepas saat penuh selalu boleh
  const lepas = rencana(pesan("lama 0", { id: "lama0" }),
    { statusBaris: true, daftar: penuh });
  assert.equal(lepas.kode, "lepas");
  assert.equal(lepas.daftarBaru.length, 199);
});

test("PIN terkunci: rencana diam, tidak menulis apa pun", () => {
  const r = rencana(pesan("halo"), { terkunci: true,
    daftar: bintangLama(2) });
  assert.equal(r.kode, "terkunci");
  assert.equal(r.daftarBaru, null);
  assert.equal(r.toast, null);
});

test("permukaan pencarian: urutan, cari ulang, dialog tetap", () => {
  const cari = potong("function runSearch() {",
    '$("callBtn").addEventListener("click"');
  // urutan Hermes: Bintangi -> Salin teks -> Salin tautan
  // -> Salin kontak -> Bagikan tautan -> Bagikan kontak
  // -> Bagikan teks
  const urutan = ["bintangCari", "salinTeksCari",
    "salinTautanCari", "salinKontakCari",
    "bagikanTautanCari", "bagikanKontakCari",
    "bagikanTeksCari"]
    .map((n) => cari.indexOf("barisHasil.append(" + n + ");"));
  assert.ok(urutan.every((i) => i >= 0), urutan.join(","));
  assert.deepEqual(urutan, [...urutan].sort((a, b) => a - b));
  const segmen = cari.slice(
    cari.indexOf("// Bintangi/Lepas bintang hasil pencarian"),
    cari.indexOf("// Salin teks/keterangan hasil pencarian"));
  // tampil hanya bila boleh + PIN tidak terkunci, label
  // aksesibel dua keadaan + aria-pressed
  assert.ok(segmen.includes(
    "bolehBintangPencarian(asliRenderBintang,"));
  assert.ok(segmen.includes("salinPesanTerkunciPin()"));
  assert.ok(segmen.includes(
    "labelAksesBintangPencarian(statusBintangBaris)"));
  assert.ok(segmen.includes('"aria-pressed"'));
  // klik diam saat PIN terkunci, lalu cari ulang pesan
  // asli per id + daftar segar di dalam Web Lock, PIN
  // dicek lagi tepat sebelum menulis lewat rencana
  assert.ok(segmen.includes(
    "if (salinPesanTerkunciPin()) return;"));
  assert.ok(segmen.includes("asli: messages.get(m.id),"));
  assert.ok(segmen.includes("daftar: loadStarred(),"));
  assert.ok(segmen.includes(
    "terkunci: salinPesanTerkunciPin(),"));
  assert.ok(segmen.includes("buatCuplikan: starLabel,"));
  assert.ok(segmen.includes("navigator.locks.request("));
  assert.ok(segmen.includes('"duan-bintang:" + roomId'));
  assert.ok(segmen.includes("saveStarred(rencana.daftarBaru);"));
  // hilang: baris nonaktif tanpa cuplikan lama
  assert.ok(segmen.includes(
    'tidakAda.textContent = "Pesan tidak tersedia";'));
  assert.ok(segmen.includes(
    "barisHasil.replaceChildren(tidakAda);"));
  assert.ok(segmen.includes("tidakAda.focus();"));
  // penuh: aksi membuka daftar berbintang
  assert.ok(segmen.includes(
    'lihatBintangCari.textContent ='));
  assert.ok(segmen.includes('"Lihat daftar berbintang";'));
  assert.ok(segmen.includes('$("starredDlg").showModal();'));
  // fokus kembali, dialog/kata kunci/hasil tidak disentuh,
  // tidak menghubungi siapa pun
  assert.ok(segmen.includes("bintangCari.focus();"));
  for (const dilarang of ['$("searchDlg").close()',
      "runSearch()", 'searchInput")', "sendSignal", "fetch(",
      "window.open", "navigator.share", "clipboard"]) {
    assert.ok(!segmen.includes(dilarang), dilarang);
  }
  // PIN mengunci menutup + membersihkan pencarian
  const kunci = potong("function pinKunci() {",
    "function pinBukaLayar() {");
  assert.ok(kunci.includes(
    'if ($("searchDlg").open) $("searchDlg").close();'));
  assert.ok(kunci.includes("bersihkanPencarian();"));
  // catatan Pengaturan + README menyebut permukaan ini
  assert.ok(html.includes(
    "ketuk Bintangi/Lepas bintang di baris hasil pencarian " +
    "sebelum tombol Salin teks lengkap"));
  assert.ok(html.includes(
    "Maksimal 200 pesan berbintang: kalau penuh, " +
    "penambahan ditolak dan bintang lama tidak dihapus"));
  assert.ok(readme.includes(
    'tap "Bintangi"/"Lepas bintang" on a ' +
    "chat-search result row, before"));
  assert.ok(readme.includes(
    "View-once results do not get the star, pin, or " +
    "copy/share buttons"));
});
