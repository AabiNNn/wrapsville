<?php
declare(strict_types=1);

// Ambil orders + rincian item.
// $where  : potongan SQL kondisi (tanpa kata WHERE), boleh ""
// $params : parameter untuk $where
// $orderBy: "prioritas" (Ojek Online -> Ambil Sendiri -> Self Pick Up,
//           urut waktu di dalam kelompok — sama seperti sheet rekap)
//           atau "terbaru" (waktu terbaru dulu)
function fetch_orders(string $where, array $params, string $orderBy = "prioritas", int $limit = 0): array
{
    $prioritas = "CASE
        WHEN LOWER(opsi_pengiriman) LIKE 'ojek%'  THEN 1
        WHEN LOWER(opsi_pengiriman) LIKE 'ambil%' THEN 2
        WHEN LOWER(opsi_pengiriman) LIKE 'self%'  THEN 3
        ELSE 4 END";

    $sql = "SELECT id, waktu_order, nama, whatsapp, opsi_pengiriman, alamat,
                   catatan, sauce_qty, total_pcs, total_harga, bukti_path,
                   {$prioritas} AS prioritas
              FROM orders";
    if ($where !== "") $sql .= " WHERE " . $where;
    $sql .= $orderBy === "terbaru"
        ? " ORDER BY waktu_order DESC, id DESC"
        : " ORDER BY prioritas ASC, waktu_order ASC, id ASC";
    if ($limit > 0) $sql .= " LIMIT " . $limit;

    $st = db()->prepare($sql);
    $st->execute($params);
    $orders = $st->fetchAll();
    if (!$orders) return [];

    // Ambil semua item untuk order-order di atas dalam satu query
    $ids          = array_column($orders, "id");
    $placeholders = implode(",", array_fill(0, count($ids), "?"));
    $st = db()->prepare(
        "SELECT oi.order_id, oi.menu_kode, oi.level, oi.qty, m.nama AS menu_nama
           FROM order_items oi
           JOIN menu m ON m.kode = oi.menu_kode
          WHERE oi.order_id IN ({$placeholders})
          ORDER BY oi.id ASC"
    );
    $st->execute($ids);

    $itemsByOrder = [];
    foreach ($st->fetchAll() as $item) {
        $itemsByOrder[$item["order_id"]][] = [
            "menu"  => $item["menu_kode"],
            "nama"  => $item["menu_nama"],
            "level" => $item["level"],
            "qty"   => (int) $item["qty"],
        ];
    }

    foreach ($orders as &$order) {
        $order["total_pcs"]   = (int) $order["total_pcs"];
        $order["total_harga"] = (int) $order["total_harga"];
        $order["sauce_qty"]   = (int) $order["sauce_qty"];
        $order["prioritas"]   = (int) $order["prioritas"];
        $order["items"]       = $itemsByOrder[$order["id"]] ?? [];
    }
    return $orders;
}
