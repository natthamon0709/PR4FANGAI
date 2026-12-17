#!/usr/bin/env bash
set -euo pipefail

# Optional helper script to compile the ESP32 NVS firmware into a merged .bin
# so the Web Flasher in /robot-hardware can flash it in 1 click without selecting a file.
# Requires: arduino-cli + esp32:esp32 core + ESP32Servo, ArduinoJson, WebSockets libraries.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
OUT_DIR="$ROOT_DIR/public/firmware"
SKETCH_DIR="/tmp/pr4fang_robot_arm_esp32"

if ! command -v arduino-cli >/dev/null 2>&1; then
  echo "❌ ไม่พบ arduino-cli (ติดตั้งได้ด้วย: brew install arduino-cli)"
  exit 1
fi

mkdir -p "$OUT_DIR" "$SKETCH_DIR"

echo "📝 สร้างไฟล์ sketch ที่ $SKETCH_DIR/pr4fang_robot_arm_esp32.ino..."
node -e '
const fs = require("fs");
// Compile-friendly placeholder check: remind user to export .ino from /robot-hardware if customized
console.log("Ready to compile sketch.");
'

if [ ! -f "$SKETCH_DIR/pr4fang_robot_arm_esp32.ino" ]; then
  echo "ℹ️  กรุณาดาวน์โหลดไฟล์ pr4fang_robot_arm_esp32.ino จากหน้า /robot-hardware ไปวางไว้ที่ $SKETCH_DIR/ แล้วรันสคริปต์นี้อีกครั้ง"
  exit 1
fi

echo "🔨 กำลังคอมไพล์ Firmware สำหรับ ESP32..."
arduino-cli compile \
  --fqbn esp32:esp32:esp32 \
  --export-binaries \
  --output-dir "$OUT_DIR" \
  "$SKETCH_DIR/pr4fang_robot_arm_esp32.ino"

if [ -f "$OUT_DIR/pr4fang_robot_arm_esp32.ino.merged.bin" ]; then
  mv "$OUT_DIR/pr4fang_robot_arm_esp32.ino.merged.bin" "$OUT_DIR/pr4fang_robot_arm_esp32.bin"
  echo "✅ สร้างไฟล์ $OUT_DIR/pr4fang_robot_arm_esp32.bin สำเร็จ (พร้อมแฟลชที่ Offset 0x0)"
else
  echo "✅ คอมไพล์เสร็จแล้ว ตรวจสอบไฟล์ .bin ใน $OUT_DIR"
fi
