// Harness ekspor riwayat Markdown (.md) lokal.
// Menjalankan potongan asli public/index.html di antara penanda
// RENTANG-EKSPOR, CETAK-RIWAYAT, dan EKSPOR-MD, bukan salinan
// logikanya. Helper pesan lain distub seperlunya, pola sama
// seperti harness cetak riwayat.
// Jalan: node --test tests/ekspor-markdown.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
function potong(mulai, selesai) {
  const a = html.indexOf(mulai), b = html.indexOf(selesai);
  assert.ok(a >= 0 && b > a, "penanda tidak ketemu: " + mulai);
  return html.slice(a, b);
}
const kode = potong("/* RENTANG-EKSPOR-MULAI */", "/* RENTANG-EKSPOR-SELESAI */") +
  "\n" + potong("/* CETAK-RIWAYAT-MULAI */", "/* CETAK-RIWAYAT-SELESAI */") +
  "\n" + potong("/* EKSPOR-MD-MULAI */", "/* EKSPOR-MD-SELESAI */");
const api = new Function(
  "kontakSah", "lokasiSah", "labelTeruskan", "pollSah", "hitungSuara",
  "sanitasiNamaBerkas", "formatUkuranDokumen", "reaksiTampil",
  kode + `
  return { escapeMdInline, escapeMdBlok, namaFileEksporRiwayat,
    berkasMdDuan, keputusanEksporMd, buatDokumenMd, rencanaCetak };`)(
  (k) => (k && k.nama ? k : null),
  (l) => (l && Number.isFinite(l.lat) ? l : null),
  (m) => (Number(m?.forwarded) >= 2 ? "Diteruskan berkali-kali"
    : Number(m?.forwarded) === 1 ? "Diteruskan" : ""),
  (p) => (p && p.q && Array.isArray(p.options) ? p : null),
  (m) => ({ persen: m.poll.options.map(() => 50),
            counts: m.poll.options.map(() => 1) }),
  (n) => String(n).replace(/[<>:"|?*]/g, "_"),
  (b) => Math.round(b / 1000) + " KB",
  (m) => (Array.isArray(m.reactions) ? m.reactions : []));

const OPSI = { clientId: "saya", namaSaya: "Aku", namaPasangan: "Dia",
  idBintang: new Set(), idSemat: null, zonaWaktu: "Asia/Jakarta",
  jumlahTerjadwal: 0, jumlahDraf: 0 };
const pesan = (id, ts, extra = {}) =>
  ({ id, ts, from: "dia", text: "isi " + id, ...extra });
const dokumen = (arr, pilihan, kini, opsi = OPSI) =>
  api.buatDokumenMd(api.rencanaCetak(arr, pilihan, kini, opsi),
    { sekarang: kini, zonaWaktu: "Asia/Jakarta" });

test("escape thor: judul/tautan/gambar/HTML/kutipan/daftar/kode/tabel netral", () => {
  const kasus = [
    ["# judul", "\\# judul"],
    ["## judul dua", "\\## judul dua"],
    ["> kutipan", "\\> kutipan"],
    ["- daftar", "\\- daftar"],
    ["+ daftar", "\\+ daftar"],
    ["1. daftar", "1\\. daftar"],
    ["2) daftar", "2\\) daftar"],
    ["``` kode", "\\`\\`\\` kode"],
    ["~~~ kode", "\\~\\~\\~ kode"],
    ["---", "\\---"],
    ["===", "\\==="],
    ["[teks](https://jahat.invalid)", "\\[teks\\](https\\://jahat.invalid)"],
    ["![gambar](https://jahat.invalid/x.png)",
      "!\\[gambar\\](https\\://jahat.invalid/x.png)"],
    ["<script>alert(1)</script>", "\\<script>alert(1)\\</script>"],
    ["**tebal** dan _miring_ dan ~~coret~~",
      "\\*\\*tebal\\*\\* dan \\_miring\\_ dan \\~\\~coret\\~\\~"],
    ["a | b", "a \\| b"],
    ["https://contoh.invalid/a", "https\\://contoh.invalid/a"],
    ["www.contoh.invalid", "www\\.contoh.invalid"],
    ["nama@contoh.invalid", "nama\\@contoh.invalid"],
    ["&copy; &amp;", "\\&copy; \\&amp;"],
    // escape bawaan pesan tidak dobel atau hilang
    ["\\*bukan miring\\*", "\\\\\\*bukan miring\\\\\\*"],
    ["biasa saja, halo! apa kabar? 😀", "biasa saja, halo! apa kabar? 😀"],
  ];
  for (const [masuk, harap] of kasus)
    assert.equal(api.escapeMdBlok(masuk), harap, masuk);
  // nama di dalam tebal tidak bisa memecah kepala pesan
  assert.equal(api.escapeMdInline("**tebal** [nama]"),
    "\\*\\*tebal\\*\\* \\[nama\\]");
  assert.equal(api.escapeMdInline("a_b*c"), "a\\_b\\*c");
  // banyak baris: tiap baris di-escape, baris kosong tetap kosong
  assert.equal(api.escapeMdBlok("satu\r\n# dua\n\n- tiga"),
    "satu\n\\# dua\n\n\\- tiga");
});

test("struktur dokumen: judul, kepala jujur, judul per hari, nama+jam tebal", () => {
  const a = new Date(2026, 11, 28, 23, 59).getTime();
  const b = new Date(2026, 11, 29, 0, 1).getTime();
  const kini = new Date(2026, 11, 29, 14, 1).getTime();
  const md = dokumen([
    pesan("a", a, { text: "baris satu\nbaris dua" }),
    pesan("b", b, { from: "saya", text: "balasan",
      reactions: [{ emoji: "❤️", from: "dia" }] }),
  ], "semua", kini, { ...OPSI, namaPasangan: "**Dia**" });
  assert.ok(md.startsWith("# Duan — riwayat chat\n"));
  assert.ok(md.includes("> Berkas Markdown (.md) ini tidak terenkripsi."));
  assert.ok(md.includes("maksimal 500 pesan"));
  assert.ok(md.includes("tidak bisa diimpor balik"));
  assert.ok(md.includes("Rentang: semua riwayat tersimpan"));
  assert.ok(md.includes("Jumlah pesan: 2."));
  assert.ok(md.includes("Asia/Jakarta"));
  assert.equal((md.match(/^## /gm) || []).length, 2, "judul per hari");
  assert.ok(md.includes("**\\*\\*Dia\\*\\* · 23.59**  \nbaris satu  \nbaris dua"),
    "nama escape, jam tebal, isi banyak baris apa adanya");
  assert.ok(md.includes("**Aku · 00.01**  \nbalasan"));
  assert.ok(md.includes("_Reaksi: ❤️ (pasangan)_"),
    "reaksi menempel di bawah induknya");
  assert.ok(md.endsWith("\n"));
});

test("rentang 7/30/semua sama saringan ekspor, antre/terjadwal aturan sama", () => {
  const kini = new Date(2026, 11, 29, 14, 1).getTime();
  const arr = [
    pesan("lama", kini - 40 * 86400000),
    pesan("minggu", kini - 2 * 86400000),
    pesan("antre", kini - 1000, { from: "saya", status: "antre" }),
    pesan("jadwal", kini - 500, { from: "saya", status: "terjadwal" }),
  ];
  const md7 = dokumen(arr, "7", kini, { ...OPSI, jumlahTerjadwal: 1 });
  assert.ok(md7.includes("isi minggu"));
  assert.ok(!md7.includes("isi lama") && !md7.includes("isi antre") &&
    !md7.includes("isi jadwal"), "7 hari: antre/terjadwal tidak masuk");
  assert.ok(md7.includes("Rentang: 7 hari terakhir"));
  assert.ok(md7.includes("Tidak ikut diekspor: 1 pesan antre belum terkirim dan 1 pesan terjadwal."),
    "yang dikecualikan disebut, tidak hilang diam-diam");
  const mdSemua = dokumen(arr, "semua", kini);
  assert.ok(mdSemua.includes("isi lama") && mdSemua.includes("isi antre"));
  assert.ok(mdSemua.includes("\\[belum terkirim\\]"),
    "semua: antre ikut dengan penanda belum terkirim");
  // kosong: keputusan kosong, UI tidak membuat file
  const kosong = api.rencanaCetak([pesan("lama", kini - 40 * 86400000)],
    "7", kini, OPSI);
  assert.equal(api.keputusanEksporMd(false, kosong), "kosong");
});

test("sekali-lihat dan media aman sama cetak/.txt, tanpa bocor", () => {
  const kini = Date.now();
  const rahasia = "RAHASIA-SEKALI-LIHAT";
  const md = dokumen([
    pesan("sl", kini, { sekaliLihat: true, text: rahasia,
      fileName: rahasia + ".jpg", quote: { text: rahasia },
      reactions: [{ emoji: "🔥", from: "saya" }] }),
    pesan("sb", kini, { sekaliBaca: true, text: rahasia }),
    pesan("hapus", kini, { deleted: true, text: rahasia }),
    pesan("lokasi", kini, { text: "", lokasi: { lat: -6.9, lon: 106.9 } }),
    pesan("kontak", kini, { text: "", kontak: { nama: "Budi", nomor: "081234" } }),
    pesan("suara", kini, { text: "", voice: true, dur: 42 }),
    pesan("stiker", kini, { text: "", sticker: "🔥" }),
    pesan("foto", kini, { text: "keterangan", imgId: "x" }),
    pesan("jajak", kini, { text: "", poll: { q: "Makan apa?",
      options: ["Nasi", "Mi"] } }),
  ], "semua", kini);
  assert.ok(!md.includes(rahasia), "isi sekali-lihat/terhapus bocor");
  assert.ok(!md.includes("-6.9") && !md.includes("106.9"), "koordinat bocor");
  assert.ok(!md.includes("081234"), "nomor kontak bocor");
  assert.ok(md.includes("\\[Sekali-lihat — isi tidak dicetak\\]"));
  assert.ok(md.includes("\\[Pesan dihapus\\]"));
  assert.ok(md.includes("\\[Lokasi\\]") && md.includes("\\[Kontak\\]"));
  assert.ok(md.includes("\\[Pesan suara 0:42\\]"));
  assert.ok(md.includes("\\[Stiker\\]") && md.includes("\\[Foto\\]"));
  assert.ok(md.includes("Makan apa?"), "jajak: pertanyaan ikut");
  assert.ok(!md.includes("_Reaksi:"), "reaksi sekali-lihat tidak ikut");
});

test("500 pesan: kepala terpotong jujur, jumlah aktual", () => {
  const kini = new Date(2026, 11, 29, 14, 1).getTime();
  const arr = Array.from({ length: 501 }, (_, i) =>
    pesan("m" + i, kini - (501 - i) * 1000));
  const md = dokumen(arr, "semua", kini);
  assert.ok(md.includes("Jumlah pesan: 500."));
  assert.ok(md.includes("menyimpan tepat 500 pesan"));
  assert.ok(!md.includes("isi m0\n"), "pesan tertua di luar 500 tidak ikut");
  assert.ok(!/seluruh riwayat/i.test(md), "tidak klaim seluruh");
});

test("nama file pola .txt dengan .md dan rentang tercantum", () => {
  const kini = new Date(2026, 11, 29, 14, 1).getTime();
  assert.equal(api.namaFileEksporRiwayat(7, kini, "md"),
    "duan-ekspor-7hari-20261229.md");
  assert.equal(api.namaFileEksporRiwayat(30, kini, "md"),
    "duan-ekspor-30hari-20261229.md");
  assert.equal(api.namaFileEksporRiwayat(0, kini, "md"),
    "duan-ekspor-semua-20261229.md");
  assert.equal(api.namaFileEksporRiwayat(7, kini, "txt"),
    "duan-ekspor-7hari-20261229.txt", "pola .txt tidak berubah");
});

test("PIN terkunci ditahan total, .md ditolak di impor", () => {
  const kini = Date.now();
  const rencana = api.rencanaCetak([pesan("a", kini)], "semua", kini, OPSI);
  assert.equal(api.keputusanEksporMd(true, rencana), "terkunci");
  assert.equal(api.keputusanEksporMd(false, rencana), "jalan");
  assert.equal(api.berkasMdDuan("duan-ekspor-semua-20261229.md"), true);
  assert.equal(api.berkasMdDuan("DUAN.MD"), true);
  assert.equal(api.berkasMdDuan("ekspor.txt.md"), true);
  assert.equal(api.berkasMdDuan("duan-ekspor-semua-20261229.txt"), false);
  // .md diganti nama jadi .txt tetap dikenali dari judulnya
  assert.equal(api.berkasMdDuan("ganti.txt",
    "# Duan — riwayat chat\n\n> Diekspor ..."), true);
  assert.equal(api.berkasMdDuan("asli.txt",
    "Riwayat chat Duan — tidak terenkripsi"), false);
  // kabel UI di halaman asli
  assert.ok(html.includes('id="exportChatBtn">Ekspor riwayat chat (.txt / .md / .json / .csv / .html)<'));
  assert.ok(html.includes('name="exportFormat" value="txt" checked'),
    "bawaan tetap .txt");
  assert.ok(html.includes('name="exportFormat" value="md"'));
  assert.ok(html.includes("tidak bisa diimpor balik"));
  assert.ok(html.includes('id="exportJalan">Ekspor .txt<'));
  assert.ok(html.includes("Berkas .md tidak bisa diimpor. Pilih berkas ekspor .txt Duan."));
  assert.ok(html.includes('accept=".txt,text/plain"'),
    "pemilih impor tetap .txt saja");
  assert.ok(html.includes("PIN terkunci, ekspor tidak bisa dipakai"));
});
