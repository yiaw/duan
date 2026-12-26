//! Vektor pembanding diambil dari menjalankan implementasi yang sudah
//! jalan (Node v24, `public/auth-ed25519.js` jalur WebCrypto + JS murni,
//! keduanya sepakat) dengan kunci tes buatan 00..1f — bukan kunci asli.
//! Java juga dijalankan beneran (JDK di android-toolchain, core-src
//! Crypto.java + Ed25519.java) dan hasilnya sama persis semua di bawah,
//! termasuk seal Java yang dibuka Rust.

use duan_core::kripto::{self, Penanda};
use duan_core::ws::{encode_client_frame, Decoder, Event, GalatWs, Opcode};

fn unhex(s: &str) -> Vec<u8> {
    (0..s.len()).step_by(2).map(|i| u8::from_str_radix(&s[i..i + 2], 16).unwrap()).collect()
}
fn kunci_tes() -> Vec<u8> {
    (0u8..32).collect()
}
const ROOM_ID: &str = "630dcd2966c4336691125448bbb25b4ff412a49c732db2c8abc1b8581bd710dd";

#[test]
fn rfc8032_vektor_1_2_3() {
    let kasus: [(&str, &str, &[u8], &str); 3] = [
        (
            "9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60",
            "d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a",
            b"",
            "e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e065224901555fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b",
        ),
        (
            "4ccd089b28ff96da9db6c346ec114e0f5b8a319f35aba624da8cf6ed4fb8a6fb",
            "3d4017c3e843895a92b70aa74d1b7ebc9c982ccf2ec4968cc0cd55f12af4660c",
            &[0x72],
            "92a009a9f0d4cab8720e820b5f642540a2b27b5416503f8fb3762223ebdb69da085ac1e43e15996e458f3613d0f11d8c387b2eaeb4302aeeb00d291612bb0c00",
        ),
        (
            "c5aa8df43f9f837bedb7442f31dcb7b166d38535076f094b85ce3a2e0b4458f7",
            "fc51cd8e6218a1a38da47ed00230f0580816ed13ba3303ac5deb911548908025",
            &[0xaf, 0x82],
            "6291d657deec24024827e69c3abe01a30ce548a284743a445e3680d7db5ac3ac18ff9b538d16f290ae67f760984dc6594a7c15e9716ed28dc027beceea1ec40a",
        ),
    ];
    for (seed, pub_hex, msg, sig_hex) in kasus {
        let seed32: [u8; 32] = unhex(seed).try_into().unwrap();
        let p = Penanda::dari_seed(&seed32);
        assert_eq!(kripto::hex(&p.pub_bytes()), pub_hex);
        assert_eq!(kripto::hex(&p.sign(msg)), sig_hex);
        let sig64: [u8; 64] = unhex(sig_hex).try_into().unwrap();
        assert!(kripto::verifikasi(&p.pub_bytes(), msg, &sig64));
    }
}

#[test]
fn sama_dengan_js_web() {
    let kunci = kunci_tes();
    assert_eq!(kripto::room_id(&kunci).unwrap(), ROOM_ID);
    assert_eq!(
        kripto::room_proof(&kunci, ROOM_ID).unwrap(),
        "b2c5ef6ec927a07f834ff3fa5818982697d08498dfa5cb3d46818921e09d4683"
    );
    assert_eq!(
        kripto::hex(&kripto::derive_seed(&kunci, ROOM_ID).unwrap()),
        "e01a4ca2d2b422c120b2ed83988e329150ad34f6135a197db5434dd9d25cae8c"
    );
    let p = Penanda::dari_kunci(&kunci, ROOM_ID).unwrap();
    assert_eq!(p.pub_b64u(), "Q1rB20zGQaKaFD2DvCs9UvK1MXANCaVuW_TjlsoWFDo");
    assert_eq!(
        p.sign_join(ROOM_ID, "sesi-tes-123", "nonce-tes-456"),
        "NAbe3Gwn5Gg25aQUO_U1btYeVPOE3FPstnOSC8yNrpGG3dStZdw3pdPAYKdZvFdkWVFk28SgrhUDiVz84aIrAw"
    );
    assert_eq!(
        p.sign_enroll(ROOM_ID, "sesi-tes-123", "nonce-tes-456"),
        "mztgE7ETbjPfcEL-XlMDa5AnaSgcRqCITDiXsXXnF-NKdYUh-BPgCqvg-ggBXo6ob1edI7JO-1pt3Byx-lCzDw"
    );
}

