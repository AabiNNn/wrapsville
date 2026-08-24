<?php
declare(strict_types=1);

function config_get(string $key, string $default = ""): string
{
    $st = db()->prepare("SELECT `value` FROM config WHERE `key` = ?");
    $st->execute([$key]);
    $value = $st->fetchColumn();
    return $value === false ? $default : (string) $value;
}

function config_set(string $key, string $value): void
{
    db()->prepare(
        "INSERT INTO config (`key`, `value`) VALUES (?, ?)
         ON DUPLICATE KEY UPDATE `value` = VALUES(`value`)"
    )->execute([$key, $value]);
}

// Status PO hari ini: open kalau toggle "open" DAN kuota harian belum penuh.
// Kuota = batas_stok dikurangi total pcs order hari ini (WIB).
function po_status(): array
{
    $statusOrder = config_get("status_order", "closed");
    $batas       = (int) config_get("batas_stok", "0");

    $st = db()->prepare(
        "SELECT COALESCE(SUM(total_pcs), 0) FROM orders WHERE DATE(waktu_order) = ?"
    );
    $st->execute([today_sql()]);
    $terpakai = (int) $st->fetchColumn();

    $sisa = max(0, $batas - $terpakai);
    $open = $statusOrder === "open" && $sisa > 0;

    return [
        "status"       => $open ? "open" : "closed",
        "status_order" => $statusOrder, // nilai toggle mentah (untuk admin)
        "batas"        => $batas,
        "terpakai"     => $terpakai,
        "sisa"         => $sisa,
    ];
}
