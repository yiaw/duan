// Harness sematkan/lepas sematan/ganti sematan dari baris
// daftar pesan berbintang. Menjalankan potongan asli
// public/index.html: penanda dokumen, labelTeruskan,
// lokasiSah/kontakSah asli, labelCuplikanPesan/starLabel
// asli, BINTANG-PENCARIAN (sidik + media yang dipakai
// ulang), SEMAT-PENCARIAN (aturan boleh/keadaan/label
// tampil yang dipakai ulang), dan SEMAT-BERBINTANG, bukan
// salinan logikanya. Permukaan tombol/dialog berbintang/
// konfirmasi/PIN/fokus/banner dicek dari teks halaman dan
// README.
// Jalan: node --test tests/semat-berbintang.test.mjs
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
    "/* SEMAT-PENCARIAN-SELESAI */") +
  potong("/* SEMAT-BERBINTANG-MULAI */",
    "/* SEMAT-BERBINTANG-SELESAI */");
const api = new Function(kode + `
  return { bolehSematPencarian, keadaanSematPencarian,
    labelTampilSematPencarian, labelAksesSematBerbintang,
    teksKonfirmasiGantiSematBerbintang,
    tampilSematBerbintang, rencanaSematBerbintang,
    sidikBintangPencarian, punyaMediaBintang,
    starLabel };`)();

const pesan = (text, lebih = {}) => ({
  id: "m1", from: "pasangan", ts: 1767052800000, text,
  ...lebih,
});
const sematanLama = { id: "lama", ts: 1, from: "saya",
  text: "sematan lama" };
const rencana = (asli, lebih = {}) =>
  api.rencanaSematBerbintang({
    id: "m1", asli, ruanganSama: true,
    sematanBarisId: null, sematan: null,
    sidikBaris: asli ? api.sidikBintangPencarian(asli) : "",
    mediaBaris: api.punyaMediaBintang(asli),
    masihBerbintang: true,
    terkunci: false, konfirmasiUntukId: null,
    buatCuplikan: api.starLabel, ...lebih,
  });

test("label aksesibel berbintang + tampil tombol/label/sembunyi", () => {
  assert.equal(api.labelAksesSematBerbintang("kosong"),
    "Sematkan pesan berbintang ini");
  assert.equal(api.labelAksesSematBerbintang("ini"),
    "Lepas sematan pesan berbintang ini");
  assert.equal(api.labelAksesSematBerbintang("lain"),
    "Ganti sematan dengan pesan berbintang ini");
  assert.equal(api.labelTampilSematPencarian("kosong"),
    "📌 Sematkan");
  assert.equal(api.labelTampilSematPencarian("ini"),
    "📌 Lepas sematan");
  assert.equal(api.labelTampilSematPencarian("lain"),
    "📌 Ganti sematan");
  // media biasa/stiker/suara/berkas boleh (Var)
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
  ]) assert.equal(
    api.tampilSematBerbintang(m, null, "m1", false),
    "tombol", JSON.stringify(m));
  // sekali-lihat/dengar/baca walau masuk daftar, sistem,
  // terjadwal: tidak dapat tombol (Var)
  for (const m of [
    pesan("x", { sekaliLihat: true, imgId: "foto1" }),
    pesan("x", { sekaliDengar: true, voice: true }),
    pesan("x", { sekaliBaca: true }),
    pesan("x", { system: true }),
    pesan("x", { status: "terjadwal" }),
  ]) assert.equal(
    api.tampilSematBerbintang(m, null, "m1", false),
    "sembunyi", JSON.stringify(m));
  // asli hilang/terhapus: label nonaktif, bukan tombol
  // (Sobek); sedang tersemat: Lepas tetap tampil
  assert.equal(api.tampilSematBerbintang(
    null, null, "m1", false), "tidak-tersedia");
  assert.equal(api.tampilSematBerbintang(
    pesan("x", { deleted: true }), sematanLama, "m1", false),
    "tidak-tersedia");
  assert.equal(api.tampilSematBerbintang(
    null, { id: "m1" }, "m1", false), "tombol");
  assert.equal(api.tampilSematBerbintang(
    pesan("x", { sekaliLihat: true, imgId: "f" }),
    { id: "m1" }, "m1", false), "tombol");
  // PIN terkunci: tidak tampil sama sekali
  assert.equal(api.tampilSematBerbintang(
    pesan("halo"), null, "m1", true), "sembunyi");
  assert.equal(api.tampilSematBerbintang(
    null, { id: "m1" }, "m1", true), "sembunyi");
});

