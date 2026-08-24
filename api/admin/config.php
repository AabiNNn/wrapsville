<?php
// GET  api/admin/config.php          -> status PO saat ini
// POST api/admin/config.php          -> set status_order ("open"/"closed")
//        {status_order?, batas_stok?}   dan/atau batas_stok (angka)
require __DIR__ . "/../lib/bootstrap.php";

require_admin();

if ($_SERVER["REQUEST_METHOD"] === "POST") {
    if (isset($_POST["status_order"])) {
        $statusOrder = (string) $_POST["status_order"];
        if (!in_array($statusOrder, ["open", "closed"], true)) {
            fail("status_order harus 'open' atau 'closed'.");
        }
        config_set("status_order", $statusOrder);
    }
    if (isset($_POST["batas_stok"])) {
        $batas = (int) $_POST["batas_stok"];
        if ($batas < 0 || $batas > 9999) {
            fail("batas_stok tidak valid.");
        }
        config_set("batas_stok", (string) $batas);
    }
}

json_out(["status" => "success", "po" => po_status()]);
