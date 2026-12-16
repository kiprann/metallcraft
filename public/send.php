<?php
$tgToken  = '9236371793:AAE8wax7uc5iIoZ2ProeHcVGl-RSTINVK_8';
$tgChatId = '1752952244';

header('Content-Type: application/json; charset=UTF-8');

$contentType = isset($_SERVER['CONTENT_TYPE']) ? $_SERVER['CONTENT_TYPE'] : '';
if (stripos($contentType, 'application/json') !== false) {
    $raw = file_get_contents('php://input');
    $data = json_decode($raw ? $raw : '', true);
    if (!is_array($data)) {
        $data = array();
    }
} else {
    $data = $_POST;
}

$name    = isset($data['name']) ? trim(strip_tags((string)$data['name'])) : '';
$phone   = isset($data['phone']) ? trim(strip_tags((string)$data['phone'])) : '';
$comment = isset($data['comment']) ? trim(strip_tags((string)$data['comment'])) : '';
$channel = isset($data['channel']) ? trim(strip_tags((string)$data['channel'])) : '';

$channelLabels = array(
    'call'     => 'Позвонить',
    'max'      => 'Написать в MAX',
    'whatsapp' => 'WhatsApp',
    'telegram' => 'Telegram',
);
$channelText = isset($channelLabels[$channel]) ? $channelLabels[$channel] : 'Не указан';

if (mb_strlen($name, 'UTF-8') < 2 || strlen(preg_replace('/\D/', '', $phone)) < 10) {
    http_response_code(422);
    echo json_encode(array('success' => false, 'message' => 'Укажите корректное имя и телефон.'), JSON_UNESCAPED_UNICODE);
    exit;
}

$tgText = "🏗 Новая заявка — Металл Крафт\n"
    . "👤 Имя: {$name}\n"
    . "📞 Телефон: {$phone}\n"
    . "💬 Связь: {$channelText}\n"
    . ($comment !== '' ? "📝 Комментарий: {$comment}\n" : '')
    . "🕒 Дата: " . date('d.m.Y H:i');

$apiBase = 'https://' . 'api.' . 'telegram.org/bot' . $tgToken;

$uploadedFile = null;
if (!empty($_FILES)) {
    foreach ($_FILES as $fileInfo) {
        if (is_array($fileInfo) && isset($fileInfo['error']) && $fileInfo['error'] === UPLOAD_ERR_OK && is_uploaded_file($fileInfo['tmp_name'])) {
            $uploadedFile = $fileInfo;
            break;
        }
    }
}

if ($uploadedFile !== null) {
    $fileType = !empty($uploadedFile['type']) ? $uploadedFile['type'] : 'application/octet-stream';
    $cfile = new CURLFile($uploadedFile['tmp_name'], $fileType, $uploadedFile['name']);
    $isImage = strpos($fileType, 'image/') === 0;
    $method = $isImage ? 'sendPhoto' : 'sendDocument';
    $fileKey = $isImage ? 'photo' : 'document';

    $ch = curl_init($apiBase . '/' . $method);
    curl_setopt_array($ch, array(
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_POSTFIELDS => array(
            'chat_id' => $tgChatId,
            'caption' => $tgText,
            $fileKey  => $cfile,
        ),
        CURLOPT_TIMEOUT => 15,
    ));
} else {
    $ch = curl_init($apiBase . '/sendMessage');
    curl_setopt_array($ch, array(
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_POSTFIELDS => array(
            'chat_id' => $tgChatId,
            'text'    => $tgText,
        ),
        CURLOPT_TIMEOUT => 10,
    ));
}

$tgResp = curl_exec($ch);
$curlErr = curl_error($ch);
$tgCode = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
curl_close($ch);

if ($tgCode === 200) {
    echo json_encode(array('success' => true, 'message' => 'Заявка отправлена. Мы свяжемся с вами в ближайшее время.'), JSON_UNESCAPED_UNICODE);
} else {
    http_response_code(500);
    echo json_encode(array(
        'success' => false,
        'message' => "Ошибка Telegram (HTTP {$tgCode}): {$curlErr} {$tgResp}"
    ), JSON_UNESCAPED_UNICODE);
}
