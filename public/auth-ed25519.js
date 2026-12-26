// Ed25519 buat bukti pegang kunci ruangan: pasangan kunci diturunkan
// deterministik dari kunci ruangan (fragment #k=), kunci privat tidak
// pernah dikirim. WebCrypto dipakai kalau ada; cadangan JS murni
// (BigInt + SHA-512) buat browser lama. Dipakai halaman + service worker.
(function (global) {
  "use strict";
  const enc = new TextEncoder();
  const b64u = (bytes) => {
    let bin = "";
    for (let i = 0; i < bytes.length; i += 8192)
      bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(bin).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
  };

  async function deriveSeed(keyBytes, roomId) {
    const head = enc.encode("duan/ed25519/v1\n" + roomId + "\n");
    const gabung = new Uint8Array(head.length + keyBytes.length);
    gabung.set(head); gabung.set(keyBytes, head.length);
    return new Uint8Array(await crypto.subtle.digest("SHA-256", gabung));
  }

  /* ---------- cadangan JS murni (RFC 8032) ---------- */
  const Q = (1n << 255n) - 19n;
  const L = (1n << 252n) + 27742317777372353535851937790883648493n;
  const mod = (a) => ((a % Q) + Q) % Q;
  const powmod = (a, e) => {
    let r = 1n, b = mod(a);
    while (e > 0n) { if (e & 1n) r = (r * b) % Q; b = (b * b) % Q; e >>= 1n; }
    return r;
  };
  const inv = (a) => powmod(a, Q - 2n);
  const D = mod(-121665n * inv(121666n));
  const I = powmod(2n, (Q - 1n) / 4n);
  function xrecover(y) {
    const xx = mod((y * y - 1n) * inv(D * y * y + 1n));
    let x = powmod(xx, (Q + 3n) / 8n);
    if (mod(x * x - xx) !== 0n) x = mod(x * I);
    if (x % 2n !== 0n) x = Q - x;
    return x;
  }
  const BY = mod(4n * inv(5n));
  const BX = xrecover(BY);
  // titik koordinat extended (X, Y, Z, T), a = -1
  const pt = (x, y) => [x, y, 1n, mod(x * y)];
  const B = pt(BX, BY);
  const IDENT = [0n, 1n, 1n, 0n];
  function add(P, R) {
    const A = mod((P[1] - P[0]) * (R[1] - R[0]));
    const Bb = mod((P[1] + P[0]) * (R[1] + R[0]));
    const C = mod(2n * D * P[3] * R[3]);
    const Dd = mod(2n * P[2] * R[2]);
    const E = mod(Bb - A), F = mod(Dd - C), G = mod(Dd + C), H = mod(Bb + A);
    return [mod(E * F), mod(G * H), mod(F * G), mod(E * H)];
  }
  function scalarmult(P, e) {
    let R = IDENT, cur = P;
    while (e > 0n) { if (e & 1n) R = add(R, cur); cur = add(cur, cur); e >>= 1n; }
    return R;
  }
  function encodePoint(P) {
    const zi = inv(P[2]);
    const x = mod(P[0] * zi), y = mod(P[1] * zi);
    const out = new Uint8Array(32);
    let v = y;
    for (let i = 0; i < 32; i++) { out[i] = Number(v & 255n); v >>= 8n; }
    if (x & 1n) out[31] |= 128;
    return out;
  }
  const leToBig = (bytes) => {
    let v = 0n;
    for (let i = bytes.length - 1; i >= 0; i--) v = (v << 8n) | BigInt(bytes[i]);
    return v;
  };
  const bigToLe = (v, len) => {
    const out = new Uint8Array(len);
    for (let i = 0; i < len; i++) { out[i] = Number(v & 255n); v >>= 8n; }
    return out;
  };
  async function sha512(bytes) {
    return new Uint8Array(await crypto.subtle.digest("SHA-512", bytes));
  }
  async function pureKeypair(seed) {
    const h = await sha512(seed);
    const aBytes = h.slice(0, 32);
    aBytes[0] &= 248; aBytes[31] &= 63; aBytes[31] |= 64;
    const a = leToBig(aBytes);
    const pub = encodePoint(scalarmult(B, a));
    return { a, prefix: h.slice(32), pub };
  }
  async function pureSign(seed, msg) {
    const { a, prefix, pub } = await pureKeypair(seed);
    const rHash = await sha512(new Uint8Array([...prefix, ...msg]));
    const r = leToBig(rHash) % L;
    const rEnc = encodePoint(scalarmult(B, r));
    const kHash = await sha512(new Uint8Array([...rEnc, ...pub, ...msg]));
    const k = leToBig(kHash) % L;
    const S = (r + k * a) % L;
    return { sig: new Uint8Array([...rEnc, ...bigToLe(S, 32)]), pub };
  }

  /* ---------- jalur utama WebCrypto ---------- */
  const PKCS8_HEAD = new Uint8Array([0x30,0x2e,0x02,0x01,0x00,0x30,0x05,0x06,0x03,0x2b,0x65,0x70,0x04,0x22,0x04,0x20]);
  async function webcryptoKey(seed) {
    const der = new Uint8Array(PKCS8_HEAD.length + 32);
    der.set(PKCS8_HEAD); der.set(seed, PKCS8_HEAD.length);
    const priv = await crypto.subtle.importKey("pkcs8", der, { name: "Ed25519" }, true, ["sign"]);
    const jwk = await crypto.subtle.exportKey("jwk", priv);
    const pub = Uint8Array.from(atob(jwk.x.replaceAll("-", "+").replaceAll("_", "/")),
      (c) => c.charCodeAt(0));
    return { priv, pub };
  }

  // Hasil: { pubB64u, sign(msgBytes) -> Promise<sigB64u> }
  async function buatPenanda(keyBytes, roomId) {
    const seed = await deriveSeed(keyBytes, roomId);
    try {
      const { priv, pub } = await webcryptoKey(seed);
      return {
        pubB64u: b64u(pub),
        async sign(msg) {
          return b64u(new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" }, priv, msg)));
        },
      };
    } catch {
      const { pub } = await pureKeypair(seed);
      return {
        pubB64u: b64u(pub),
        async sign(msg) { return b64u((await pureSign(seed, msg)).sig); },
      };
    }
  }

  global.DuanAuth = { buatPenanda, deriveSeed, _pureSign: pureSign, _pureKeypair: pureKeypair, b64u };
})(typeof self !== "undefined" ? self : globalThis);
