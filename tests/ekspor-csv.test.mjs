// Harness ekspor riwayat CSV (.csv) lokal.
// Menjalankan potongan asli public/index.html di antara penanda
// RENTANG-EKSPOR, CETAK-RIWAYAT, EKSPOR-MD, EKSPOR-JSON, dan
// EKSPOR-CSV, bukan salinan logikanya. Helper pesan lain
// distub seperlunya, pola sama seperti harness ekspor JSON.
// Jalan: node --test tests/ekspor-csv.test.mjs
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
  "\n" + potong("/* EKSPOR-MD-MULAI */", "/* EKSPOR-MD-SELESAI */") +
  "\n" + potong("/* EKSPOR-JSON-MULAI */", "/* EKSPOR-JSON-SELESAI */") +
  "\n" + potong("/* EKSPOR-CSV-MULAI */", "/* EKSPOR-CSV-SELESAI */");
const api = new Function(
  "kontakSah", "lokasiSah", "labelTeruskan", "pollSah", "hitungSuara",
  "sanitasiNamaBerkas", "formatUkuranDokumen", "reaksiTampil",
  kode + `
  return { namaFileEksporRiwayat, berkasCsvDuan, keputusanEksporCsv,
    rencanaEksporCsv, buatDokumenCsv, selCsv, EKSPOR_CSV_KOLOM,
    EKSPOR_CSV_MAKS_BYTE };`)(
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
  jumlahTerjadwal: 0, jumlahDraf: 0 };
const pesan = (id, ts, extra = {}) =>
  ({ id, ts, from: "dia", text: "isi " + id, ...extra });
const dokumen = (arr, pilihan, kini, opsi = OPSI) =>
  api.buatDokumenCsv(api.rencanaEksporCsv(arr, pilihan, kini, opsi));

// Parser CSV RFC 4180 kecil buat membuktikan round-trip:
// koma, kutip ganda, dan CRLF di dalam sel berkutip.
function parseCsv(teks) {
  const t = teks.replace(/^\uFEFF/, "");
  const baris = [];
  let sel = "", kini = [], dalamKutip = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (dalamKutip) {
      if (c === '"' && t[i + 1] === '"') { sel += '"'; i++; }
      else if (c === '"') dalamKutip = false;
      else sel += c;
    } else if (c === '"' && sel === "") dalamKutip = true;
    else if (c === ",") { kini.push(sel); sel = ""; }
    else if (c === "\r" && t[i + 1] === "\n") {
      kini.push(sel); sel = ""; baris.push(kini); kini = []; i++;
    } else sel += c;
  }
  if (sel !== "" || kini.length) { kini.push(sel); baris.push(kini); }
  return baris;
}

test("kolom allowlist persis lima, BOM, CRLF, satu baris per pesan", () => {
  const kini = new Date(2026, 11, 29, 15, 1).getTime();
  const mentah = dokumen([
    pesan("a", kini - 1000, { roomId: "RUANG-RAHASIA", token: "TOKEN" }),
    pesan("b", kini, { from: "saya",
      reactions: [{ emoji: "❤️", from: "dia" }] }),
  ], "semua", kini);
  assert.ok(mentah.startsWith("\uFEFF"), "wajib BOM UTF-8");
  assert.equal(Buffer.from(mentah, "utf8").subarray(0, 3).toString("hex"),
    "efbbbf", "BOM jadi byte EF BB BF");
  assert.ok(mentah.endsWith("\r\n"), "baris terakhir CRLF");
  assert.ok(!/(?<!\r)\n/.test(mentah), "tidak ada LF telanjang");
  const baris = parseCsv(mentah);
  assert.deepEqual(baris[0],
    ["waktu_iso", "pengirim", "jenis", "isi", "penanda_media"]);
  assert.deepEqual(api.EKSPOR_CSV_KOLOM, baris[0]);
  assert.equal(baris.length, 3, "kepala + 2 pesan, tidak lebih");
  for (const b of baris) assert.equal(b.length, 5, "persis lima kolom");
  assert.equal(baris[1][0], new Date(kini - 1000).toISOString());
  assert.deepEqual(baris[1].slice(1), ["Dia", "teks", "isi a", ""]);
  assert.equal(baris[2][1], "Aku");
  assert.ok(baris[2][4].includes("❤️"), "reaksi boleh di penanda");
  assert.ok(baris[2][4].includes("(pasangan)"));
  for (const bocor of ["RUANG-RAHASIA", "TOKEN"])
    assert.ok(!mentah.includes(bocor), "bocor: " + bocor);
});

