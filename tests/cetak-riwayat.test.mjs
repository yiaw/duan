// Harness cetak riwayat lokal / simpan PDF.
// Menjalankan potongan asli public/index.html di antara penanda
// RENTANG-EKSPOR-MULAI/SELESAI dan CETAK-RIWAYAT-MULAI/SELESAI,
// bukan salinan logikanya. Helper pesan lain (kontak/lokasi/
// jajak/reaksi) distub seperlunya, pola sama seperti harness
// galeri ZIP yang menstub sanitasiNamaBerkas.
// Jalan: node --test tests/cetak-riwayat.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
function potong(mulai, selesai) {
  const a = html.indexOf(mulai), b = html.indexOf(selesai);
  assert.ok(a >= 0 && b > a, "penanda tidak ketemu: " + mulai);
  return html.slice(a, b);
}
const kodeRentang = potong("/* RENTANG-EKSPOR-MULAI */", "/* RENTANG-EKSPOR-SELESAI */");
const kodeCetak = potong("/* CETAK-RIWAYAT-MULAI */", "/* CETAK-RIWAYAT-SELESAI */");
const kodeFormat = potong("/* FORMAT-TEKS-MULAI */", "/* FORMAT-TEKS-SELESAI */");
const api = new Function(
  "kontakSah", "lokasiSah", "labelTeruskan", "pollSah", "hitungSuara",
  "sanitasiNamaBerkas", "formatUkuranDokumen", "reaksiTampil",
  kodeFormat + "\n" + kodeRentang + "\n" + kodeCetak + `
  return { CETAK_MAKS, CETAK_JUDUL, CETAK_UMUR_MAKS_MS, cetakSekali,
    cetakIsiPesan, rencanaCetak, keputusanCetak, buatTranskripCetak,
    pembersihTranskripCetak, saringRentangEkspor };`)(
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

// DOM palsu minimal: hanya createElement/textContent/appendChild.
class El {
  constructor(tag) {
    this.tagName = tag.toUpperCase(); this.children = [];
    this.className = ""; this.id = ""; this._teks = "";
    this.dihapus = false; this.atribut = {};
  }
  set textContent(v) { this._teks = String(v); this.children = []; }
  get textContent() {
    return this._teks + this.children.map((c) => c.textContent).join("");
  }
  appendChild(c) { this.children.push(c); return c; }
  setAttribute(k, v) { this.atribut[k] = v; }
  remove() { this.dihapus = true; }
  semuaTag() {
    return [this.tagName, ...this.children.flatMap((c) => c.semuaTag())];
  }
}
class Teks {
  constructor(teks) { this.tagName = "#text"; this._teks = String(teks); }
  get textContent() { return this._teks; }
  semuaTag() { return []; }
}
const dokumenPalsu = () => ({ createElement: (t) => new El(t),
  createTextNode: (t) => new Teks(t), title: "asli" });

test("rentang 7/30/semua memakai ulang saring ekspor, batas tengah malam", () => {
  const kini = new Date(2026, 11, 29, 13, 1).getTime();
  const awal30 = new Date(2026, 10, 30, 0, 0, 0, 0).getTime();
  const arr = [
    pesan("sebelum30", awal30 - 1),
    pesan("tepat-awal30", awal30),
    pesan("hari-ini", kini - 2000),
    pesan("antre", kini - 1000, { from: "saya", status: "antre" }),
    pesan("gagal", kini, { from: "saya", status: "gagal" }),
  ];
  const r30 = api.rencanaCetak(arr, "30", kini, OPSI);
  assert.ok(r30.kepala.some((k) =>
    k.includes("Tidak ikut dicetak: 1 pesan antre belum terkirim")),
    "antre dikecualikan rentang disebut di kepala (hermes)");
  assert.deepEqual(r30.baris.map((b) => b.id),
    ["tepat-awal30", "hari-ini", "gagal"],
    "30 hari: antre tidak masuk (semantik ekspor), gagal ikut berlabel");
  assert.ok(r30.baris.at(-1).meta.includes("[gagal kirim]"));
  const r7 = api.rencanaCetak(arr, "7", kini, OPSI);
  assert.deepEqual(r7.baris.map((b) => b.id), ["hari-ini", "gagal"]);
  const semua = api.rencanaCetak(arr, "semua", kini, OPSI);
  assert.equal(semua.jumlah, 5);
  assert.ok(semua.baris.find((b) => b.id === "antre").meta
    .includes("[belum terkirim]"));
});

test("kosong, 499/500/501 pesan, kepala jujur tanpa kata seluruh", () => {
  const kini = new Date(2026, 11, 29, 13, 1).getTime();
  assert.equal(api.rencanaCetak([], "30", kini, OPSI).kosong, true);
  assert.equal(api.keputusanCetak(false, api.rencanaCetak([], "30", kini, OPSI)), "kosong");
  for (const n of [499, 500, 501]) {
    const arr = Array.from({ length: n }, (_, i) =>
      pesan("m" + i, kini - (n - i) * 1000));
    const r = api.rencanaCetak(arr, "semua", kini, OPSI);
    assert.equal(r.jumlah, Math.min(n, 500), n + " pesan");
    const kepala = r.kepala.join("\n");
    assert.ok(kepala.includes("Riwayat lokal maks 500 pesan"));
    assert.ok(kepala.includes("tidak terenkripsi"));
    assert.ok(kepala.includes("Asia/Jakarta"));
    assert.ok(!/seluruh riwayat/i.test(kepala), "tidak klaim seluruh");
    if (n >= 500) assert.ok(kepala.includes("tepat 500 pesan"));
  }
  const r = api.rencanaCetak([pesan("a", kini)], "30", kini,
    { ...OPSI, jumlahTerjadwal: 2, jumlahDraf: 1 });
  assert.ok(r.kepala.join("\n").includes("2 pesan terjadwal dan 1 draf"));
});

test("sekali-lihat/dengar/baca dan terhapus tidak membocorkan isi", () => {
  const kini = Date.now();
  const rahasia = "RAHASIA-SEKALI-LIHAT";
  const arr = [
    pesan("sl", kini, { sekaliLihat: true, text: rahasia,
      fileName: rahasia + ".jpg", quote: { text: rahasia },
      reactions: [{ emoji: "🔥", from: "saya" }] }),
    pesan("sd", kini, { sekaliDengar: true, voice: true, dur: 9,
      text: rahasia }),
    pesan("sb", kini, { sekaliBaca: true, text: rahasia,
      sekaliBacaDibuka: true }),
    pesan("hapus", kini, { deleted: true, text: rahasia,
      fileName: rahasia + ".pdf" }),
  ];
  const r = api.rencanaCetak(arr, "semua", kini,
    { ...OPSI, idBintang: new Set(["sl"]), idSemat: "sl" });
  const semuaTeks = JSON.stringify(r);
  assert.ok(!semuaTeks.includes(rahasia), "isi sekali-lihat bocor");
  const perId = Object.fromEntries(r.baris.map((b) => [b.id, b]));
  assert.equal(perId.sl.isi, "[Sekali-lihat — isi tidak dicetak]");
  assert.equal(perId.sl.reaksi, "", "reaksi sekali-lihat tidak ikut");
  assert.ok(perId.sl.meta.join(" ").includes("berbintang"));
  assert.ok(perId.sl.meta.join(" ").includes("tersemat"));
  assert.equal(perId.hapus.isi, "[Pesan dihapus]");
});

test("media jadi penanda, kontak/lokasi tanpa nomor/koordinat", () => {
  const kini = Date.now();
  const arr = [
    pesan("foto", kini, { text: "keterangan", imgId: "x" }),
    pesan("stiker", kini, { text: "", sticker: "🔥" }),
    pesan("suara", kini, { text: "", voice: true, dur: 65 }),
    pesan("file", kini, { text: "", fileName: "laporan.pdf", fileSize: 2048 }),
    pesan("kontak", kini, { text: "", kontak: { nama: "Budi", nomor: "081234" } }),
    pesan("lokasi", kini, { text: "", lokasi: { lat: -6.9, lon: 106.9 } }),
    pesan("quote", kini, { quote: { text: "pesan asal" },
      reactions: [{ emoji: "❤️", from: "saya" }] }),
  ];
  const r = api.rencanaCetak(arr, "semua", kini, OPSI);
  const isi = Object.fromEntries(r.baris.map((b) => [b.id, b.isi]));
  assert.ok(isi.foto.includes("[Foto]") && isi.foto.includes("keterangan"));
  assert.equal(isi.stiker, "[Stiker]");
  assert.equal(isi.suara, "[Pesan suara 1:05]");
  assert.equal(isi.file, "[File: laporan.pdf · 2 KB]");
  assert.equal(isi.kontak, "[Kontak]");
  assert.equal(isi.lokasi, "[Lokasi]");
  assert.ok(!JSON.stringify(r).includes("081234"));
  assert.ok(!JSON.stringify(r).includes("-6.9"));
  assert.ok(isi.quote.includes("(membalas: pesan asal)"));
  assert.equal(r.baris.find((b) => b.id === "quote").reaksi, "❤️ (kamu)");
});

test("DOM hanya textContent: markup nama/isi tampil sebagai teks", () => {
  assert.ok(!kodeCetak.includes("innerHTML"),
    "blok cetak tidak boleh memakai innerHTML");
  const kini = Date.now();
  const panjang = "https://contoh.invalid/" + "a".repeat(500);
  const r = api.rencanaCetak([
    pesan("x", kini, { text: "</div><a href='https://jahat.invalid'>klik</a>\n" +
      panjang + " 👨‍👩‍👧‍👦 مرحبا" }),
  ], "semua", kini, { ...OPSI, namaPasangan: "<script>alert(1)</script>" });
  const el = api.buatTranskripCetak(r, dokumenPalsu());
  assert.equal(el.id, "cetakTranskrip");
  assert.ok(el.textContent.includes("<script>alert(1)</script>"));
  assert.ok(el.textContent.includes("</div><a href="));
  assert.ok(el.textContent.includes(panjang));
  assert.ok(el.textContent.includes("👨‍👩‍👧‍👦") && el.textContent.includes("مرحبا"));
  assert.deepEqual([...new Set(el.semuaTag())].sort(),
    ["DIV", "H1", "H2", "P", "SECTION"],
    "tidak ada elemen A/SCRIPT/IMG dari data pesan");
});

test("pemisah tanggal per hari dan nama kosong jadi Tanpa nama", () => {
  const a = new Date(2026, 11, 28, 23, 59).getTime();
  const b = new Date(2026, 11, 29, 0, 1).getTime();
  const r = api.rencanaCetak([pesan("a", a), pesan("b", b)], "semua", b,
    { ...OPSI, namaPasangan: "  " });
  const el = api.buatTranskripCetak(r, dokumenPalsu());
  const tanggal = el.children.filter((c) => c.className === "cetak-tanggal");
  assert.equal(tanggal.length, 2);
  assert.ok(r.baris.every((x) => x.pengirim === "Tanpa nama"));
});

test("PIN terkunci menahan cetak", () => {
  const r = api.rencanaCetak([pesan("a", Date.now())], "30", Date.now(), OPSI);
  assert.equal(api.keputusanCetak(true, r), "terkunci");
  assert.equal(api.keputusanCetak(false, r), "jalan");
  assert.ok(html.includes('id="printChatBtn">Cetak / simpan PDF<'));
  assert.ok(html.includes("PDF dari dialog browser tidak terenkripsi"));
  assert.ok(html.includes("pasangan tidak diberi tahu, tanpa AI"));
  assert.ok(html.includes("Hasil cetak/PDF tidak terenkripsi. Simpan di tempat aman."));
  assert.ok(html.includes('name="cetakRange" value="30" checked'),
    "bawaan 30 hari");
  assert.ok(html.includes('id="cetakJalan">Lanjut cetak<'));
  assert.ok(html.includes("body>*:not(#cetakTranskrip){display:none!important}"),
    "@media print hanya transkrip");
  assert.ok(html.includes("background:#fff!important;color:#000!important"),
    "cetak dipaksa terang");
});

function envPalsu() {
  const pendengar = new Map();
  const timers = [];
  const mq = { matches: false, _cb: null,
    addEventListener: (n, cb) => { mq._cb = cb; },
    removeEventListener: () => { mq._cb = null; } };
  const env = {
    document: { title: CETAK_JUDUL_PALSU, hidden: false,
      _cb: null,
      addEventListener(n, cb) { this._cb = cb; },
      removeEventListener() { this._cb = null; } },
    addEventListener(n, cb) { pendengar.set(n, cb); },
    removeEventListener(n) { pendengar.delete(n); },
    matchMedia: () => mq,
    setTimeout(cb, ms) { timers.push({ cb, ms }); return timers.length; },
    clearTimeout() {},
    onBersih() { env.bersih++; },
    bersih: 0,
  };
  return { env, pendengar, timers, mq };
}
const CETAK_JUDUL_PALSU = "Duan — riwayat chat";

test("pembersihan sesudah afterprint/batal: DOM dibuang, judul pulih, idempoten", () => {
  const { env, pendengar, timers } = envPalsu();
  const el = new El("section");
  el.appendChild(Object.assign(new El("div"), { _teks: "rahasia" }));
  const p = api.pembersihTranskripCetak(env);
  p.pasang(el, "Judul Asli");
  assert.ok(timers.some((t) => t.ms === api.CETAK_UMUR_MAKS_MS),
    "timer umur maksimum terpasang");
  pendengar.get("afterprint")();
  assert.equal(el.dihapus, true);
  assert.equal(el.textContent, "");
  assert.equal(env.document.title, "Judul Asli");
  assert.equal(env.bersih, 1);
  p.bersihkan(); // aman diulang
  assert.equal(env.bersih, 1);
});

test("cadangan tanpa afterprint: media cetak berhenti / pagehide / fokus kembali", () => {
  for (const pemicu of ["media", "pagehide", "fokus"]) {
    const { env, pendengar, timers, mq } = envPalsu();
    const el = new El("section");
    const p = api.pembersihTranskripCetak(env);
    p.pasang(el, "Judul Asli");
    if (pemicu === "media") mq._cb({ matches: false });
    else if (pemicu === "pagehide") pendengar.get("pagehide")();
    else {
      pendengar.get("focus")();
      const t = timers.find((x) => x.ms === 1000);
      assert.ok(t, "fokus menjadwalkan pembersihan");
      t.cb();
    }
    assert.equal(el.dihapus, true, pemicu);
    assert.equal(env.bersih, 1, pemicu);
  }
});
