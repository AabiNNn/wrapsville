<?php
// ============================================================
// Konfigurasi API Wrapsville
//
// Copy file ini menjadi "config.php" di folder yang sama, lalu
// sesuaikan isinya. config.php TIDAK ikut ke git (.gitignore).
// Kalau config.php tidak ada, nilai default di bawah dipakai
// (cocok untuk XAMPP standar: root tanpa password).
// ============================================================

return [
    // Database MySQL
    "db_host" => "127.0.0.1",
    "db_name" => "wrapsville",
    "db_user" => "root",
    "db_pass" => "",

    // Origin frontend yang boleh memanggil API ini dari domain lain
    // (dipakai saat frontend tetap di Vercel & API di hosting PHP)
    "cors_origins" => [
        "https://wrapsville.vercel.app",
        "http://localhost",
        "http://localhost:3000",
        "http://localhost:8123",
        "http://127.0.0.1",
    ],

    // Folder penyimpanan file bukti transfer
    "upload_dir" => __DIR__ . "/../uploads/bukti",

    // Masa berlaku sesi login admin (detik) — default 12 jam
    "session_ttl" => 43200,
];
