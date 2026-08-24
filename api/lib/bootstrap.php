<?php
// Bootstrap bersama semua endpoint API:
// load config, timezone, error handler JSON, helper, CORS.
declare(strict_types=1);

date_default_timezone_set("Asia/Jakarta");

function cfg(): array
{
    static $cfg = null;
    if ($cfg === null) {
        $custom = __DIR__ . "/../config.php";
        $cfg = require file_exists($custom) ? $custom : __DIR__ . "/../config.sample.php";
    }
    return $cfg;
}

// Waktu "sekarang" versi PHP (Asia/Jakarta) — dipakai konsisten di
// semua query supaya tidak tergantung timezone server MySQL.
function now_sql(): string
{
    return date("Y-m-d H:i:s");
}

function today_sql(): string
{
    return date("Y-m-d");
}

require __DIR__ . "/respond.php";
require __DIR__ . "/db.php";
require __DIR__ . "/auth.php";
require __DIR__ . "/po.php";
require __DIR__ . "/orders.php";

// Error PHP apa pun keluar sebagai JSON, bukan halaman HTML error
set_exception_handler(function (Throwable $e): void {
    http_response_code(500);
    header("Content-Type: application/json; charset=utf-8");
    echo json_encode(
        ["status" => "error", "message" => "Server error: " . $e->getMessage()],
        JSON_UNESCAPED_UNICODE
    );
});

apply_cors();
