<?php
// POST api/admin/login.php  {username, password}
// Sukses: {status:"success", token, username}
require __DIR__ . "/../lib/bootstrap.php";

require_method("POST");

$username = trim((string) ($_POST["username"] ?? ""));
$password = (string) ($_POST["password"] ?? "");
if ($username === "" || $password === "") {
    fail("Isi username dan password.");
}

$st = db()->prepare("SELECT id, username, password_hash FROM admin_users WHERE username = ?");
$st->execute([$username]);
$user = $st->fetch();

$valid = false;
if ($user) {
    $hash = (string) $user["password_hash"];
    if (strpos($hash, "PLAIN:") === 0) {
        // Password di-seed / di-reset lewat phpMyAdmin sebagai teks "PLAIN:xxx".
        // Saat login pertama berhasil, langsung di-upgrade jadi hash bcrypt.
        $valid = hash_equals(substr($hash, 6), $password);
        if ($valid) {
            db()->prepare("UPDATE admin_users SET password_hash = ? WHERE id = ?")
                ->execute([password_hash($password, PASSWORD_DEFAULT), $user["id"]]);
        }
    } else {
        $valid = password_verify($password, $hash);
    }
}

if (!$valid) {
    fail("Username atau password salah.", 401);
}

// Bersihkan sesi kedaluwarsa, lalu buat token baru
db()->prepare("DELETE FROM sessions WHERE expires_at < ?")->execute([now_sql()]);

$token   = bin2hex(random_bytes(32));
$expires = date("Y-m-d H:i:s", time() + (int) cfg()["session_ttl"]);
db()->prepare("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)")
    ->execute([$token, $user["id"], $expires]);

json_out(["status" => "success", "token" => $token, "username" => $user["username"]]);
