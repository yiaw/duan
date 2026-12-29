// Harness format teks pesan (*tebal*, _miring_, ~coret~,
// monospace tiga backtick). Menjalankan potongan asli
// public/index.html di antara penanda FORMAT-TEKS, bukan
// salinan logikanya. Permukaan lain (kutipan/bintang/
// semat/cetak/ekspor HTML ikut format; pencarian dan
// ekspor .txt/.md mentah) dicek dari teks halaman.
// Jalan: node --test tests/format-teks.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
function potong(mulai, selesai) {
  const a = html.indexOf(mulai), b = html.indexOf(selesai);
  assert.ok(a >= 0 && b > a, "penanda tidak ketemu: " + mulai);
  return html.slice(a, b);
}
const kode = potong("/* FORMAT-TEKS-MULAI */", "/* FORMAT-TEKS-SELESAI */");
const api = new Function(kode + `
  return { parseFormatTeks, tambahFormatKe, tambahSimpulKe,
    formatKeHtml, formatTeksNilai, FORMAT_TEKS_MAKS_PASANGAN,
    FORMAT_TEKS_CONTOH, adaFormatTeks, rencanaPratinjauFormat,
    teksSimpulFormat, PRATINJAU_MAKS_TAMPIL };`)();

// Representasi pohon buat assert ringkas.
function gambar(simpul) {
  return simpul.map((n) => {
    if (n.jenis === "teks") return n.teks;
    if (n.jenis === "kode")
      return (n.blok ? "[pre:" : "[code:") + n.teks + "]";
    const tanda = { tebal: "b", miring: "i", coret: "s" }[n.jenis];
    return "[" + tanda + ":" + gambar(n.anak) + "]";
  }).join("");
}
const hasil = (teks) => gambar(api.parseFormatTeks(teks));

class El {
  constructor(tag) {
    this.tagName = tag.toUpperCase(); this.children = []; this._teks = "";
  }
  set textContent(v) { this._teks = String(v); this.children = []; }
  get textContent() {
    return this._teks + this.children.map((c) => c.textContent).join("");
  }
  appendChild(c) { this.children.push(c); return c; }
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
  createTextNode: (t) => new Teks(t) });
const renderDom = (teks, aktif = true) => {
  const el = new El("div");
  api.tambahFormatKe(el, teks, dokumenPalsu(), aktif);
  return el;
};

test("dasar: tebal, miring, coret, monospace sebaris dan blok", () => {
  assert.equal(hasil("halo *tebal* ya"), "halo [b:tebal] ya");
  assert.equal(hasil("halo **tebal** ya"), "halo [b:tebal] ya");
  assert.equal(hasil("_miring_ dan ~coret~"), "[i:miring] dan [s:coret]");
  assert.equal(hasil("pakai ```kode``` ini"), "pakai [code:kode] ini");
  assert.equal(hasil("```\nbaris satu\nbaris dua\n```"),
    "[pre:baris satu\nbaris dua]");
  assert.equal(hasil("*tebal*, _miring_!"), "[b:tebal], [i:miring]!");
  assert.equal(hasil(api.FORMAT_TEKS_CONTOH),
    "Contoh: [b:tebal], [i:miring], [s:coret], [code:kode]");
});

test("bersarang beda jenis, jenis sama menutup yang pertama", () => {
  assert.equal(hasil("*tebal _miring di dalam_*"),
    "[b:tebal [i:miring di dalam]]");
  assert.equal(hasil("*_miring tebal_*"), "[b:[i:miring tebal]]");
  assert.equal(hasil("_miring *tebal*_"), "[i:miring [b:tebal]]");
  assert.equal(hasil("*satu* *dua*"), "[b:satu] [b:dua]");
  // bersilangan: pasangan yang rapi tampil, penanda yang
  // kehilangan pasangan tampil literal, tidak menelan sisa
  assert.equal(hasil("*a _b* c_"), "*a [i:b* c]");
});

test("literal: rumus, nama berkas, URL, tepi spasi, kosong, tak berpasangan", () => {
  for (const teks of [
    "a*b*c", "2*3*4", "nama_file_saya", "kira~kira",
    "https://contoh.invalid/jalur_satu/dua_tiga?x=1",
    "* tebal *", "**", "*", "_", "~", "```", "``````",
    "*tebal", "tebal*", "_miring", "*a\nb*", "_a\nb_",
    "harga *5*ribu", "x *tebal*nya",
  ]) assert.equal(hasil(teks), teks, "harus literal: " + JSON.stringify(teks));
});

