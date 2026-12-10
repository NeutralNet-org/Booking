<?php
/**
 * Same-Origin cPanel Reverse Proxy for Booking Composer
 * Routes /api/* and /uploads/* through this unblocked cPanel host to Render
 * so users on ISPs that throttle/filter *.onrender.com never hit Render directly.
 */

@ini_set('max_execution_time', '75');
@set_time_limit(75);

$UPSTREAM_ORIGIN = 'https://booking-composer.onrender.com';

$requestUri = $_SERVER['REQUEST_URI'] ?? '/';
if (!preg_match('#^/(api|uploads)(/|\?|$)#i', $requestUri)) {
    http_response_code(403);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['error' => 'Proxy path not permitted']);
    exit;
}

$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
$targetUrl = rtrim($UPSTREAM_ORIGIN, '/') . $requestUri;

// Collect incoming headers cleanly across Apache, LiteSpeed, and PHP-FPM/CGI
$incomingHeaders = [];
if (function_exists('getallheaders')) {
    foreach (getallheaders() as $k => $v) {
        $incomingHeaders[strtolower($k)] = $v;
    }
}
foreach ($_SERVER as $key => $val) {
    if (strpos($key, 'HTTP_') === 0) {
        $name = strtolower(str_replace('_', '-', substr($key, 5)));
        if (!isset($incomingHeaders[$name])) {
            $incomingHeaders[$name] = $val;
        }
    }
}

// Recover Authorization header if Apache/CGI placed it in REDIRECT_HTTP_AUTHORIZATION
if (empty($incomingHeaders['authorization'])) {
    if (!empty($_SERVER['HTTP_AUTHORIZATION'])) {
        $incomingHeaders['authorization'] = $_SERVER['HTTP_AUTHORIZATION'];
    } elseif (!empty($_SERVER['REDIRECT_HTTP_AUTHORIZATION'])) {
        $incomingHeaders['authorization'] = $_SERVER['REDIRECT_HTTP_AUTHORIZATION'];
    }
}

$isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
    || (($_SERVER['SERVER_PORT'] ?? '') == '443')
    || (strtolower($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
$scheme = $isHttps ? 'https' : 'http';
$host = $_SERVER['HTTP_HOST'] ?? 'www.haveyourbusiness.online';
$clientOrigin = !empty($incomingHeaders['origin']) ? $incomingHeaders['origin'] : ($scheme . '://' . $host);

$contentType = $_SERVER['CONTENT_TYPE'] ?? ($incomingHeaders['content-type'] ?? '');
$isMultipart = stripos($contentType, 'multipart/form-data') !== false;

$skipRequestHeaders = [
    'host',
    'content-length',
    'connection',
    'accept-encoding',
    'transfer-encoding',
    'expect',
];
if ($isMultipart) {
    $skipRequestHeaders[] = 'content-type';
}

$forwardHeaders = [];
foreach ($incomingHeaders as $name => $val) {
    if (in_array($name, $skipRequestHeaders, true)) {
        continue;
    }
    $forwardHeaders[] = $name . ': ' . $val;
}
if (!$isMultipart && !empty($contentType) && !isset($incomingHeaders['content-type'])) {
    $forwardHeaders[] = 'Content-Type: ' . $contentType;
}
if (!isset($incomingHeaders['origin'])) {
    $forwardHeaders[] = 'Origin: ' . $clientOrigin;
}
$clientIp = $_SERVER['REMOTE_ADDR'] ?? '';
if ($clientIp !== '') {
    $forwardHeaders[] = 'X-Forwarded-For: ' . $clientIp;
}
$forwardHeaders[] = 'X-Forwarded-Host: ' . $host;
$forwardHeaders[] = 'X-Forwarded-Proto: ' . $scheme;

$ch = curl_init($targetUrl);
curl_setopt($ch, CURLOPT_CUSTOMREQUEST, $method);
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_HEADER, true);
curl_setopt($ch, CURLOPT_FOLLOWLOCATION, false);
curl_setopt($ch, CURLOPT_ENCODING, '');
curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 15);
curl_setopt($ch, CURLOPT_TIMEOUT, 65);
curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true);

if ($method === 'HEAD') {
    curl_setopt($ch, CURLOPT_NOBODY, true);
}

function flattenMultipartFields(array $data, string $prefix = ''): array {
    $result = [];
    foreach ($data as $key => $value) {
        $fieldName = $prefix === '' ? (string)$key : $prefix . '[' . $key . ']';
        if (is_array($value)) {
            $result = array_merge($result, flattenMultipartFields($value, $fieldName));
        } else {
            $result[$fieldName] = $value;
        }
    }
    return $result;
}

if (in_array($method, ['POST', 'PUT', 'PATCH', 'DELETE'], true)) {
    if ($isMultipart) {
        $postFields = flattenMultipartFields($_POST);
        foreach ($_FILES as $fieldName => $fileInfo) {
            if (is_array($fileInfo['tmp_name'])) {
                foreach ($fileInfo['tmp_name'] as $idx => $tmpPath) {
                    if (!empty($tmpPath) && is_uploaded_file($tmpPath)) {
                        $postFields[$fieldName . '[' . $idx . ']'] = new CURLFile(
                            $tmpPath,
                            $fileInfo['type'][$idx] ?? 'application/octet-stream',
                            $fileInfo['name'][$idx] ?? 'upload'
                        );
                    }
                }
            } elseif (!empty($fileInfo['tmp_name']) && is_uploaded_file($fileInfo['tmp_name'])) {
                $postFields[$fieldName] = new CURLFile(
                    $fileInfo['tmp_name'],
                    $fileInfo['type'] ?? 'application/octet-stream',
                    $fileInfo['name'] ?? 'upload'
                );
            }
        }
        curl_setopt($ch, CURLOPT_POSTFIELDS, $postFields);
    } else {
        $rawBody = file_get_contents('php://input');
        if ($rawBody !== false && $rawBody !== '') {
            curl_setopt($ch, CURLOPT_POSTFIELDS, $rawBody);
        }
    }
}

curl_setopt($ch, CURLOPT_HTTPHEADER, $forwardHeaders);

$response = curl_exec($ch);
if ($response === false) {
    $errMsg = curl_error($ch);
    curl_close($ch);
    http_response_code(502);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode([
        'error' => 'Backend service temporarily unreachable via proxy',
        'detail' => $errMsg,
    ]);
    exit;
}

$statusCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
$headerSize = curl_getinfo($ch, CURLINFO_HEADER_SIZE);
curl_close($ch);

$rawHeaders = substr($response, 0, $headerSize);
$responseBody = substr($response, $headerSize);

http_response_code($statusCode ?: 200);

$skipResponseHeaders = [
    'transfer-encoding',
    'connection',
    'keep-alive',
    'content-encoding',
    'content-length',
    'upgrade',
];

$headerBlocks = preg_split("/\r\n\r\n|\n\n/", trim($rawHeaders));
$finalHeaderBlock = end($headerBlocks) ?: '';
foreach (preg_split("/\r\n|\n/", $finalHeaderBlock) as $line) {
    if (stripos($line, 'HTTP/') === 0 || strpos($line, ':') === false) {
        continue;
    }
    [$hName, $hVal] = explode(':', $line, 2);
    $lowerName = strtolower(trim($hName));
    if (in_array($lowerName, $skipResponseHeaders, true)) {
        continue;
    }
    header(trim($hName) . ': ' . trim($hVal), $lowerName !== 'set-cookie');
}

echo $responseBody;
