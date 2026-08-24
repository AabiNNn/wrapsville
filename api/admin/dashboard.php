<?php
// GET api/admin/dashboard.php — semua data dashboard dalam satu respons
require __DIR__ . "/../lib/bootstrap.php";

require_admin();

$pdo   = db();
$today = today_sql();

// Statistik hari ini & sepanjang waktu
$st = $pdo->prepare(
    "SELECT COUNT(*) AS orders, COALESCE(SUM(total_pcs),0) AS pcs,
            COALESCE(SUM(total_harga),0) AS harga
       FROM orders WHERE DATE(waktu_order) = ?"
);
$st->execute([$today]);
$statsToday = array_map("intval", $st->fetch());

$statsAll = array_map("intval", $pdo->query(
    "SELECT COUNT(*) AS orders, COALESCE(SUM(total_pcs),0) AS pcs,
            COALESCE(SUM(total_harga),0) AS harga
       FROM orders"
)->fetch());

// Alert stok: item terpantau (reorder/beli saran > 0) yang menyentuh reorder point
$stockAlerts = $pdo->query(
    "SELECT id, kategori, nama, satuan, stok, reorder_point
       FROM stok_bahan
      WHERE NOT (reorder_point = 0 AND jml_beli_saran = 0)
        AND stok <= reorder_point
      ORDER BY (stok <= 0) DESC, kategori ASC, nama ASC"
)->fetchAll();

// Top pelanggan tahun berjalan (digrup per nomor WA, urut frekuensi order)
$st = $pdo->prepare(
    "SELECT MAX(nama) AS nama, whatsapp,
            COUNT(*) AS jumlah_order,
            SUM(total_pcs) AS total_pcs,
            SUM(total_harga) AS total_belanja
       FROM orders
      WHERE YEAR(waktu_order) = ?
      GROUP BY whatsapp
      ORDER BY jumlah_order DESC, total_belanja DESC
      LIMIT 8"
);
$st->execute([date("Y")]);
$topCustomers = $st->fetchAll();

// Order hari ini, terbaru dulu
$todayOrders = fetch_orders("DATE(waktu_order) = ?", [$today], "terbaru", 30);

json_out([
    "status"        => "success",
    "po"            => po_status(),
    "today"         => $statsToday,
    "all_time"      => $statsAll,
    "stock_alerts"  => $stockAlerts,
    "top_customers" => $topCustomers,
    "today_orders"  => $todayOrders,
]);
