
<?php

header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/../config/db.php';

date_default_timezone_set('Asia/Colombo');

/* =========================================
   01. JSON RESPONSE FUNCTION
========================================= */

function respond(int $statusCode, array $data): void
{
    http_response_code($statusCode);

    echo json_encode(
        $data,
        JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT
    );

    exit;
}


/* =========================================
   02. ALLOW POST REQUESTS ONLY
========================================= */

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {

    header('Allow: POST');

    respond(405, [
        'success' => false,
        'message' => 'Only POST requests are allowed.'
    ]);

}


/* =========================================
   03. RECEIVE CUSTOMER INFORMATION
========================================= */

function inputText(string $key): string
{
    $value = $_POST[$key] ?? '';

    return is_string($value) ? trim($value) : '';
}

$fullName = inputText('name');

$phone = inputText('phone');

$serviceId = filter_var(
    inputText('service'),
    FILTER_VALIDATE_INT
);

$appointmentDate = inputText('date');

$appointmentTime = inputText('time');

$notes = inputText('notes');


/* =========================================
   04. VALIDATE REQUIRED FIELDS
========================================= */

if (
    $fullName === '' ||
    $phone === '' ||
    $serviceId === false ||
    $serviceId <= 0 ||
    $appointmentDate === '' ||
    $appointmentTime === ''
) {

    respond(422, [
        'success' => false,
        'message' => 'Please complete all required fields.'
    ]);

}


/* =========================================
   05. VALIDATE CUSTOMER NAME
========================================= */

if (mb_strlen($fullName, 'UTF-8') > 150) {

    respond(422, [
        'success' => false,
        'message' => 'Customer name is too long.'
    ]);

}


/* =========================================
   06. VALIDATE PHONE NUMBER
========================================= */

$phone = preg_replace(
    '/[\s\-()]+/',
    '',
    $phone
);

if (!preg_match('/^(?:0|\+94|94)7[0-9]{8}$/', $phone)) {

    respond(422, [
        'success' => false,
        'message' => 'Please enter a valid Sri Lankan mobile number.'
    ]);

}


/* Normalize Phone Number */

if (strpos($phone, '+94') === 0) {

    $phone = '0' . substr($phone, 3);

} elseif (strpos($phone, '94') === 0) {

    $phone = '0' . substr($phone, 2);

}


/* =========================================
   07. VALIDATE APPOINTMENT DATE AND TIME
========================================= */

$dateTime = DateTimeImmutable::createFromFormat(
    '!Y-m-d H:i',
    $appointmentDate . ' ' . $appointmentTime
);

if (
    $dateTime === false ||
    $dateTime->format('Y-m-d H:i') !==
        $appointmentDate . ' ' . $appointmentTime
) {

    respond(422, [
        'success' => false,
        'message' => 'Invalid appointment date or time.'
    ]);

}


/* Prevent Past Appointments */

if ($dateTime <= new DateTimeImmutable()) {

    respond(422, [
        'success' => false,
        'message' => 'Please select a future date and time.'
    ]);

}


/* =========================================
   08. VALIDATE SALON OPENING HOURS
========================================= */

if (
    $appointmentTime < '08:00' ||
    $appointmentTime > '20:00'
) {

    respond(422, [
        'success' => false,
        'message' => 'Please select a time between 8:00 AM and 8:00 PM.'
    ]);

}


/* =========================================
   09. VALIDATE ADDITIONAL NOTES
========================================= */

if (mb_strlen($notes, 'UTF-8') > 2000) {

    respond(422, [
        'success' => false,
        'message' => 'Additional notes are too long.'
    ]);

}


/* =========================================
   10. CONNECT TO MYSQL DATABASE
========================================= */

$pdo = null;

try {

    $pdo = getDatabaseConnection();

    $pdo->beginTransaction();


    /* =====================================
       11. CHECK SELECTED SERVICE
    ===================================== */

    $serviceQuery = $pdo->prepare(
        "SELECT service_id, name_en
         FROM services
         WHERE service_id = ?
         AND is_active = 1
         FOR UPDATE"
    );

    $serviceQuery->execute([
        $serviceId
    ]);

    $service = $serviceQuery->fetch();

    if (!$service) {

        $pdo->rollBack();

        respond(404, [
            'success' => false,
            'message' => 'Selected service is unavailable.'
        ]);

    }


    /* =====================================
       12. FIND EXISTING CUSTOMER
    ===================================== */

    $customerQuery = $pdo->prepare(
        "SELECT customer_id
         FROM customers
         WHERE phone_number = ?
         AND full_name = ?
         ORDER BY customer_id
         LIMIT 1"
    );

    $customerQuery->execute([
        $phone,
        $fullName
    ]);

    $customer = $customerQuery->fetch();


    /* =====================================
       13. SAVE CUSTOMER INFORMATION
    ===================================== */

    if ($customer) {

        $customerId = (int) $customer['customer_id'];

    } else {

        $insertCustomer = $pdo->prepare(
            "INSERT INTO customers (
                full_name,
                phone_number
            )
            VALUES (?, ?)"
        );

        $insertCustomer->execute([
            $fullName,
            $phone
        ]);

        $customerId = (int) $pdo->lastInsertId();

    }


    /* =====================================
       14. CHECK DUPLICATE APPOINTMENTS
    ===================================== */

    $duplicateQuery = $pdo->prepare(
        "SELECT appointment_id
         FROM appointments
         WHERE customer_id = ?
         AND service_id = ?
         AND appointment_date = ?
         AND appointment_time = ?
         AND status IN ('Pending', 'Confirmed')
         LIMIT 1"
    );

    $duplicateQuery->execute([
        $customerId,
        $serviceId,
        $appointmentDate,
        $appointmentTime
    ]);

    if ($duplicateQuery->fetch()) {

        $pdo->rollBack();

        respond(409, [
            'success' => false,
            'message' => 'You already have a request for this appointment.'
        ]);

    }


    /* =====================================
       15. SAVE APPOINTMENT
    ===================================== */

    $insertAppointment = $pdo->prepare(
        "INSERT INTO appointments (
            customer_id,
            service_id,
            appointment_date,
            appointment_time,
            notes,
            status
        )
        VALUES (?, ?, ?, ?, ?, 'Pending')"
    );

    $insertAppointment->execute([
        $customerId,
        $serviceId,
        $appointmentDate,
        $appointmentTime,
        $notes === '' ? null : $notes
    ]);

    $appointmentId = (int) $pdo->lastInsertId();


    /* =====================================
       16. COMMIT DATABASE TRANSACTION
    ===================================== */

    $pdo->commit();


    /* =====================================
       17. RETURN SUCCESS RESPONSE
    ===================================== */

    respond(201, [

        'success' => true,

        'message' =>
            'Your appointment request has been submitted successfully.',

        'appointment' => [

            'appointment_id' => $appointmentId,

            'customer_id' => $customerId,

            'service_id' => $serviceId,

            'service_name' => $service['name_en'],

            'appointment_date' => $appointmentDate,

            'appointment_time' => $appointmentTime,

            'status' => 'Pending'

        ]

    ]);


} catch (Throwable $error) {

    /* =====================================
       18. HANDLE DATABASE ERRORS
    ===================================== */

    if (
        $pdo instanceof PDO &&
        $pdo->inTransaction()
    ) {

        $pdo->rollBack();

    }

    error_log($error->getMessage());

    respond(500, [

        'success' => false,

        'message' =>
            'Unable to submit your appointment. Please try again.'

    ]);

}
