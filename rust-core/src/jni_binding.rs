//! Binding JNI buat `app.duan.RustCore` (object Kotlin di
//! android-native). Nama fungsi `native*` biar wrapper Kotlin yang
//! non-null + melempar exception (perilaku sama kayak Crypto.java lama)
//! bisa pakai nama bersihnya. Semua fungsi mengembalikan null kalau
//! masukan tidak sah / gagal, tidak melempar exception dan tidak panic
//! menyeberangi batas JNI.

use crate::kripto;
use crate::ws;
use jni::objects::{JByteArray, JObject, JString};
use jni::sys::{jbyteArray, jint, jstring};
use jni::JNIEnv;
use std::ptr::null_mut;

fn ke_jstring(env: &mut JNIEnv, hasil: Option<String>) -> jstring {
    match hasil {
        Some(s) => env.new_string(s).map(|j| j.into_raw()).unwrap_or(null_mut()),
        None => null_mut(),
    }
}
fn ke_jbytes(env: &mut JNIEnv, hasil: Option<Vec<u8>>) -> jbyteArray {
    match hasil {
        Some(b) => env
            .byte_array_from_slice(&b)
            .map(|a| a.into_raw())
            .unwrap_or(null_mut()),
        None => null_mut(),
    }
}
fn bytes(env: &JNIEnv, arr: &JByteArray) -> Option<Vec<u8>> {
    env.convert_byte_array(arr).ok()
}
fn teks(env: &mut JNIEnv, s: &JString) -> Option<String> {
    env.get_string(s).ok().map(|j| j.into())
}

#[no_mangle]
pub extern "system" fn Java_app_duan_RustCore_nativeRoomId(
    mut env: JNIEnv,
    _obj: JObject,
    kunci_arr: JByteArray,
) -> jstring {
    let hasil = bytes(&env, &kunci_arr).and_then(|k| kripto::room_id(&k).ok());
    ke_jstring(&mut env, hasil)
}

#[no_mangle]
pub extern "system" fn Java_app_duan_RustCore_nativeRoomProof(
    mut env: JNIEnv,
    _obj: JObject,
    kunci_arr: JByteArray,
    room_id: JString,
) -> jstring {
    let hasil = (|| {
        let k = bytes(&env, &kunci_arr)?;
        let r = teks(&mut env, &room_id)?;
        kripto::room_proof(&k, &r).ok()
    })();
    ke_jstring(&mut env, hasil)
}

#[no_mangle]
pub extern "system" fn Java_app_duan_RustCore_nativePubB64u(
    mut env: JNIEnv,
    _obj: JObject,
    kunci_arr: JByteArray,
    room_id: JString,
) -> jstring {
    let hasil = (|| {
        let k = bytes(&env, &kunci_arr)?;
        let r = teks(&mut env, &room_id)?;
        kripto::Penanda::dari_kunci(&k, &r).ok().map(|p| p.pub_b64u())
    })();
    ke_jstring(&mut env, hasil)
}

#[no_mangle]
pub extern "system" fn Java_app_duan_RustCore_nativeSignJoin(
    mut env: JNIEnv,
    _obj: JObject,
    kunci_arr: JByteArray,
    room_id: JString,
    session_id: JString,
    nonce: JString,
) -> jstring {
    let hasil = (|| {
        let k = bytes(&env, &kunci_arr)?;
        let (r, s, n) = (teks(&mut env, &room_id)?, teks(&mut env, &session_id)?, teks(&mut env, &nonce)?);
        kripto::Penanda::dari_kunci(&k, &r).ok().map(|p| p.sign_join(&r, &s, &n))
    })();
    ke_jstring(&mut env, hasil)
}

#[no_mangle]
pub extern "system" fn Java_app_duan_RustCore_nativeSignEnroll(
    mut env: JNIEnv,
    _obj: JObject,
    kunci_arr: JByteArray,
    room_id: JString,
    session_id: JString,
    nonce: JString,
) -> jstring {
    let hasil = (|| {
        let k = bytes(&env, &kunci_arr)?;
        let (r, s, n) = (teks(&mut env, &room_id)?, teks(&mut env, &session_id)?, teks(&mut env, &nonce)?);
        kripto::Penanda::dari_kunci(&k, &r).ok().map(|p| p.sign_enroll(&r, &s, &n))
    })();
    ke_jstring(&mut env, hasil)
}

