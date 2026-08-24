<?php
// ============================================================
// Import riwayat order dari Google Sheets ke MySQL (sekali pakai)
//
// CARA PAKAI:
// 1. Buka spreadsheet Raw_Data_Wrapsville -> sheet data mentah
//    (yang ada kolom Nama_Pemesan), lalu File -> Download -> CSV
// 2. Jalankan dari terminal:
//      C:\xampp\php\php.exe database\import_sheets.php path\ke\file.csv
// 3. Baris yang waktu + nama + nomor WA-nya sudah ada di database
//    akan dilewati, jadi aman dijalankan ulang.
//
// Script ini HANYA bisa dijalankan dari command line (bukan browser).
// ============================================================

if (PHP_SAPI !== "cli") {
    http_response_code(403);
    exit("CLI only.\n");
}

if ($argc < 2 || !is_file($argv[1])) {
    exit("Pakai: php database/import_sheets.php <file.csv>\n");
}

date_default_timezone_set("Asia/Jakarta");

$configFile = file_exists(__DIR__ . "/../api/config.php")
    ? __DIR__ . "/../api/config.php"
    : __DIR__ . "/../api/config.sample.php";
$cfg = require $configFile;

$pdo = new PDO(
    "mysql:host={$cfg["db_host"]};dbname={$cfg["db_name"]};charset=utf8mb4",
    $cfg["db_user"], $cfg["db_pass"],
    [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]
);

// Harga menu untuk fallback hitung total
$hargaMenu = [];
foreach ($pdo->query("SELECT kode, harga FROM menu") as $row) {
    $hargaMenu[$row["kode"]] = (int) $row["harga"];
}

// Kolom sheet mentah -> (kode menu, level)
$menuCols = [
    "hotslawori"     => ["hot-slaw", "ori"],
    "hotslawlvl1"    => ["hot-slaw", "1"],
    "hotslawlvl2"    => ["hot-slaw", "2"],
    "hotslawlvl3"    => ["hot-slaw", "3"],
    "hotclassicori"  => ["hot-classic", "ori"],
    "hotclassiclvl1" => ["hot-classic", "1"],
    "hotclassiclvl2" => ["hot-classic", "2"],
    "hotclassiclvl3" => ["hot-classic", "3"],
    "hotnfriesori"   => ["hot-n-fries", "ori"],
    "hotnfrieslvl1"  => ["hot-n-fries", "1"],
    "hotnfrieslvl2"  => ["hot-n-fries", "2"],
    "hotnfrieslvl3"  => ["hot-n-fries", "3"],
];

function normal(string $s): string
{
    return preg_replace("/[^a-z0-9]/", "", strtolower($s));
}

// "21/8/2026 13:09:05" / "21/08/2026 13:09" -> "2026-08-21 13:09:05"
function parseWaktu(string $s): ?string
{
    $s = trim($s);
    if ($s === "") return null;
    if (preg_match('#^(\d{1,2})/(\d{1,2})/(\d{4})[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?#', $s, $m)) {
        return sprintf("%04d-%02d-%02d %02d:%02d:%02d",
            $m[3], $m[2], $m[1], $m[4], $m[5], $m[6] ?? 0);
    }
    $ts = strtotime($s);
    return $ts === false ? null : date("Y-m-d H:i:s", $ts);
}

// "Rp 58.000" -> 58000
function parseHarga(string $s): int
{
    return (int) preg_replace("/[^0-9]/", "", $s);
}

$fh = fopen($argv[1], "r");
$headers = fgetcsv($fh);
if (!$headers) exit("CSV kosong.\n");

// Buang BOM di header pertama
$headers[0] = preg_replace('/^\xEF\xBB\xBF/', "", (string) $headers[0]);

$idx = [];
foreach ($headers as $i => $h) {
    $key = normal((string) $h);
    if ($key !== "" && !isset($idx[$key])) $idx[$key] = $i;
}
if (!isset($idx["namapemesan"])) {
    exit("Header 'Nama_Pemesan' tidak ditemukan — pastikan ini CSV dari sheet data mentah.\n");
}

function ambil(array $row, array $idx, string $kolom): string
{
    $i = $idx[normal($kolom)] ?? null;
    return $i === null ? "" : trim((string) ($row[$i] ?? ""));
}

$cekDupe = $pdo->prepare(
    "SELECT id FROM orders WHERE waktu_order = ? AND nama = ? AND whatsapp = ? LIMIT 1"
);
$insertOrder = $pdo->prepare(
    "INSERT INTO orders (waktu_order, nama, whatsapp, opsi_pengiriman, alamat, catatan,
                         sauce_qty, total_pcs, total_harga, bukti_path)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
);
$insertItem = $pdo->prepare(
    "INSERT INTO order_items (order_id, menu_kode, level, qty) VALUES (?, ?, ?, ?)"
);

$masuk = 0;
$lewat = 0;

while (($row = fgetcsv($fh)) !== false) {
    $nama = ambil($row, $idx, "namapemesan");
    if ($nama === "") continue;

    $waktu = parseWaktu(ambil($row, $idx, "timestamp"));
    if ($waktu === null) { $lewat++; continue; }

    $whatsapp = ambil($row, $idx, "notelp");

    $cekDupe->execute([$waktu, $nama, $whatsapp]);
    if ($cekDupe->fetch()) { $lewat++; continue; }

    $items      = [];
    $totalPcs   = 0;
    $hitungHarga = 0;
    foreach ($menuCols as $kolom => [$kode, $level]) {
        $qty = (int) ambil($row, $idx, $kolom);
        if ($qty > 0) {
            $items[]      = [$kode, $level, $qty];
            $totalPcs    += $qty;
            $hitungHarga += $qty * ($hargaMenu[$kode] ?? 0);
        }
    }
    if ($totalPcs === 0) { $lewat++; continue; }

    $sauce = (int) ambil($row, $idx, "additionalsauce");
    $hitungHarga += $sauce * ($hargaMenu["sauce"] ?? 3000);

    $harga = parseHarga(ambil($row, $idx, "totalharga"));
    if ($harga === 0) $harga = $hitungHarga;

    $pdo->beginTransaction();
    $insertOrder->execute([
        $waktu, $nama, $whatsapp,
        ambil($row, $idx, "opsipengiriman"),
        ambil($row, $idx, "alamat") ?: "-",
        ambil($row, $idx, "catatan"),
        $sauce, $totalPcs, $harga,
        ambil($row, $idx, "buktitransfer") ?: null,
    ]);
    $orderId = (int) $pdo->lastInsertId();
    foreach ($items as [$kode, $level, $qty]) {
        $insertItem->execute([$orderId, $kode, $level, $qty]);
    }
    $pdo->commit();
    $masuk++;
}
fclose($fh);

echo "Selesai. Masuk: {$masuk} order, dilewati (duplikat/tidak valid): {$lewat}.\n";
