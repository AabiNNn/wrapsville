<?php
// GET  api/admin/stok.php                 -> daftar semua bahan
// POST api/admin/stok.php  action=add     -> tambah bahan baru
//                          action=update  -> ubah field bahan (per id)
//                          action=delete  -> hapus bahan (per id)
// Semua respons menyertakan daftar terbaru supaya UI tinggal render ulang.
require __DIR__ . "/../lib/bootstrap.php";

require_admin();

// Urutan kategori mengikuti sheet "Manajemen Stok"; kategori baru di belakang
const KATEGORI_URUT = "FIELD(kategori,
    'Bahan Utama', 'Base Sauce', 'Bumbu Kering',
    'Smoke Rika Sauce', 'Minyak & Pendukung', 'Packaging')";

function stok_list(): array
{
    $rows = db()->query(
        "SELECT id, kategori, nama, satuan, stok, reorder_point, jml_beli_saran, catatan
           FROM stok_bahan
          ORDER BY " . KATEGORI_URUT . " = 0, " . KATEGORI_URUT . ", kategori, nama"
    )->fetchAll();
    foreach ($rows as &$row) {
        $row["stok"]           = (float) $row["stok"];
        $row["reorder_point"]  = (float) $row["reorder_point"];
        $row["jml_beli_saran"] = (float) $row["jml_beli_saran"];
    }
    return $rows;
}

if ($_SERVER["REQUEST_METHOD"] === "POST") {
    $action = (string) ($_POST["action"] ?? "");

    if ($action === "add") {
        $kategori = trim((string) ($_POST["kategori"] ?? ""));
        $nama     = trim((string) ($_POST["nama"] ?? ""));
        $satuan   = trim((string) ($_POST["satuan"] ?? ""));
        if ($kategori === "" || $nama === "" || $satuan === "") {
            fail("Kategori, nama, dan satuan wajib diisi.");
        }
        db()->prepare(
            "INSERT INTO stok_bahan
               (kategori, nama, satuan, stok, reorder_point, jml_beli_saran, catatan)
             VALUES (?, ?, ?, ?, ?, ?, ?)"
        )->execute([
            $kategori, $nama, $satuan,
            (float) ($_POST["stok"] ?? 0),
            (float) ($_POST["reorder_point"] ?? 0),
            (float) ($_POST["jml_beli_saran"] ?? 0),
            trim((string) ($_POST["catatan"] ?? "")) ?: null,
        ]);

    } elseif ($action === "update") {
        $id = (int) ($_POST["id"] ?? 0);
        if ($id <= 0) fail("id tidak valid.");

        // Hanya field yang dikirim yang diubah
        $allowed = [
            "kategori" => "str", "nama" => "str", "satuan" => "str",
            "stok" => "num", "reorder_point" => "num", "jml_beli_saran" => "num",
            "catatan" => "str",
        ];
        $sets = [];
        $params = [];
        foreach ($allowed as $field => $type) {
            if (!array_key_exists($field, $_POST)) continue;
            $value = $type === "num"
                ? (float) $_POST[$field]
                : trim((string) $_POST[$field]);
            if ($field === "catatan" && $value === "") $value = null;
            $sets[]   = "`$field` = ?";
            $params[] = $value;
        }
        if (!$sets) fail("Tidak ada field yang diubah.");
        $params[] = $id;
        db()->prepare("UPDATE stok_bahan SET " . implode(", ", $sets) . " WHERE id = ?")
            ->execute($params);

    } elseif ($action === "delete") {
        $id = (int) ($_POST["id"] ?? 0);
        if ($id <= 0) fail("id tidak valid.");
        db()->prepare("DELETE FROM stok_bahan WHERE id = ?")->execute([$id]);

    } else {
        fail("action tidak dikenal.");
    }
}

json_out(["status" => "success", "stok" => stok_list()]);
