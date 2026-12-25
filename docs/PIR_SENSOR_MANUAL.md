# คู่มือการติดตั้งและใช้งาน PIR Motion Sensor (ESP32 Firmware)

เอกสารนี้อธิบายการต่อสาย การตั้งค่า และการทดสอบ **PIR Motion Sensor** (เช่น HC-SR501 หรือ AM312) ที่ต่อยอดบนเฟิร์มแวร์ควบคุมแขนกล ESP32 ในไฟล์ [`src/lib/robot-arm-firmware.ts`](../src/lib/robot-arm-firmware.ts)

---

## 1. การต่อสายฮาร์ดแวร์ (Wiring)

| ขา PIR Sensor | ขา ESP32 | หมายเหตุ |
|---|---|---|
| **VCC** | `3.3V` หรือ `5V` | ตรวจสอบรุ่นโมดูล: AM312 ใช้ 3.3V, HC-SR501 ใช้ 5V (แต่สัญญาณ OUT เป็น 3.3V) |
| **OUT** | **GPIO 34** | ค่าเริ่มต้น (`DEFAULT_PIR_PIN = 34`) เป็นขา input-only ไม่ชนกับขา Servo |
| **GND** | `GND` | ต่อกราวด์ร่วมกับบอร์ด ESP32 และแหล่งจ่ายไฟ |

> **ข้อควรระวัง:** หากใช้รุ่นอื่นที่ขา `OUT` ออกแรงดัน 5V ต้องต่อวงจรแบ่งแรงดัน (Voltage Divider) ลดเหลือ 3.3V ก่อนเข้า GPIO ของ ESP32

---

## 2. การคอมไพล์และอัปโหลดเฟิร์มแวร์

1. หากใช้สคริปต์สร้างไฟล์ `.bin`:
   ```bash
   ./scripts/build-esp32-firmware.sh
   ```
2. เปิดหน้าเว็บ `/robot-hardware` ในระบบ PR4Fang AI เพื่อแฟลชไฟล์ `.bin` ผ่าน USB (Web Serial)
3. หรือคัดลอกโค้ดจากหน้าต่าง **Firmware Template** ไปเปิดใน **Arduino IDE** (ต้องติดตั้งไลบรารี `ESP32Servo`, `ArduinoJson`, และ `WebSockets`)

---

## 3. ค่าคงที่และพฤติกรรมในเฟิร์มแวร์

| ค่าคงที่ | ค่าเริ่มต้น | ความหมาย |
|---|---|---|
| `DEFAULT_PIR_PIN` | `34` | ขา GPIO เริ่มต้นสำหรับอ่านสัญญาณ PIR |
| `PIR_DEBOUNCE_MS` | `200` ms | หน่วงเวลาเพื่อกันสัญญาณกระเพื่อมก่อนเปลี่ยนสถานะ |
| `PIR_COOLDOWN_MS` | `3000` ms | เว้นระยะขั้นต่ำก่อนส่ง Event `motion: true` ซ้ำ |

> **การทักทายอัตโนมัติบนหน้า `/robot`:** เมื่อได้รับ Event `pir_motion` หน้า `/robot` จะหน่วงกันซ้ำ 15 วินาที และสลับหมุนเวียนคำทักทาย 3 ข้อความ (รองรับทั้งเสียงหญิงและชาย ผ่าน `GET /api/robot/welcome-audio?mode=short&variant=0..2`) พร้อมแคชไฟล์เสียงไว้ในหน่วยความจำ

ค่าของ `pir_pin` และ `pir_on` (เปิด/ปิด) จะถูกบันทึกถาวรใน **NVS (`Preferences`)** namespace `"pr4fang_arm"` ทำให้ไม่ต้องแฟลชโค้ดใหม่เมื่อย้ายขา GPIO

---

## 4. โปรโตคอลคำสั่ง JSON (USB Serial 115200 bps / WebSocket `:81`)

