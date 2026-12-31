// Harness tautan eksplisit http/https/mailto/tel di pesan.
// Menjalankan potongan asli public/index.html di antara
// penanda FORMAT-TEKS, bukan salinan logikanya. Permukaan
// (gelembung/berbintang/sematan/ekspor HTML bisa diketuk;
// kutipan/pencarian/pratinjau/cetak/sekali-lihat teks)
// dicek dari teks halaman.
// Jalan: node --test tests/tautan-pesan.test.mjs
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
    tambahTeksKe, pecahTautanTeks, labelTautanPesan,
    klasifikasiHostTautan, catatanTujuanTautan,
    perluKonfirmasiTautan, rencanaKonfirmasiTautan,
    bukaKonfirmasiTautan, tutupKonfirmasiTautanLokal,
    formatKeHtml, rencanaPratinjauFormat };`)();

class El {
  constructor(tag) {
    this.tagName = tag.toUpperCase(); this.children = [];
    this._teks = ""; this.atribut = {}; this.pendengar = {};
  }
  set textContent(v) { this._teks = String(v); this.children = []; }
  get textContent() {
    return this._teks + this.children.map((c) => c.textContent).join("");
  }
  appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
  remove() {
    if (this.parentNode) {
      const i = this.parentNode.children.indexOf(this);
      if (i >= 0) this.parentNode.children.splice(i, 1);
      this.parentNode = null;
    }
  }
  focus() { this.terfokus = (this.terfokus || 0) + 1; }
  showModal() { this.open = true; }
  close() { this.open = false; }
  klik() {
    if (this.pendengar.click) this.pendengar.click({
      stopPropagation() {}, preventDefault() {}, target: this });
  }
  setAttribute(nama, nilai) { this.atribut[nama] = String(nilai); }
  addEventListener(jenis, fn) { this.pendengar[jenis] = fn; }
  semuaTag() {
    return [this.tagName, ...this.children.flatMap((c) => c.semuaTag())];
  }
  cari(tag) {
    return this.children.flatMap((c) =>
      [...(c.tagName === tag ? [c] : []), ...c.cari(tag)]);
  }
}
class Teks {
  constructor(teks) { this.tagName = "#text"; this._teks = String(teks); this.children = []; }
  get textContent() { return this._teks; }
  semuaTag() { return []; }
  cari() { return []; }
}
const dokumenPalsu = () => {
  const dok = { createElement: (t) => new El(t),
    createTextNode: (t) => new Teks(t), body: new El("body") };
  return dok;
};
const renderDok = (teks, aktif = true, tautan = true) => {
  const dok = dokumenPalsu(); const el = new El("div");
  api.tambahFormatKe(el, teks, dok, aktif, tautan);
  return { el, dok };
};
const render = (teks, aktif = true, tautan = true) => {
  const el = new El("div");
  api.tambahFormatKe(el, teks, dokumenPalsu(), aktif, tautan);
  return el;
};
const tautanDari = (teks) =>
  api.pecahTautanTeks(teks).filter((s) => s.jenis === "tautan");
const gabungSegmen = (teks) =>
  api.pecahTautanTeks(teks).map((s) => s.teks).join("");

test("hanya http/https eksplisit yang jadi tautan", () => {
  assert.deepEqual(tautanDari("lihat https://contoh.id/a ya")
    .map((s) => s.teks), ["https://contoh.id/a"]);
  assert.deepEqual(tautanDari("http://contoh.id").map((s) => s.href),
    ["http://contoh.id/"]);
  for (const teks of [
    "www.contoh.id", "contoh.id/jalur", "halo@contoh.id",
    "javascript:alert(1)", "data:text/html,halo", "file:///etc/passwd",
    "intent://contoh.id#Intent;end", "ftp://contoh.id",
    "//contoh.id/jalur", "https:contoh.id", "https//contoh.id",
    "xhttps://contoh.id", "lihat:https://contoh.id",
    "https://", "https:///jalur", "https://?q=1", "https://.",
  ]) assert.deepEqual(tautanDari(teks), [],
    "harus teks biasa: " + JSON.stringify(teks));
  // huruf besar pada skema/host: tampilan apa adanya,
  // href ternormalisasi
  const besar = tautanDari("HTTPS://CONTOH.ID/Jalur")[0];
  assert.equal(besar.teks, "HTTPS://CONTOH.ID/Jalur");
  assert.equal(besar.href, "https://contoh.id/Jalur");
});

test("ujung tautan: tanda baca, kurung, kutip, query/fragment", () => {
  const kasus = [
    ["(lihat https://contoh.id/a_(b)).", "https://contoh.id/a_(b)"],
    ["buka https://contoh.id/a, lalu pergi", "https://contoh.id/a"],
    ["https://contoh.id/a?x=1&y=2#frag!", "https://contoh.id/a?x=1&y=2#frag"],
    ["https://contoh.id/a...", "https://contoh.id/a"],
    ["https://contoh.id/a?!;", "https://contoh.id/a"],
    ["'https://contoh.id/a'", "https://contoh.id/a"],
    ['"https://contoh.id/a"', "https://contoh.id/a"],
    ["<https://contoh.id/a>", "https://contoh.id/a"],
    ["[https://contoh.id/a]", "https://contoh.id/a"],
    ["https://contoh.id/a_(b)_(c)", "https://contoh.id/a_(b)_(c)"],
    ["https://[::1]:8443/a", "https://[::1]:8443/a"],
  ];
  for (const [teks, harap] of kasus) {
    assert.deepEqual(tautanDari(teks).map((s) => s.teks), [harap], teks);
    assert.equal(gabungSegmen(teks), teks, "teks utuh: " + teks);
  }
  // beberapa tautan, urutan dan teks di antaranya utuh
  const banyak = "a https://satu.id b http://dua.id/c d";
  assert.deepEqual(tautanDari(banyak).map((s) => s.teks),
    ["https://satu.id", "http://dua.id/c"]);
  assert.equal(gabungSegmen(banyak), banyak);
});

test("host Unicode tampil apa adanya, href punycode; bidi berhenti", () => {
  const uni = tautanDari("https://münchen.de/jalur")[0];
  assert.equal(uni.teks, "https://münchen.de/jalur");
  assert.equal(uni.href, "https://xn--mnchen-3ya.de/jalur");
  const bidi = "https://contoh.id\u202ejahat";
  assert.deepEqual(tautanDari(bidi).map((s) => s.teks),
    ["https://contoh.id"]);
  assert.equal(gabungSegmen(bidi), bidi);
  const zw = "https://contoh.id\u200b/jahat";
  assert.deepEqual(tautanDari(zw).map((s) => s.teks),
    ["https://contoh.id"]);
});

test("userinfo: host sebenarnya ditampilkan, bukan bagian sebelum @", () => {
  const seg = tautanDari("https://situs-asli@jahat.id/masuk")[0];
  assert.equal(seg.userinfo, true);
  assert.equal(seg.host, "jahat.id");
  assert.ok(api.labelTautanPesan(seg).includes(
    "Perhatian: tujuan sebenarnya jahat.id, " +
    "bagian sebelum @ bukan alamat tujuan."));
  const sandi = tautanDari("https://pengguna:sandi@contoh.id/")[0];
  assert.equal(sandi.userinfo, true);
  assert.equal(sandi.host, "contoh.id");
  const el = render("https://situs-asli@jahat.id/masuk");
  const a = el.cari("A")[0];
  assert.equal(a.title,
    "tujuan sebenarnya: jahat.id — bagian sebelum @ bukan alamat tujuan");
  const catatan = el.cari("SPAN")[0];
  assert.equal(catatan.className, "tautan-tujuan");
  assert.equal(catatan.textContent,
    "⚠ tujuan sebenarnya: jahat.id — bagian sebelum @ bukan alamat tujuan");
  // catatan teks nyata terhubung aria-describedby (Syn)
  assert.ok(catatan.id.startsWith("tautan-tujuan-"));
  assert.equal(a.atribut["aria-describedby"], catatan.id);
  // tanpa userinfo tidak ada catatan/title
  const biasa = render("https://contoh.id/");
  assert.equal(biasa.cari("A")[0].title, undefined);
  assert.deepEqual(biasa.cari("SPAN"), []);
});

test("DOM aman: atribut tautan persis, markup lain tetap teks", () => {
  const jahat = '<img src=x onerror="alert(1)"> *tebal* ' +
    "javascript:alert(2) https://contoh.id/a_b " +
    'https://contoh.id/"onclick="alert(3)';
  const el = render(jahat);
  assert.deepEqual([...new Set(el.semuaTag())].sort(),
    ["A", "DIV", "STRONG"], "tidak ada IMG/SCRIPT dari isi pesan");
  const [a, b] = el.cari("A");
  assert.equal(a.href, "https://contoh.id/a_b");
  assert.equal(a.target, "_blank");
  assert.equal(a.rel, "noopener noreferrer");
  assert.equal(a.atribut.referrerpolicy, "no-referrer");
  assert.equal(a.className, "tautan-pesan");
  assert.equal(a.textContent, "https://contoh.id/a_b");
  assert.equal(a.atribut["aria-label"],
    "Tautan eksternal, membuka tab baru: https://contoh.id/a_b");
  // kutip memutus kandidat: tidak ada suntikan atribut
  assert.equal(b.href, "https://contoh.id/");
  assert.equal(b.atribut.onclick, undefined);
  assert.ok(el.textContent.includes("javascript:alert(2)"));
  // ketukan tautan tidak merambat ke permukaan sekitarnya
  let merambat = true;
  a.pendengar.click({ stopPropagation: () => { merambat = false; } });
  assert.equal(merambat, false);
});

test("format: dalam tebal/miring bisa diketuk, monospace tidak", () => {
  const tebal = render("*https://contoh.id/a*");
  assert.deepEqual(tebal.semuaTag(), ["DIV", "STRONG", "A"]);
  assert.equal(tebal.cari("A")[0].href, "https://contoh.id/a");
  const miring = render("_lihat https://contoh.id/a._");
  assert.deepEqual(miring.semuaTag(), ["DIV", "EM", "A"]);
  assert.equal(miring.cari("A")[0].textContent, "https://contoh.id/a");
  assert.equal(miring.textContent, "lihat https://contoh.id/a.");
  for (const teks of [
    "```https://contoh.id/a```",
    "```\nhttps://contoh.id/a\n```",
  ]) {
    const el = render(teks);
    assert.deepEqual(el.cari("A"), [], "monospace literal: " + teks);
    assert.ok(el.textContent.includes("https://contoh.id/a"));
  }
});

