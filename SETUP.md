# Wrapsville ERP — Panduan Setup

Sistem ini terdiri dari:

- **Frontend statis** — halaman customer yang sudah ada + halaman admin baru (`/admin`)
- **API PHP** — folder [api/](api/), menggantikan Google Apps Script
- **Database MySQL** — dikelola lewat phpMyAdmin, skema di [database/wrapsville.sql](database/wrapsville.sql)

---

## 1. Menjalankan lokal di XAMPP

1. **Nyalakan** Apache dan MySQL di XAMPP Control Panel.
2. **Taruh folder proyek** ini di dalam `C:\xampp\htdocs\`. Saat ini sudah berada di
   `C:\xampp\htdocs\wrapsville-1`, jadi langkah ini tidak perlu dilakukan lagi.

   > **Nama folder = alamat URL.** Karena foldernya bernama `wrapsville-1`, alamatnya
   > `http://localhost/wrapsville-1/...`. Kalau folder ini di-rename, alamatnya ikut berubah.
3. **Import database**: buka `http://localhost/phpmyadmin` → tab **Import** → pilih `database/wrapsville.sql` → **Go**. Database `wrapsville` beserta seluruh tabel + data awal stok/inventaris langsung terbentuk.
4. **Buka website** (harus lewat Apache — membuka file langsung atau lewat Live Server
   VS Code tidak akan jalan, karena PHP tidak dieksekusi di sana):
   - Beranda: `http://localhost/wrapsville-1/`
   - Halaman order: `http://localhost/wrapsville-1/order.html`
   - Halaman admin: `http://localhost/wrapsville-1/admin` (atau `admin.html`)
5. **Login admin awal**: username `admin`, password `wrapsville123` → **langsung ganti** (lihat bawah).

> Konfigurasi database default (root tanpa password) sudah cocok dengan XAMPP standar.
> Kalau perlu diubah: copy `api/config.sample.php` menjadi `api/config.php` lalu edit — file itu tidak ikut ke git.

## 2. Ganti / reset password admin

Password disimpan sebagai hash bcrypt di tabel `admin_users`. Cara ganti:

1. Buka phpMyAdmin → database `wrapsville` → tabel `admin_users`.
2. Edit kolom `password_hash`, isi dengan: `PLAIN:passwordbarumu`
3. Login sekali dengan password baru → otomatis berubah jadi hash aman.

## 3. Import riwayat order lama (opsional)

Supaya "Total Uang Masuk" dan "Top Pelanggan" mencakup order dari era Google Sheets:

1. Buka spreadsheet lama → sheet data mentah (yang ada kolom `Nama_Pemesan`) → File → Download → **CSV**.
2. Jalankan:
   ```
   C:\xampp\php\php.exe database\import_sheets.php C:\path\ke\file.csv
   ```
   Aman dijalankan berulang — baris duplikat dilewati.

## 4. Cara kerja PO (Purchase Order)

- Admin mengatur **Batas PO (pcs)** dan toggle **Open/Closed** di Dashboard.
- Halaman order customer mengecek `api/status.php` setiap **30 detik** — begitu PO ditutup atau kuota harian penuh, customer diarahkan ke `closed.html`.
- Kuota dihitung dari **total pcs order hari ini** (reset otomatis tiap ganti hari, zona waktu WIB).
- Submit order juga divalidasi server: kalau kuota tersisa kurang dari jumlah pesanan, customer mendapat pesan `over_limit`.

## 5. Cutover ke hosting (nanti, saat sewa hosting PHP)

Selama belum cutover, **produksi tetap memakai Apps Script** — jangan merge branch `erp` ke `main` dulu.

Saat hosting siap (cPanel mana pun yang mendukung PHP 8 + MySQL):

1. **Buat database** di cPanel (MySQL Databases), import `database/wrapsville.sql` lewat phpMyAdmin hosting.
2. **Upload semua file** proyek ke `public_html` (atau subdomain, mis. `api.wrapsville.com`).
3. **Buat `api/config.php`** (copy dari `config.sample.php`) berisi kredensial database hosting, dan pastikan `cors_origins` memuat `https://wrapsville.vercel.app`.
4. Pilih salah satu arsitektur:
   - **Semua di hosting** — domain hosting jadi alamat website; selesai.
   - **Frontend tetap di Vercel** (URL `wrapsville.vercel.app` dipertahankan):
     set env `WS_API_BASE = https://domainhostingmu.com/` di Vercel → Settings → Environment Variables.
5. **Merge branch `erp` ke `main`** → Vercel auto-deploy frontend baru yang menunjuk ke API PHP.
6. Uji: buka `/admin`, login, set PO open, lakukan 1 order tes dari halaman utama.
7. Setelah stabil: Apps Script + Google Sheets resmi pensiun (arsipkan saja).

## 6. Keamanan singkat

- `/admin` tidak ditautkan dari mana pun dan ber-`noindex` — tapi pelindung sebenarnya adalah **login + token sesi** (12 jam, otomatis diperpanjang saat aktif).
- Semua query memakai prepared statements (anti SQL injection).
- Harga dihitung ulang **di server** dari tabel `menu` — total yang dikirim browser tidak dipercaya.
- File bukti transfer disimpan dengan nama acak di `uploads/bukti/`; file PHP di folder itu diblokir dari eksekusi.
- Folder `database/` diblokir dari akses web oleh `.htaccess`.