test("isi monospace harfiah, format lain tidak diproses di dalamnya", () => {
  assert.equal(hasil("```*bukan tebal* _bukan miring_```"),
    "[code:*bukan tebal* _bukan miring_]");
  assert.equal(hasil("```\n*tebal*\n<script>alert(1)</script>\n```"),
    "[pre:*tebal*\n<script>alert(1)</script>]");
});

test("emoji utuh di dalam format", () => {
  assert.equal(hasil("**🔥panas🔥**"), "[b:🔥panas🔥]");
  assert.equal(hasil("*🔥panas🔥*"), "[b:🔥panas🔥]");
  assert.equal(renderDom("*👨‍👩‍👧‍👦 keluarga*").textContent,
    "👨‍👩‍👧‍👦 keluarga");
});

test("DOM aman: markup pasangan jadi teks, tautan tetap teks biasa", () => {
  const jahat = '<img src=x onerror="alert(1)"> *tebal* ' +
    "<script>alert(2)</script> javascript:alert(3) " +
    "https://contoh.invalid/a_b";
  const el = renderDom(jahat);
  assert.deepEqual([...new Set(el.semuaTag())].sort(), ["DIV", "STRONG"],
    "tidak ada IMG/SCRIPT/A dari isi pesan");
  assert.ok(el.textContent.includes('<img src=x onerror="alert(1)">'));
  assert.ok(el.textContent.includes("javascript:alert(3)"));
  assert.ok(el.textContent.includes("https://contoh.invalid/a_b"));
  const blok = renderDom("```\n<img onerror=alert(1)>\n```");
  assert.deepEqual(blok.semuaTag(), ["DIV", "PRE", "CODE"]);
  assert.equal(blok.textContent, "<img onerror=alert(1)>");
});

test("sakelar mati: teks mentah persis, nilai rusak jatuh ke nyala", () => {
  const mentah = "*tebal* _miring_ ```kode```";
  const el = renderDom(mentah, false);
  assert.deepEqual(el.semuaTag(), ["DIV"]);
  assert.equal(el.textContent, mentah);
  assert.equal(api.formatTeksNilai(null), true);
  assert.equal(api.formatTeksNilai("1"), true);
  assert.equal(api.formatTeksNilai("0"), false);
  assert.equal(api.formatTeksNilai("rusak"), true);
});

test("HTML ekspor: teks di-escape, markup hanya dari format", () => {
  const escape = (t) => String(t).replace(/&/g, "&amp;")
    .replace(/</g, "&lt;").replace(/>/g, "&gt;");
  assert.equal(
    api.formatKeHtml('<b>x</b> *tebal* ```<i>y</i>```', escape, true),
    "&lt;b&gt;x&lt;/b&gt; <strong>tebal</strong> " +
    "<code>&lt;i&gt;y&lt;/i&gt;</code>");
  assert.equal(api.formatKeHtml("*tebal*", escape, false), "*tebal*");
  assert.equal(api.formatKeHtml("```\na\nb\n```", escape, true),
    "<pre><code>a\nb</code></pre>");
});

test("batas 500 pasangan, selebihnya literal, teks tidak dipotong", () => {
  assert.equal(api.FORMAT_TEKS_MAKS_PASANGAN, 500);
  const el = renderDom("*a* ".repeat(600));
  const kuat = el.semuaTag().filter((t) => t === "STRONG").length;
  assert.equal(kuat, 500);
  assert.ok(el.textContent.endsWith("*a* ".repeat(100)),
    "sisa penanda tampil literal");
  assert.equal(el.textContent.length,
    ("a ".repeat(500) + "*a* ".repeat(100)).length);
});

test("banyak penanda tak berpasangan tidak menggantung atau menelan", () => {
  for (const teks of [
    "*a ".repeat(5000), "*_~`".repeat(5000),
    "*".repeat(9999), "```".repeat(999),
    "*a _b ~c ".repeat(2000),
  ]) {
    const mulai = Date.now();
    const pohon = api.parseFormatTeks(teks);
    assert.ok(Date.now() - mulai < 2000, "parser terlalu lambat");
    // pohon selalu terbentuk dan isi tidak hilang diam-diam
    assert.ok(Array.isArray(pohon) && pohon.length > 0);
  }
  assert.equal(hasil("*a ".repeat(100)), "*a ".repeat(100));
});

