<?php
declare(strict_types=1);

// Token bisa lewat header "Authorization: Bearer xxx" atau parameter "token"
function bearer_token(): string
{
    $header = $_SERVER["HTTP_AUTHORIZATION"] ?? "";
    if (preg_match('/Bearer\s+(\S+)/i', $header, $m)) {
        return $m[1];
    }
    return (string) ($_POST["token"] ?? $_GET["token"] ?? "");
}

// Validasi sesi admin. Berhenti dengan 401 jika token tidak valid/kedaluwarsa.
// Sesi yang valid diperpanjang otomatis (sliding expiry).
function require_admin(): array
{
    $token = bearer_token();
    if ($token === "") {
        json_out(["status" => "unauthorized", "message" => "Belum login."], 401);
    }

    $st = db()->prepare(
        "SELECT s.token, s.user_id, u.username
           FROM sessions s
           JOIN admin_users u ON u.id = s.user_id
          WHERE s.token = ? AND s.expires_at > ?"
    );
    $st->execute([$token, now_sql()]);
    $session = $st->fetch();

    if (!$session) {
        json_out(["status" => "unauthorized", "message" => "Sesi habis, silakan login lagi."], 401);
    }

    $newExpiry = date("Y-m-d H:i:s", time() + (int) cfg()["session_ttl"]);
    db()->prepare("UPDATE sessions SET expires_at = ? WHERE token = ?")
        ->execute([$newExpiry, $token]);

    return $session;
}
