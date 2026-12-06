# SIBAS API

API Express/MySQL untuk aplikasi React SIBAS. Frontend dan backend berjalan di aplikasi serta terminal terpisah.

## Setup

1. In MySQL, create the `bank_sampah` database and import the provided `bank_sampah (1).sql` file.
2. Salin `.env.example` menjadi `.env`, lalu atur kredensial MySQL dan `JWT_SECRET` acak minimal 32 karakter. Perubahan secret berlaku setelah API dimulai ulang; endpoint daftar/login akan memberi pesan konfigurasi yang jelas bila secret belum valid.
3. Dari folder ini, jalankan `npm install` lalu `npm run db:migrate`.
4. Buat admin pertama dengan mengisi `BOOTSTRAP_ADMIN_EMAIL` dan `BOOTSTRAP_ADMIN_PASSWORD` (minimal 12 karakter), lalu jalankan `npm run db:bootstrap-admin`. Bootstrap menolak email yang sudah ada dan tidak mengubah akun yang ada.
5. Hapus kata sandi bootstrap dari `.env`, lalu jalankan API dengan `npm run dev`. API tersedia di `http://localhost:4000`.

Dump SQL awal berisi data lokasi, tetapi tidak berisi riwayat setoran nasabah. Migrasi menambah tabel akun, kategori/layanan, saldo dan mutasi, penarikan, jadwal, penjemputan, notifikasi, artikel, dan interaksi artikel publik tanpa membuat transaksi palsu. Migrasi aman dijalankan kembali.

## Peran

- **Nasabah:** daftar dan masuk; melihat jadwal, harga layanan, saldo, mutasi, notifikasi; mengajukan penarikan dan penjemputan.
- **Operator:** mengelola profil bank, nasabah, harga layanan, setoran, jadwal, penjemputan, penarikan dan laporan sesuai bank yang ditugaskan.
- **Admin:** membuat/menugaskan operator, mengelola akun dan lokasi bank, kategori, artikel edukasi, serta laporan keseluruhan.
- **Publik:** endpoint artikel mendukung suka/batal suka dan simpan/hapus simpan tanpa login. Identitas visitor memakai cookie anonim HttpOnly; jumlah suka terlihat lintas visitor, dan daftar simpanan bersifat per browser.

Setoran menambah saldo hanya setelah dikonfirmasi. Penarikan mengurangi saldo hanya setelah disetujui. Koreksi saldo disimpan sebagai entri audit pada buku mutasi.

## Endpoint publik utama

- `GET /api/health`
- `GET /api/dashboard/summary`, `/api/dashboard/monthly`, `/api/dashboard/districts`
- `GET /api/regions`
- `GET /api/banks?district=&type=&status=&search=`
- `GET /api/banks?lat=-2.13&lng=106.11&radiusKm=3`
- `GET /api/categories?bankId=`
- `GET /api/schedules?bankId=`
- `GET /api/articles`

Endpoint autentikasi tersedia di `/api/auth`. Endpoint operasional/admin dan ekspor laporan memerlukan sesi serta pemeriksaan peran; API mengikat operator ke bank yang ditugaskan.

Di produksi HTTPS, set `COOKIE_SECURE=true` dan atur `CORS_ORIGIN` ke origin frontend yang tepat.
