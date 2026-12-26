use aes_gcm::aead::{Aead, KeyInit};
use aes_gcm::{Aes256Gcm, Key, Nonce};
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine as _};
use ed25519_dalek::{Signature, Signer, SigningKey, VerifyingKey};
use sha2::{Digest, Sha256};

#[derive(Debug, PartialEq, Eq)]
pub enum Galat {
    Base64,
    KunciBukan32,
    TerlaluPendek,
    DekripsiGagal,
    AcakGagal,
    Utf8,
}
impl core::fmt::Display for Galat {
    fn fmt(&self, f: &mut core::fmt::Formatter<'_>) -> core::fmt::Result {
        write!(f, "{self:?}")
    }
}
impl std::error::Error for Galat {}
pub type Hasil<T> = Result<T, Galat>;

pub fn b64u(b: &[u8]) -> String {
    URL_SAFE_NO_PAD.encode(b)
}

/// Base64url; padding `=` di ujung ditoleransi (Java `getUrlDecoder` juga
/// menerimanya), karakter di luar alfabet url ditolak.
pub fn dari_b64u(s: &str) -> Hasil<Vec<u8>> {
    let bersih = s.trim_end_matches('=');
    if bersih.bytes().any(|c| !(c.is_ascii_alphanumeric() || c == b'-' || c == b'_')) {
        return Err(Galat::Base64);
    }
    URL_SAFE_NO_PAD.decode(bersih).map_err(|_| Galat::Base64)
}

pub fn hex(b: &[u8]) -> String {
    let mut s = String::with_capacity(b.len() * 2);
    for x in b {
        s.push_str(&format!("{x:02x}"));
    }
    s
}

fn sha256(parts: &[&[u8]]) -> [u8; 32] {
    let mut h = Sha256::new();
    for p in parts {
        h.update(p);
    }
    h.finalize().into()
}

/// `hex(SHA-256(bagian...))`, padanan `Crypto.hex(Crypto.sha256(...))` Java.
/// Dipakai Kotlin buat roomId/roomProof/clientId.
pub fn sha256_hex(parts: &[&[u8]]) -> String {
    hex(&sha256(parts))
}

fn kunci32(kunci: &[u8]) -> Hasil<&[u8; 32]> {
    kunci.try_into().map_err(|_| Galat::KunciBukan32)
}

/// `roomId = hex(SHA-256(kunci))`, sama kayak `setupCrypto` di web.
pub fn room_id(kunci: &[u8]) -> Hasil<String> {
    Ok(hex(&sha256(&[kunci32(kunci)?])))
}

/// Bukti lama buat enrollment sekali: `hex(SHA-256(kunci || roomId))`.
pub fn room_proof(kunci: &[u8], room_id: &str) -> Hasil<String> {
    Ok(hex(&sha256(&[kunci32(kunci)?, room_id.as_bytes()])))
}

/// Seed Ed25519 deterministik, sama kayak `deriveSeed` JS/Java.
pub fn derive_seed(kunci: &[u8], room_id: &str) -> Hasil<[u8; 32]> {
    let kepala = format!("duan/ed25519/v1\n{room_id}\n");
    Ok(sha256(&[kepala.as_bytes(), kunci32(kunci)?]))
}

/// Penanda bukti pegang kunci ruangan (Ed25519 RFC 8032 deterministik).
pub struct Penanda {
    signing: SigningKey,
}

impl Penanda {
    pub fn dari_kunci(kunci: &[u8], room_id: &str) -> Hasil<Self> {
        Ok(Self::dari_seed(&derive_seed(kunci, room_id)?))
    }
    pub fn dari_seed(seed: &[u8; 32]) -> Self {
        Self { signing: SigningKey::from_bytes(seed) }
    }
    pub fn pub_bytes(&self) -> [u8; 32] {
        self.signing.verifying_key().to_bytes()
    }
    pub fn pub_b64u(&self) -> String {
        b64u(&self.pub_bytes())
    }
    pub fn sign(&self, pesan: &[u8]) -> [u8; 64] {
        self.signing.sign(pesan).to_bytes()
    }
    pub fn sign_b64u(&self, pesan: &[u8]) -> String {
        b64u(&self.sign(pesan))
    }
    /// Pesan join persis worker: `duan/join/v1\n{roomId}\n{sessionId}\n{nonce}`
    pub fn sign_join(&self, room_id: &str, session_id: &str, nonce: &str) -> String {
        self.sign_b64u(format!("duan/join/v1\n{room_id}\n{session_id}\n{nonce}").as_bytes())
    }
    /// Pesan enroll persis worker, pub ikut ditandatangani.
    pub fn sign_enroll(&self, room_id: &str, session_id: &str, nonce: &str) -> String {
        self.sign_b64u(
            format!(
                "duan/enroll/v1\n{room_id}\n{session_id}\n{nonce}\n{}",
                self.pub_b64u()
            )
            .as_bytes(),
        )
    }
}

/// Verifikasi tanda tangan (buat tes + pemakaian nanti), strict RFC 8032.
pub fn verifikasi(pub_bytes: &[u8; 32], pesan: &[u8], sig: &[u8; 64]) -> bool {
    let Ok(vk) = VerifyingKey::from_bytes(pub_bytes) else { return false };
    vk.verify_strict(pesan, &Signature::from_bytes(sig)).is_ok()
}

fn acak(buf: &mut [u8]) -> Hasil<()> {
    getrandom::fill(buf).map_err(|_| Galat::AcakGagal)
}

/// Seal dengan iv pilihan pemanggil (buat vektor tes deterministik).
/// Hasil mentah: iv(12) || ciphertext || tag(16).
pub fn seal_bytes_iv(kunci: &[u8], iv: &[u8; 12], plain: &[u8]) -> Hasil<Vec<u8>> {
    let cipher = Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(kunci32(kunci)?));
    let ct = cipher
        .encrypt(Nonce::from_slice(iv), plain)
        .map_err(|_| Galat::DekripsiGagal)?;
    let mut out = Vec::with_capacity(12 + ct.len());
    out.extend_from_slice(iv);
    out.extend_from_slice(&ct);
    Ok(out)
}

/// Seal iv acak, sama kayak `Crypto.sealBytes` Java / `seal` web.
pub fn seal_bytes(kunci: &[u8], plain: &[u8]) -> Hasil<Vec<u8>> {
    let mut iv = [0u8; 12];
    acak(&mut iv)?;
    seal_bytes_iv(kunci, &iv, plain)
}

pub fn open_bytes(kunci: &[u8], raw: &[u8]) -> Hasil<Vec<u8>> {
    if raw.len() < 12 + 16 {
        return Err(Galat::TerlaluPendek);
    }
    let cipher = Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(kunci32(kunci)?));
    cipher
        .decrypt(Nonce::from_slice(&raw[..12]), &raw[12..])
        .map_err(|_| Galat::DekripsiGagal)
}

pub fn seal_json(kunci: &[u8], json: &str) -> Hasil<String> {
    Ok(b64u(&seal_bytes(kunci, json.as_bytes())?))
}

pub fn open_json(kunci: &[u8], data_b64u: &str) -> Hasil<String> {
    let plain = open_bytes(kunci, &dari_b64u(data_b64u)?)?;
    String::from_utf8(plain).map_err(|_| Galat::Utf8)
}
