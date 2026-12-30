<?php
/**
 * Local XAMPP Bridge for SUN-TWS FGS — Stock Merge with GT
 * Place this file inside C:\xampp\htdocs\gt_bridge.php on a factory LAN PC
 * that can reach 192.168.5.253 (GTDBSLTL SQL Server).
 */

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Private-Network: true');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    echo json_encode(['ok' => true]);
    exit;
}

$serverName = "192.168.5.253";
$database   = "GTDBSLTL";
$uid        = "sa";
$pwd        = "abcd@abcd";

function check_server_ping($host) {
    $output = [];
    $exitCode = 1;
    if (stripos(PHP_OS, 'WIN') === 0) {
        @exec("ping -n 1 -w 1000 " . escapeshellarg($host), $output, $exitCode);
    } else {
        @exec("ping -c 1 -W 1 " . escapeshellarg($host), $output, $exitCode);
    }
    $text = implode("\n", $output);
    $hasTtl = (bool) preg_match('/TTL=/i', $text);
    return [
        'pingOk' => ($exitCode === 0 && $hasTtl),
        'output' => trim($text)
    ];
}

function connect_gt_sql($serverName, $database, $uid, $pwd) {
    $lastError = '';

    if (function_exists('sqlsrv_connect')) {
        $connInfo = [
            "Database" => $database,
            "Uid" => $uid,
            "PWD" => $pwd,
            "CharacterSet" => "UTF-8",
            "LoginTimeout" => 4,
            "TrustServerCertificate" => true
        ];
        $conn = @sqlsrv_connect($serverName, $connInfo);
        if ($conn !== false) {
            return ['type' => 'sqlsrv', 'conn' => $conn, 'error' => ''];
        }
        $errs = sqlsrv_errors();
        if (is_array($errs) && isset($errs[0]['message'])) {
            $lastError = $errs[0]['message'];
        }
    }

    if (extension_loaded('pdo_sqlsrv')) {
        try {
            $pdo = new PDO(
                "sqlsrv:Server=$serverName;Database=$database;LoginTimeout=4;TrustServerCertificate=1",
                $uid,
                $pwd,
                [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]
            );
            return ['type' => 'pdo', 'conn' => $pdo, 'error' => ''];
        } catch (Exception $e) {
            $lastError = $e->getMessage();
        }
    }

    if (extension_loaded('pdo_odbc')) {
        $drivers = ['ODBC Driver 18 for SQL Server', 'ODBC Driver 17 for SQL Server', 'SQL Server'];
        foreach ($drivers as $drv) {
            try {
                $pdo = new PDO(
                    "odbc:DRIVER={" . $drv . "};SERVER=$serverName;DATABASE=$database;TrustServerCertificate=yes;",
                    $uid,
                    $pwd,
                    [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]
                );
                return ['type' => 'pdo', 'conn' => $pdo, 'error' => ''];
            } catch (Exception $e) {
                $lastError = $e->getMessage();
            }
        }
    }

    if ($lastError === '') {
        $lastError = 'No PHP SQL Server driver (sqlsrv / pdo_sqlsrv / pdo_odbc) loaded in XAMPP.';
    }
    return ['type' => null, 'conn' => null, 'error' => $lastError];
}

function close_gt_sql($handle) {
    if ($handle['type'] === 'sqlsrv' && $handle['conn']) {
        @sqlsrv_close($handle['conn']);
    }
}

$action = $_GET['action'] ?? 'status';
$pingResult = check_server_ping($serverName);

if ($action === 'status') {
    $sqlOk = false;
    $sqlError = '';

    if ($pingResult['pingOk']) {
        $db = connect_gt_sql($serverName, $database, $uid, $pwd);
        if ($db['conn']) {
            $sqlOk = true;
            close_gt_sql($db);
        } else {
            $sqlError = $db['error'];
        }
    } else {
        $sqlError = "Ping to $serverName failed / timed out.";
    }

    echo json_encode([
        'ok' => true,
        'server' => $serverName,
        'database' => $database,
        'pingOk' => $pingResult['pingOk'],
        'sqlOk' => $sqlOk,
        'online' => ($pingResult['pingOk'] && $sqlOk),
        'pingOutput' => $pingResult['output'],
        'error' => $sqlError,
        'checkedAt' => date('c')
    ]);
    exit;
}