test("pratinjau: hanya sakelar nyala, tidak terkunci, ada rentang terformat", () => {
  const rencana = api.rencanaPratinjauFormat;
  assert.ok(rencana("halo *tebal*", true, false));
  assert.ok(rencana("*_tebal miring_* dan ```kode```", true, false));
  assert.ok(rencana("```*bukan tebal*```", true, false),
    "monospace sendiri adalah format, isinya harfiah");
  // sakelar mati dan PIN terkunci menahan total
  assert.equal(rencana("halo *tebal*", false, false), null);
  assert.equal(rencana("halo *tebal*", true, true), null);
  // belum tertutup, kosong, hanya spasi, pasangan kosong,
  // rumus, URL, dan tautan markdown tidak memicu strip
  for (const teks of [
    "", "   ", "halo biasa", "*tebal", "tebal*", "**", "* *",
    "2*3*4", "nama_file_saya",
    "https://contoh.invalid/jalur_satu/dua_tiga",
    "[klik](https://contoh.invalid)", "```   ```",
    "*a\nb*", "<script>alert(1)</script>",
  ]) assert.equal(rencana(teks, true, false), null,
    "tidak boleh pratinjau: " + JSON.stringify(teks));
  assert.equal(api.adaFormatTeks(api.parseFormatTeks("*x*")), true);
  assert.equal(api.adaFormatTeks(api.parseFormatTeks("x")), false);
});

test("pratinjau: render simpul semantik saja, tautan tetap teks", () => {
  const teks = '<img src=x onerror="alert(1)"> *tebal _miring_* ' +
    "[klik](https://contoh.invalid) javascript:alert(2)";
  const rencana = api.rencanaPratinjauFormat(teks, true, false);
  const el = new El("span");
  api.tambahSimpulKe(el, rencana.simpul, dokumenPalsu());
  assert.deepEqual([...new Set(el.semuaTag())].sort(),
    ["EM", "SPAN", "STRONG"], "tidak ada IMG/A/SCRIPT hidup");
  assert.ok(el.textContent.includes("[klik](https://contoh.invalid)"));
  assert.ok(el.textContent.includes("javascript:alert(2)"));
  assert.equal(rencana.terpotongAwal, false);
  assert.equal(rencana.terpotongAkhir, false);
});

