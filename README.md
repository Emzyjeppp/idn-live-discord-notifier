# IDN Live Discord Notifier

Layanan background ringan berbasis Node.js dan TypeScript untuk memantau siaran langsung di platform IDN Live dan mengirimkan notifikasi instan berupa pesan embed kaya ke Discord Webhook.

## Fitur Utama

- Pemantauan Otomatis: Melakukan polling status siaran langsung secara berkala ke API publik GraphQL IDN Live.
- Target Streamer Fleksibel: Dapat memantau daftar username streamer tertentu atau memantau seluruh livestream yang sedang aktif.
- Notifikasi Discord Kaya: Menampilkan nama streamer, foto profil, judul siaran, gambar cover siaran (thumbnail), waktu mulai siaran, dan tautan langsung untuk menonton.
- Anti-Duplikasi (Deduplikasi): Setiap sesi siaran hanya dikirimkan satu kali ke channel Discord. Status disimpan di memori dan cache.json lokal.
- Ringan dan Efisien: Menggunakan native fetch Node.js tanpa dependensi runtime eksternal yang berat.

## Prasyarat

- Node.js versi 18 atau lebih baru.
- URL Discord Webhook (dibuat dari menu Integrations di channel Discord Anda).

## Panduan Instalasi dan Menjalankan

### 1. Kloning dan Pasang Dependensi

```bash
git clone <URL_REPOSITORY>
cd "Notifier IDN LIve"
npm install
```

### 2. Konfigurasi Lingkungan

Salin file `.env.example` menjadi `.env`:

```bash
cp .env.example .env
```

Buka file `.env` dan masukkan konfigurasi:

```env
DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/YOUR_WEBHOOK_ID/YOUR_WEBHOOK_TOKEN
POLL_INTERVAL_SECONDS=60
TARGET_STREAMERS=mel_m4ci9mbg11aax,jkt48-freya
```

Catatan:
- `TARGET_STREAMERS`: Daftar username streamer yang dipisahkan tanda koma. Jika dikosongkan, bot akan memantau semua streamer yang sedang aktif di IDN Live.
- Anda juga dapat mengatur target streamer melalui file `config.json`.

### 3. Pengujian Satu Siklus (Dry Run / Test Run)

Untuk memastikan koneksi ke IDN Live API dan format konfigurasi berfungsi dengan baik:

```bash
npm run test:once
```

### 4. Menjalankan Layanan

Mode pengembangan:
```bash
npm run dev
```

Mode produksi:
```bash
npm run build
npm start
```

## Struktur Proyek

```
.
├── config.json              # Konfigurasi fallback target streamer dan role mention
├── .env.example             # Contoh format variabel lingkungan
├── package.json             # Manifest dependensi dan script
├── tsconfig.json            # Konfigurasi TypeScript compiler
├── prd.md                   # Dokumen Product Requirements Document
├── techstack.md             # Dokumen spesifikasi teknologi dan lingkungan
├── design.md                # Dokumen arsitektur sistem dan desain pesan embed
├── rules.md                 # Prinsip dan aturan konvensi pengembangan
├── agents/                  # Panduan pelacakan tugas dan rencana kerja
│   ├── plan.md
│   └── task.md
└── src/
    ├── config.ts            # Parser dan validator konfigurasi
    ├── index.ts             # Titik masuk utama dan scheduler polling loop
    ├── test-once.ts         # Script pengujian satu kali jalan
    ├── types.ts             # Definisi antarmuka TypeScript
    └── services/
        ├── discord.ts       # Pembuat embed dan pengirim webhook Discord
        ├── idn.ts           # Klien GraphQL pemanggil API IDN Live
        └── notifier.ts      # Koordinator filter, deduplikasi, dan cache
```

## Lisensi

MIT
