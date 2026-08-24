<?php
declare(strict_types=1);

// Header CORS untuk frontend yang berjalan di domain lain (mis. Vercel).
// Saat same-origin (XAMPP/cPanel satu host), browser tidak mengirim
// Origin lintas domain sehingga blok ini tidak berpengaruh.
function apply_cors(): void
{
    $origin = $_SERVER["HTTP_ORIGIN"] ?? "";
    if ($origin !== "" && in_array($origin, cfg()["cors_origins"], true)) {
        header("Access-Control-Allow-Origin: " . $origin);
        header("Vary: Origin");
        header("Access-Control-Allow-Methods: GET, POST, OPTIONS");
        header("Access-Control-Allow-Headers: Authorization, Content-Type");
        header("Access-Control-Max-Age: 86400");
    }
    if (($_SERVER["REQUEST_METHOD"] ?? "") === "OPTIONS") {
        http_response_code(204);
        exit;
    }
}

function json_out(array $data, int $code = 200): void
{
    http_response_code($code);
    header("Content-Type: application/json; charset=utf-8");
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

function fail(string $message, int $code = 400, string $status = "error"): void
{
    json_out(["status" => $status, "message" => $message], $code);
}

function require_method(string $method): void
{
    if (($_SERVER["REQUEST_METHOD"] ?? "") !== $method) {
        fail("Method tidak diizinkan.", 405);
    }
}