test("sakelar format mati: penanda mentah, tautan tetap bisa diketuk", () => {
  const el = render("*tebal* https://contoh.id/a", false, true);
  assert.deepEqual(el.semuaTag(), ["DIV", "A"]);
  assert.equal(el.textContent, "*tebal* https://contoh.id/a");
  const terbungkus = render("*https://contoh.id/a*", false, true);
  assert.equal(terbungkus.cari("A")[0].textContent,
    "https://contoh.id/a");
  assert.equal(terbungkus.textContent, "*https://contoh.id/a*");
  // tanpa izin permukaan tetap teks walau format mati/nyala
  assert.deepEqual(render("https://contoh.id/a", true, false).cari("A"), []);
  assert.deepEqual(render("https://contoh.id/a", false, false).cari("A"), []);
});

test("pratinjau mengetik: tautan saja tidak memicu, tidak bisa diketuk", () => {
  assert.equal(api.rencanaPratinjauFormat(
    "https://contoh.id/a", true, false), null);
  const rencana = api.rencanaPratinjauFormat(
    "*tebal* https://contoh.id/a", true, false);
  const el = new El("span");
  api.tambahSimpulKe(el, rencana.simpul, dokumenPalsu());
  assert.deepEqual(el.cari("A"), [], "pratinjau tanpa tautan hidup");
  assert.ok(el.textContent.includes("https://contoh.id/a"));
});

