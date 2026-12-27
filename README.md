<p align="center"><img src="assets/logo.svg" width="96" alt="Duan logo"></p>

# Duan

Lightweight chat for two people: a WhatsApp alternative for pairs who only need to talk to each other. Open a link and start chatting. No account, no phone number, no install, and messages are end-to-end encrypted.

![License: MIT](https://img.shields.io/badge/license-MIT-green)
![Platform: Cloudflare Workers](https://img.shields.io/badge/platform-Cloudflare%20Workers-orange)
![Encryption: E2EE](https://img.shields.io/badge/encryption-end--to--end-blue)

Duan has no AI at all. There is no chatbot and no assistant reading along. The server only relays ciphertext and never holds the key.

## Features

- No account and no phone number. Each person's link is their identity: open it on any device and you are in as yourself.
- Runs in the browser, including low-end phones, and can be installed as a PWA from the browser menu.
- Light on RAM, battery, and data: one small web page, photos compressed before sending, no background process running constantly. A data-saver toggle in Settings sends photos at 800 px / JPEG quality 0.6 instead of 1280 px / 0.82 and holds incoming photos behind a tap-to-download placeholder that shows the file size first; it defaults to your browser's save-data setting.
- End-to-end encryption: messages are encrypted with AES-GCM 256-bit on the sender's device and opened only on the recipient's device. The room key lives in the URL fragment (`#k=...`) and is never sent to the server.
- Voice and video calls over WebRTC directly between devices, with chat usable during the call.
- Offline queue: messages sent while disconnected are delivered automatically when the connection returns.
- Link backup: Settings can download a backup file holding your room links and restore from that file later, entirely on your device. Anyone holding the file can enter, so keep it like a room key.
- Message drafts: text you typed but did not send is kept on this device only, per room, and restored when you come back, with a note saying it is a restored draft. Drafts are never sent to the server or your partner, and are deleted once sent, when you clear this device's history, or after 7 days.
- Starred messages: long-press a message to star it, then open the list from Settings and tap to jump back to it. Stars and a short snippet are stored only on this device (never sent to the other person), capped at 200, and cleared together with this device's history.
- Chat text size: Settings cycles Small, Medium-small, Normal, Large, and Extra large for message text (and quoted replies), stored only on this device, never sent to the other person or the server. Photos, stickers, and buttons keep their size, and the choice survives clearing this device's history because it is a display preference, not chat content.
- Chat search: search the messages stored on this device (the last 500) from the header button. Matching ignores case and diacritics, photo and voice-note captions are included, results show a snippet around the match with a result count (at most the 50 newest), and tapping a result jumps to the original message. Search runs entirely on this device.
- Chat lock PIN: optionally set a 4-6 digit PIN in Settings. The chat locks when the app is opened and after a chosen time in the background (immediately, or 30 seconds, 1, 5, 15, or 30 minutes; 1 minute by default, stored only on this device), the preview is blurred in the app switcher, and notifications stop showing message text while the lock is on. This is a screen gate on this device only, not extra encryption: someone who can copy this browser's stored data can still read the local history. The PIN itself is never stored (only a salted, slow PBKDF2 hash on this device, never sent to the server or your partner), wrong attempts get growing delays, and a forgotten PIN cannot be recovered - the way out is erasing this device's local data and joining again with your room link.
- Pinned message: long-press a message to pin it. One pinned message per room shows in a banner under the header, and tapping the banner jumps back to the original message. The pin is local-only on this device: your partner does not see it, it is never sent to the server, and it is cleared together with this device's history (or silently if the original message is no longer in this device's history).
- Edit your own text messages: long-press a text message you sent and choose Edit, within 15 minutes of sending. The edited message carries an "edited" marker, quotes of it follow the new text, and search and chat export use the new text (export marks it edited). The edit travels as an end-to-end encrypted signal stored on the server only as an encrypted blob, so a partner who was offline receives it when they return; a partner on an older version ignores the signal and keeps seeing the old text, and no replacement message is sent silently. Editing a message that is still queued just changes the queue, with no marker, because your partner never saw the old version. Photo, sticker, voice, and file messages cannot be edited, an edit cannot empty the message, and your unsent draft is kept untouched while you edit.
- Archive a room on this device: archive the room from the room menu or Settings, and unarchive it from the banner, the menu, or Settings. Archiving is only a marker on this device: your partner does not see it, messages still arrive, calls still ring, your own reminders still show, and incoming messages do not unarchive the room on their own; sending a message from the room does. Archiving does not mute notifications (that is the separate mute setting), and it survives clearing this device's history.
- Mark as unread on this device: mark the room unread from the room menu or Settings as a reminder to yourself. A dot and label under the header plus a "Belum dibaca" divider before the last message at marking time stay put when new messages arrive, with no invented count. The mark is stored only on this device: your partner never sees it, read receipts that are sent do not change, and it works even while read receipts are hidden. Opening the room does not clear the manual mark; clear it with "Tandai sudah dibaca". It is removed together with this device's history, and archiving or muting does not remove it. No AI involved.
- Mute notifications per room: mute a room for 1 hour, 8 hours, until tomorrow 08:00, or until you turn it back on, from the room menu or Settings. Messages still arrive and show in the room; only this device's message notifications and vibration are held back, while calls still ring and your own message reminders still show. The choice is stored only on this device with an absolute end time, expires on its own, and survives clearing this device's history. Push notifications while the page is closed are not muted yet.
- Disappearing messages: in Settings, choose off, 1 hour, 24 hours, 7 days, or 30 days for new messages you send from this device. The timer starts when the message is read, not when it is sent, so an offline partner does not lose it before seeing it; a message still unread 30 days after sending is also deleted on this device. The lifetime travels inside the end-to-end encrypted message payload, so the server reads neither the content nor the lifetime. When it expires, the content is deleted from this device's history, stars, pin, reminders, search, and export, and quotes of it become a content-free marker; a local tombstone stops server history from resurrecting it here. Screenshots and copies cannot be prevented, deletion on your partner's device is not guaranteed, and a partner on an older version does not delete these messages. No AI involved.
- Delete for everyone: long-press a message you sent and choose "Hapus untuk semua orang" within 24 hours of sending. The bubble becomes a content-free "Pesan ini dihapus" marker on both sides, and the content is removed from stars, the pin, reminders, quotes, search, and new exports. The delete travels as an end-to-end encrypted signal stored on the server only as an encrypted blob, so an offline partner receives it when they return, and a local tombstone stops server history from resurrecting the message. Screenshots, copies, and exports that already left the app cannot be pulled back, and a partner on an older version ignores the signal and keeps seeing the old content. "Hapus di perangkat ini saja" deletes any message on this device only, with no time limit and a 5-second undo; your partner keeps seeing it, nothing is sent to the server, and a separate local tombstone (last 1,000 ids) stops server history from resurrecting it here, even as a marker. No AI involved.
- Privacy switches in Settings, per device and stored only on that device: hide read receipts, and hide last seen/online (which also stops the typing indicator). Hiding stops the signal from being sent at all, including the shared-settings copy of your read position, and it is reciprocal: while you hide a status you also stop seeing your partner's. Signals already sent cannot be pulled back, a partner on an older version may still show the last status they received, other devices keep sending until the switch is turned on there too, and turning it off again sends only new signals, never a backfill of what you read while hidden. The server still knows when your device connects and fetches messages, so this hides you from your partner, not from the server. No AI involved.
- Send several photos at once: the photo picker accepts up to 10 photos in one pick, and picking more than 10 is refused whole with nothing selected. Files over 15 MB or that cannot be opened are skipped and counted in the preview, while the rest continue; every selected photo is decoded and compressed on this device before the preview opens (data saver applies per photo, 800 px / quality 0.6 instead of 1280 px / 0.82), so a broken file cannot leave a half-sent batch. The preview shows the first photo, the caption attaches to the first photo only, and view-once applies to every photo in the batch. Photos are then sent strictly one by one in preview order, never in parallel and never as an album, each as an ordinary separate encrypted photo message with no new payload, so a partner on an older version simply receives separate photos. Progress is shown per photo, and if sending fails partway it stops there: photos already sent are not sent again, the remaining photos (including the failed one) stay in the preview for another try, and the caption is only carried while the first photo has not been sent yet. The camera still takes one photo through the same preview. Nothing goes to the server beyond the existing encrypted photo path. No AI involved.
- View-once photos: tick "Sekali lihat" in the photo preview before sending. The recipient sees a placeholder with the file size and no preview, confirms before opening, and a failed download does not use up the one view. Once the photo is shown, a local tombstone (last 1,000 ids, kept even when this device's history is cleared) turns the bubble into a content-free "already opened" marker and stops server history from resurrecting it here; the sender keeps only a placeholder, and view-once photos cannot be starred, pinned, or reminded, and export and search carry only the marker. Screenshots and photos of the screen cannot be prevented, the encrypted blob on the server cannot be pulled back by the sender alone, and a partner on an older version sees it as an ordinary photo that does not disappear - the send dialog says all of this before you send. No AI involved.
- Message reminders: long-press a message and choose Remind me (1 hour, 3 hours, or tomorrow 08:00). One active reminder per message, up to 50 per room, stored only on this device and never sent to your partner. If the page is closed when it comes due, it shows as overdue when you reopen; with the chat PIN lock on, the notification carries no message text.
- Forward a text message: long-press a sent or received plain text message and choose "Teruskan". Duan has one room for two people, so forwarding sends the same text to the same partner again as a new message at the bottom, immediately and with no confirmation dialog (it queues offline like a normal message). The copy carries a small italic "Diteruskan" marker above the text, or "Diteruskan berkali-kali" when an already-forwarded message is forwarded again; the marker travels inside the end-to-end encrypted payload, and a partner on an older version simply sees plain text with no error. Only plain text that has already been sent or received can be forwarded - not photos, voice notes, files, stickers, view-once photos, deleted messages, scheduled messages, or messages still queued. Reactions, stars, the pin, reminders, and quotes do not carry over, and the forwarded copy is a normal message that does not inherit the original's disappearing-message timer. Search, chat export, and copying the text include the marker so a copy does not look like the original, and the notification for a forwarded message is generic. The marker is written by the sender, not cryptographic proof of where the text originally came from: anyone can type the same words as a fresh message, and a sender could label an original message as forwarded. No AI involved.
- Room media gallery: the room menu opens a local gallery of the photos, videos, files, and links in the last 500 messages stored on this device, newest first, with All/Photo/Video/File/Link filters. Rows are metadata only (kind, file name or link domain, size when known, sender, date) and tapping one jumps to the original message; the gallery downloads nothing, opens no link directly, and sends nothing to the server or your partner. View-once photos, deleted messages, stickers, and voice notes never appear, only http/https links are listed, and media from messages older than this device's local history is not shown - the dialog says so. Locking the chat PIN closes the gallery and clears its list. No AI involved.
- Quick replies: save up to 20 text templates you type often (500 characters each) in Settings or the room menu, then tap one to insert it at the cursor in the message box. Inserting never sends anything by itself, your existing draft stays, and an insert that would pass the 4,000-character message limit is refused whole instead of cut. Templates are stored only on this device, are never sent to the server or your partner, and survive clearing this device's chat history; deleting a template does not change messages already sent. Locking the chat PIN closes the list and clears it from the screen. No AI involved.
- Polls for two: from the attach menu, ask a question (up to 200 characters) with 2-4 options (80 characters each). The poll travels inside the end-to-end encrypted message payload with a plain-text summary, so a partner on an older version reads the question and options as ordinary text instead of a broken bubble. Each person has one vote: tapping another option replaces it, and tapping your own option again does not remove it. Votes travel as end-to-end encrypted signals stored on the server only as encrypted blobs, so an offline partner catches up, and they live on the message in this device's local history - they are cleared with that history and disappear if the message is deleted for everyone or expires as a disappearing message. In a two-person room the percentages show who chose what, and the bubble says so plainly. Poll notifications are generic and carry no question or option text, locking the chat PIN closes the poll dialog, and polls cannot be view-once, edited, or forwarded. No AI involved.
- Location bubbles: from the attach menu, share your current location as a structured payload inside the end-to-end encrypted message (latitude, longitude, and accuracy in metres when the device reports it), with a plain-text summary carrying the coordinates inside the same encrypted message, so a partner on an older version reads them as ordinary text instead of a raw third-party map link. Duan loads no map, tiles, or thumbnail: the bubble shows the coordinates to six decimals and the accuracy (metres, kilometres from 1,000 m, or "not available" - never a fake ±0) with "Salin koordinat" (copy coordinates) and "Buka di peta pihak ketiga" (open in a third-party map) buttons, and says plainly that opening the map sends the coordinates to that map provider - nothing is sent anywhere until that button is tapped. Denied permission or a failed fix sends nothing, never empty or 0,0 coordinates. A malformed location payload falls back to its plain text with no bubble or buttons. Location notifications are generic and carry no coordinates, search only knows the label "lokasi" without coordinates, chat export writes a `[lokasi]` marker without coordinates, the media gallery skips locations, and locations cannot be view-once, edited, or forwarded; they are cleared together with this device's history and disappear if the message is deleted for everyone or expires as a disappearing message. No AI involved.
- Contact bubbles: from the attach menu, type a contact by hand (name required, phone number and/or email) and send it as a structured payload inside the end-to-end encrypted message, with a plain-text summary inside the same encrypted message so a partner on an older version reads it as ordinary text. Duan never reads your device address book. The bubble shows the name, number, and email as typed, with separate "Salin nomor" (copy number) and "Salin email" (copy email) buttons. A malformed contact payload falls back to its plain text with no bubble or buttons. Contact notifications are generic and carry no name, number, or email, search only knows the word "kontak" and the contact name without the number or email, chat export writes a `[kontak]` marker without the number or email, the media gallery skips contacts, and contacts cannot be view-once, edited, or forwarded; they are cleared together with this device's history and disappear if the message is deleted for everyone or expires as a disappearing message. No AI involved.
- Chat export: Settings can export the history stored on this device (up to the last 500 messages) as a plain text file with timestamps, sender, media markers, reactions, and unsent markers. The export is made on the device and is not encrypted, so keep it somewhere private.
- Self-hosted: the server is your own Cloudflare Worker, Durable Object, and R2 bucket.
- Reactions are one per person: tap the same emoji again to remove yours, tap another to replace it, and the same emoji from both people shows as one chip with a count. Reactions travel end-to-end encrypted like messages and are stored on the server only as encrypted blobs for seven days so an offline partner catches up; a partner on an older version can still add a reaction but cannot remove one. View-once photos cannot be reacted to.
- Voice-note seek: tap the progress bar of a voice note to jump to that point, or focus it and use the arrow keys (5 seconds, Shift for 15, Home/End for start/end). It is an accessible slider with spoken position text, seeking while paused stays paused, only one voice note plays at a time, and the 1x/1.5x/2x speed choice is unchanged by seeking. Playback position stays on this device and is never sent to your partner or the server. No AI involved, and there is no automatic transcription.
- Photos, stickers, voice notes, files, reactions, replies, chat search, typing and read indicators, online status, wallpaper, light and dark themes, and optional push notifications with your own VAPID keys.

## Measured size

Measured from this repository on 27 December 2026. Data-saver photo
sizes measured on 26 December 2026 on a synthetic 12 MP (4000x3000)
gradient plus noise image: 425,367 bytes at 1280 px / quality 0.82,
78,509 bytes at 800 px / quality 0.6. Page size the chat page
(`public/index.html`) is 377,998 bytes, 89,246 bytes with gzip -9; the
whole `public/` folder including fonts, stickers, and icons is
1,026,110 bytes. The chat page is a single HTML file with no build step
and no framework runtime to download.

## Deploy in one click

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/yiaw/duan)

Cloudflare clones this repository into your account and provisions the Worker, Durable Object, R2 bucket, and KV namespace from `wrangler.jsonc`. One step remains after the first deploy: set a long random `SERVER_SECRET` in the Worker settings (Settings, Variables and Secrets), then redeploy. Without it, session tokens are derived from an empty secret.

## Installation

Requirements: a Cloudflare account (the free plan is enough for two people) and [Wrangler](https://developers.cloudflare.com/workers/wrangler/).

```bash
# 1. Create the resources
wrangler r2 bucket create duan-foto
wrangler kv namespace create CADANGAN

# 2. Copy the example config and fill in the KV ID from step 1
cp wrangler.example.jsonc wrangler.jsonc

# 3. Set the secret (see .env.example)
wrangler secret put SERVER_SECRET

# 4. Deploy
wrangler deploy
```

Optional: `VAPID_PUBLIC`, `VAPID_PRIVATE`, and `VAPID_SUBJECT` for push notifications, and `TURN_UID` with `TURN_SECRET` (Cloudflare TURN) so video calls work on networks with difficult NAT. Without TURN, calls still work over STUN on most networks.

Local development:

```bash
wrangler dev --config wrangler.jsonc --port 8799 --local
```

## Usage

1. Open your deployed Duan address, create a room, and set a nickname.
2. Copy the invite link and send it to your partner. That is all: you can chat right away.
3. Keep each person's link separate. Opening the address on the same device returns to the same room as the same person.

## How it works

- `src/worker.js`: the Cloudflare Worker and Durable Object relay. It only receives and stores ciphertext.
- `public/`: the chat page (a single `index.html`), service worker, Ed25519 auth, fonts, and stickers.
- `rust-core/`: the Rust crypto core (Ed25519, AES-GCM, WebSocket framing) with JNI bindings, for building your own native client. Run its tests with `cargo test` in that folder.
- Room login uses an Ed25519 challenge, and the server stores only a hash of the session token.
- Secrets (`SERVER_SECRET`, VAPID, TURN) are set with `wrangler secret put` and are never written into this repository.

## Limitations

- Whoever holds a link can enter. The per-person link is the key, so send it only to its owner and never mix up the two links.
- Rooms hold exactly two people. This is not a group chat or a channel.
- Push notifications are limited. Without VAPID keys they only appear while the page is open, and web push is less reliable than native push even with them.
- Not on the Play Store. Use it through the browser or as a PWA.
- Losing a link means losing the room. There is no password reset because there is no account.
- The server keeps the ciphertext of the last 1000 messages per room, plus a copy on each device.
- Duan is not a WhatsApp replacement for everything. It wins at one thing: light, private chat for two. For family groups or selling, WhatsApp still makes more sense.

## License

MIT. See [LICENSE](LICENSE).
