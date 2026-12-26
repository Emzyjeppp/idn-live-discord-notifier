# IDN Live Notifier & Analytics

Notifier dan dashboard untuk streamer IDN Live. Aplikasi memantau siaran lewat GraphQL IDN, mengirim notifikasi Discord, lalu menyimpan sesi dan sampel penonton ke SQLite.

## Fitur

- Notifikasi Discord saat siaran mulai, dengan avatar, cover, tautan siaran, dan mention role opsional.
- Ringkasan saat siaran selesai, berisi durasi, peak dan rata-rata viewers, komentar, gift, gold, top gift, top gifter, serta podium JKT48Connect jika tersedia.
- Dashboard lokal untuk siaran aktif, riwayat dan kurva viewers, performa creator, aktivitas harian, serta rekap komentar dan gift.
- Integrasi JKT48Connect untuk profil member, live lintas platform, riwayat, rekor, update sosial, jadwal, theater, event, berita, ulang tahun, dan replay jika disediakan API.
- Tema dashboard gelap dengan aksen pink. Grafik membedakan jumlah sesi dan rata-rata viewers.
- Cloudflare Tunnel opsional untuk mengakses dashboard melalui hostname publik.

## Persyaratan

- Node.js 24 atau lebih baru
- URL Discord Webhook jika ingin mengirim notifikasi
- API key JKT48Connect opsional untuk data tambahan

## Menjalankan lokal

```bash
git clone https://github.com/Emzyjeppp/idn-live-discord-notifier.git
cd idn-live-discord-notifier
npm install
cp .env.example .env
npm start
```

Di PowerShell, gunakan `Copy-Item .env.example .env` untuk menyalin file konfigurasi. Isi nilai rahasia di `.env`; jangan commit atau membagikan file tersebut.

Dashboard lokal secara default tersedia di `http://127.0.0.1:3000`.

## Konfigurasi

Environment variable mengesampingkan nilai di `config.json`. `TARGET_STREAMERS` digabung dengan daftar `targetStreamers` dari `config.json`.

| Variabel | Default | Kegunaan |
| --- | --- | --- |
| `DISCORD_WEBHOOK_URL` | kosong | URL Webhook tujuan Discord |
| `POLL_INTERVAL_SECONDS` | `60` | Jarak polling; nilai minimum 10 detik |
| `TARGET_STREAMERS` | kosong | Username dipisahkan koma; kosong berarti pantau semua siaran |
| `MENTION_ROLE` | kosong | ID role Discord, `@everyone`, atau `@here` saat live mulai |
| `NOTIFY_ON_END` | `true` | Kirim ringkasan saat siaran selesai |
| `DB_PATH` | `./data/idn-tracker.db` | Lokasi database SQLite |
| `DASHBOARD_ENABLED` | `true` | Aktifkan dashboard HTTP |
| `DASHBOARD_HOST` | `127.0.0.1` lokal; `0.0.0.0` di cloud | Alamat bind dashboard |
| `DASHBOARD_PORT` | `3000`, fallback ke `PORT` | Port dashboard |
| `PROFILE_SYNC_MINUTES` | `60` | Jarak sinkronisasi follower creator |
| `JKT48CONNECT_API_KEY` | kosong | API key untuk data tambahan JKT48Connect; hanya dibaca server |
| `CLOUDFLARED_TUNNEL_TOKEN` | kosong | Token tunnel Cloudflare opsional; hanya dibaca server |

Contoh daftar target:

```dotenv
TARGET_STREAMERS=jkt48_carissa,jkt48_lana,jkt48_maxine,jkt48_ralyne
```

## JKT48Connect Cloud dan Cloudflare Tunnel

Untuk server JKT48Connect Cloud, biarkan **Perintah start** otomatis. Isi `app/.env` dengan konfigurasi dashboard, API key, dan token tunnel. Contoh port panel saat ini:

```dotenv
DASHBOARD_ENABLED=true
DASHBOARD_HOST=0.0.0.0
DASHBOARD_PORT=30000
CLOUDFLARED_TUNNEL_TOKEN=isi_token_tunnel_di_environment_server
```

Saat token tersedia di Linux, aplikasi mengunduh binary resmi `cloudflared` ke direktori database, menjalankan tunnel sebagai proses pendamping, dan mencoba menjalankannya kembali jika connector berhenti. Tidak diperlukan `systemd` di container.

Di Cloudflare Zero Trust, tambahkan **Published application route** untuk hostname, misalnya `live.emjixd.my.id`, dengan service URL `http://localhost:30000`. Cloudflare membuat record DNS tunnel. Pastikan nameserver domain memakai nameserver Cloudflare dan tidak ada record lain yang bertabrakan untuk hostname tersebut.

Dashboard tidak memiliki login bawaan. Sebelum membagikan alamat publik, batasi akses menggunakan Cloudflare Access.

## Data JKT48Connect

API key dikirim dari server; tidak dimasukkan ke HTML atau browser. Data JKT48Connect adalah tambahan. Tracker IDN dan SQLite lokal tetap menjadi sumber riwayat siaran, viewers, komentar, dan gift aplikasi.

Dashboard menyajikan data profil dan tautan sosial member, live lintas platform, riwayat, rekor, update sosial, agenda, serta replay jika API menyediakan rekamannya. Cache di memori mengurangi pemakaian kuota: profil dan rekor 7 hari, live 6 jam, riwayat dan agenda 24 jam, jadwal serta sosial 12 jam, dan podium/replay/gift 24 jam. Sinkron sosial pertama hanya menyimpan ID posting lama; update baru berikutnya dikirim sekali. Pengingat jadwal dan ulang tahun memakai deduplikasi lokal di `data/jkt48connect-notifier-state.json`.

**Batasan saat ini:** endpoint rekap mingguan membalas HTTP 401 pada integrasi aktif. Tab rekap menampilkan pesan akses ditolak; data lain tetap dimuat. Endpoint ini perlu diizinkan oleh API JKT48Connect agar rekap mingguan bisa digunakan.

Statistik komentar dan gift hanya tersedia untuk sesi yang berhasil dilacak. Untuk database lama, jumlah gift dapat diisi dari tabel statistik gift yang sudah tersimpan; sesi tanpa data chat tetap menampilkan nilai kosong.

## Tema dashboard

| Peran | Warna |
| --- | --- |
| Latar | `#0B0D12` |
| Panel | `#151922` |
| Garis | `#252B36` |
| Teks | `#F4F6FA` |
| Teks sekunder | `#A7B0C0` |
| Aksen live dan aksi | `#F3124A` |
| Pertumbuhan positif | `#22C55E` |
| Peringatan | `#F59E0B` |
| Pembanding grafik | `#3B82F6` |

## Perintah

```bash
npm run check       # TypeScript type check
npm run build       # Compile ke dist/
npm test            # Unit dan integration tests
npm run test:once   # Satu siklus poll
npm start           # Polling dan dashboard
```

## Lisensi

MIT