test("HTML ekspor: href ter-escape, format mati tetap tautan, monospace tidak", () => {
  const escape = (t) => String(t).replace(/&/g, "&amp;")
    .replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  assert.equal(
    api.formatKeHtml("lihat https://contoh.id/?a=1&b=2 ya",
      escape, true, true),
    'lihat <a class="tautan-pesan" ' +
    'href="https://contoh.id/?a=1&amp;b=2" target="_blank" ' +
    'rel="noopener noreferrer" referrerpolicy="no-referrer" ' +
    'aria-label="Tautan eksternal, membuka tab baru: ' +
    'https://contoh.id/?a=1&amp;b=2">' +
    "https://contoh.id/?a=1&amp;b=2</a> ya");
  // suntikan kutip tidak bisa keluar dari atribut
  const suntik = api.formatKeHtml(
    'https://contoh.id/" onclick="alert(1)', escape, true, true);
  assert.ok(!suntik.includes('onclick="alert'));
  assert.ok(suntik.includes("&quot; onclick=&quot;alert(1)"));
  // sakelar format mati: penanda mentah, tautan hidup
  const mati = api.formatKeHtml("*https://contoh.id/a*",
    escape, false, true);
  assert.ok(mati.startsWith("*<a "));
  assert.ok(mati.endsWith("</a>*"));
  // monospace dan tanpa izin: teks biasa
  assert.ok(!api.formatKeHtml("```https://contoh.id/a```",
    escape, true, true).includes("<a "));
  assert.equal(api.formatKeHtml("https://contoh.id/a", escape, true),
    "https://contoh.id/a");
  // userinfo di ekspor ditemani catatan host sebenarnya
  const ui = api.formatKeHtml("https://situs-asli@jahat.id/",
    escape, true, true);
  assert.ok(/<span class="tautan-tujuan" id="tautan-tujuan-\d+">⚠ tujuan sebenarnya: jahat\.id/.test(ui));
  assert.ok(ui.includes('title="tujuan sebenarnya: jahat.id'));
  assert.ok(/aria-describedby="tautan-tujuan-\d+"/.test(ui));
});

test("alamat sangat panjang utuh, banyak skema rusak tidak menggantung", () => {
  const panjang = "https://contoh.id/" + "a".repeat(500);
  assert.deepEqual(tautanDari(panjang).map((s) => s.teks), [panjang]);
  const mulai = Date.now();
  assert.deepEqual(tautanDari("https:// ".repeat(5000)), []);
  assert.ok(Date.now() - mulai < 2000, "pemecah tautan terlalu lambat");
});

test("mailto sah: satu alamat polos, tampilan apa adanya", () => {
  const kasus = [
    ["kirim mailto:halo@contoh.id ya", "mailto:halo@contoh.id",
      "mailto:halo@contoh.id", "Kirim email ke halo@contoh.id"],
    ["MAILTO:Halo@Contoh.ID.", "MAILTO:Halo@Contoh.ID",
      "mailto:Halo@Contoh.ID", "Kirim email ke Halo@Contoh.ID"],
    ["(mailto:a.b+tag@sub.contoh.co.id),",
      "mailto:a.b+tag@sub.contoh.co.id",
      "mailto:a.b+tag@sub.contoh.co.id",
      "Kirim email ke a.b+tag@sub.contoh.co.id"],
    ["mailto:a&b@contoh.id", "mailto:a&b@contoh.id",
      "mailto:a&b@contoh.id", "Kirim email ke a&b@contoh.id"],
  ];
  for (const [teks, tampil, href, label] of kasus) {
    const seg = tautanDari(teks)[0];
    assert.equal(seg.skema, "mailto", teks);
    assert.equal(seg.teks, tampil, teks);
    assert.equal(seg.href, href, teks);
    assert.equal(api.labelTautanPesan(seg), label, teks);
    assert.equal(gabungSegmen(teks), teks, "teks utuh: " + teks);
  }
});

test("mailto tidak sah tetap teks utuh, tanpa parameter tersembunyi", () => {
  for (const teks of [
    "halo@contoh.id", "xmailto:halo@contoh.id",
    "lihat:mailto:halo@contoh.id", "mailto:",
    "mailto:halo@contoh.id?subject=Halo",
    "mailto:halo@contoh.id?body=isi",
    "mailto:halo@contoh.id?cc=jahat@contoh.id",
    "mailto:halo@contoh.id,bcc@contoh.id",
    "mailto:halo@contoh.id;cc=jahat@contoh.id",
    "mailto:halo%40contoh.id", "mailto:halo%0d%0a@contoh.id",
    "mailto:\"halo\"@contoh.id", "mailto:halo@127.0.0.1",
    "mailto:halo@[127.0.0.1]", "mailto:halo@contoh",
    "mailto:ha..lo@contoh.id", "mailto:.halo@contoh.id",
    "mailto:halo.@contoh.id", "mailto:halo@contoh..id",
    "mailto:halo@-contoh.id", "mailto:halo@contoh-.id",
    "mailto:halo@contoh.i", "mailto:halo@contoh.123",
    "mailto:halo@@contoh.id", "mailto:halo@contoh@id",
    "mailto:halo contoh@contoh.id",
    "mailto:" + "a".repeat(65) + "@contoh.id",
    "mailto:a@" + "b".repeat(63) + "." + "c".repeat(63) + "." +
      "d".repeat(63) + "." + "e".repeat(60) + ".id",
  ]) {
    assert.deepEqual(tautanDari(teks), [],
      "harus teks biasa: " + JSON.stringify(teks));
    assert.equal(gabungSegmen(teks), teks);
  }
});