#[test]
fn aes_gcm_vektor_js_dan_roundtrip() {
    let kunci = kunci_tes();
    let iv: [u8; 12] = unhex("a0a1a2a3a4a5a6a7a8a9aaab").try_into().unwrap();
    let plain = br#"{"type":"chat","text":"halo tes"}"#;
    let sealed = kripto::seal_bytes_iv(&kunci, &iv, plain).unwrap();
    assert_eq!(
        kripto::b64u(&sealed),
        "oKGio6SlpqeoqaqrnToIVDWuIIVABu-yc1js_ATJIWSwjWAE_WJJpgvOBiOv7JnUiKUttioEvpKq5qVbcA"
    );
    // hasil seal web (iv tetap) dibuka rust
    assert_eq!(
        kripto::open_json(&kunci, "oKGio6SlpqeoqaqrnToIVDWuIIVABu-yc1js_ATJIWSwjWAE_WJJpgvOBiOv7JnUiKUttioEvpKq5qVbcA").unwrap(),
        r#"{"type":"chat","text":"halo tes"}"#
    );
    // seal hasil Crypto.sealJson Java dibuka rust
    assert_eq!(
        kripto::open_json(&kunci, "gleTgW2xzP5XKbkEcdlgYRDAk61GICZoH1E7TYQyApr-yoTytuzO0Oyj").unwrap(),
        "halo dari java"
    );
    // roundtrip iv acak + pesan kosong + besar
    for isi in ["", "halo", &"x".repeat(100_000)] {
        let s = kripto::seal_json(&kunci, isi).unwrap();
        assert!(!s.contains('='));
        assert_eq!(kripto::open_json(&kunci, &s).unwrap(), isi);
    }
    // dua seal isi sama beda iv
    assert_ne!(kripto::seal_json(&kunci, "a").unwrap(), kripto::seal_json(&kunci, "a").unwrap());
}

#[test]
fn aes_gcm_rusak_ditolak() {
    let kunci = kunci_tes();
    let s = kripto::seal_json(&kunci, "rahasia tes").unwrap();
    let mut raw = kripto::dari_b64u(&s).unwrap();
    raw[20] ^= 1;
    assert!(kripto::open_bytes(&kunci, &raw).is_err());
    assert!(kripto::open_json(&kunci, "bukan!!base64").is_err());
    assert!(kripto::open_json(&kunci, "AAAA").is_err());
    assert!(kripto::room_id(&[1, 2, 3]).is_err());
}

fn frame_server(fin: bool, opcode: u8, payload: &[u8]) -> Vec<u8> {
    let mut f = vec![(if fin { 0x80 } else { 0 }) | opcode];
    let len = payload.len();
    if len < 126 {
        f.push(len as u8);
    } else if len <= 0xffff {
        f.push(126);
        f.extend_from_slice(&(len as u16).to_be_bytes());
    } else {
        f.push(127);
        f.extend_from_slice(&(len as u64).to_be_bytes());
    }
    f.extend_from_slice(payload);
    f
}

#[test]
fn ws_roundtrip_klien_dan_server() {
    // frame klien termasking: buka masking manual, isi harus balik
    for payload in [b"halo".to_vec(), vec![7u8; 200], vec![9u8; 70_000]] {
        let f = encode_client_frame(Opcode::Text, &payload, [1, 2, 3, 4]);
        assert_eq!(f[0], 0x81);
        assert_ne!(f[1] & 0x80, 0, "frame klien wajib masked");
        let (mask_pos, _) = match f[1] & 0x7f {
            126 => (4, 0),
            127 => (10, 0),
            _ => (2, 0),
        };
        let mask = &f[mask_pos..mask_pos + 4];
        let isi: Vec<u8> = f[mask_pos + 4..].iter().enumerate().map(|(i, b)| b ^ mask[i % 4]).collect();
        assert_eq!(isi, payload);
    }
    // frame server utuh, diumpan per byte (incremental)
    let mut d = Decoder::new();
    let f = frame_server(true, 1, b"{\"type\":\"chat\"}");
    let mut events = Vec::new();
    for b in &f {
        events.extend(d.feed(&[*b]).unwrap());
    }
    assert_eq!(events, vec![Event::Pesan { opcode: Opcode::Text, payload: b"{\"type\":\"chat\"}".to_vec() }]);
    // ping/pong/close + dua frame sekali feed
    let mut d = Decoder::new();
    let mut gabung = frame_server(true, 9, b"p");
    gabung.extend(frame_server(true, 2, &[1, 2, 3]));
    gabung.extend(frame_server(true, 8, &[]));
    assert_eq!(
        d.feed(&gabung).unwrap(),
        vec![
            Event::Ping(b"p".to_vec()),
            Event::Pesan { opcode: Opcode::Binary, payload: vec![1, 2, 3] },
            Event::Close(vec![]),
        ]
    );
}

#[test]
fn ws_fragmentasi_digabung() {
    let mut d = Decoder::new();
    assert!(d.feed(&frame_server(false, 1, b"halo ")).unwrap().is_empty());
    // ping boleh menyela di tengah fragmentasi
    assert_eq!(d.feed(&frame_server(true, 9, b"x")).unwrap(), vec![Event::Ping(b"x".to_vec())]);
    assert!(d.feed(&frame_server(false, 0, b"dunia")).unwrap().is_empty());
    assert_eq!(
        d.feed(&frame_server(true, 0, b"!")).unwrap(),
        vec![Event::Pesan { opcode: Opcode::Text, payload: b"halo dunia!".to_vec() }]
    );
}