test("pratinjau: teks panjang diiris sekitar format terakhir, emoji utuh", () => {
  const akhir = api.rencanaPratinjauFormat(
    "kata ".repeat(200) + "*tebal di akhir*", true, false);
  assert.equal(akhir.terpotongAwal, true);
  assert.equal(akhir.terpotongAkhir, false);
  const tampilAkhir = api.teksSimpulFormat(akhir.simpul);
  assert.ok(tampilAkhir.length <= api.PRATINJAU_MAKS_TAMPIL);
  assert.ok(tampilAkhir.endsWith("tebal di akhir"));
  const awal = api.rencanaPratinjauFormat(
    "*tebal di awal* " + "kata ".repeat(200), true, false);
  assert.equal(awal.terpotongAwal, false);
  assert.equal(awal.terpotongAkhir, true);
  assert.ok(api.teksSimpulFormat(awal.simpul).startsWith("tebal di awal"));
  // tempel sangat panjang tetap terbatas dan tidak membelah emoji
  const panjang = api.rencanaPratinjauFormat(
    "🔥".repeat(1500) + " *panas*", true, false);
  const tampil = api.teksSimpulFormat(panjang.simpul);
  assert.ok(tampil.length <= api.PRATINJAU_MAKS_TAMPIL + 1);
  assert.ok(!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(tampil),
    "tidak ada surrogate tinggi yatim");
  assert.ok(!/(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(tampil),
    "tidak ada surrogate rendah yatim");
});

test("permukaan: pengaturan, keterangan persis, CSS, kutipan sekali-lihat", () => {
  assert.ok(html.includes('id="formatTeksBtn"'));
  assert.ok(html.includes("Format teks &amp; pratinjau: nyala"));
  assert.ok(html.includes('id="formatTeksContoh"'));
  assert.ok(html.includes(
    "Tampilkan teks tebal, miring, coret, dan monospace, " +
    "beserta pratinjau saat mengetik di atas kolom ketik."),
    "keterangan Var persis");
  assert.ok(html.includes(
    "Isi terkirim tetap teks mentah dengan penanda format; " +
    "tampilan pasangan bisa berbeda bila sakelar formatnya mati"),
    "isi terkirim mentah disebut jujur");
  assert.ok(html.includes("overflow-wrap:anywhere"));
  assert.ok(html.includes("overflow-x:auto"));
  assert.ok(html.includes("forced-colors:active"));
  // kutipan/bintang/semat/cetak/ekspor HTML ikut format tampil
  assert.ok(html.includes("tambahFormatKe(q, String(m.quote.text)"));
  assert.ok(html.includes("tambahFormatKe(tx, x.text"));
  assert.ok(html.includes("tambahFormatKe(elPin, p.text"));
  assert.ok(html.includes("tambahFormatKe(isi, b.isi, dokumen, formatAktif)"));
  assert.ok(html.includes("formatKeHtml(b.isi, escapeHtml, o.formatTeks)"));
  // kutipan pesan sekali-* tidak bocor, balas disembunyikan
  assert.ok(html.includes('"pesan tidak tersedia"'));
  assert.ok(html.includes(
    '$("actReply").hidden = !!(m.sekaliLihat || m.sekaliDengar || m.sekaliBaca)'));
  assert.ok(html.includes('if (m.sekaliBaca) return "Pesan sekali-lihat";'));
  // notifikasi sekali-* saat PIN/sembunyi generik tanpa nama
  assert.ok(html.includes('return { title: "Duan", body: "Pesan sekali-lihat" }'));
  // pencarian tetap teks mentah (textContent dari hay)
  assert.ok(html.includes("tx.textContent = (start > 0"),
    "hasil pencarian mentah apa adanya");
  // isi terkirim tetap teks mentah: tidak ada bidang format di muatan
  assert.ok(!html.includes("formatTeks: m.text"));
});

test("permukaan pratinjau: strip, aria, debounce, IME, PIN, draf", () => {
  const strip = html.match(/<div class="pratinjau-format"[^>]*>/);
  assert.ok(strip, "strip pratinjau ada");
  assert.ok(strip[0].includes('id="pratinjauFormat"'));
  assert.ok(strip[0].includes('aria-hidden="true"'));
  assert.ok(strip[0].includes("hidden"));
  assert.ok(!strip[0].includes("aria-live"), "tanpa aria-live");
  assert.ok(!strip[0].includes("tabindex"), "tidak bisa difokus");
  assert.ok(html.includes('<span class="pratinjau-label">Pratinjau</span>'));
  // melayang di atas kolom ketik, maks dua baris, ikut skala teks
  assert.ok(/\.pratinjau-format\{position:absolute;[^}]*bottom:calc\(100% \+ 6px\)/
    .test(html), "absolute di atas composer, kolom tidak bergeser");
  assert.ok(html.includes("-webkit-line-clamp:2"));
  assert.ok(/\.pratinjau-format\{[^}]*font-size:calc\(1rem \* var\(--skalaTeks,1\)\)/
    .test(html), "ikut skala teks chat");
  assert.ok(html.includes("pointer-events:none"));
  // debounce 100 ms, sembunyi tertunda 200 ms, komposisi IME dibekukan
  assert.ok(html.includes("function jadwalPratinjauFormat()"));
  assert.ok(/jadwalPratinjauFormat\(\) \{[\s\S]{0,300}?\}, 100\);/.test(html));
  assert.ok(html.includes("segarkanPratinjauFormat(true);\n      }, 200);"));
  assert.ok(html.includes('addEventListener("compositionstart"'));
  assert.ok(html.includes('addEventListener("compositionend"'));
  // semua jalur kolom ketik lewat autogrow; kosong langsung hilang
  assert.ok(html.includes(
    "if (input.value) jadwalPratinjauFormat();\n" +
    "  else sembunyikanPratinjauFormat();"));
  // draf dipulihkan dan edit langsung tampil, PIN mengosongkan
  assert.ok(html.includes(
    "autogrow();\n    // draf dipulihkan langsung tampil pratinjaunya"));
  assert.ok(html.includes("autogrow(); segarkanPratinjauFormat(); input.focus();"));
  assert.ok(html.includes("try { sembunyikanPratinjauFormat(); } catch {}"));
  assert.ok(html.includes("try { segarkanPratinjauFormat(); } catch {}"));
  // sakelar dan tab lain menyegarkan strip saat itu juga
  assert.equal(html.split("segarkanFormatTeks();\n  segarkanPratinjauFormat();")
    .length - 1, 2);
  // render strip hanya simpul hasil parser, bukan innerHTML isi
  assert.ok(html.includes("tambahSimpulKe(isi, rencana.simpul, document)"));
  assert.ok(!html.includes("pratinjauFormatIsi\").innerHTML"));
});