test("tel sah: tampilan apa adanya, href ternormalisasi", () => {
  const kasus = [
    ["tel:112", "tel:112", "Telepon 112"],
    ["hubungi tel:+62 (812) 3456-7890;ext=123 ya",
      "tel:+6281234567890;ext=123",
      "Telepon +62 (812) 3456-7890, ekstensi 123"],
    ["tel:0812-3456-7890", "tel:081234567890",
      "Telepon 0812-3456-7890"],
    ["TEL:+1.415.555.0132", "tel:+14155550132",
      "Telepon +1.415.555.0132"],
    ["tel:+62 812 3456 7890 lalu pergi", "tel:+6281234567890",
      "Telepon +62 812 3456 7890"],
    ["tel:112; lalu pergi", "tel:112", "Telepon 112"],
    ["tel:112 (darurat)", "tel:112", "Telepon 112"],
    ["(tel:0812-3456).", "tel:08123456", "Telepon 0812-3456"],
  ];
  for (const [teks, href, label] of kasus) {
    const seg = tautanDari(teks)[0];
    assert.equal(seg.skema, "tel", teks);
    assert.equal(seg.href, href, teks);
    assert.equal(api.labelTautanPesan(seg), label, teks);
    assert.equal(gabungSegmen(teks), teks, "teks utuh: " + teks);
  }
  // tampilan persis seperti diketik, termasuk pemisah
  assert.equal(
    tautanDari("tel:+62 (812) 3456-7890;ext=123")[0].teks,
    "tel:+62 (812) 3456-7890;ext=123");
});

test("tel tidak sah tetap teks utuh, bukan tautan sebagian", () => {
  for (const teks of [
    "081234567890", "xtel:08123456", "lihat:tel:08123456",
    "tel:", "tel: 08123456", "tel:12",
    "tel:1234567890123456", "tel:*#06#", "tel:0812#123",
    "tel:+62-812-ABC", "tel:0812ABC", "tel:++628123456",
    "tel:+62+8123456", "tel:0812;ext=1234567",
    "tel:0812;ext=", "tel:0812;EXT=123",
    "tel:0812;phone-context=contoh.id",
    "tel:(812 3456", "tel:0812 (3456", "tel:0812(3456)",
    "tel:-08123456", "tel:0812-", "tel:0812--3456",
    "tel:0812..3456", "tel:0812*123",
  ]) {
    assert.deepEqual(tautanDari(teks), [],
      "harus teks biasa: " + JSON.stringify(teks));
    assert.equal(gabungSegmen(teks), teks);
  }
});

test("DOM mailto/tel: tanpa tab baru, label tindakan, format", () => {
  const el = render("mailto:halo@contoh.id dan tel:0812-3456");
  const [surat, telepon] = el.cari("A");
  for (const a of [surat, telepon]) {
    assert.equal(a.className, "tautan-pesan tautan-aksi");
    assert.equal(a.target, undefined, "bukan tab baru");
    assert.equal(a.rel, undefined);
    assert.equal(a.atribut.referrerpolicy, undefined);
    let merambat = true;
    a.pendengar.click({ stopPropagation: () => { merambat = false; } });
    assert.equal(merambat, false);
  }
  assert.equal(surat.href, "mailto:halo@contoh.id");
  assert.equal(surat.atribut["aria-label"],
    "Kirim email ke halo@contoh.id");
  assert.equal(telepon.href, "tel:08123456");
  assert.equal(telepon.atribut["aria-label"], "Telepon 0812-3456");
  // dalam tebal bisa diketuk, monospace tidak,
  // sakelar format mati tetap bisa, tanpa izin teks
  assert.deepEqual(render("*mailto:halo@contoh.id*").semuaTag(),
    ["DIV", "STRONG", "A"]);
  assert.deepEqual(render("```tel:0812-3456```").cari("A"), []);
  assert.equal(render("*tel:0812-3456*", false, true)
    .cari("A")[0].href, "tel:08123456");
  assert.deepEqual(render("mailto:halo@contoh.id", true, false)
    .cari("A"), []);
  assert.deepEqual(render("tel:0812-3456", false, false).cari("A"), []);
  // markup lain tetap teks, tidak ada suntikan atribut
  const jahat = render('<img src=x onerror="alert(1)"> ' +
    'mailto:halo@contoh.id"onclick="alert(2)');
  assert.deepEqual([...new Set(jahat.semuaTag())].sort(),
    ["A", "DIV"]);
  assert.equal(jahat.cari("A")[0].atribut.onclick, undefined);
});

test("pratinjau mengetik: mailto/tel tidak memicu, tidak bisa diketuk", () => {
  assert.equal(api.rencanaPratinjauFormat(
    "mailto:halo@contoh.id", true, false), null);
  assert.equal(api.rencanaPratinjauFormat(
    "tel:0812-3456", true, false), null);
  const rencana = api.rencanaPratinjauFormat(
    "*tebal* mailto:halo@contoh.id tel:0812-3456", true, false);
  const el = new El("span");
  api.tambahSimpulKe(el, rencana.simpul, dokumenPalsu());
  assert.deepEqual(el.cari("A"), [], "pratinjau tanpa tautan hidup");
  assert.ok(el.textContent.includes("mailto:halo@contoh.id"));
  assert.ok(el.textContent.includes("tel:0812-3456"));
});

