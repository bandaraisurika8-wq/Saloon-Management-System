
<?php

header('Content-Type: application/json; charset=utf-8');

try {

    require_once __DIR__ . '/../config/db.php';

    $pdo = getDatabaseConnection();

    $pdo->query("SELECT 1");

    echo json_encode([
        "success" => true,
        "message" => "Salon Shyami database connected successfully!"
    ]);

} catch (Throwable $e) {

    http_response_code(500);

    echo json_encode([
        "success" => false,
        "error" => $e->getMessage()
    ]);
}