test("semat kosong: catatan sematan yang sudah ada saja", () => {
  const panjang = "kata ".repeat(60).trim();
  const semat = rencana(pesan(panjang, { forwarded: 1 }));
  assert.equal(semat.kode, "semat");
  assert.equal(semat.tulis, true);
  assert.equal(semat.sematanIdBaru, "m1");
  // hanya referensi id + cuplikan pendek yang sudah ada,
  // bukan teks lengkap baru dan bukan cuplikan berbintang
  assert.deepEqual(Object.keys(semat.sematanBaru).sort(),
    ["from", "id", "text", "ts"]);
  assert.equal(semat.sematanBaru.text.length, 160);
  assert.ok(semat.sematanBaru.text.startsWith(
    "Diteruskan: kata kata"));
  assert.equal(semat.toast,
    "Disematkan di perangkat ini. Pasanganmu tidak " +
    "melihat sematan ini.");
  assert.equal(rencana(pesan("foto liburan",
    { imgId: "foto1" })).sematanBaru.text, "foto liburan");
  assert.equal(rencana(pesan("",
    { lokasi: { lat: -6.9, lon: 106.9 } }))
    .sematanBaru.text, "Lokasi");
  assert.equal(rencana(pesan("",
    { kontak: { nama: "Dia", nomor: "08123456789" } }))
    .sematanBaru.text, "Kontak");
});

test("ganti sematan lain: konfirmasi persis Freyr dulu", () => {
  const m = pesan("pesan baru");
  const minta = rencana(m, { sematanBarisId: "lama",
    sematan: sematanLama });
  assert.equal(minta.kode, "perlu-konfirmasi");
  assert.equal(minta.tulis, false);
  assert.equal(minta.toast, null);
  assert.equal(minta.sematanIdBaru, "lama");
  assert.equal(minta.konfirmasi,
    "Ganti sematan? Sematan lama di ruangan ini akan " +
    "dilepas, pesan berbintang ini yang disematkan. " +
    "Hanya di perangkat ini.");
  assert.equal(api.teksKonfirmasiGantiSematBerbintang(),
    minta.konfirmasi);
  // konfirmasi buat id yang bukan sematan sekarang tidak
  // pernah menulis
  const salahId = rencana(m, { sematanBarisId: "lama",
    sematan: sematanLama, konfirmasiUntukId: "lain" });
  assert.equal(salahId.kode, "perlu-konfirmasi");
  assert.equal(salahId.tulis, false);
  // disetujui + sematan masih sama: ganti beneran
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
  // asli hilang saat konfirmasi terbuka: ditolak, sematan
  // lama tidak dilepas (Freyr/Sobek)
  const hilang = rencana(null, { sematanBarisId: "lama",
    sematan: sematanLama, konfirmasiUntukId: "lama" });
  assert.equal(hilang.kode, "tidak-tersedia");
  assert.equal(hilang.tulis, false);
  assert.equal(hilang.sematanIdBaru, "lama");
  assert.equal(hilang.toast,
    "Pesan asli sudah tidak tersedia di perangkat ini, " +
    "jadi sematan tidak diubah.");
});

test("lepas sematan ini: termasuk asli hilang/sekali-lihat", () => {
  const sematanIni = { id: "m1", ts: 1, from: "pasangan",
    text: "halo" };
  for (const asli of [
    pesan("halo"), null,
    pesan("x", { deleted: true }),
    pesan("x", { sekaliLihat: true, imgId: "foto1" }),
    pesan("keterangan", { mediaDibersihkan: true }),
  ]) {
    const r = rencana(asli, { sematanBarisId: "m1",
      sematan: sematanIni,
      mediaBaris: true });
    assert.equal(r.kode, "lepas", JSON.stringify(asli));
    assert.equal(r.tulis, true);
    assert.equal(r.sematanBaru, null);
    assert.equal(r.sematanIdBaru, null);
  }
  // status baris basi: sinkron saja, tidak langsung lepas
  const basi = rencana(pesan("halo"),
    { sematanBarisId: null, sematan: sematanIni });
  assert.equal(basi.kode, "status-berubah");
  assert.equal(basi.tulis, false);
  assert.equal(basi.sematanIdBaru, "m1");
});

