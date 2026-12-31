// Harness Lihat di percakapan dari baris hasil pencarian
// dan baris daftar pesan berbintang. Menjalankan potongan
// asli public/index.html: LIHAT-PERCAKAPAN (label, aturan
// boleh, rencana murni, batas render), bukan salinan
// logikanya. Permukaan tombol/dialog/PIN dicek dari teks
// halaman dan README.
// Jalan: node --test tests/lihat-percakapan.test.mjs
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
const kode = potong("/* LIHAT-PERCAKAPAN-MULAI */",
  "/* LIHAT-PERCAKAPAN-SELESAI */");
const api = new Function(kode + `
  return { labelTampilLihatPercakapan,
    labelAksesLihatPercakapan, bolehLihatPercakapan,
    rencanaLihatPercakapan, batasRenderLihatPercakapan };`)();

const pesan = (text, lebih = {}) => ({
  id: "m1", from: "pasangan", ts: 1767052800000, text,
  ...lebih,
});
const rencana = (asli, lebih = {}) =>
  api.rencanaLihatPercakapan({
    id: "m1", asli, ruanganSama: true,
    terkunci: false, ...lebih,
  });

test("label tampil + akses per sumber", () => {
  assert.equal(api.labelTampilLihatPercakapan(),
    "Lihat di percakapan");
  assert.equal(api.labelAksesLihatPercakapan("berbintang"),
    "Lihat pesan berbintang ini di percakapan");
  assert.equal(api.labelAksesLihatPercakapan("pencarian"),
    "Lihat hasil pencarian ini di percakapan");
});

test("boleh tampil: teks/media/antre boleh, sisanya tidak", () => {
  for (const m of [
    pesan("halo"),
    pesan("keterangan foto", { imgId: "foto1" }),
    pesan("keterangan berkas",
      { fileName: "a.pdf", fileSize: 10, imgId: "f1" }),
    pesan("", { sticker: "🙂" }),
    pesan("belum terkirim", { status: "antre" }),
    pesan("lagi kirim", { status: "mengirim" }),
  ]) assert.equal(api.bolehLihatPercakapan(m, false),
    true, JSON.stringify(m));
  for (const m of [
    pesan("x", { sekaliLihat: true, imgId: "foto1" }),
    pesan("x", { sekaliDengar: true, voice: true }),
    pesan("x", { sekaliBaca: true }),
    pesan("x", { deleted: true }),
    pesan("x", { system: true }),
    pesan("x", { status: "terjadwal" }),
    pesan("x", { id: "" }),
    null, undefined, {},
  ]) assert.equal(api.bolehLihatPercakapan(m, false),
    false, JSON.stringify(m));
  // PIN terkunci tidak pernah tampil
  assert.equal(api.bolehLihatPercakapan(pesan("halo"), true),
    false);
});

test("rencana: lompat hanya pesan asli yang masih ada", () => {
  const ok = rencana(pesan("halo"));
  assert.equal(ok.kode, "lompat");
  assert.equal(ok.lompat, true);
  assert.equal(ok.toast, null);
  // media biasa + antre tetap lompat
  assert.equal(rencana(pesan("foto", { imgId: "f" })).kode,
    "lompat");
  assert.equal(rencana(pesan("antre",
    { status: "antre" })).kode, "lompat");
  // hilang/terhapus/ruangan beda/id beda: toast jujur,
  // cuplikan tidak dipakai
  for (const lebih of [
    { asli: null },
    { asli: pesan("x", { deleted: true }) },
    { asli: pesan("x", { system: true }) },
    { asli: pesan("x", { status: "terjadwal" }) },
    { asli: pesan("x", { id: "lain" }) },
    { asli: pesan("halo"), ruanganSama: false },
  ]) {
    const r = rencana(lebih.asli, {
      ruanganSama: lebih.ruanganSama !== false });
    assert.equal(r.kode, "tidak-tersedia");
    assert.equal(r.lompat, false);
    assert.equal(r.toast,
      "Pesan asli sudah tidak tersedia di perangkat " +
      "ini, jadi tidak bisa dilihat di percakapan. " +
      "Cuplikannya tidak dipakai.");
  }
  // berubah jadi sekali-lihat sesudah baris tampil
  for (const asli of [
    pesan("x", { sekaliLihat: true, imgId: "foto1" }),
    pesan("x", { sekaliDengar: true, voice: true }),
    pesan("x", { sekaliBaca: true }),
  ]) {
    const r = rencana(asli);
    assert.equal(r.kode, "sekali-lihat");
    assert.equal(r.lompat, false);
    assert.equal(r.toast,
      "Pesan sekali lihat tidak bisa dibuka dari sini.");
  }
  // PIN terkunci: diam, didahulukan semua
  const kunci = rencana(null, { terkunci: true });
  assert.equal(kunci.kode, "terkunci");
  assert.equal(kunci.lompat, false);
  assert.equal(kunci.toast, null);
});

test("batas render: pesan lama ikut ter-render", () => {
  // pesan terbaru: tampilan biasa 30
  assert.equal(api.batasRenderLihatPercakapan(100, 99), 30);
  assert.equal(api.batasRenderLihatPercakapan(20, 19), 30);
  // pesan lama: tujuan + 10 konteks sesudahnya
  assert.equal(api.batasRenderLihatPercakapan(100, 0), 110);
  assert.equal(api.batasRenderLihatPercakapan(100, 50), 60);
  assert.equal(api.batasRenderLihatPercakapan(31, 0), 41);
  for (const [total, idx] of [[0, 0], [100, -1], [100, 100],
      [100, 1.5], ["100", 0], [100, null]])
    assert.equal(api.batasRenderLihatPercakapan(total, idx),
      null, total + "/" + idx);
});

