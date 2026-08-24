<?php
// GET  api/admin/inventaris.php                -> daftar alat
// POST api/admin/inventaris.php action=add     -> tambah alat
//                               action=update  -> ubah field alat (per id)
//                               action=delete  -> hapus alat (per id)
require __DIR__ . "/../lib/bootstrap.php";

require_admin();

function inventaris_list(): array
{
    $rows = db()->query(
        "SELECT id, nama, kategori, qty, harga_unit, tanggal_beli, kondisi, catatan
           FROM inventaris
          ORDER BY id ASC"
    )->fetchAll();
    foreach ($rows as &$row) {
        $row["qty"]        = (int) $row["qty"];
        $row["harga_unit"] = (int) $row["harga_unit"];
    }
    return $rows;
}

if ($_SERVER["REQUEST_METHOD"] === "POST") {
    $action = (string) ($_POST["action"] ?? "");

    if ($action === "add") {
        $nama     = trim((string) ($_POST["nama"] ?? ""));
        $kategori = trim((string) ($_POST["kategori"] ?? ""));
        if ($nama === "" || $kategori === "") {
            fail("Nama dan kategori wajib diisi.");
        }
        db()->prepare(
            "INSERT INTO inventaris (nama, kategori, qty, harga_unit, tanggal_beli, kondisi, catatan)
             VALUES (?, ?, ?, ?, ?, 'BAIK', ?)"
        )->execute([
            $nama, $kategori,
            max(1, (int) ($_POST["qty"] ?? 1)),
            max(0, (int) ($_POST["harga_unit"] ?? 0)),
            trim((string) ($_POST["tanggal_beli"] ?? "")) ?: null,
            trim((string) ($_POST["catatan"] ?? "")) ?: null,
        ]);

    } elseif ($action === "update") {
        $id = (int) ($_POST["id"] ?? 0);
        if ($id <= 0) fail("id tidak valid.");

        $sets = [];
        $params = [];
        foreach (["nama", "kategori", "tanggal_beli", "catatan"] as $field) {
            if (!array_key_exists($field, $_POST)) continue;
            $value = trim((string) $_POST[$field]);
            $sets[]   = "`$field` = ?";
            $params[] = $value === "" ? null : $value;
        }
        foreach (["qty", "harga_unit"] as $field) {
            if (!array_key_exists($field, $_POST)) continue;
            $sets[]   = "`$field` = ?";
            $params[] = max(0, (int) $_POST[$field]);
        }
        if (array_key_exists("kondisi", $_POST)) {
            $kondisi = (string) $_POST["kondisi"];
            if (!in_array($kondisi, ["BAIK", "TIDAK BAIK"], true)) {
                fail("kondisi harus 'BAIK' atau 'TIDAK BAIK'.");
            }
            $sets[]   = "kondisi = ?";
            $params[] = $kondisi;
            // Kembali ke BAIK -> catatan kerusakan dibersihkan
            if ($kondisi === "BAIK" && !array_key_exists("catatan", $_POST)) {
                $sets[]   = "catatan = ?";
                $params[] = null;
            }
        }
        if (!$sets) fail("Tidak ada field yang diubah.");
        $params[] = $id;
        db()->prepare("UPDATE inventaris SET " . implode(", ", $sets) . " WHERE id = ?")
            ->execute($params);

    } elseif ($action === "delete") {
        $id = (int) ($_POST["id"] ?? 0);
        if ($id <= 0) fail("id tidak valid.");
        db()->prepare("DELETE FROM inventaris WHERE id = ?")->execute([$id]);

    } else {
        fail("action tidak dikenal.");
    }
}

json_out(["status" => "success", "inventaris" => inventaris_list()]);