### 4.1 ตรวจสอบสถานะระบบพร้อม PIR (`ping`)
**ส่ง:**
```json
{"cmd":"ping"}
```
**ตอบกลับ:**
```json
{"ok":true,"cmd":"pong","estop":false,"servos":6,"pir":false,"pirPin":34,"pirEnabled":true,"ip":"192.168.1.50"}
```

### 4.2 สอบถามสถานะ PIR อย่างเดียว (`pir`)
**ส่ง:**
```json
{"cmd":"pir"}
```
**ตอบกลับ:**
```json
{"ok":true,"cmd":"pir","motion":true,"pin":34,"enabled":true}
```

### 4.3 เปลี่ยนขา GPIO หรือเปิด/ปิด PIR (`pir_config`)
**ส่ง:**
```json
{"cmd":"pir_config","pin":35,"enabled":true}
```
**ตอบกลับ:**
```json
{"ok":true,"cmd":"pir_config","pin":35,"enabled":true}
```
> คำสั่งนี้จะบันทึกลง NVS และเรียก `setupPirSensor()` เพื่อใช้งานขานั้นทันที

### 4.4 Event ที่บอร์ดส่งออกอัตโนมัติ (Broadcast)
เมื่อ PIR ตรวจจับการเคลื่อนไหวหรือกลับสู่สถานะปกติ บอร์ดจะส่ง JSON ออกทางทั้ง **Serial** และ **WebSocket (`broadcastTXT`)**:

- **เมื่อตรวจพบการเคลื่อนไหว:**
  ```json
  {"event":"pir","motion":true,"pin":34,"ts":12345}
  ```
- **เมื่อหมดการเคลื่อนไหว:**
  ```json
  {"event":"pir","motion":false,"pin":34,"ts":15800}
  ```

---

## 5. ขั้นตอนการทดสอบ (Testing Checklist)

1. เสียบสาย USB และเปิด Serial Monitor ที่ **115200 bps** (เลือก Line Ending เป็น `Newline`)
2. ส่งคำสั่ง `{"cmd":"ping"}` เพื่อตรวจสอบว่า `pirPin` เป็น `34` และ `pirEnabled` เป็น `true`
3. รอให้โมดูล PIR อุ่นเครื่อง (Warm-up) ประมาณ **30–60 วินาที** (สำหรับ HC-SR501)
4. โบกมือผ่านหน้าเซนเซอร์ ตรวจสอบว่ามีข้อความ:
   ```json
   {"event":"pir","motion":true,"pin":34,"ts":...}
   ```
5. หยุดเคลื่อนไหวและรอจนเซนเซอร์รีเซ็ต ตรวจสอบว่ามีข้อความ:
   ```json
   {"event":"pir","motion":false,"pin":34,"ts":...}
   ```
6. ลองทดสอบปิดเซนเซอร์ด้วย `{"cmd":"pir_config","enabled":false}` แล้วรีบูตบอร์ด จากนั้นส่ง `{"cmd":"ping"}` เพื่อยืนยันว่าค่าถูกจำไว้ใน NVS

---

## 6. การแก้ไขปัญหาเบื้องต้น (Troubleshooting)

| อาการ | สาเหตุที่เป็นไปได้ | วิธีแก้ไข |
|---|---|---|
| ไม่ได้รับ Event `pir` เลย | `pirEnabled` เป็น `false` หรือต่อขาผิด | ส่ง `{"cmd":"ping"}` เช็กค่า `pirPin` และ `pirEnabled` แล้วตั้งใหม่ด้วย `pir_config` |
| แจ้ง `motion: true` ตลอดเวลา | โมดูลยัง Warm-up ไม่เสร็จ หรือปรับปุ่ม Time Delay/Sensitivity บน HC-SR501 สูงเกิน | รอ 60 วินาที และหมุน Potentiometer บนโมดูลทวนเข็มนาฬิกาเพื่อลดความไว/เวลา |
| ค่าอ่านแกว่งเมื่อ Servo ขยับ | สัญญาณรบกวนจากแหล่งจ่ายไฟร่วม | แยกแหล่งจ่ายไฟ Servo ออกจากบอร์ด ESP32/PIR และต่อกราวด์ (`GND`) ร่วมกัน |