test("permukaan pencarian + berbintang: urutan dan jalur", () => {
  // jalur bersama: cari ulang per id, rencana memutuskan,
  // ditolak dialog tetap terbuka, berhasil dialog ditutup
  // + gulir tengah + sorot, tanpa kirim apa pun keluar
  const jalur = potong(
    "function lompatLihatPercakapan(id, sumber, ruangan) {",
    "// Daftar tautan buat permukaan cuplikan");
  assert.ok(jalur.includes("rencanaLihatPercakapan({"));
  assert.ok(jalur.includes("asli: messages.get(id),"));
  assert.ok(jalur.includes("ruanganSama: roomId === ruangan,"));
  assert.ok(jalur.includes(
    "terkunci: salinPesanTerkunciPin(),"));
  assert.ok(jalur.includes("if (rencana.toast) toast(rencana.toast);"));
  assert.ok(jalur.includes('sumber === "berbintang"'));
  assert.ok(jalur.includes("if (dlg.open) dlg.close();"));
  assert.ok(jalur.includes(
    "batasRenderLihatPercakapan(all.length, idx)"));
  assert.ok(jalur.includes("renderLimit = batas;"));
  assert.ok(jalur.includes(
    'el.scrollIntoView({ block: "center" });'));
  assert.ok(jalur.includes('"var(--accent-soft)"'));
  for (const dilarang of ["sendSignal", "fetch(",
      "window.open", "navigator.share", "clipboard",
      "saveStarred", "localStorage.setItem"])
    assert.ok(!jalur.includes(dilarang), dilarang);

  // berbintang: tombol eksplisit sesudah cuplikan, sebelum
  // Lepas bintang; tampil hanya bila boleh + PIN terbuka
  const daftar = potong("function renderStarred() {",
    '$("starredClearAll").addEventListener("click"');
  const segBintang = daftar.slice(
    daftar.indexOf("// Lihat di percakapan baris berbintang"),
    daftar.indexOf("// Sematkan/Ganti sematan/Lepas sematan baris"));
  assert.ok(segBintang.includes("bolehLihatPercakapan("));
  assert.ok(segBintang.includes("salinPesanTerkunciPin()"));
  assert.ok(segBintang.includes(
    "labelTampilLihatPercakapan()"));
  assert.ok(segBintang.includes(
    'labelAksesLihatPercakapan("berbintang")'));
  assert.ok(segBintang.includes(
    'lompatLihatPercakapan(x.id, "berbintang",'));
  assert.ok(!daftar.includes('lihat.textContent = "Lihat";'));
  const urutanBintang = ["row.append(b);",
    "if (lihat) row.append(lihat);", "row.append(del);"]
    .map((n) => daftar.indexOf(n));
  assert.ok(urutanBintang.every((i) => i >= 0));
  assert.deepEqual(urutanBintang,
    [...urutanBintang].sort((a, b) => a - b));

  // pencarian: klik baris + tombol eksplisit jalur sama,
  // tombol sesudah baris hasil sebelum Bintangi
  const cari = potong("function runSearch() {",
    "/* ---------- halaman riwayat panggilan");
  const segCari = cari.slice(
    cari.indexOf("// Lihat di percakapan hasil pencarian"),
    cari.indexOf("// Bintangi/Lepas bintang hasil pencarian"));
  assert.ok(segCari.includes("bolehLihatPercakapan("));
  assert.ok(segCari.includes("salinPesanTerkunciPin()"));
  assert.ok(segCari.includes(
    "labelTampilLihatPercakapan()"));
  assert.ok(segCari.includes(
    'labelAksesLihatPercakapan("pencarian")'));
  assert.ok(segCari.includes(
    'lompatLihatPercakapan(m.id, "pencarian",'));
  assert.ok(cari.includes(
    "lompatLihatPercakapan(m.id, \"pencarian\","));
  const urutanCari = ["barisHasil.append(b);",
    "barisHasil.append(lihatCari);",
    "barisHasil.append(bintangCari);"]
    .map((n) => cari.indexOf(n));
  assert.ok(urutanCari.every((i) => i >= 0),
    urutanCari.join(","));
  assert.deepEqual(urutanCari,
    [...urutanCari].sort((a, b) => a - b));

  // catatan pengaturan + README menyebut permukaan ini
  assert.ok(html.includes(
    "Baris daftar berbintang dan baris hasil pencarian " +
    "juga ada tombol Lihat di percakapan sesudah " +
    "cuplikannya, sebelum Lepas bintang/Bintangi"));
  assert.ok(html.includes(
    "cuplikannya tidak dipakai buat lompat"));
  assert.ok(readme.includes(
    'A "Lihat di percakapan" (view in conversation) ' +
    "button also appears on a starred-message row and " +
    "on a chat-search result row"));
  assert.ok(readme.includes(
    "never the starred or search snippet, so a message " +
    "that is gone, deleted, or has become view-once is " +
    "refused honestly with the dialog left open"));
  assert.ok(readme.includes(
    "Viewing in conversation is local only, changes " +
    "neither the message nor its star"));
});
