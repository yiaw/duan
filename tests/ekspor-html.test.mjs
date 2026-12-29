// Harness ekspor riwayat HTML (.html) lokal.
// Menjalankan potongan asli public/index.html di antara penanda
// RENTANG-EKSPOR, CETAK-RIWAYAT, EKSPOR-MD, EKSPOR-JSON,
// EKSPOR-CSV, dan EKSPOR-HTML, bukan salinan logikanya. Helper
// pesan lain distub seperlunya, pola sama seperti harness
// ekspor CSV.
// Jalan: node --test tests/ekspor-html.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
function potong(mulai, selesai) {
  const a = html.indexOf(mulai), b = html.indexOf(selesai);
  assert.ok(a >= 0 && b > a, "penanda tidak ketemu: " + mulai);
  return html.slice(a, b);
}
const kode = potong("/* FORMAT-TEKS-MULAI */", "/* FORMAT-TEKS-SELESAI */") +
  "\n" + potong("/* RENTANG-EKSPOR-MULAI */", "/* RENTANG-EKSPOR-SELESAI */") +
  "\n" + potong("/* CETAK-RIWAYAT-MULAI */", "/* CETAK-RIWAYAT-SELESAI */") +
  "\n" + potong("/* EKSPOR-MD-MULAI */", "/* EKSPOR-MD-SELESAI */") +
  "\n" + potong("/* EKSPOR-JSON-MULAI */", "/* EKSPOR-JSON-SELESAI */") +
  "\n" + potong("/* EKSPOR-CSV-MULAI */", "/* EKSPOR-CSV-SELESAI */") +
  "\n" + potong("/* EKSPOR-HTML-MULAI */", "/* EKSPOR-HTML-SELESAI */");
