-- ============================================================
--  WRAPSVILLE ERP — Skema Database + Data Awal
--
--  CARA IMPORT (XAMPP):
--  1. Nyalakan Apache & MySQL di XAMPP Control Panel
--  2. Buka http://localhost/phpmyadmin
--  3. Tab "Import" -> pilih file ini -> Go
--     (database `wrapsville` dibuat otomatis)
--
--  Login admin awal:  admin / wrapsville123
--  (WAJIB diganti — lihat SETUP.md bagian "Ganti Password")
-- ============================================================

CREATE DATABASE IF NOT EXISTS wrapsville
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE wrapsville;

-- ------------------------------------------------------------
-- Akun admin
-- password_hash berawalan "PLAIN:" akan otomatis di-hash bcrypt
-- saat login pertama berhasil. Ganti password = set kembali
-- nilainya ke "PLAIN:passwordbaru" lewat phpMyAdmin.
-- ------------------------------------------------------------
CREATE TABLE admin_users (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  username      VARCHAR(64)  NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL
) ENGINE=InnoDB;

INSERT INTO admin_users (username, password_hash) VALUES
  ('admin', 'PLAIN:wrapsville123');

-- ------------------------------------------------------------
-- Sesi login (token dikirim frontend via header Authorization)
-- ------------------------------------------------------------
CREATE TABLE sessions (
  token      CHAR(64)  NOT NULL PRIMARY KEY,
  user_id    INT       NOT NULL,
  expires_at DATETIME  NOT NULL,
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id)
    REFERENCES admin_users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- Konfigurasi PO (dibaca order.html tiap 30 detik)
-- ------------------------------------------------------------
CREATE TABLE config (
  `key`   VARCHAR(64)  NOT NULL PRIMARY KEY,
  `value` VARCHAR(255) NOT NULL
) ENGINE=InnoDB;

INSERT INTO config (`key`, `value`) VALUES
  ('status_order', 'closed'),
  ('batas_stok',   '30');

-- ------------------------------------------------------------
-- Menu + harga (sumber kebenaran harga di sisi server)
-- ------------------------------------------------------------
CREATE TABLE menu (
  kode  VARCHAR(32)  NOT NULL PRIMARY KEY,
  nama  VARCHAR(64)  NOT NULL,
  harga INT          NOT NULL
) ENGINE=InnoDB;

INSERT INTO menu (kode, nama, harga) VALUES
  ('hot-slaw',    'Hot Slaw',         25000),
  ('hot-classic', 'Hot Classic',      30000),
  ('hot-n-fries', 'Hot N Fries',      30000),
  ('sauce',       'Additional Sauce',  3000);

-- ------------------------------------------------------------
-- Pesanan customer
-- ------------------------------------------------------------
CREATE TABLE orders (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  waktu_order     DATETIME     NOT NULL,
  nama            VARCHAR(128) NOT NULL,
  whatsapp        VARCHAR(32)  NOT NULL,
  opsi_pengiriman VARCHAR(64)  NOT NULL,
  alamat          TEXT         NULL,
  catatan         TEXT         NULL,
  sauce_qty       INT          NOT NULL DEFAULT 0,
  total_pcs       INT          NOT NULL,
  total_harga     INT          NOT NULL,
  bukti_path      VARCHAR(255) NULL,
  INDEX idx_orders_waktu (waktu_order)
) ENGINE=InnoDB;