test("HTML ekspor: mailto/tel hidup, href ter-escape, tanpa target", () => {
  const escape = (t) => String(t).replace(/&/g, "&amp;")
    .replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  assert.equal(
    api.formatKeHtml("kirim mailto:a&b@contoh.id ya",
      escape, true, true),
    'kirim <a class="tautan-pesan tautan-aksi" ' +
    'href="mailto:a&amp;b@contoh.id" ' +
    'aria-label="Kirim email ke a&amp;b@contoh.id">' +
    "mailto:a&amp;b@contoh.id</a> ya");
  assert.equal(
    api.formatKeHtml("tel:+62 (812) 3456-7890;ext=123",
      escape, true, true),
    '<a class="tautan-pesan tautan-aksi" ' +
    'href="tel:+6281234567890;ext=123" ' +
    'aria-label="Telepon +62 (812) 3456-7890, ekstensi 123">' +
    "tel:+62 (812) 3456-7890;ext=123</a>");
  // parameter tersembunyi dan kode USSD tetap teks ter-escape
  assert.ok(!api.formatKeHtml(
    "mailto:halo@contoh.id?subject=<b>Halo</b>",
    escape, true, true).includes("<a "));
  assert.ok(!api.formatKeHtml("tel:*#06#", escape, true, true)
    .includes("<a "));
  // monospace dan tanpa izin: teks biasa; format mati: hidup
  assert.ok(!api.formatKeHtml("```mailto:halo@contoh.id```",
    escape, true, true).includes("<a "));
  assert.equal(api.formatKeHtml("tel:0812-3456", escape, true),
    "tel:0812-3456");
  assert.ok(api.formatKeHtml("*tel:0812-3456*", escape, false, true)
    .startsWith("*<a "));
});

test("permukaan: yang bisa diketuk dan yang tetap teks", () => {
  // gelembung, keterangan, sematan, berbintang, ekspor HTML
  assert.ok(html.includes(
    "tambahFormatKe(b, m.text, document, formatTeksAktif, true)"));
  assert.ok(html.includes(
    "tambahFormatKe(cap, m.text, document, formatTeksAktif, true)"));
  assert.ok(html.includes(
    "tambahFormatKe(elPin, p.text || \"\", document, formatTeksAktif, true)"));
  assert.ok(html.includes(
    "tambahFormatKe(tx, x.text, document, formatTeksAktif, true)"));
  assert.ok(html.includes(
    "formatKeHtml(b.isi, escapeHtml, o.formatTeks, true)"));
  // kutipan, cetak, balas, contoh pengaturan: tanpa izin
  assert.ok(html.includes(
    "tambahFormatKe(q, String(m.quote.text).slice(0, 160),\n" +
    "          document, formatTeksAktif);"),
    "kutipan tetap teks, ketukan untuk lompat");
  assert.ok(html.includes(
    "tambahFormatKe(isi, b.isi, dokumen, formatAktif);"),
    "cetak tetap teks");
  assert.ok(html.includes(
    "tambahFormatKe(elBalas, replyingTo.text, document, formatTeksAktif);"));
  // sekali-baca (milik sendiri + sesudah dibuka) tanpa tautan
  assert.equal(html.split(
    "tambahFormatKe(b, m.text, document, formatTeksAktif);").length - 1, 2);
  // pencarian tetap teks mentah untuk lompat ke pesan
  assert.ok(html.includes("tx.textContent = (start > 0"));
  // pratinjau render tanpa argumen tautan
  assert.ok(html.includes("tambahSimpulKe(isi, rencana.simpul, document)"));
  // PIN terkunci menyembunyikan seluruh aplikasi
  assert.ok(html.includes("body.terkunci .app{visibility:hidden}"));
  // sematan/berbintang: tautan tidak di dalam tombol,
  // lompat lewat tombol Lihat di percakapan terpisah
  assert.ok(html.includes('<div class="pintext" id="pinText"></div>'));
  assert.ok(html.includes('id="pinLihat"'));
  assert.ok(html.includes(
    "lihat.textContent = labelTampilLihatPercakapan();"));
  assert.ok(html.includes("if (lihat) row.append(lihat);"));
  assert.ok(html.includes("if (salinBintang) row.append(salinBintang);"));
  assert.ok(html.includes("row.append(del);"));
});