const api = new Function(
  "kontakSah", "lokasiSah", "labelTeruskan", "pollSah", "hitungSuara",
  "sanitasiNamaBerkas", "formatUkuranDokumen", "reaksiTampil",
  kode + `
  return { namaFileEksporRiwayat, berkasHtmlDuan,
    keputusanEksporHtml, rencanaEksporHtml, buatDokumenHtml,
    escapeHtml, EKSPOR_HTML_MAKS_BYTE, EKSPOR_HTML_JUDUL,
    EKSPOR_HTML_PERINGATAN };`)(
  (k) => (k && k.nama ? k : null),
  (l) => (l && Number.isFinite(l.lat) ? l : null),
  (m) => (Number(m?.forwarded) >= 2 ? "Diteruskan berkali-kali"
    : Number(m?.forwarded) === 1 ? "Diteruskan" : ""),
  (p) => (p && p.q && Array.isArray(p.options) ? p : null),
  (m) => ({ persen: m.poll.options.map(() => 50),
            counts: m.poll.options.map(() => 1) }),
  (n) => String(n).replace(/[<>:\"|?*]/g, "_"),
  (b) => Math.round(b / 1000) + " KB",
  (m) => (Array.isArray(m.reactions) ? m.reactions : []));

const OPSI = { clientId: "saya", namaSaya: "Aku", namaPasangan: "Dia",
  jumlahTerjadwal: 0, jumlahDraf: 0, zonaWaktu: "Asia/Jakarta" };
const pesan = (id, ts, extra = {}) =>
  ({ id, ts, from: "dia", text: "isi " + id, ...extra });
const dokumen = (arr, pilihan, kini, opsi = OPSI) =>
  api.buatDokumenHtml(api.rencanaEksporHtml(arr, pilihan, kini, opsi),
    { sekarang: kini, zonaWaktu: opsi.zonaWaktu,
      namaPasangan: opsi.namaPasangan });

test("escape suntikan: nama/isi/nama berkas jadi teks, nol skrip, tautan hanya https aman buatan sendiri", () => {
  const kini = new Date(2026, 11, 29, 17, 1).getTime();
  const jahat = '</title><script>alert(1)</script>' +
    '<svg onload=alert(2)><img src=x onerror=alert(3)>' +
    '"><a href="javascript:alert(4)">klik</a>' +
    " https://jahat.invalid/?a=1&b=2 'kutip'";
  const mentah = dokumen([
    pesan("a", kini, { text: jahat }),
    pesan("b", kini + 1, { text: "lampiran",
      fileName: "a&b'c.pdf", fileSize: 12345 }),
  ], "semua", kini, { ...OPSI, namaPasangan: jahat });
  // tampil persis sebagai tulisan yang di-escape
  assert.ok(mentah.includes("&lt;/title&gt;&lt;script&gt;alert(1)&lt;/script&gt;"));
  assert.ok(mentah.includes("&lt;svg onload=alert(2)&gt;"));
  assert.ok(mentah.includes("&quot;&gt;&lt;a href=&quot;javascript:alert(4)&quot;&gt;"));
  // alamat https eksplisit jadi tautan aman buatan
  // formatKeHtml sendiri; kutip sesudahnya tetap teks
  assert.ok(mentah.includes(
    '<a class="tautan-pesan" href="https://jahat.invalid/?a=1&amp;b=2" ' +
    'target="_blank" rel="noopener noreferrer" ' +
    'referrerpolicy="no-referrer"'),
    "tautan https eksplisit aman, href ter-escape");
  assert.ok(mentah.includes(">https://jahat.invalid/?a=1&amp;b=2</a> &#39;kutip&#39;"),
    "teks tautan tampil penuh, kutip di luar tautan");
  assert.ok(mentah.includes("a&amp;b&#39;c.pdf"), "nama berkas di-escape");
  // tidak ada yang bisa jalan / dimuat dari luar
  for (const dilarang of ["<script", "<svg", "<img",
    'href="javascript:', "src=\"", "@import", "url("])
    assert.ok(!mentah.toLowerCase().includes(dilarang),
      "dilarang muncul mentah: " + dilarang);
  // hanya tag dokumen yang dikenal yang boleh ada; markup
  // pesan tidak pernah jadi elemen atau atribut
  const tag = [...mentah.matchAll(/<\/?([a-z][a-z0-9]*)\b/gi)]
    .map((m) => m[1].toLowerCase());
  assert.deepEqual([...new Set(tag)].sort(),
    ["a", "article", "body", "div", "h1", "h2", "head", "header",
     "html", "main", "meta", "p", "strong", "style", "time",
     "title"]);
  assert.equal(api.escapeHtml(`&<>"'`), "&amp;&lt;&gt;&quot;&#39;");
});

test("kepala dokumen: judul generik, banner Syn, CSP, CSS sebaris mandiri", () => {
  const kini = new Date(2026, 11, 29, 17, 1).getTime();
  const mentah = dokumen([pesan("a", kini)], "semua", kini);
  assert.ok(mentah.startsWith("<!doctype html>\n<html lang=\"id\">"));
  assert.ok(mentah.includes('<meta charset="utf-8">'));
  assert.ok(mentah.includes("default-src 'none'"),
    "CSP default-src 'none' di awal berkas");
  assert.ok(mentah.indexOf("Content-Security-Policy") <
    mentah.indexOf("<title>"), "CSP sebelum judul/isi");
  assert.ok(mentah.includes("<title>Ekspor chat Duan</title>"),
    "judul generik tanpa nama pasangan");
  assert.ok(!mentah.includes("og:"), "tanpa meta pratinjau");
  assert.ok(!mentah.includes('name="description"'));
  assert.ok(mentah.includes(api.EKSPOR_HTML_PERINGATAN),
    "banner peringatan sama persis dengan dialog");
  assert.ok(mentah.includes("Nama pasangan: Dia"));
  assert.ok(mentah.includes("Rentang: semua riwayat tersimpan"));
  assert.ok(mentah.includes("Jumlah pesan: 1"));
  assert.ok(mentah.includes("tidak bisa diimpor balik"));
  // CSS Audumla: satu blok sebaris, HP + cetak
  assert.equal(mentah.split("<style>").length - 1, 1, "satu blok CSS");
  for (const css of ["max-width:42rem", "padding:1rem",
    "font-family:system-ui,sans-serif", "font-size:16px",
    "line-height:1.55", "prefers-color-scheme:dark",
    "@media print", "@page{margin:14mm}",
    "overflow-wrap:anywhere", "break-after:avoid",
    "break-inside:avoid"])
    assert.ok(mentah.includes(css), "CSS wajib: " + css);
  assert.ok(!/ style=/.test(mentah), "tanpa style inline per pesan");
});

test("penanda aman: sekali-lihat/media/lokasi/kontak/jajak, antre jujur", () => {
  const kini = Date.now();
  const rahasia = "RAHASIA-SEKALI-LIHAT";
  const mentah = dokumen([
    pesan("sl", kini + 0, { sekaliLihat: true, text: rahasia,
      fileName: rahasia + ".jpg", quote: { text: rahasia },
      reactions: [{ emoji: "🔥", from: "saya" }] }),
    pesan("sd", kini + 1, { sekaliDengar: true, voice: true, text: rahasia }),
    pesan("sb", kini + 2, { sekaliBaca: true, text: rahasia }),
    pesan("hapus", kini + 3, { deleted: true, text: rahasia }),
    pesan("lokasi", kini + 4, { text: "", lokasi: { lat: -6.9, lon: 106.9 } }),
    pesan("kontak", kini + 5, { text: "",
      kontak: { nama: "Budi", nomor: "081234", email: "b@x.invalid" } }),
    pesan("foto", kini + 6, { text: "keterangan foto", imgId: "IMGID" }),
    pesan("stiker", kini + 7, { text: "", sticker: true }),
    pesan("suara", kini + 8, { text: "", voice: true, dur: 42 }),
    pesan("jajak", kini + 9, { text: "", poll: { q: "Makan <apa>?",
      options: ["Nasi", "Mi"] } }),
    pesan("antre", kini + 10, { from: "saya", status: "antre" }),
    pesan("gagal", kini + 11, { from: "saya", status: "gagal" }),
  ], "semua", kini);
  for (const bocor of [rahasia, "-6.9", "106.9", "081234",
    "b@x.invalid", "Budi", "IMGID", "🔥"])
    assert.ok(!mentah.includes(bocor), "bocor: " + bocor);
  assert.ok(mentah.includes("[Foto sekali-lihat — isi tidak diekspor]"));
  assert.ok(mentah.includes("[Pesan suara sekali dengar — isi tidak diekspor]"));
  assert.ok(mentah.includes("[Pesan teks sekali lihat — isi tidak diekspor]"));
  assert.ok(mentah.includes("[Pesan dihapus]"));
  assert.ok(mentah.includes("[Lokasi]"));
  assert.ok(mentah.includes("[Kontak]"));
  assert.ok(mentah.includes("[Foto]"));
  assert.ok(mentah.includes("[Stiker]"));
  assert.ok(mentah.includes("[Pesan suara 0:42]"));
  // jajak tampil seperti di chat, tapi tetap teks escape
  assert.ok(mentah.includes("[Jajak pendapat: Makan &lt;apa&gt;?"));
  assert.ok(mentah.includes("Nasi 50% (1 suara)"));
  assert.ok(mentah.includes("[Belum terkirim]"),
    "antre jujur, bukan diklaim terkirim");
  assert.ok(mentah.includes("[gagal kirim]"));
});

test("rentang sama, kosong tanpa berkas, nama berkas sama, catatan 500", () => {
  const kini = new Date(2026, 11, 29, 17, 1).getTime();
  const arr = [
    pesan("lama", kini - 40 * 86400000),
    pesan("minggu", kini - 2 * 86400000),
    pesan("antre", kini - 1000, { from: "saya", status: "antre" }),
  ];
  const tujuh = dokumen(arr, "7", kini);
  assert.ok(tujuh.includes("isi minggu"));
  assert.ok(!tujuh.includes("isi lama"), "di luar rentang tidak ikut");
  assert.ok(!tujuh.includes("[Belum terkirim]"),
    "7 hari: antre keluar seperti ekspor lain");
  assert.ok(tujuh.includes("Tidak ikut diekspor: 1 pesan antre"),
    "antre yang dikecualikan disebut, tidak hilang diam-diam");
  const kosong = api.rencanaEksporHtml(
    [pesan("lama", kini - 40 * 86400000)], "7", kini, OPSI);
  assert.equal(api.keputusanEksporHtml(false, kosong), "kosong");
  assert.equal(api.namaFileEksporRiwayat(7, kini, "html"),
    "duan-ekspor-7hari-20261229.html");
  assert.equal(api.namaFileEksporRiwayat(0, kini, "html"),
    "duan-ekspor-semua-20261229.html");
  // terpotong 500 disebut persis di kepala dokumen
  const penuh = Array.from({ length: 500 }, (_, i) =>
    pesan("p" + i, kini - (500 - i) * 1000));
  assert.ok(dokumen(penuh, "semua", kini).includes(
    "500 pesan tersimpan terakhir di perangkat ini; " +
    "pesan lebih lama mungkin sudah terpotong"));
  assert.ok(!dokumen([pesan("a", kini)], "semua", kini).includes(
    "mungkin sudah terpotong"), "di bawah 500 tidak diklaim terpotong");
  // judul per hari + pengirim/jam/reaksi + banyak baris utuh
  const duaHari = dokumen([
    pesan("a", kini - 86400000, { text: "baris satu\nbaris dua" }),
    pesan("b", kini, { from: "saya",
      reactions: [{ emoji: "❤️", from: "dia" }] }),
  ], "semua", kini);
  assert.equal(duaHari.split("<h2>").length - 1, 2, "judul per hari");
  assert.ok(duaHari.includes("<strong>Dia</strong>"));
  assert.ok(duaHari.includes("<strong>Aku</strong>"));
  assert.ok(duaHari.includes("baris satu\nbaris dua"));
  assert.ok(duaHari.includes("Reaksi: ❤️ (pasangan)"));
});

test("batas 8 MiB dari byte UTF-8 final sesudah escape, tolak utuh", () => {
  const kini = Date.now();
  assert.equal(api.EKSPOR_HTML_MAKS_BYTE, 8 * 1024 * 1024);
  // & mengembang jadi &amp; (5 byte): hitungan awal lolos,
  // byte final melewati batas, jadi wajib ditolak utuh
  const mentah = dokumen([
    pesan("besar", kini, { text: "&".repeat(2000000) }),
  ], "semua", kini);
  assert.ok(Buffer.byteLength(mentah, "utf8") > api.EKSPOR_HTML_MAKS_BYTE,
    "byte final sesudah escape melewati 8 MiB");
  assert.ok(html.includes(
    "hasil .html lebih dari 8 MB, jadi tidak dibuat. " +
    "Pilih rentang lebih sempit ya."),
    "UI menolak utuh dan minta rentang lebih sempit");
  assert.ok(html.includes("new Blob([isi]).size > EKSPOR_HTML_MAKS_BYTE"),
    "ukuran dihitung dari berkas final");
});

test("PIN terkunci ditahan total, .html ditolak di impor termasuk ganti nama", () => {
  const kini = Date.now();
  const rencana = api.rencanaEksporHtml([pesan("a", kini)],
    "semua", kini, OPSI);
  assert.equal(api.keputusanEksporHtml(true, rencana), "terkunci");
  assert.equal(api.keputusanEksporHtml(false, rencana), "jalan");
  assert.equal(api.berkasHtmlDuan("duan-ekspor-semua-20261229.html"), true);
  assert.equal(api.berkasHtmlDuan("DUAN.HTM"), true);
  assert.equal(api.berkasHtmlDuan("duan-ekspor-semua-20261229.txt"), false);
  // diganti nama jadi .txt tetap dikenali dari isinya
  const mentah = dokumen([pesan("a", kini)], "semua", kini);
  assert.equal(api.berkasHtmlDuan("ganti.txt", mentah), true);
  assert.equal(api.berkasHtmlDuan("ganti.txt",
    "\uFEFF  <!DOCTYPE HTML><html></html>"), true);
  assert.equal(api.berkasHtmlDuan("ganti.txt",
    "<html><body>halo</body></html>"), true);
  // .txt sah yang pesannya berisi <html> tidak tertolak:
  // header ekspor .txt selalu di awal berkas
  assert.equal(api.berkasHtmlDuan("asli.txt",
    "Riwayat chat Duan — tidak terenkripsi — rentang semua\n" +
    "[2026-12-29 17.01] Dia: lihat <html> ini"), false);
  // kabel UI di halaman asli: urutan .txt, .md, .json, .csv, .html
  assert.ok(html.includes(
    'id="exportChatBtn">Ekspor riwayat chat (.txt / .md / .json / .csv / .html)<'));
  const urutan = ["txt", "md", "json", "csv", "html"].map((f) =>
    html.indexOf('name="exportFormat" value="' + f + '"'));
  assert.ok(urutan.every((i) => i >= 0));
  assert.deepEqual([...urutan].sort((a, b) => a - b), urutan,
    "urutan format .txt, .md, .json, .csv, .html");
  assert.ok(html.includes('name="exportFormat" value="txt" checked'),
    "bawaan tetap .txt");
  assert.ok(html.includes(
    "HTML (.html) — satu berkas untuk dibaca/dicetak di peramban, tidak bisa diimpor"));
  assert.ok(html.includes(api.EKSPOR_HTML_PERINGATAN),
    "peringatan Syn persis di dialog ekspor");
  assert.ok(html.includes(
    "Berkas JSON (.json), CSV (.csv), dan HTML (.html) ini juga tidak bisa diimpor balik ke Duan."));
  assert.ok(html.includes(
    "Berkas ini bukan ekspor .txt Duan, jadi tidak bisa diimpor. " +
    "Ekspor HTML hanya untuk dibaca/dicetak; untuk impor pakai berkas .txt."),
    "teks galat impor Ullr persis");
  assert.ok(html.includes(
    "Berkas .csv tidak bisa diimpor. Pilih berkas ekspor .txt Duan."),
    "penolakan .csv tetap ada");
  assert.ok(html.includes('accept=".txt,text/plain"'),
    "pemilih impor tetap .txt saja");
  assert.ok(html.includes("PIN terkunci, ekspor tidak bisa dipakai"));
  assert.ok(html.includes('"Ekspor .html"'), "label tombol mengikuti format");
});
