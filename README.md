# Duan

Chat ringan buat dua orang. Alternatif WhatsApp buat yang cuma butuh ngobrol
berdua tanpa aplikasi berat: buka link, langsung chat. Tanpa akun, tanpa
nomor HP, tanpa install, dan pesan terenkripsi ujung ke ujung.

Duan **tanpa AI sama sekali**. Tidak ada chatbot, tidak ada asisten, tidak
ada yang membaca obrolanmu di tengah. Server hanya meneruskan ciphertext
(teks acak hasil enkripsi) dan tidak punya kuncinya.

## Kenapa ringan

- **Tanpa akun dan nomor HP.** Link per orang adalah identitasnya. Klik
  link, langsung masuk sebagai dirimu, di perangkat mana pun.
- **Jalan di browser.** HP kentang pun sanggup, tidak ada aplikasi ratusan
  MB yang harus dipasang. Bisa juga dipasang jadi PWA dari menu browser.
- **Hemat RAM, baterai, kuota.** Satu halaman web kecil, foto dikompres
  sebelum kirim, tidak ada proses latar yang jalan terus.
- **Terenkripsi ujung ke ujung.** Pesan dienkripsi AES-GCM 256-bit di
  perangkat pengirim, dibuka hanya di perangkat penerima. Kunci ruangan
  ada di fragment URL (`#k=...`) dan tidak pernah dikirim ke server.
- **Video call sambil chat.** Telepon suara dan video WebRTC langsung
  antar perangkat, chat tetap bisa dipakai selama panggilan.
- **Antre offline.** Pesan yang dikirim saat koneksi putus terkirim sendiri
  begitu koneksi pulih.
- **Deploy sendiri.** Servernya Cloudflare Worker + Durable Object + R2
  punyamu sendiri. Tidak ada server orang lain yang ikut menyimpan.

Fitur lain: foto, stiker, voice note, file, reaksi, balas pesan, cari chat,
tanda mengetik dan dibaca, status online, wallpaper, tema terang/gelap,
notifikasi push (opsional, pakai kunci VAPID sendiri).

## Duan lawan WhatsApp, jujur saja

| | Duan | WhatsApp |
|---|---|---|
| Akun | Tanpa akun, tanpa nomor HP | Wajib nomor HP |
| Enkripsi | Ujung ke ujung, server deploy sendiri | Ujung ke ujung, server Meta |
| Ukuran | Halaman web, tanpa install | Aplikasi besar, update terus |
| Iklan/tracking | Tidak ada | Metadata dipakai ekosistem Meta |
| Grup | Ruangan dua orang saja | Grup besar, komunitas, channel |
| Notifikasi | Push web, terbatas | Push native, andal |
| Ketersediaan | Deploy sendiri, belum di Play Store | Di mana-mana |

Duan bukan pengganti WhatsApp buat semua hal. Dia menang di satu hal:
ngobrol berdua yang ringan dan privat tanpa ribet. Buat grup keluarga atau
jualan, WhatsApp tetap lebih masuk akal.

## Batas yang perlu kamu tahu

- **Siapa pegang link bisa masuk.** Link per orang adalah kuncinya. Kirim
  ke orangnya saja, jangan disebar, jangan tertukar link kalian.
- **Ruangan dua orang.** Bukan grup, bukan channel.
- **Notifikasi push terbatas.** Tanpa kunci VAPID, notifikasi hanya muncul
  selama halaman terbuka. Dengan VAPID pun push web tidak seandal aplikasi
  native.
- **Belum ada di Play Store.** Pakainya lewat browser atau PWA.
- **Kehilangan link = kehilangan ruangan.** Tidak ada lupa kata sandi,
  karena memang tidak ada akun. Simpan link kalian baik-baik.
- Riwayat yang disimpan server adalah ciphertext 1000 pesan terakhir per
  ruangan, plus salinan di perangkat masing-masing.

## Deploy sendiri ke Cloudflare

Syarat: akun Cloudflare (paket gratis cukup buat dua orang) dan
[Wrangler](https://developers.cloudflare.com/workers/wrangler/).

```bash
# 1. Buat resource
wrangler r2 bucket create duan-foto
wrangler kv namespace create CADANGAN

# 2. Salin config contoh, isi ID KV hasil langkah 1
cp wrangler.example.jsonc wrangler.jsonc

# 3. Pasang secret (lihat .env.example)
wrangler secret put SERVER_SECRET

# 4. Deploy
wrangler deploy
```

Opsional: `VAPID_PUBLIC`/`VAPID_PRIVATE`/`VAPID_SUBJECT` buat notifikasi
push, dan `TURN_UID`/`TURN_SECRET` (Cloudflare TURN) supaya video call
tembus di jaringan yang NAT-nya susah. Tanpa TURN, panggilan tetap jalan
lewat STUN di kebanyakan jaringan.

Jalan lokal buat pengembangan:

```bash
wrangler dev --config wrangler.jsonc --port 8799 --local
```

## Cara pakai

1. Buka alamat Duan hasil deploy-mu, buat ruangan, isi nama panggilan.
2. Salin link undangan, kirim ke pasanganmu. Itu saja, langsung chat.
3. Link masing-masing jangan tertukar. Buka alamatnya saja di perangkat
   yang sama tetap masuk ruangan yang sama sebagai orang yang sama.

## Struktur

- `src/worker.js` — relay Cloudflare Worker + Durable Object. Hanya
  menerima dan menyimpan ciphertext.
- `public/` — halaman chat (satu file `index.html`), service worker,
  auth Ed25519, font, stiker.
- `rust-core/` — inti kripto Rust (Ed25519, AES-GCM, frame WebSocket)
  dengan binding JNI, buat yang mau bikin klien native sendiri.
  Tesnya: `cargo test` di folder itu.

## Keamanan

- Kunci ruangan tidak pernah sampai ke server; server tidak bisa membaca
  isi chat, foto, atau file.
- Login ruangan pakai challenge Ed25519; token sesi yang disimpan server
  hanya hash-nya.
- Secret (`SERVER_SECRET`, VAPID, TURN) dipasang lewat
  `wrangler secret put`, tidak pernah ditulis di repo.
- Duan tanpa AI: tidak ada jalur chatbot, antrean AI, atau bridge apa pun
  di kode ini.

Lisensi MIT.
