// Harness ekspor riwayat JSON (.json) lokal.
// Menjalankan potongan asli public/index.html di antara penanda
// RENTANG-EKSPOR, CETAK-RIWAYAT, EKSPOR-MD, dan EKSPOR-JSON,
// bukan salinan logikanya. Helper pesan lain distub seperlunya,
// pola sama seperti harness ekspor Markdown.
// Jalan: node --test tests/ekspor-json.test.mjs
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
  "\n" + potong("/* EKSPOR-JSON-MULAI */", "/* EKSPOR-JSON-SELESAI */");
const api = new Function(
  "kontakSah", "lokasiSah", "labelTeruskan", "pollSah", "hitungSuara",
  "sanitasiNamaBerkas", "formatUkuranDokumen", "reaksiTampil",
  kode + `
  return { namaFileEksporRiwayat, berkasJsonDuan, keputusanEksporJson,
    rencanaEksporJson, buatDokumenJson, namaPengirimJson,
    EKSPOR_JSON_MAKS_BYTE };`)(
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
  api.buatDokumenJson(api.rencanaEksporJson(arr, pilihan, kini, opsi),
    { sekarang: kini });
const parse = (arr, pilihan, kini, opsi) =>
  JSON.parse(dokumen(arr, pilihan, kini, opsi));

test("skema allowlist stabil: field dokumen dan per pesan persis", () => {
  const kini = new Date(2026, 11, 29, 15, 1).getTime();
  const mentah = dokumen([
    pesan("a", kini - 1000, { roomId: "RUANG-RAHASIA", token: "TOKEN",
      kunci: "KUNCI", imgUrl: "blob:jahat" }),
    pesan("b", kini, { from: "saya", editedAt: kini,
      quote: { text: "kutipan tampil", id: "ID-KUTIP" },
      reactions: [{ emoji: "❤️", from: "dia", seq: 9 }] }),
  ], "semua", kini);
  const doc = JSON.parse(mentah);
  assert.deepEqual(Object.keys(doc), ["schema", "schemaVersion",
    "exportedAt", "exportedAtMs", "timezoneOffsetMinutes", "range",
    "messageCount", "historyLimit", "truncated",
    "olderMessagesMayBeMissing", "excluded", "encrypted",
    "importable", "warning", "messages"]);
  assert.equal(doc.schema, "duan.chat-export");
  assert.equal(doc.schemaVersion, 1);
  assert.equal(doc.exportedAtMs, kini);
  assert.equal(doc.exportedAt, new Date(kini).toISOString());
  assert.deepEqual(doc.range, { kind: "all", days: null, fromMs: null,
    fromIso: null, toMs: kini, toIso: new Date(kini).toISOString() });
  assert.equal(doc.messageCount, 2);
  assert.equal(doc.historyLimit, 500);
  assert.equal(doc.truncated, false);
  assert.deepEqual(doc.excluded, { queued: 0, scheduled: 0, draft: 0 });
  assert.equal(doc.encrypted, false);
  assert.equal(doc.importable, false);
  assert.ok(doc.warning.includes("tidak terenkripsi"));
  assert.ok(doc.warning.includes("tidak bisa diimpor balik ke Duan"));
  assert.deepEqual(Object.keys(doc.messages[0]), ["seq", "timestampMs",
    "timestampIso", "sender", "senderRole", "type", "status", "body",
    "marker", "redacted", "edited", "deleted", "viewOnce", "forwarded",
    "quote", "reactions", "durationMs"]);
  assert.equal(doc.messages[0].seq, 1);
  assert.equal(doc.messages[0].timestampMs, kini - 1000);
  assert.equal(doc.messages[0].timestampIso,
    new Date(kini - 1000).toISOString());
  assert.equal(doc.messages[0].sender, "Dia");
  assert.equal(doc.messages[0].senderRole, "partner");
  assert.equal(doc.messages[0].status, "received");
  assert.equal(doc.messages[1].senderRole, "self");
  assert.equal(doc.messages[1].status, "sent");
  assert.equal(doc.messages[1].edited, true);
  assert.deepEqual(doc.messages[1].quote, { text: "kutipan tampil" });
  assert.deepEqual(doc.messages[1].reactions,
    [{ emoji: "❤️", fromRole: "partner" }]);
  for (const bocor of ["RUANG-RAHASIA", "TOKEN", "KUNCI", "blob:jahat",
    "ID-KUTIP", '"id"', "roomId"])
    assert.ok(!mentah.includes(bocor), "bocor: " + bocor);
});

test("sekali-lihat/media/lokasi/kontak/jajak hanya penanda aman", () => {
  const kini = Date.now();
  const rahasia = "RAHASIA-SEKALI-LIHAT";
  const mentah = dokumen([
    pesan("sl", kini + 0, { sekaliLihat: true, text: rahasia,
      fileName: rahasia + ".jpg", quote: { text: rahasia },
      reactions: [{ emoji: "🔥", from: "saya" }] }),
    pesan("sd", kini + 1, { sekaliDengar: true, voice: true, dur: 9,
      text: rahasia }),
    pesan("sb", kini + 2, { sekaliBaca: true, text: rahasia }),
    pesan("hapus", kini + 3, { deleted: true, text: rahasia, editedAt: kini }),
    pesan("lokasi", kini + 4, { text: "", lokasi: { lat: -6.9, lon: 106.9 } }),
    pesan("kontak", kini + 5, { text: "",
      kontak: { nama: "Budi", nomor: "081234", email: "b@x.invalid" } }),
    pesan("suara", kini + 6, { text: "", voice: true, dur: 42 }),
    pesan("stiker", kini + 7, { text: "", sticker: "🔥" }),
    pesan("foto", kini + 8, { text: "keterangan foto", imgId: "IMGID" }),
    pesan("berkas", kini + 9, { text: "caption berkas",
      fileName: "rahasia.pdf", fileSize: 12345 }),
    pesan("jajak", kini + 10, { text: "", poll: { q: "Makan apa?",
      options: ["Nasi", "Mi"] } }),
    pesan("aneh", kini + 11, { text: "", jenisAneh: rahasia }),
  ], "semua", kini);
  const doc = JSON.parse(mentah);
  for (const bocor of [rahasia, "-6.9", "106.9", "081234", "b@x.invalid",
    "Budi", "IMGID", "rahasia.pdf", "12345", "Makan apa?", "Nasi",
    "keterangan foto", "caption berkas", "🔥"])
    assert.ok(!mentah.includes(bocor), "bocor: " + bocor);
  const tipe = doc.messages.map((m) => m.type);
  assert.deepEqual(tipe, ["view_once", "view_once", "view_once",
    "deleted", "location", "contact", "voice", "sticker", "photo",
    "document", "poll", "other"]);
  for (const m of doc.messages) {
    assert.equal(m.body, null, m.type + " body harus null");
    assert.ok(m.marker, m.type + " wajib penanda");
  }
  assert.equal(doc.messages[0].status, "view_once");
  assert.equal(doc.messages[0].redacted, true);
  assert.deepEqual(doc.messages[0].reactions, []);
  assert.equal(doc.messages[0].quote, null);
  assert.equal(doc.messages[3].status, "deleted");
  assert.equal(doc.messages[3].edited, false);
  assert.equal(doc.messages[6].durationMs, 42000,
    "durasi suara boleh, bukan isi");
  assert.equal(doc.messages[1].durationMs, null,
    "sekali-dengar durasi pun tidak ikut");
});

test("rentang 7/30/semua saringan sama, antre jujur, kosong tanpa file", () => {
  const kini = new Date(2026, 11, 29, 15, 1).getTime();
  const arr = [
    pesan("lama", kini - 40 * 86400000),
    pesan("minggu", kini - 2 * 86400000),
    pesan("antre", kini - 1000, { from: "saya", status: "antre" }),
    pesan("kirim", kini - 900, { from: "saya", status: "mengirim" }),
    pesan("gagal", kini - 800, { from: "saya", status: "gagal" }),
    pesan("jadwal", kini - 500, { from: "saya", status: "terjadwal" }),
  ];
  const doc7 = parse(arr, "7", kini,
    { ...OPSI, jumlahTerjadwal: 2, jumlahDraf: 1 });
  assert.deepEqual(doc7.messages.map((m) => m.body),
    ["isi minggu", "isi gagal"],
    "7 hari: antre/mengirim/terjadwal keluar, gagal ikut jujur");
  assert.equal(doc7.messages[1].status, "failed");
  assert.equal(doc7.range.kind, "7d");
  assert.equal(doc7.range.days, 7);
  assert.ok(doc7.range.fromMs < doc7.range.toMs);
  assert.deepEqual(doc7.excluded, { queued: 2, scheduled: 2, draft: 1 });
  const doc30 = parse(arr, "30", kini);
  assert.equal(doc30.range.kind, "30d");
  assert.equal(doc30.messageCount, 2);
  const docSemua = parse(arr, "semua", kini);
  assert.equal(docSemua.messageCount, 6);
  assert.deepEqual(docSemua.messages.map((m) => m.status),
    ["received", "received", "queued", "sending", "failed", "scheduled"],
    "semua: antre tidak diklaim terkirim");
  assert.equal(docSemua.excluded.queued, 0);
  // rentang kosong: keputusan kosong, UI tidak membuat file
  const kosong = api.rencanaEksporJson(
    [pesan("lama", kini - 40 * 86400000)], "7", kini, OPSI);
  assert.equal(api.keputusanEksporJson(false, kosong), "kosong");
  assert.equal(kosong.jumlah, 0);
});

test("500 pesan terpotong jujur, 499 tidak, nama file pola ekspor", () => {
  const kini = new Date(2026, 11, 29, 15, 1).getTime();
  const buat = (n) => Array.from({ length: n }, (_, i) =>
    pesan("m" + i, kini - (n - i) * 1000));
  const doc501 = parse(buat(501), "semua", kini);
  assert.equal(doc501.messageCount, 500);
  assert.equal(doc501.truncated, true);
  assert.equal(doc501.olderMessagesMayBeMissing, true);
  assert.equal(doc501.messages[0].body, "isi m1");
  assert.equal(doc501.messages[499].seq, 500);
  const doc499 = parse(buat(499), "semua", kini);
  assert.equal(doc499.messageCount, 499);
  assert.equal(doc499.truncated, false);
  assert.equal(api.namaFileEksporRiwayat(7, kini, "json"),
    "duan-ekspor-7hari-20261229.json");
  assert.equal(api.namaFileEksporRiwayat(30, kini, "json"),
    "duan-ekspor-30hari-20261229.json");
  assert.equal(api.namaFileEksporRiwayat(0, kini, "json"),
    "duan-ekspor-semua-20261229.json");
  assert.equal(api.EKSPOR_JSON_MAKS_BYTE, 8 * 1024 * 1024);
});

test("teks utuh round-trip, nama dibersihkan, waktu rusak null", () => {
  const kini = new Date(2026, 11, 29, 15, 1).getTime();
  const isi = 'kutip " garis \\ baris\nbaru\ttab 😀👨‍👩‍👧 ' +
    '</script><img onerror="x"> &amp; \u2028pisah';
  const mentah = dokumen([
    pesan("a", kini, { text: isi }),
    pesan("b", kini, { text: "surrogate \ud800 yatim \udc00" }),
    pesan("c", Number.NaN, { text: "waktu rusak" }),
  ], "semua", kini, { ...OPSI,
    namaPasangan: "Dia\u202Ejahat\u200B" + "x".repeat(100) });
  const doc = JSON.parse(mentah);
  assert.equal(doc.messages[1].body, isi, "isi parse sama persis");
  assert.ok(!mentah.includes("</script>"), "serialisasi aman disisipkan");
  assert.ok(mentah.includes("\\u003c/script\\u003e"));
  assert.equal(doc.messages[2].body, "surrogate \uFFFD yatim \uFFFD");
  assert.equal(doc.messages[0].timestampMs, null);
  assert.equal(doc.messages[0].timestampIso, null);
  assert.ok(!doc.messages[1].sender.includes("\u202E"));
  assert.ok(!doc.messages[1].sender.includes("\u200B"));
  assert.equal(Array.from(doc.messages[1].sender).length, 64);
  assert.equal(api.namaPengirimJson("\u200B\u202E"), "Tanpa nama");
  assert.equal(api.namaPengirimJson("__proto__"), "__proto__",
    "nama jadi value, bukan key");
});

test("PIN terkunci ditahan total, .json ditolak di impor", () => {
  const kini = Date.now();
  const rencana = api.rencanaEksporJson([pesan("a", kini)],
    "semua", kini, OPSI);
  assert.equal(api.keputusanEksporJson(true, rencana), "terkunci");
  assert.equal(api.keputusanEksporJson(false, rencana), "jalan");
  assert.equal(api.berkasJsonDuan("duan-ekspor-semua-20261229.json"), true);
  assert.equal(api.berkasJsonDuan("DUAN.JSON"), true);
  assert.equal(api.berkasJsonDuan("ekspor.txt.json"), true);
  assert.equal(api.berkasJsonDuan("duan-ekspor-semua-20261229.txt"), false);
  assert.equal(api.berkasJsonDuan("duan-ekspor-semua-20261229.md"), false);
  // .json diganti nama jadi .txt tetap dikenali dari skemanya
  assert.equal(api.berkasJsonDuan("ganti.txt",
    '{\n  "schema": "duan.chat-export",'), true);
  assert.equal(api.berkasJsonDuan("asli.txt",
    "Riwayat chat Duan — tidak terenkripsi"), false);
  // kabel UI di halaman asli
  assert.ok(html.includes(
    'id="exportChatBtn">Ekspor riwayat chat (.txt / .md / .json / .csv / .html)<'));
  assert.ok(html.includes('name="exportFormat" value="txt" checked'),
    "bawaan tetap .txt");
  assert.ok(html.includes('name="exportFormat" value="json"'));
  assert.ok(html.includes("JSON (.json) — untuk diolah alat lain"));
  assert.ok(html.includes(
    "Berkas JSON (.json), CSV (.csv), dan HTML (.html) ini juga tidak bisa diimpor balik ke Duan."));
  assert.ok(html.includes("File .json ini tidak terenkripsi."));
  assert.ok(html.includes("mengolah isi dan waktu pesan secara massal"));
  assert.ok(html.includes('id="exportJalan">Ekspor .txt<'));
  assert.ok(html.includes(
    "Berkas .json tidak bisa diimpor. Pilih berkas ekspor .txt Duan."));
  assert.ok(html.includes(
    "Berkas .md tidak bisa diimpor. Pilih berkas ekspor .txt Duan."),
    "penolakan .md tetap ada");
  assert.ok(html.includes('accept=".txt,text/plain"'),
    "pemilih impor tetap .txt saja");
  assert.ok(html.includes("PIN terkunci, ekspor tidak bisa dipakai"));
});
