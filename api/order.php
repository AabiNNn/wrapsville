<?php
// POST api/order.php  (multipart/form-data)
// Field: nama, whatsapp, alamat, catatan, opsiPengiriman, sauceQty,
//        items (JSON: [{menu, level, qty}]), bukti (file gambar)
// Respons: {status:"success"|"closed"|"over_limit"|"error", message}
require __DIR__ . "/lib/bootstrap.php";

require_method("POST");

$po = po_status();
if ($po["status"] !== "open") {
    json_out(["status" => "closed", "message" => "Order sedang ditutup."]);
}

// ---- Data pemesan ----
$nama       = trim((string) ($_POST["nama"] ?? ""));
$whatsapp   = trim((string) ($_POST["whatsapp"] ?? ""));
$alamat     = trim((string) ($_POST["alamat"] ?? "-"));
$catatan    = trim((string) ($_POST["catatan"] ?? ""));
$pengiriman = trim((string) ($_POST["opsiPengiriman"] ?? ""));
$sauceQty   = max(0, (int) ($_POST["sauceQty"] ?? 0));

if ($nama === "" || $whatsapp === "" || $pengiriman === "") {
    fail("Data pemesan belum lengkap.");
}

// ---- Item pesanan (harga dihitung di server dari tabel menu) ----
$items = json_decode((string) ($_POST["items"] ?? "[]"), true);
if (!is_array($items) || count($items) === 0) {
    fail("Pilih minimal 1 menu.");
}

$hargaMenu = [];
foreach (db()->query("SELECT kode, harga FROM menu") as $row) {
    $hargaMenu[$row["kode"]] = (int) $row["harga"];
}

$levelValid = ["ori", "1", "2", "3"];
$cleanItems = [];
$totalPcs   = 0;
$totalHarga = 0;

foreach ($items as $item) {
    $kode  = (string) ($item["menu"] ?? "");
    $level = (string) ($item["level"] ?? "");
    $qty   = (int) ($item["qty"] ?? 0);

    if ($kode === "sauce" || !isset($hargaMenu[$kode])) fail("Menu tidak dikenal: " . $kode);
    if (!in_array($level, $levelValid, true))           fail("Level tidak valid.");
    if ($qty < 1 || $qty > 99)                          fail("Jumlah pesanan tidak valid.");

    $cleanItems[] = ["menu" => $kode, "level" => $level, "qty" => $qty];
    $totalPcs    += $qty;
    $totalHarga  += $hargaMenu[$kode] * $qty;
}

if ($totalPcs > $po["sisa"]) {
    json_out([
        "status"  => "over_limit",
        "message" => "Sisa kuota PO hari ini tinggal {$po["sisa"]} pcs. Kurangi jumlah pesananmu ya, Wrapsgang 🙏",
    ]);
}

$totalHarga += $sauceQty * ($hargaMenu["sauce"] ?? 3000);

// ---- Bukti transfer (wajib, gambar) ----
$bukti = $_FILES["bukti"] ?? null;
if (!$bukti || ($bukti["error"] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
    fail("Bukti transfer wajib diupload.");
}
if ($bukti["size"] > 8 * 1024 * 1024) {
    fail("Ukuran file bukti maksimal 8 MB.");
}

$extWhitelist = ["jpg", "jpeg", "png", "webp", "heic", "gif"];
$ext = strtolower(pathinfo((string) $bukti["name"], PATHINFO_EXTENSION));
$mime = (string) (new finfo(FILEINFO_MIME_TYPE))->file($bukti["tmp_name"]);
// HEIC dari iPhone kadang terbaca octet-stream, jadi ekstensi whitelist juga diterima
if (strpos($mime, "image/") !== 0 && !in_array($ext, $extWhitelist, true)) {
    fail("File bukti harus berupa gambar.");
}
if (!in_array($ext, $extWhitelist, true)) $ext = "jpg";

$uploadDir = cfg()["upload_dir"];
if (!is_dir($uploadDir) && !mkdir($uploadDir, 0775, true)) {
    fail("Folder upload tidak bisa dibuat.", 500);
}
$fileName  = date("Ymd_His") . "_" . bin2hex(random_bytes(6)) . "." . $ext;
$buktiPath = "uploads/bukti/" . $fileName;
if (!move_uploaded_file($bukti["tmp_name"], $uploadDir . "/" . $fileName)) {
    fail("Gagal menyimpan file bukti.", 500);
}

// ---- Simpan order + item dalam satu transaksi ----
$pdo = db();
$pdo->beginTransaction();
try {
    $pdo->prepare(
        "INSERT INTO orders
           (waktu_order, nama, whatsapp, opsi_pengiriman, alamat, catatan,
            sauce_qty, total_pcs, total_harga, bukti_path)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )->execute([
        now_sql(), $nama, $whatsapp, $pengiriman,
        $alamat === "" ? "-" : $alamat, $catatan,
        $sauceQty, $totalPcs, $totalHarga, $buktiPath,
    ]);
    $orderId = (int) $pdo->lastInsertId();

    $insertItem = $pdo->prepare(
        "INSERT INTO order_items (order_id, menu_kode, level, qty) VALUES (?, ?, ?, ?)"
    );
    foreach ($cleanItems as $item) {
        $insertItem->execute([$orderId, $item["menu"], $item["level"], $item["qty"]]);
    }

    $pdo->commit();
} catch (Throwable $e) {
    $pdo->rollBack();
    @unlink($uploadDir . "/" . $fileName);
    throw $e;
}

json_out(["status" => "success", "message" => "Pesanan berhasil dikirim!"]);