CREATE TABLE order_items (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  order_id  INT         NOT NULL,
  menu_kode VARCHAR(32) NOT NULL,
  level     VARCHAR(8)  NOT NULL,  -- 'ori' | '1' | '2' | '3'
  qty       INT         NOT NULL,
  CONSTRAINT fk_items_order FOREIGN KEY (order_id)
    REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_items_menu FOREIGN KEY (menu_kode)
    REFERENCES menu(kode)
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- Stok bahan
-- Status dihitung otomatis di aplikasi:
--   HABIS         : stok <= 0
--   HAMPIR HABIS  : stok <= reorder_point
--   AMAN          : di atas reorder_point
--   (reorder_point = 0 & jml_beli_saran = 0 => item "beli harian",
--    tidak dipantau / tidak masuk alert dashboard)
-- ------------------------------------------------------------
CREATE TABLE stok_bahan (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  kategori       VARCHAR(64)   NOT NULL,
  nama           VARCHAR(128)  NOT NULL,
  satuan         VARCHAR(32)   NOT NULL,
  stok           DECIMAL(12,2) NOT NULL DEFAULT 0,
  reorder_point  DECIMAL(12,2) NOT NULL DEFAULT 0,
  jml_beli_saran DECIMAL(12,2) NOT NULL DEFAULT 0,
  catatan        VARCHAR(255)  NULL
) ENGINE=InnoDB;

-- Data awal dari "STOK & KALKULATOR" (kondisi per Juni 2026 — tinggal dikoreksi di halaman admin)
INSERT INTO stok_bahan (kategori, nama, satuan, stok, reorder_point, jml_beli_saran, catatan) VALUES
  ('Bahan Utama',       'Ayam',               'kg',     0,    0,    0,    'Beli harian, isi estimasi'),
  ('Bahan Utama',       'Tortilla',           'sealed', 2,    1,    3,    NULL),
  ('Bahan Utama',       'Kol Putih',          'gram',   0,    0,    0,    'Beli harian'),
  ('Bahan Utama',       'Kol Ungu',           'gram',   0,    200,  500,  NULL),
  ('Bahan Utama',       'Kentang',            'gram',   100,  1000, 2000, NULL),
  ('Base Sauce',        'Mayo',               'sealed', 0,    2,    4,    '1 unsealed'),
  ('Base Sauce',        'Saus Sambal',        'sealed', 0,    2,    3,    '1 unsealed tinggal dikit'),
  ('Base Sauce',        'Capsaicin',          'sealed', 1,    1,    1,    NULL),
  ('Base Sauce',        'Jeruk Nipis',        'gram',   0,    500,  1000, 'Beli harian'),
  ('Bumbu Kering',      'Bumbu Marinasi',     'gram',   2200, 1000, 2000, NULL),
  ('Bumbu Kering',      'Tepung',             'gram',   1,    2000, 3000, NULL),
  ('Bumbu Kering',      'Maizena',            'pcs',    1,    2,    4,    NULL),
  ('Bumbu Kering',      'Garam',              'pcs',    1,    1,    2,    '1 unsealed masih banyak'),
  ('Bumbu Kering',      'Bubuk Bawang Putih', 'gram',   0,    250,  1000, NULL),
  ('Bumbu Kering',      'Cayenne Pepper',     'btl',    4,    2,    3,    NULL),
  ('Bumbu Kering',      'Paprika Powder',     'gram',   150,  250,  1000, NULL),
  ('Bumbu Kering',      'Lada',               'gram',   0,    50,   100,  NULL),
  ('Smoke Rika Sauce',  'BBQ Sauce',          'gram',   200,  100,  300,  NULL),
  ('Smoke Rika Sauce',  'Yellow Mustard',     'gram',   50,   100,  300,  NULL),
  ('Smoke Rika Sauce',  'Gula Pasir',         'gram',   380,  100,  500,  NULL),
  ('Smoke Rika Sauce',  'White Vinegar',      'ml',     0,    100,  500,  NULL),
  ('Minyak & Pendukung','Minyak Goreng',      'ml',     300,  2000, 5000, NULL),
  ('Packaging',         'Aluminium Foil',     'sealed', 2,    2,    3,    NULL),
  ('Packaging',         'Kresek',             'sealed', 1,    3,    5,    '1 unsealed'),
  ('Packaging',         'Stiker',             'sealed', 2,    1,    3,    '1 unsealed ada 57'),
  ('Packaging',         'Selotip',            'pcs',    1,    1,    2,    NULL),
  ('Packaging',         'Tempat Saus',        'sealed', 0,    2,    3,    '1 unsealed masih banyak');

-- ------------------------------------------------------------
-- Inventaris alat operasional
-- ------------------------------------------------------------
CREATE TABLE inventaris (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  nama         VARCHAR(128) NOT NULL,
  kategori     VARCHAR(64)  NOT NULL,
  qty          INT          NOT NULL DEFAULT 1,
  harga_unit   INT          NOT NULL DEFAULT 0,
  tanggal_beli VARCHAR(32)  NULL,
  kondisi      ENUM('BAIK','TIDAK BAIK') NOT NULL DEFAULT 'BAIK',
  catatan      VARCHAR(255) NULL
) ENGINE=InnoDB;

-- Data awal dari "Inventaris Alat Operasional"
INSERT INTO inventaris (nama, kategori, qty, harga_unit, tanggal_beli, kondisi, catatan) VALUES
  ('Kompor 2 Tungku',        'Masak',     1, 600000, 'Maret 2025', 'BAIK', NULL),
  ('Pan Persegi',            'Masak',     1, 74000,  'Maret 2025', 'BAIK', NULL),
  ('Saringan Ayam',          'Masak',     1, 20000,  'Maret 2025', 'BAIK', NULL),
  ('Baskom Stainless',       'Masak',     1, 20000,  'Maret 2025', 'BAIK', NULL),
  ('Kuas',                   'Masak',     2, 4000,   'Maret 2025', 'BAIK', NULL),
  ('Timbangan',              'Alat',      1, 40000,  'Maret 2025', 'BAIK', NULL),
  ('Tempat Saos',            'Serving',   2, 7000,   'Maret 2025', 'BAIK', NULL),
  ('Talenan Kecil',          'Alat',      1, 12000,  'Maret 2025', 'BAIK', NULL),
  ('Food Pan 1/1',           'Storage',   1, 300000, 'Apr 2025',   'BAIK', NULL),
  ('Food Pan 1/2 Hole',      'Storage',   1, 125000, 'Apr 2025',   'BAIK', NULL),
  ('Food Pan 1/2',           'Storage',   1, 115000, 'Apr 2025',   'BAIK', NULL),
  ('Food Pan 1/6',           'Storage',   1, 60000,  'Apr 2025',   'BAIK', NULL),
  ('Meja 120cm',             'Furniture', 2, 220000, 'Apr 2025',   'BAIK', NULL),
  ('Meja 80cm',              'Furniture', 1, 178000, 'Apr 2025',   'BAIK', NULL),
  ('Cooling Rack Jumbo',     'Masak',     1, 35000,  'Apr 2025',   'BAIK', 'set + wadah'),
  ('Cooling Rack',           'Masak',     1, 12000,  'Apr 2025',   'BAIK', 'tanpa wadah'),
  ('Pisau Daging',           'Alat',      1, 34000,  'Apr 2025',   'BAIK', NULL),
  ('Pisau Sayur',            'Alat',      1, 25000,  'Apr 2025',   'BAIK', NULL),
  ('Cutting Board',          'Alat',      1, 71000,  'Apr 2025',   'BAIK', NULL),
  ('Saringan Halus Minyak',  'Masak',     1, 14500,  'Apr 2025',   'BAIK', NULL),
  ('Thermometer Minyak',     'Alat',      1, 32000,  'Apr 2025',   'BAIK', NULL),
  ('LED Lightning Konten',   'Konten',    1, 39100,  'Apr 2025',   'BAIK', NULL),
  ('Tempat Rempah Stainless','Masak',     3, 8000,   'Apr 2025',   'BAIK', NULL),
  ('Deep Fryer',             'Masak',     1, 640000, 'Apr 2025',   'BAIK', NULL);