if ($action === 'fetch') {
    if (!$pingResult['pingOk']) {
        http_response_code(503);
        echo json_encode([
            'ok' => false,
            'online' => false,
            'error' => "Machine cannot reach $serverName (ping failed)."
        ]);
        exit;
    }

    $mode  = $_GET['mode'] ?? 'date';
    $date  = trim($_GET['date'] ?? date('Y-m-d'));
    $from  = trim($_GET['from'] ?? date('Y-m-d'));
    $to    = trim($_GET['to'] ?? date('Y-m-d'));
    $month = trim($_GET['month'] ?? date('Y-m'));

    $sqlWhere = '';
    $params = [];

    if ($mode === 'date') {
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) {
            http_response_code(400);
            echo json_encode(['ok' => false, 'error' => 'Invalid date (YYYY-MM-DD).']);
            exit;
        }
        $sqlWhere = "TRY_CONVERT(DATE, CreateDate) = ?";
        $params = [$date];
    } elseif ($mode === 'range') {
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $from) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $to)) {
            http_response_code(400);
            echo json_encode(['ok' => false, 'error' => 'Invalid date range (YYYY-MM-DD).']);
            exit;
        }
        if ($from > $to) {
            $tmp = $from; $from = $to; $to = $tmp;
        }
        $sqlWhere = "TRY_CONVERT(DATE, CreateDate) BETWEEN ? AND ?";
        $params = [$from, $to];
    } elseif ($mode === 'month') {
        if (!preg_match('/^(\d{4})-(\d{2})$/', $month, $m)) {
            http_response_code(400);
            echo json_encode(['ok' => false, 'error' => 'Invalid month (YYYY-MM).']);
            exit;
        }
        $sqlWhere = "YEAR(TRY_CONVERT(DATE, CreateDate)) = ? AND MONTH(TRY_CONVERT(DATE, CreateDate)) = ?";
        $params = [(int)$m[1], (int)$m[2]];
    } else {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Invalid mode. Use date, range, or month.']);
        exit;
    }

    $db = connect_gt_sql($serverName, $database, $uid, $pwd);
    if (!$db['conn']) {
        http_response_code(502);
        echo json_encode([
            'ok' => false,
            'online' => false,
            'error' => 'SQL connection failed: ' . $db['error']
        ]);
        exit;
    }

    $query = "
        SELECT
            COALESCE(CONVERT(VARCHAR(19), TRY_CONVERT(DATETIME, CreateDate), 120), CAST(CreateDate AS VARCHAR(50))) AS createDate,
            barcode
        FROM tbqualitycontrol
        WHERE $sqlWhere
          AND barcode IS NOT NULL
          AND LTRIM(RTRIM(barcode)) <> ''
        ORDER BY CreateDate ASC
    ";

    $rows = [];
    try {
        if ($db['type'] === 'sqlsrv') {
            $stmt = @sqlsrv_query($db['conn'], $query, $params);
            if ($stmt === false) {
                $errs = sqlsrv_errors();
                $msg = (is_array($errs) && isset($errs[0]['message'])) ? $errs[0]['message'] : 'SQL query failed.';
                close_gt_sql($db);
                http_response_code(500);
                echo json_encode(['ok' => false, 'error' => $msg]);
                exit;
            }
            while ($r = sqlsrv_fetch_array($stmt, SQLSRV_FETCH_ASSOC)) {
                $rows[] = [
                    'createDate' => trim((string)($r['createDate'] ?? '')),
                    'barcode' => strtoupper(trim((string)($r['barcode'] ?? '')))
                ];
            }
            @sqlsrv_free_stmt($stmt);
        } else {
            $stmt = $db['conn']->prepare($query);
            $stmt->execute($params);
            while ($r = $stmt->fetch(PDO::FETCH_ASSOC)) {
                $rows[] = [
                    'createDate' => trim((string)($r['createDate'] ?? '')),
                    'barcode' => strtoupper(trim((string)($r['barcode'] ?? '')))
                ];
            }
        }
    } catch (Exception $e) {
        close_gt_sql($db);
        http_response_code(500);
        echo json_encode(['ok' => false, 'error' => $e->getMessage()]);
        exit;
    }

    close_gt_sql($db);

    echo json_encode([
        'ok' => true,
        'server' => $serverName,
        'database' => $database,
        'mode' => $mode,
        'count' => count($rows),
        'rows' => $rows
    ]);
    exit;
}

http_response_code(400);
echo json_encode(['ok' => false, 'error' => 'Unknown action.']);
