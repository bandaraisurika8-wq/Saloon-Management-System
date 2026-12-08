
<?php

header('Content-Type: application/json; charset=utf-8');

try {

    require_once __DIR__ . '/../config/db.php';

    // Create database connection
    $pdo = getDatabaseConnection();

    // Retrieve all services
    $stmt = $pdo->query("SELECT * FROM services");

    $services = $stmt->fetchAll();

    // Return JSON response
    echo json_encode([
        "success" => true,
        "total_services" => count($services),
        "services" => $services
    ], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);

} catch (Throwable $e) {

    http_response_code(500);

    error_log($e->getMessage());

    echo json_encode([
        "success" => false,
        "message" => "Failed to retrieve services.",
        "error" => $e->getMessage()
    ], JSON_PRETTY_PRINT);
}
