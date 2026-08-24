<?php
// POST api/admin/logout.php — hapus sesi token saat ini
require __DIR__ . "/../lib/bootstrap.php";

require_method("POST");

$token = bearer_token();
if ($token !== "") {
    db()->prepare("DELETE FROM sessions WHERE token = ?")->execute([$token]);
}

json_out(["status" => "success"]);