test("quoting RFC4180: koma, kutip, baris baru, spasi tepi aman", () => {
  const kini = Date.now();
  const isi = 'satu, dua "kutip"\r\nbaris\rbaru\nlagi, "selesai"';
  const mentah = dokumen([
    pesan("a", kini, { text: isi }),
    pesan("b", kini + 1, { text: "  spasi tepi  " }),
  ], "semua", kini, { ...OPSI, namaPasangan: "Dia, S.Pd" });
  assert.ok(mentah.includes('""kutip""'), "kutip digandakan");
  const baris = parseCsv(mentah);
  assert.equal(baris.length, 3, "baris baru di isi bukan baris baru CSV");
  assert.equal(baris[1][3], isi, "isi round-trip sama persis");
  assert.equal(baris[1][1], "Dia, S.Pd", "nama berkoma utuh");
  assert.equal(baris[2][3], "  spasi tepi  ");
});

test("injeksi rumus: = + - @ sesudah spasi/tab/CR awal diapostrof", () => {
  for (const jahat of ["=SUM(A1:A9)", "+2+2", "-2+3", "@SUM(1)",
    "  =cmd", "\t+cmd", "\r-cmd", " \t @cmd"])
    assert.equal(parseCsv(api.selCsv(jahat) + "\r\n")[0][0],
      "'" + jahat, "wajib apostrof: " + JSON.stringify(jahat));
  // teks biasa dan penanda di tengah tidak diubah
  assert.equal(api.selCsv("halo = dunia"), "halo = dunia");
  assert.equal(api.selCsv("[foto]"), "[foto]");
  const kini = Date.now();
  const mentah = dokumen([
    pesan("a", kini, { text: '=HYPERLINK("http://jahat.invalid","klik")' }),
  ], "semua", kini, { ...OPSI, namaPasangan: "=Dia" });
  const baris = parseCsv(mentah);
  assert.equal(baris[1][1], "'=Dia", "pengirim pun sel teks");
  assert.ok(baris[1][3].startsWith("'=HYPERLINK"));
});

test("sekali-lihat/media/lokasi/kontak/jajak hanya penanda generik", () => {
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
    pesan("suara", kini + 6, { text: "", voice: true, dur: 42 }),
    pesan("foto", kini + 7, { text: "keterangan foto", imgId: "IMGID" }),
    pesan("berkas", kini + 8, { text: "caption berkas",
      fileName: "rahasia.pdf", fileSize: 12345 }),
    pesan("jajak", kini + 9, { text: "", poll: { q: "Makan apa?",
      options: ["Nasi", "Mi"] } }),
  ], "semua", kini);
  for (const bocor of [rahasia, "-6.9", "106.9", "081234", "b@x.invalid",
    "Budi", "IMGID", "rahasia.pdf", "12345", "Makan apa?", "Nasi",
    "keterangan foto", "caption berkas", "🔥"])
    assert.ok(!mentah.includes(bocor), "bocor: " + bocor);
  const baris = parseCsv(mentah).slice(1);
  assert.deepEqual(baris.map((b) => b[2]),
    ["sekali_lihat", "sekali_lihat", "sekali_lihat", "dihapus",
     "lokasi", "kontak", "suara", "foto", "berkas", "jajak_pendapat"]);
  for (const b of baris) {
    assert.equal(b[3], "", b[2] + " isi harus kosong");
    assert.ok(b[4], b[2] + " wajib penanda aman");
  }
});

