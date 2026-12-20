<?php
// PHP can generate the SAME JSON contract (e.g. from a DB row). vforge passes variables as JSON in $argv[1].
$vars = json_decode($argv[1] ?? '{}', true);
$items = $vars['items'] ?? ['photo1.jpg', 'photo2.jpg', 'photo3.jpg'];
$scenes = [];
foreach ($items as $i => $img) {
  $scenes[] = [
    'id' => "item-$i", 'duration' => 2.5,
    'layers' => [
      ['type' => 'image', 'src' => "../assets/$img", 'fit' => 'blur-fill'],
      ['type' => 'text', 'text' => ($vars['label'] ?? 'Item') . ' ' . ($i + 1), 'position' => 'bottom-center', 'margin' => '8%', 'size' => 64, 'animation' => ['in' => 'fade-in']],
    ],
  ];
}
echo json_encode(['schemaVersion' => '1.0', 'meta' => ['name' => 'php-generated'],
  'composition' => ['width' => 1280, 'height' => 720, 'fps' => 30], 'scenes' => $scenes]);