test("keterangan jujur dan CSS tautan", () => {
  assert.ok(html.includes(
    "Tautan hanya dibuat bisa diketuk di perangkat ini. " +
    "Duan tidak mengambil pratinjau atau ikon situs dan " +
    "tidak menghubungi situs tujuan sebelum kamu mengetuknya. " +
    "Setelah diketuk, situs tujuan dapat melihat alamat IP " +
    "dan informasi browser seperti saat membuka tautan biasa."),
    "kalimat Lodurr persis di pengaturan");
  assert.ok(html.includes("www., alamat tanpa skema, email tanpa " +
    "mailto:, nomor tanpa tel:, dan skema lain tetap teks biasa"));
  assert.ok(html.includes(
    "mailto: membuka aplikasi email dengan alamat tujuan terisi " +
    "dan tel: membuka penelpon dengan nomor terisi; email tidak " +
    "terkirim dan panggilan tidak dimulai sampai kamu menekan " +
    "kirim atau panggil di aplikasi itu."));
  // mailto/tel tanpa ikon panah tab baru, tinggi baris
  // minimal 1,5, ekspor HTML sama
  assert.ok(html.includes(".tautan-aksi::after{content:none}"));
  assert.ok(/\.tautan-pesan\{[^}]*line-height:1\.5/.test(html));
  assert.ok(html.includes('"a.tautan-aksi::after{content:none}"'));
  assert.ok(html.includes(
    "tujuan sebenarnya ditampilkan di bawah tautan"));
  // garis bawah selalu + warna, tanpa beda dikunjungi,
  // patah alamat panjang, fokus terlihat, forced-colors
  assert.ok(/\.tautan-pesan\{color:var\(--sage\);text-decoration:underline;/
    .test(html));
  assert.ok(html.includes(".tautan-pesan:visited{color:var(--sage)}"));
  assert.ok(html.includes(".me .tautan-pesan"));
  assert.ok(/\.tautan-pesan\{[^}]*overflow-wrap:anywhere/.test(html));
  assert.ok(html.includes(".tautan-pesan:focus-visible"));
  assert.ok(html.includes(".tautan-pesan{color:LinkText}"));
  assert.ok(html.includes('.tautan-pesan::after{content:"↗"'));
  // tidak ada pratinjau/prefetch/preconnect buat tautan pesan
  assert.ok(!html.includes('rel="prefetch"'));
  assert.ok(!html.includes('rel="preconnect"'));
});

test("klasifikasi host: IP publik/privat/loopback/link-local/IPv6", () => {
  const kasus = [
    ["https://8.8.8.8/a", "publik"],
    ["https://1.1.1.1:8443/", "publik"],
    ["http://10.0.0.5/", "privat"],
    ["http://172.16.0.1/", "privat"],
    ["http://172.31.255.255/", "privat"],
    ["http://172.32.0.1/", "publik"],
    ["http://192.168.1.1/admin", "privat"],
    ["http://127.0.0.1:8080/", "loopback"],
    ["http://127.5.0.9/", "loopback"],
    // bentuk aneh dikanoniskan parser URL dulu (Vili)
    ["http://0x7f.1/", "loopback"],
    ["http://2130706433/", "loopback"],
    ["http://0177.0.0.1/", "loopback"],
    ["http://169.254.10.20/", "link-local"],
    ["http://100.64.0.1/", "khusus"],
    ["http://192.0.2.1/", "khusus"],
    ["http://224.0.0.1/", "khusus"],
    ["https://[2606:4700:4700::1111]/", "publik"],
    ["https://[::1]:8443/a", "loopback"],
    ["http://[fd00::1]/", "privat"],
    ["http://[fe80::1]/", "link-local"],
    ["http://[::ffff:127.0.0.1]/", "loopback"],
    ["http://[::ffff:192.168.0.1]/", "privat"],
    ["http://[2001:db8::1]/", "khusus"],
    ["http://localhost:3000/", "localhost"],
    ["http://LOCALHOST./", "localhost"],
    ["http://sub.localhost/", "localhost"],
    ["http://printer.local/", "lokal"],
    ["http://nas.rumah.local:5000/", "lokal"],
  ];
  for (const [teks, jenis] of kasus) {
    const seg = tautanDari(teks)[0];
    assert.ok(seg, teks);
    assert.equal(seg.kelasHost.jenis, jenis, teks);
    assert.ok(api.catatanTujuanTautan(seg).includes(seg.host),
      "catatan menyebut host kanonis: " + teks);
    assert.ok(api.labelTautanPesan(seg).includes("Perhatian:"),
      "label menyebut perhatian: " + teks);
  }
  // nama domain biasa dan mailto/tel tanpa kelas host
  assert.equal(tautanDari("https://contoh.id/")[0].kelasHost, null);
  assert.equal(api.klasifikasiHostTautan("contoh.id"), null);
  assert.equal(api.klasifikasiHostTautan(""), null);
});

test("catatan tujuan IP/localhost: lokal jadi tombol konfirmasi, publik tetap tautan", () => {
  const el = render("buka http://192.168.1.1/admin ya");
  assert.deepEqual(el.cari("A"), [],
    "lokal/privat tanpa href sebelum konfirmasi");
  const a = el.cari("BUTTON")[0];
  assert.equal(a.type, "button");
  assert.equal(a.href, undefined);
  assert.ok(a.atribut["aria-label"].includes(
    "membuka konfirmasi dulu sebelum dibuka"));
  const catatan = el.cari("SPAN")[0];
  assert.equal(catatan.className, "tautan-tujuan");
  assert.equal(catatan.textContent,
    "⚠ tujuan alamat IP jaringan lokal (privat): 192.168.1.1" +
    " — periksa sebelum membuka");
  assert.equal(a.atribut["aria-describedby"], catatan.id);
  assert.ok(a.title.includes("jaringan lokal (privat)"));
  // label beda publik vs privat vs localhost (Var)
  assert.ok(api.labelTautanPesan(
    tautanDari("https://8.8.8.8/")[0])
    .includes("alamat IP publik, bukan nama situs: 8.8.8.8"));
  assert.ok(api.labelTautanPesan(
    tautanDari("http://localhost:3000/")[0])
    .includes("localhost, perangkat ini sendiri: localhost:3000"));
  // tanpa izin permukaan (kutipan/cetak/sekali-lihat):
  // teks biasa, tidak ada tautan maupun catatan (Modi)
  const teks = render("http://127.0.0.1:8080/", true, false);
  assert.deepEqual(teks.cari("A"), []);
  assert.deepEqual(teks.cari("SPAN"), []);
  // monospace literal tanpa catatan
  assert.deepEqual(render("```http://127.0.0.1/```").cari("SPAN"), []);
  // domain biasa tanpa catatan/title/aria-describedby
  const biasa = render("https://contoh.id/");
  assert.deepEqual(biasa.cari("SPAN"), []);
  assert.equal(biasa.cari("A")[0].atribut["aria-describedby"],
    undefined);
});

test("userinfo + IP sekaligus: satu catatan gabungan rapi", () => {
  const el = render("https://situs-asli@192.168.1.1/masuk");
  const catatan = el.cari("SPAN");
  assert.equal(catatan.length, 1, "satu catatan, bukan dua");
  assert.equal(catatan[0].textContent,
    "⚠ tujuan sebenarnya: 192.168.1.1 — bagian sebelum @" +
    " bukan alamat tujuan; tujuan alamat IP jaringan lokal" +
    " (privat): 192.168.1.1 — periksa sebelum membuka");
  const seg = tautanDari("https://situs-asli@127.0.0.1/")[0];
  assert.ok(api.labelTautanPesan(seg).includes(
    "tujuan sebenarnya 127.0.0.1, bagian sebelum @ bukan" +
    " alamat tujuan; tujuan alamat IP perangkat ini" +
    " sendiri (loopback): 127.0.0.1"));
});

test("HTML ekspor: lokal/privat teks biasa, IP publik tautan + catatan", () => {
  const escape = (t) => String(t).replace(/&/g, "&amp;")
    .replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const html2 = api.formatKeHtml(
    "http://127.0.0.1:8080/ dan https://8.8.8.8/ dan " +
    "http://printer.local/ dan http://192.168.1.1/admin",
    escape, true, true);
  // lokal/privat/.local: teks biasa persis, tanpa tautan
  assert.ok(html2.startsWith("http://127.0.0.1:8080/ dan "));
  assert.ok(html2.includes(" dan http://printer.local/ dan " +
    "http://192.168.1.1/admin"));
  assert.equal((html2.match(/<a /g) || []).length, 1,
    "hanya IP publik yang jadi tautan di ekspor");
  assert.ok(html2.includes('href="https://8.8.8.8/"'));
  assert.ok(html2.includes("alamat IP publik, bukan nama situs:" +
    " 8.8.8.8"));
  const id = [...html2.matchAll(/aria-describedby="(tautan-tujuan-\d+)"/g)]
    .map((m) => m[1]);
  assert.equal(id.length, 1);
  assert.ok(html2.includes('<span class="tautan-tujuan" id="' +
    id[0] + '">'), "catatan ber-id sama: " + id[0]);
  // userinfo ke host lokal di ekspor juga teks biasa utuh
  assert.equal(api.formatKeHtml(
    "https://situs-asli@127.0.0.1/", escape, true, true),
    "https://situs-asli@127.0.0.1/");
  // tanpa izin ekspor: teks biasa tanpa catatan
  assert.equal(api.formatKeHtml("http://127.0.0.1/", escape, true),
    "http://127.0.0.1/");
});

test("CSS catatan tujuan: blok kecil di bawah tautan", () => {
  assert.ok(/\.tautan-tujuan\{display:block;/.test(html));
  assert.ok(html.includes(
    '".tautan-tujuan{display:block;margin-top:.15em;"'),
    "ekspor HTML catatan blok sama");
  assert.ok(html.includes(
    "catatan kecil di bawah tautan menyebut jenis tujuannya"),
    "keterangan pengaturan jujur");
});

test("konfirmasi wajib: localhost/.local/IP lokal, publik dan domain tidak", () => {
  for (const teks of [
    "http://localhost:3000/", "http://sub.localhost/",
    "http://LOCALHOST./", "http://printer.local/",
    "http://nas.rumah.local:5000/", "http://127.0.0.1:8080/",
    "http://127.5.0.9/", "http://10.0.0.5/",
    "http://172.16.0.1/", "http://172.31.255.255/",
    "http://192.168.1.1/admin", "http://169.254.10.20/",
    "http://100.64.0.1/", "http://192.0.2.1/",
    "http://198.18.0.1/", "http://224.0.0.1/",
    "http://0.0.0.0/", "https://[::1]:8443/a",
    "http://[::]/", "http://[fd00::1]/",
    "http://[fe80::1]/", "http://[2001:db8::1]/",
    // bentuk menyamar: parser URL menormalisasi dulu
    "http://127.1/", "http://0x7f000001/", "http://0x7f.1/",
    "http://0177.0.0.1/", "http://2130706433/",
    "http://[::ffff:127.0.0.1]/", "http://[::ffff:7f00:1]/",
    "http://bank.example@127.0.0.1/",
    "http://bank.example@192.168.1.1/",
  ]) {
    const seg = tautanDari(teks)[0];
    assert.ok(seg, teks);
    assert.equal(api.perluKonfirmasiTautan(seg), true, teks);
    const rencana = api.rencanaKonfirmasiTautan(seg, false);
    assert.equal(rencana.judul, "Buka tautan jaringan lokal?");
    assert.equal(rencana.tujuan, seg.href, teks);
    assert.ok(rencana.isi.includes(
      "Tujuan sebenarnya: " + seg.host), teks);
    assert.equal(rencana.tombolBatal, "Batal");
    assert.equal(rencana.tombolBuka, "Tetap buka");
    // PIN terkunci: tidak ada rencana dialog (Ebisu)
    assert.equal(api.rencanaKonfirmasiTautan(seg, true), null);
  }
  for (const teks of [
    "https://8.8.8.8/a", "https://1.1.1.1:8443/",
    "http://172.32.0.1/", "https://[2606:4700:4700::1111]/",
    "https://contoh.id/", "https://situs-asli@jahat.id/",
    "mailto:halo@contoh.id", "tel:0812-3456",
  ]) {
    const seg = tautanDari(teks)[0];
    assert.equal(api.perluKonfirmasiTautan(seg), false, teks);
    assert.equal(api.rencanaKonfirmasiTautan(seg, false), null);
  }
});

test("dialog konfirmasi: Batal duluan terfokus, batal tidak membuka apa pun", () => {
  const { el, dok } = renderDok("buka http://192.168.1.1/admin ya");
  const tombol = el.cari("BUTTON")[0];
  tombol.klik();
  const dlg = dok.body.cari("DIALOG")[0];
  assert.ok(dlg, "dialog muncul sesudah ketukan");
  assert.equal(dlg.atribut.role, "alertdialog");
  assert.ok(dlg.atribut["aria-labelledby"]);
  assert.ok(dlg.atribut["aria-describedby"]);
  assert.ok(dlg.textContent.includes("Buka tautan jaringan lokal?"));
  assert.ok(dlg.textContent.includes(
    "Tujuan sebenarnya: 192.168.1.1"));
  assert.ok(dlg.textContent.includes("http://192.168.1.1/admin"));
  assert.ok(!dlg.textContent.toLowerCase().includes("jangan tanya"),
    "tanpa pilihan jangan-tanya-lagi");
  const [batal, buka] = dlg.cari("BUTTON");
  assert.equal(batal.textContent, "Batal", "Batal duluan");
  assert.equal(buka.textContent, "Tetap buka");
  assert.equal(batal.terfokus, 1, "Batal terfokus awal");
  // ketukan ganda tidak mengantre dialog kedua
  tombol.klik();
  assert.equal(dok.body.cari("DIALOG").length, 1);
  batal.klik();
  assert.deepEqual(dok.body.cari("DIALOG"), [],
    "dialog tertutup sesudah Batal");
  assert.equal(dlg.textContent, "", "tujuan dihapus dari dialog");
  assert.equal(tombol.terfokus, 1, "fokus kembali ke tautan");
  // ketukan berikutnya wajib konfirmasi lagi
  tombol.klik();
  assert.equal(dok.body.cari("DIALOG").length, 1);
  api.tutupKonfirmasiTautanLokal();
  assert.deepEqual(dok.body.cari("DIALOG"), []);
});

test("dialog konfirmasi: Tetap buka membuka tujuan ternormalisasi sekali", () => {
  const seg = tautanDari("http://0x7f000001:8080/admin")[0];
  assert.equal(seg.href, "http://127.0.0.1:8080/admin");
  const dok = dokumenPalsu();
  const pemicu = new El("button");
  const dibuka = [];
  assert.equal(api.bukaKonfirmasiTautan(seg, dok, pemicu,
    { terkunci: () => false, buka: (h) => dibuka.push(h) }), true);
  const dlg = dok.body.cari("DIALOG")[0];
  const tetapBuka = dlg.cari("BUTTON")[1];
  tetapBuka.klik(); // Tetap buka
  assert.deepEqual(dibuka, ["http://127.0.0.1:8080/admin"]);
  assert.deepEqual(dok.body.cari("DIALOG"), []);
  // klik Tetap buka kedua tidak membuka lagi
  tetapBuka.klik();
  assert.equal(dibuka.length, 1);
});

test("dialog konfirmasi: kembali/ketuk luar = batal, PIN terkunci tidak muncul", () => {
  const seg = tautanDari("http://printer.local/")[0];
  for (const cara of ["cancel", "luar"]) {
    const dok = dokumenPalsu();
    const dibuka = [];
    api.bukaKonfirmasiTautan(seg, dok, new El("button"),
      { terkunci: () => false, buka: (h) => dibuka.push(h) });
    const dlg = dok.body.cari("DIALOG")[0];
    if (cara === "cancel")
      dlg.pendengar.cancel({ preventDefault() {} });
    else dlg.pendengar.click({ target: dlg });
    assert.deepEqual(dibuka, [], cara + " tidak membuka");
    assert.deepEqual(dok.body.cari("DIALOG"), []);
    assert.equal(dlg.textContent, "");
  }
  // PIN terkunci: dialog tidak muncul, tidak mengantre
  const dok = dokumenPalsu();
  assert.equal(api.bukaKonfirmasiTautan(seg, dok, new El("button"),
    { terkunci: () => true, buka: () => assert.fail("terbuka") }),
    false);
  assert.deepEqual(dok.body.cari("DIALOG"), []);
});

test("PIN mengunci saat dialog terbuka: batal, tujuan hilang, tidak mengantre", () => {
  const seg = tautanDari("http://127.0.0.1:8080/")[0];
  const dok = dokumenPalsu();
  let terkunci = false;
  const dibuka = [];
  api.bukaKonfirmasiTautan(seg, dok, new El("button"),
    { terkunci: () => terkunci, buka: (h) => dibuka.push(h) });
  const dlg = dok.body.cari("DIALOG")[0];
  const tetapBuka = dlg.cari("BUTTON")[1];
  terkunci = true;
  api.tutupKonfirmasiTautanLokal(); // dipanggil pinKunci()
  assert.deepEqual(dok.body.cari("DIALOG"), []);
  assert.equal(dlg.textContent, "",
    "tujuan tidak tampil di layar kunci");
  tetapBuka.klik();
  assert.deepEqual(dibuka, [], "tidak ada pembukaan mengantre");
  // sesudah kunci dibuka, ketukan baru konfirmasi ulang
  terkunci = false;
  assert.equal(api.bukaKonfirmasiTautan(seg, dok, new El("button"),
    { terkunci: () => terkunci, buka: (h) => dibuka.push(h) }), true);
  assert.equal(dok.body.cari("DIALOG").length, 1);
  api.tutupKonfirmasiTautanLokal();
  // pinKunci benar-benar memanggil pembatalan dialog
  assert.ok(html.includes(
    "try { tutupKonfirmasiTautanLokal(); } catch {}"));
  assert.ok(html.includes(
    "body.terkunci dialog.tautan-lokal-dlg{display:none}"));
});

test("permukaan konfirmasi: gelembung/berbintang/sematan sama, keterangan jujur", () => {
  // ketiganya lewat tambahFormatKe(..., true) yang sama
  // (dicek di tes permukaan); tombol tanpa href di semua
  const { el } = renderDok("*http://10.0.0.1/*");
  assert.deepEqual(el.semuaTag(), ["DIV", "STRONG", "BUTTON", "SPAN"]);
  assert.ok(html.includes("tanpa pilihan jangan tanya lagi"));
  assert.ok(html.includes(
    "di ekspor HTML tautan seperti itu jadi teks biasa"));
  assert.ok(html.includes("saat PIN terkunci dialognya tidak muncul"));
  assert.ok(html.includes(
    "IP publik, catatan kecil di bawah tautan"));
  // dialog: tombol sentuh minimal 48px, tujuan patah baris
  assert.ok(/\.tautan-lokal-dlg \.btn\{min-height:48px/.test(html));
  assert.ok(/\.tautan-lokal-tujuan\{[^}]*overflow-wrap:anywhere/
    .test(html));
  assert.ok(/button\.tautan-pesan\{[^}]*cursor:pointer/.test(html));
});