test("hilang/sekali-lihat/media hilang/bintang lepas: lama utuh", () => {
  const awal = pesan("versi lama di daftar berbintang");
  const sidikAwal = api.sidikBintangPencarian(awal);
  for (const lebih of [
    { asli: null }, { asli: pesan("x", { deleted: true }) },
    { asli: pesan("x", { system: true }) },
    { asli: awal, ruanganSama: false },
    { asli: pesan("lain", { id: "m2" }) },
  ]) {
    const r = rencana(lebih.asli, {
      sidikBaris: sidikAwal, sematanBarisId: "lama",
      sematan: sematanLama,
      ruanganSama: lebih.ruanganSama !== false,
      konfirmasiUntukId: "lama" });
    assert.equal(r.kode, "tidak-tersedia",
      JSON.stringify(lebih));
    assert.equal(r.tulis, false);
    assert.equal(r.sematanIdBaru, "lama");
    assert.equal(r.toast,
      "Pesan asli sudah tidak tersedia di perangkat ini, " +
      "jadi sematan tidak diubah.");
  }
  for (const asli of [
    pesan("x", { sekaliLihat: true, imgId: "foto1" }),
    pesan("x", { sekaliDengar: true, voice: true }),
    pesan("x", { sekaliBaca: true }),
  ]) {
    const r = rencana(asli, { sidikBaris: sidikAwal,
      sematanBarisId: "lama", sematan: sematanLama,
      konfirmasiUntukId: "lama" });
    assert.equal(r.kode, "sekali-lihat");
    assert.equal(r.tulis, false);
    assert.equal(r.sematanIdBaru, "lama");
    assert.equal(r.toast,
      "Pesan sekali-lihat, sekali dengar, atau sekali " +
      "baca tidak bisa disematkan.");
  }
  // media ada saat baris tampil lalu hilang: semat/ganti
  // batal; sudah dibersihkan sejak tampil tetap boleh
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
  assert.equal(rencana(bersih).kode, "semat");
  // bintang sudah dilepas di tab lain: tidak menyematkan
  // dari baris basi
  const lepasBintang = rencana(awal,
    { masihBerbintang: false });
  assert.equal(lepasBintang.kode, "tidak-berbintang");
  assert.equal(lepasBintang.tulis, false);
});

