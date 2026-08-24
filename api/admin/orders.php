<?php
// GET api/admin/orders.php
// Filter (pilih salah satu, tanpa filter = semua):
//   ?date=YYYY-MM-DD | ?month=YYYY-MM | ?year=YYYY
// Respons: {status, orders:[...], summary:{orders,pcs,harga}}
// Urutan: Ojek Online -> Ambil Sendiri (COD) -> Self Pick Up (ala sheet rekap)
require __DIR__ . "/../lib/bootstrap.php";

require_admin();

$where  = "";
$params = [];

$date  = (string) ($_GET["date"] ?? "");
$month = (string) ($_GET["month"] ?? "");
$year  = (string) ($_GET["year"] ?? "");

if ($date !== "") {
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) fail("Format tanggal: YYYY-MM-DD");
    $where  = "DATE(waktu_order) = ?";
    $params = [$date];
} elseif ($month !== "") {
    if (!preg_match('/^\d{4}-\d{2}$/', $month)) fail("Format bulan: YYYY-MM");
    $where  = "DATE_FORMAT(waktu_order, '%Y-%m') = ?";
    $params = [$month];
} elseif ($year !== "") {
    if (!preg_match('/^\d{4}$/', $year)) fail("Format tahun: YYYY");
    $where  = "YEAR(waktu_order) = ?";
    $params = [$year];
}

$orders = fetch_orders($where, $params, "prioritas");

$summary = ["orders" => count($orders), "pcs" => 0, "harga" => 0];
foreach ($orders as $order) {
    $summary["pcs"]   += $order["total_pcs"];
    $summary["harga"] += $order["total_harga"];
}

json_out(["status" => "success", "orders" => $orders, "summary" => $summary]);
