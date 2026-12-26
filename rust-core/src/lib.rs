//! Inti Rust prototipe Duan. Format byte-per-byte sama dengan
//! `public/auth-ed25519.js` + `public/index.html` (web) dan
//! `android-native/core-src/com/dikri/duan/{Crypto,Ed25519,WsClient}.java`:
//!
//! - kunci ruangan 32 byte; `roomId = hex(SHA-256(kunci))`
//! - bukti lama (enrollment sekali): `hex(SHA-256(kunci || roomId_utf8))`
//! - seed Ed25519: `SHA-256("duan/ed25519/v1\n" + roomId + "\n" || kunci)`
//! - pesan join: `"duan/join/v1\n{roomId}\n{sessionId}\n{nonce}"`
//! - pesan enroll: `"duan/enroll/v1\n{roomId}\n{sessionId}\n{nonce}\n{pubB64u}"`
//!   (persis yang diverifikasi `src/worker.js` `verifikasiAuth`)
//! - seal: AES-256-GCM, iv 12 byte acak di depan ciphertext+tag 16 byte,
//!   seluruhnya base64url tanpa padding
//! - frame WebSocket RFC 6455: klien termasking, server tidak termasking,
//!   fragmentasi digabung dengan batas total 64 MiB

pub mod kripto;
pub mod ws;

#[cfg(feature = "jni")]
pub mod jni_binding;

pub use kripto::{
    b64u, dari_b64u, derive_seed, hex, open_bytes, open_json, room_id, room_proof, seal_bytes,
    seal_bytes_iv, seal_json, sha256_hex, Penanda,
};
pub use ws::{encode_client_frame, encode_client_text, Decoder, Event, Opcode, MAX_PESAN};
