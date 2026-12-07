# SIBAS — Sistem Informasi Bank Sampah

SIBAS adalah aplikasi analitik bank sampah untuk wilayah Pangkalpinang. Frontend React/Tailwind dan API Express merupakan aplikasi terpisah; keduanya berjalan pada port dan terminal yang berbeda.

## Teknologi

- Frontend: React, Vite, Tailwind CSS, Recharts, Leaflet/OpenStreetMap
- Backend: Node.js, Express, MySQL (`mysql2`)
- Database awal: file `bank_sampah (1).sql` yang tersedia di root

## Persiapan database

1. Buat database MySQL bernama `bank_sampah`.
2. Pilih database tersebut, lalu impor file `bank_sampah (1).sql` melalui phpMyAdmin atau MySQL.
3. Migrasi tabel operasional dilakukan dari folder `backend` seperti langkah di bawah.

File SQL awal sudah menyediakan data lokasi bank dan TPS3R. File tersebut tidak berisi data nasabah maupun transaksi, jadi angka setoran dan nasabah akan dimulai dari nol hingga data nyata dimasukkan.

## Menjalankan aplikasi

Pastikan MySQL aktif. Buka dua terminal terpisah dari folder project.

**Terminal 1 — API dan database**

```powershell
Set-Location .\backend
Copy-Item .env.example .env
npm install
npm run db:migrate
npm run dev
```

Sesuaikan kredensial MySQL di `backend\.env`. API tersedia di `http://localhost:4000`.
Isi `JWT_SECRET` dengan nilai acak minimal 32 karakter. Untuk membuat admin pertama, isi `BOOTSTRAP_ADMIN_EMAIL` dan `BOOTSTRAP_ADMIN_PASSWORD` (minimal 12 karakter) di `.env`, lalu jalankan sekali:

```powershell
npm run db:bootstrap-admin
```

Bootstrap tidak mengubah akun yang sudah ada. Setelah berhasil, hapus nilai `BOOTSTRAP_ADMIN_PASSWORD` dari `.env`.

**Terminal 2 — web app**

```powershell
Set-Location .\frontend
Copy-Item .env.example .env
npm install
npm run dev
```

Buka `http://localhost:5173`. Jika API tidak berada di port default, ubah `VITE_API_URL` di `frontend\.env`.

### Mulai dengan sekali klik di Windows

Setelah instalasi dependency, konfigurasi `.env`, dan MySQL Laragon aktif, jalankan `start-sibas.bat` dari folder proyek. Script memulai API dan web jika belum berjalan, memeriksa keduanya, lalu membuka `http://localhost:5173` di browser. Jendela server berjalan terpisah dan harus tetap terbuka selama aplikasi digunakan.

Browser tidak dapat menjalankan server hanya dengan membuka alamat localhost. Untuk penggunaan setelah komputer dinyalakan ulang, MySQL dan server aplikasi tetap perlu aktif; `start-sibas.bat` menyediakan cara sekali klik tanpa mengetik perintah `cd` dan `npm run dev`.

## Fitur

- **Dashboard dan peta:** total setoran terkonfirmasi, bank sampah, nasabah, transaksi, grafik bulanan, peta lokasi, pencarian terdekat, filter wilayah/jenis/status, petunjuk arah, dan perkiraan radius jangkauan.
- Peta bank sampah dan TPS3R beserta alamat, jenis, status, kontak (jika tersedia), dan tautan petunjuk arah Google Maps.
- **Nasabah:** registrasi/login, pilihan bank layanan, saldo dan mutasi, cetak bukti setoran, pengajuan penarikan, permintaan penjemputan, jadwal dan pengingat dalam aplikasi, serta edukasi.
- **Interaksi artikel publik:** siapa saja dapat menyukai/membatalkan suka dan menyimpan/menghapus simpanan artikel edukasi. Jumlah suka terlihat bersama, sedangkan artikel tersimpan dan status suka tersimpan per browser tanpa perlu login.
- **Operator:** pengelolaan profil dan lokasi bank, nasabah, harga/kebijakan kategori, setoran dan konfirmasi transaksi, jadwal, penjemputan, penarikan, koreksi saldo yang tercatat, serta laporan.
- **Admin:** bootstrap akun awal, pembuatan/penugasan operator, pengelolaan akun, verifikasi dan pembaruan bank/lokasi, kategori sampah, artikel edukasi, serta laporan seluruh sistem.
- **Laporan:** ringkasan berdasarkan jenis, bulan, dan lokasi; ekspor PDF dan Excel.

Setoran baru hanya menambah saldo setelah dikonfirmasi operator. Penarikan baru mengurangi saldo setelah disetujui. Perubahan saldo dicatat dalam buku mutasi.

## Hak akses dan keamanan

- Akun nasabah dibuat melalui halaman **Masuk / Daftar**. Saat mendaftar, nasabah dapat memilih bank sampah agar terhubung ke layanan operator tersebut.
- Operator tidak mendaftar sendiri; admin membuat akun dan menetapkan bank yang dikelola.
- Sesi menggunakan cookie HttpOnly. Gunakan `COOKIE_SECURE=true` saat menjalankan aplikasi di HTTPS.
- Jangan membagikan atau menyimpan kata sandi admin maupun `JWT_SECRET` di source control.

## Validasi

Jalankan `npm test` dari `backend` untuk pengujian backend dan `npm run build` dari `frontend` untuk memvalidasi build produksi.