test("status berubah + pesan berubah: versi terakhir", () => {
  const m = pesan("halo");
  for (const [barisId, sematan, idBaru] of [
    [null, sematanLama, "lama"],
    ["lama", null, null],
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
  const awal = pesan("versi lama di daftar berbintang");
  const sidikAwal = api.sidikBintangPencarian(awal);
  const diedit = pesan("versi baru sesudah diedit",
    { editedAt: 1767052900000 });
  const semat = rencana(diedit, { sidikBaris: sidikAwal });
  assert.equal(semat.kode, "semat");
  assert.equal(semat.sematanBaru.text,
    "versi baru sesudah diedit");
  assert.equal(semat.toast,
    "Pesan berubah sejak daftar berbintang dibuka; " +
    "sematan diterapkan ke versi terakhir.");
  const lepas = rencana(diedit, { sidikBaris: sidikAwal,
    sematanBarisId: "m1",
    sematan: { id: "m1", ts: 1, from: "pasangan",
      text: "versi lama di daftar berbintang" } });
  assert.equal(lepas.kode, "lepas");
  assert.equal(lepas.toast,
    "Pesan berubah sejak daftar berbintang dibuka; " +
    "sematan dilepas dari versi terakhirnya.");
});

test("PIN terkunci: rencana diam, tidak menulis apa pun", () => {
  for (const lebih of [
    {}, { sematanBarisId: "m1",
      sematan: { id: "m1", ts: 1, from: "saya",
        text: "x" } },
    { sematanBarisId: "lama", sematan: sematanLama,
      konfirmasiUntukId: "lama" },
    { asli: null, sematanBarisId: "m1",
      sematan: { id: "m1", ts: 1, from: "saya",
        text: "x" } },
  ]) {
    const { asli, ...sisa } = lebih;
    const r = rencana(asli === undefined
      ? pesan("halo") : asli, { terkunci: true, ...sisa });
    assert.equal(r.kode, "terkunci");
    assert.equal(r.tulis, false);
    assert.equal(r.toast, null);
    assert.equal(r.konfirmasi, null);
  }
});

test("permukaan berbintang: urutan, konfirmasi, dialog tetap", () => {
  const bintang = potong("function renderStarred() {",
    '$("starredClearAll")');
  // urutan Hermes: Lepas bintang -> Sematkan/Ganti/Lepas
  // sematan -> Salin teks -> Salin tautan -> Salin kontak
  // -> Bagikan tautan -> Bagikan kontak -> Bagikan teks
  const urutan = ["row.append(del);",
    "if (sematBintang) row.append(sematBintang);",
    "if (salinTeksBintang) row.append(salinTeksBintang);",
    "if (salinBintang) row.append(salinBintang);",
    "if (salinKontakBintang) row.append(salinKontakBintang);",
    "if (bagikanBintang) row.append(bagikanBintang);",
    "if (kontakBintang) row.append(kontakBintang);",
    "if (bagikanTeksBintang) row.append(bagikanTeksBintang);"]
    .map((n) => bintang.indexOf(n));
  assert.ok(urutan.every((i) => i >= 0), urutan.join(","));
  assert.deepEqual(urutan, [...urutan].sort((a, b) => a - b));
  assert.ok(bintang.includes(
    'del.textContent = "★ Lepas bintang";'));
  const segmen = bintang.slice(
    bintang.indexOf("// Sematkan/Ganti sematan/Lepas sematan baris"),
    bintang.indexOf("let salinTeksBintang = null;"));
  // tampil per tampilSematBerbintang + PIN, label aksesibel
  // berbintang + aria-pressed, label nonaktif Sobek
  assert.ok(segmen.includes("tampilSematBerbintang("));
  assert.ok(segmen.includes("salinPesanTerkunciPin()"));
  assert.ok(segmen.includes(
    "labelAksesSematBerbintang(keadaanBintang)"));
  assert.ok(segmen.includes('"aria-pressed"'));
  assert.ok(segmen.includes(
    '"Pesan asli tidak tersedia di perangkat ini"'));
  assert.ok(segmen.includes('setAttribute("aria-disabled"'));
  // klik diam saat PIN terkunci/klik ganda, cari ulang
  // pesan asli + bintang + sematan per id di ruangan yang
  // sama di dalam Web Lock semat yang sama, PIN dicek
  // lagi di rencana dan tepat sebelum menulis
  assert.ok(segmen.includes(
    "if (sematBintangSibuk ||"));
  assert.ok(segmen.includes("asli: messages.get(x.id),"));
  assert.ok(segmen.includes(
    "ruanganSama: roomId === ruanganSematBintang,"));
  assert.ok(segmen.includes("sematan: loadPinned(),"));
  assert.ok(segmen.includes("masihBerbintang: loadStarred()"));
  assert.ok(segmen.includes(
    "terkunci: salinPesanTerkunciPin(),"));
  assert.ok(segmen.includes("buatCuplikan: starLabel,"));
  assert.ok(segmen.includes("navigator.locks.request("));
  assert.ok(segmen.includes(
    '"duan-semat:" + ruanganSematBintang'));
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
    "buatRencanaSematBintang(\n                  rencana.sematanIdBaru)"));
  const batal = segmen.slice(
    segmen.indexOf("if (!confirm(rencana.konfirmasi))"),
    segmen.indexOf("await denganKunciSematBintang",
      segmen.indexOf("if (!confirm(rencana.konfirmasi))")));
  assert.ok(batal.includes("sematBintang.focus();"));
  assert.ok(!batal.includes("toast("));
  // dialog tetap terbuka, gulir dipertahankan, render
  // ulang lalu fokus ke baris yang sama per id (Kvasir),
  // banner selaras, tidak menghubungi siapa pun
  assert.ok(segmen.includes("renderStarred(); render(); renderPinned();"));
  assert.ok(segmen.includes('$("starredDlg").scrollTop = gulir;'));
  assert.ok(segmen.includes(
    'querySelectorAll("[data-semat-berbintang]")'));
  assert.ok(segmen.includes(
    "el.dataset.sematBerbintang === x.id"));
  assert.ok(segmen.includes("tujuan.focus();"));
  for (const dilarang of ['$("starredDlg").close()',
      "sendSignal", "fetch(", "window.open",
      "navigator.share", "clipboard"]) {
    assert.ok(!segmen.includes(dilarang), dilarang);
  }
  // PIN mengunci menutup + membersihkan dialog berbintang
  const kunci = potong("function pinKunci() {",
    "function pinBukaLayar() {");
  assert.ok(kunci.includes(
    'if ($("starredDlg").open) $("starredDlg").close();'));
  assert.ok(kunci.includes(
    '$("starredList").replaceChildren();'));
  // catatan pengaturan + README menyebut permukaan ini
  assert.ok(html.includes(
    "Di daftar berbintang, tiap baris juga ada " +
    "Sematkan/Ganti sematan/Lepas sematan sesudah Lepas " +
    "bintang dan sebelum Salin teks pesan"));
  assert.ok(readme.includes(
    'on a starred-message row in the starred list, ' +
    'after "Lepas bintang" and before "Salin teks pesan"'));
  assert.ok(readme.includes(
    'inactive "Pesan asli tidak tersedia di perangkat ' +
    'ini" label'));
  assert.ok(readme.includes(
    "a view-once message that somehow reached the " +
    "starred list gets no pin button"));
  assert.ok(readme.includes(
    "focus returns to the button on the same row"));
});