test("rentang sama, antre jujur, kosong tanpa file, nama berkas sama", () => {
  const kini = new Date(2026, 11, 29, 15, 1).getTime();
  const arr = [
    pesan("lama", kini - 40 * 86400000),
    pesan("minggu", kini - 2 * 86400000),
    pesan("antre", kini - 1000, { from: "saya", status: "antre" }),
    pesan("gagal", kini - 800, { from: "saya", status: "gagal" }),
  ];
  const baris7 = parseCsv(dokumen(arr, "7", kini)).slice(1);
  assert.deepEqual(baris7.map((b) => b[3]), ["isi minggu", "isi gagal"],
    "7 hari: antre keluar seperti ekspor lain");
  assert.ok(baris7[1][4].includes("[gagal kirim]"));
  const semua = parseCsv(dokumen(arr, "semua", kini)).slice(1);
  assert.equal(semua.length, 4);
  assert.ok(semua[2][4].includes("[belum terkirim]"),
    "antre ditandai jujur, bukan diklaim terkirim");
  const kosong = api.rencanaEksporCsv(
    [pesan("lama", kini - 40 * 86400000)], "7", kini, OPSI);
  assert.equal(api.keputusanEksporCsv(false, kosong), "kosong");
  assert.equal(api.namaFileEksporRiwayat(7, kini, "csv"),
    "duan-ekspor-7hari-20261229.csv");
  assert.equal(api.namaFileEksporRiwayat(0, kini, "csv"),
    "duan-ekspor-semua-20261229.csv");
  assert.equal(api.EKSPOR_CSV_MAKS_BYTE, 8 * 1024 * 1024);
});

test("PIN terkunci ditahan total, .csv ditolak di impor", () => {
  const kini = Date.now();
  const rencana = api.rencanaEksporCsv([pesan("a", kini)],
    "semua", kini, OPSI);
  assert.equal(api.keputusanEksporCsv(true, rencana), "terkunci");
  assert.equal(api.keputusanEksporCsv(false, rencana), "jalan");
  assert.equal(api.berkasCsvDuan("duan-ekspor-semua-20261229.csv"), true);
  assert.equal(api.berkasCsvDuan("DUAN.CSV"), true);
  assert.equal(api.berkasCsvDuan("ekspor.txt.csv"), true);
  assert.equal(api.berkasCsvDuan("duan-ekspor-semua-20261229.txt"), false);
  assert.equal(api.berkasCsvDuan("duan-ekspor-semua-20261229.json"), false);
  // .csv diganti nama jadi .txt tetap dikenali dari kepala kolomnya
  const mentah = dokumen([pesan("a", kini)], "semua", kini);
  assert.equal(api.berkasCsvDuan("ganti.txt", mentah), true);
  assert.equal(api.berkasCsvDuan("ganti.txt",
    mentah.replace(/^\uFEFF/, "")), true);
  assert.equal(api.berkasCsvDuan("asli.txt",
    "Riwayat chat Duan — tidak terenkripsi"), false);
  // kabel UI di halaman asli: urutan .txt, .md, .json, .csv
  assert.ok(html.includes(
    'id="exportChatBtn">Ekspor riwayat chat (.txt / .md / .json / .csv / .html)<'));
  const urutan = ["txt", "md", "json", "csv"].map((f) =>
    html.indexOf('name="exportFormat" value="' + f + '"'));
  assert.ok(urutan.every((i) => i >= 0));
  assert.deepEqual([...urutan].sort((a, b) => a - b), urutan,
    "urutan format .txt, .md, .json, .csv");
  assert.ok(html.includes('name="exportFormat" value="txt" checked'),
    "bawaan tetap .txt");
  assert.ok(html.includes("CSV — tabel untuk Excel/Sheets"));
  assert.ok(html.includes(
    "Berkas JSON (.json), CSV (.csv), dan HTML (.html) ini juga tidak bisa diimpor balik ke Duan."));
  assert.ok(html.includes("File .csv ini tidak terenkripsi."));
  assert.ok(html.includes("mengolah isi dan waktu pesan secara massal di spreadsheet"));
  assert.ok(html.includes(
    "Berkas .csv tidak bisa diimpor. Pilih berkas ekspor .txt Duan."));
  assert.ok(html.includes(
    "Berkas .json tidak bisa diimpor. Pilih berkas ekspor .txt Duan."),
    "penolakan .json tetap ada");
  assert.ok(html.includes(
    "Berkas .md tidak bisa diimpor. Pilih berkas ekspor .txt Duan."),
    "penolakan .md tetap ada");
  assert.ok(html.includes('accept=".txt,text/plain"'),
    "pemilih impor tetap .txt saja");
  assert.ok(html.includes("PIN terkunci, ekspor tidak bisa dipakai"));
});
