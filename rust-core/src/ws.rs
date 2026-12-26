//! Codec frame WebSocket RFC 6455, padanan `WsClient.java`:
//! frame klien wajib termasking, frame server dibaca utuh termasuk
//! fragmentasi, batas 64 MiB per frame dan per pesan hasil gabungan.
//! Lebih ketat dari Java di hal yang RFC memang mewajibkan: RSV harus 0,
//! frame server tidak boleh termasking, frame kontrol tidak boleh
//! terfragmentasi dan payload-nya <= 125, panjang harus encoding minimal,
//! opcode tidak dikenal ditolak. Server Cloudflare memenuhi semuanya.

/// Batas total satu pesan (dan satu frame): 64 MiB, sama kayak Java.
pub const MAX_PESAN: usize = 64 * 1024 * 1024;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Opcode {
    Continuation = 0,
    Text = 1,
    Binary = 2,
    Close = 8,
    Ping = 9,
    Pong = 10,
}
impl Opcode {
    fn dari(v: u8) -> Option<Self> {
        Some(match v {
            0 => Self::Continuation,
            1 => Self::Text,
            2 => Self::Binary,
            8 => Self::Close,
            9 => Self::Ping,
            10 => Self::Pong,
            _ => return None,
        })
    }
    fn kontrol(self) -> bool {
        matches!(self, Self::Close | Self::Ping | Self::Pong)
    }
}

#[derive(Debug, PartialEq, Eq)]
pub enum Event {
    /// Pesan utuh (fragmentasi sudah digabung); opcode Text atau Binary.
    Pesan { opcode: Opcode, payload: Vec<u8> },
    Ping(Vec<u8>),
    Pong(Vec<u8>),
    Close(Vec<u8>),
}

#[derive(Debug, PartialEq, Eq)]
pub enum GalatWs {
    RsvTidakNol,
    ServerTermasking,
    OpcodeTidakDikenal(u8),
    KontrolTerfragmentasi,
    KontrolKepanjangan,
    PanjangTidakMinimal,
    FrameKegedean,
    PesanKegedean,
    ContinuationTanpaAwal,
    DataDiTengahFragmentasi,
}
impl core::fmt::Display for GalatWs {
    fn fmt(&self, f: &mut core::fmt::Formatter<'_>) -> core::fmt::Result {
        write!(f, "{self:?}")
    }
}
impl std::error::Error for GalatWs {}
pub type Hasil<T> = Result<T, GalatWs>;

/// Encode satu frame klien termasking (fin=1), mask dari pemanggil
/// biar deterministik buat tes.
pub fn encode_client_frame(opcode: Opcode, payload: &[u8], mask: [u8; 4]) -> Vec<u8> {
    let mut f = Vec::with_capacity(payload.len() + 14);
    f.push(0x80 | opcode as u8);
    let len = payload.len();
    if len < 126 {
        f.push(0x80 | len as u8);
    } else if len <= 0xffff {
        f.push(0x80 | 126);
        f.extend_from_slice(&(len as u16).to_be_bytes());
    } else {
        f.push(0x80 | 127);
        f.extend_from_slice(&(len as u64).to_be_bytes());
    }
    f.extend_from_slice(&mask);
    f.extend(payload.iter().enumerate().map(|(i, b)| b ^ mask[i % 4]));
    f
}

/// Frame klien mask acak buat opcode apa pun yang dipakai aplikasi
/// (1 teks, 10 pong), padanan `WsClient.sendFrame` Java lama.
pub fn encode_client_frame_acak(
    opcode: Opcode,
    payload: &[u8],
) -> Result<Vec<u8>, crate::kripto::Galat> {
    let mut mask = [0u8; 4];
    getrandom::fill(&mut mask).map_err(|_| crate::kripto::Galat::AcakGagal)?;
    Ok(encode_client_frame(opcode, payload, mask))
}

/// Frame teks klien dengan mask acak, padanan `WsClient.sendText`.
pub fn encode_client_text(teks: &str) -> Result<Vec<u8>, crate::kripto::Galat> {
    let mut mask = [0u8; 4];
    getrandom::fill(&mut mask).map_err(|_| crate::kripto::Galat::AcakGagal)?;
    Ok(encode_client_frame(Opcode::Text, teks.as_bytes(), mask))
}