#[test]
fn ws_frame_rusak_ditolak() {
    let kasus: Vec<(Vec<u8>, GalatWs)> = vec![
        (vec![0xc1, 0x00], GalatWs::RsvTidakNol),                     // RSV1 nyala
        (vec![0x81, 0x80, 1, 2, 3, 4], GalatWs::ServerTermasking),    // server masked
        (vec![0x83, 0x00], GalatWs::OpcodeTidakDikenal(3)),
        (vec![0x09, 0x00], GalatWs::KontrolTerfragmentasi),           // ping fin=0
        (frame_server(true, 9, &[0u8; 126]), GalatWs::KontrolKepanjangan),
        (vec![0x81, 126, 0, 100], GalatWs::PanjangTidakMinimal),      // 100 pakai 126
        (vec![0x81, 127, 0, 0, 0, 0, 0, 0, 0xff, 0xff], GalatWs::PanjangTidakMinimal),
        // header ngaku 64MiB+1: ditolak dari header, tanpa nunggu payload
        (vec![0x82, 127, 0, 0, 0, 0, 0x04, 0x00, 0x00, 0x01], GalatWs::FrameKegedean),
        (frame_server(true, 0, b"x"), GalatWs::ContinuationTanpaAwal),
    ];
    for (frame, galat) in kasus {
        assert_eq!(Decoder::new().feed(&frame), Err(galat), "frame {frame:02x?}");
    }
    // data baru di tengah fragmentasi
    let mut d = Decoder::new();
    d.feed(&frame_server(false, 1, b"a")).unwrap();
    assert_eq!(d.feed(&frame_server(true, 1, b"b")), Err(GalatWs::DataDiTengahFragmentasi));
}

#[test]
fn ws_batas_total_fragmentasi_64mb() {
    // fragmen pertama 40MiB + continuation 40MiB > 64MiB harus ditolak;
    // header continuation saja cukup buat bukti tanpa alokasi 80MiB payload
    // di tes: umpankan payload beneran tapi cuma sekali, masih wajar.
    let besar = vec![0u8; 40 * 1024 * 1024];
    let mut d = Decoder::new();
    d.feed(&frame_server(false, 2, &besar)).unwrap();
    assert_eq!(d.feed(&frame_server(true, 0, &besar)), Err(GalatWs::PesanKegedean));
}

#[test]
fn helper_jni_baru() {
    // sha256_hex satu + dua bagian, padanan Crypto.hex(Crypto.sha256(...))
    let kunci = kunci_tes();
    assert_eq!(kripto::sha256_hex(&[&kunci]), ROOM_ID);
    assert_eq!(
        kripto::sha256_hex(&[&kunci, ROOM_ID.as_bytes()]),
        kripto::room_proof(&kunci, ROOM_ID).unwrap()
    );
    assert_eq!(kripto::sha256_hex(&[&kunci, b""]), ROOM_ID);
    // b64u/fromB64u roundtrip + padding ditoleransi, karakter asing ditolak
    for data in [&b""[..], b"a", b"ab", b"abc", &[0xffu8, 0x00, 0xfe][..]] {
        assert_eq!(kripto::dari_b64u(&kripto::b64u(data)).unwrap(), data);
    }
    assert_eq!(kripto::dari_b64u("YWI=").unwrap(), b"ab");
    assert!(kripto::dari_b64u("a+b/").is_err());
    // seal/open bytes mentah (foto/file/stiker di Kotlin)
    let plain = vec![7u8; 100_000];
    let sealed = kripto::seal_bytes(&kunci, &plain).unwrap();
    assert_eq!(sealed.len(), 12 + plain.len() + 16);
    assert_eq!(kripto::open_bytes(&kunci, &sealed).unwrap(), plain);
    let mut rusak = sealed.clone();
    rusak[20] ^= 1;
    assert!(kripto::open_bytes(&kunci, &rusak).is_err());
    assert!(kripto::open_bytes(&kunci, &sealed[..20]).is_err());
    // frame acak opcode teks/pong: termasking, fin, opcode bener
    for op in [Opcode::Text, Opcode::Pong] {
        let f = duan_core::ws::encode_client_frame_acak(op, b"halo").unwrap();
        assert_eq!(f[0], 0x80 | op as u8);
        assert_eq!(f[1], 0x80 | 4);
        let mask = &f[2..6];
        let plain: Vec<u8> = f[6..].iter().enumerate().map(|(i, b)| b ^ mask[i % 4]).collect();
        assert_eq!(plain, b"halo");
    }
}
