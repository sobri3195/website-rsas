<?php
$index = __DIR__ . '/index.html';
if (!is_file($index)) {
    http_response_code(500);
    exit('Build website tidak ditemukan.');
}
readfile($index);