#[no_mangle]
pub extern "system" fn Java_app_duan_RustCore_nativeSealJson(
    mut env: JNIEnv,
    _obj: JObject,
    kunci_arr: JByteArray,
    json: JString,
) -> jstring {
    let hasil = (|| {
        let k = bytes(&env, &kunci_arr)?;
        let j = teks(&mut env, &json)?;
        kripto::seal_json(&k, &j).ok()
    })();
    ke_jstring(&mut env, hasil)
}

#[no_mangle]
pub extern "system" fn Java_app_duan_RustCore_nativeOpenJson(
    mut env: JNIEnv,
    _obj: JObject,
    kunci_arr: JByteArray,
    data: JString,
) -> jstring {
    let hasil = (|| {
        let k = bytes(&env, &kunci_arr)?;
        let d = teks(&mut env, &data)?;
        kripto::open_json(&k, &d).ok()
    })();
    ke_jstring(&mut env, hasil)
}

#[no_mangle]
pub extern "system" fn Java_app_duan_RustCore_nativeB64u(
    mut env: JNIEnv,
    _obj: JObject,
    data: JByteArray,
) -> jstring {
    let hasil = bytes(&env, &data).map(|b| kripto::b64u(&b));
    ke_jstring(&mut env, hasil)
}

#[no_mangle]
pub extern "system" fn Java_app_duan_RustCore_nativeFromB64u(
    mut env: JNIEnv,
    _obj: JObject,
    s: JString,
) -> jbyteArray {
    let hasil = teks(&mut env, &s).and_then(|t| kripto::dari_b64u(&t).ok());
    ke_jbytes(&mut env, hasil)
}

/// hex(SHA-256(a || b)); b kosong = satu bagian, sama kayak
/// `Crypto.hex(Crypto.sha256(a))` / `sha256(a, b)` Java.
#[no_mangle]
pub extern "system" fn Java_app_duan_RustCore_nativeSha256Hex(
    mut env: JNIEnv,
    _obj: JObject,
    a: JByteArray,
    b: JByteArray,
) -> jstring {
    let hasil = (|| {
        let a = bytes(&env, &a)?;
        let b = bytes(&env, &b)?;
        Some(kripto::sha256_hex(&[&a, &b]))
    })();
    ke_jstring(&mut env, hasil)
}

#[no_mangle]
pub extern "system" fn Java_app_duan_RustCore_nativeSealBytes(
    mut env: JNIEnv,
    _obj: JObject,
    kunci_arr: JByteArray,
    plain: JByteArray,
) -> jbyteArray {
    let hasil = (|| {
        let k = bytes(&env, &kunci_arr)?;
        let p = bytes(&env, &plain)?;
        kripto::seal_bytes(&k, &p).ok()
    })();
    ke_jbytes(&mut env, hasil)
}

#[no_mangle]
pub extern "system" fn Java_app_duan_RustCore_nativeOpenBytes(
    mut env: JNIEnv,
    _obj: JObject,
    kunci_arr: JByteArray,
    raw: JByteArray,
) -> jbyteArray {
    let hasil = (|| {
        let k = bytes(&env, &kunci_arr)?;
        let r = bytes(&env, &raw)?;
        kripto::open_bytes(&k, &r).ok()
    })();
    ke_jbytes(&mut env, hasil)
}

/// Encode frame klien termasking (opcode 1 teks / 10 pong, mask acak),
/// padanan `WsClient.sendFrame` Java lama.
#[no_mangle]
pub extern "system" fn Java_app_duan_RustCore_nativeWsEncodeFrame(
    mut env: JNIEnv,
    _obj: JObject,
    opcode: jint,
    payload: JByteArray,
) -> jbyteArray {
    let hasil = (|| {
        let p = bytes(&env, &payload)?;
        let op = match opcode {
            1 => ws::Opcode::Text,
            10 => ws::Opcode::Pong,
            _ => return None,
        };
        ws::encode_client_frame_acak(op, &p).ok()
    })();
    ke_jbytes(&mut env, hasil)
}