/// Frame pong balasan ping, mask acak (Java: `sendFrame(10, payload)`).
pub fn encode_client_pong(payload: &[u8]) -> Result<Vec<u8>, crate::kripto::Galat> {
    let mut mask = [0u8; 4];
    getrandom::fill(&mut mask).map_err(|_| crate::kripto::Galat::AcakGagal)?;
    Ok(encode_client_frame(Opcode::Pong, payload, mask))
}

/// Decoder incremental frame server: umpankan potongan byte apa pun,
/// dapat event utuh. Sesudah galat, decoder jangan dipakai lagi
/// (koneksi memang harus diputus, sama kayak Java yang keluar loop).
#[derive(Default)]
pub struct Decoder {
    buf: Vec<u8>,
    frag_opcode: Option<Opcode>,
    frag: Vec<u8>,
}

impl Decoder {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn feed(&mut self, data: &[u8]) -> Hasil<Vec<Event>> {
        self.buf.extend_from_slice(data);
        let mut events = Vec::new();
        loop {
            let Some((fin, opcode, payload, terpakai)) = self.coba_parse()? else {
                break;
            };
            self.buf.drain(..terpakai);
            match opcode {
                Opcode::Ping => events.push(Event::Ping(payload)),
                Opcode::Pong => events.push(Event::Pong(payload)),
                Opcode::Close => events.push(Event::Close(payload)),
                Opcode::Text | Opcode::Binary => {
                    if self.frag_opcode.is_some() {
                        return Err(GalatWs::DataDiTengahFragmentasi);
                    }
                    if fin {
                        events.push(Event::Pesan { opcode, payload });
                    } else {
                        self.frag_opcode = Some(opcode);
                        self.frag = payload;
                    }
                }
                Opcode::Continuation => {
                    let Some(awal) = self.frag_opcode else {
                        return Err(GalatWs::ContinuationTanpaAwal);
                    };
                    if self.frag.len() + payload.len() > MAX_PESAN {
                        return Err(GalatWs::PesanKegedean);
                    }
                    self.frag.extend_from_slice(&payload);
                    if fin {
                        events.push(Event::Pesan {
                            opcode: awal,
                            payload: core::mem::take(&mut self.frag),
                        });
                        self.frag_opcode = None;
                    }
                }
            }
        }
        Ok(events)
    }

    /// `Ok(None)` = byte belum cukup, tunggu feed berikutnya.
    fn coba_parse(&self) -> Hasil<Option<(bool, Opcode, Vec<u8>, usize)>> {
        let b = &self.buf;
        if b.len() < 2 {
            return Ok(None);
        }
        let (b0, b1) = (b[0], b[1]);
        if b0 & 0x70 != 0 {
            return Err(GalatWs::RsvTidakNol);
        }
        let fin = b0 & 0x80 != 0;
        let opcode = Opcode::dari(b0 & 0x0f).ok_or(GalatWs::OpcodeTidakDikenal(b0 & 0x0f))?;
        if b1 & 0x80 != 0 {
            return Err(GalatWs::ServerTermasking);
        }
        let mut pos = 2usize;
        let len: u64 = match b1 & 0x7f {
            126 => {
                if b.len() < pos + 2 {
                    return Ok(None);
                }
                let v = u16::from_be_bytes([b[pos], b[pos + 1]]) as u64;
                pos += 2;
                if v < 126 {
                    return Err(GalatWs::PanjangTidakMinimal);
                }
                v
            }
            127 => {
                if b.len() < pos + 8 {
                    return Ok(None);
                }
                let v = u64::from_be_bytes(b[pos..pos + 8].try_into().unwrap());
                pos += 8;
                if v <= 0xffff {
                    return Err(GalatWs::PanjangTidakMinimal);
                }
                v
            }
            v => v as u64,
        };
        if len > MAX_PESAN as u64 {
            return Err(GalatWs::FrameKegedean);
        }
        if opcode.kontrol() {
            if !fin {
                return Err(GalatWs::KontrolTerfragmentasi);
            }
            if len > 125 {
                return Err(GalatWs::KontrolKepanjangan);
            }
        }
        let len = len as usize;
        if b.len() < pos + len {
            return Ok(None);
        }
        Ok(Some((fin, opcode, b[pos..pos + len].to_vec(), pos + len)))
    }
}
