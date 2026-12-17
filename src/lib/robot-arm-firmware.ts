import { ServoChannelConfig } from '@/types/robot-hardware';

export function generateEsp32Firmware(
  channels: ServoChannelConfig[],
  baudRate = 115200
): string {
  const servoCount = channels.length;
  const pinsList = channels.map((c) => c.pin).join(', ');
  const homesList = channels.map((c) => c.homeAngle).join(', ');
  const commentsList = channels
    .map((c) => `//   ch[${c.channel}] -> GPIO ${c.pin} : ${c.label} (Home ${c.homeAngle}°)`)
    .join('\n');

  return `/*
 * PR4Fang AI - Dual Robot Arm Controller Firmware (ESP32)
 * รองรับโปรโตคอล JSON ผ่าน USB Serial (${baudRate} bps) และ Wi-Fi WebSocket (:81)
 *
 * ไลบรารีที่ต้องติดตั้งใน Arduino IDE:
 *   1. ESP32Servo (by Kevin Harrington)
 *   2. ArduinoJson (by Benoit Blanchon, v6/v7)
 *   3. WebSockets (by Markus Sattler) - สำหรับโหมด Wi-Fi
 *
 * การต่อสาย Servo Channels ปัจจุบัน:
${commentsList}
 */

#include <WiFi.h>
#include <WebSocketsServer.h>
#include <ESP32Servo.h>
#include <ArduinoJson.h>

// ตั้งค่า Wi-Fi (เว้นว่างได้หากใช้งานผ่าน USB Serial อย่างเดียว)
const char* WIFI_SSID = "YOUR_WIFI_SSID";
const char* WIFI_PASS = "YOUR_WIFI_PASSWORD";

const int SERVO_COUNT = ${servoCount};
const int SERVO_PINS[SERVO_COUNT] = { ${pinsList} };
const int HOME_ANGLES[SERVO_COUNT] = { ${homesList} };

Servo servos[SERVO_COUNT];
int currentAngles[SERVO_COUNT];
bool estopActive = false;

WebSocketsServer webSocket = WebSocketsServer(81);
String serialBuffer = "";

void moveHome() {
  for (int i = 0; i < SERVO_COUNT; i++) {
    currentAngles[i] = HOME_ANGLES[i];
    servos[i].write(currentAngles[i]);
  }
}

void handleJsonCommand(const String& jsonStr, int wsClientNum = -1) {
  StaticJsonDocument<1024> doc;
  DeserializationError err = deserializeJson(doc, jsonStr);
  if (err) {
    String errMsg = "{\\"ok\\":false,\\"error\\":\\"invalid_json\\"}";
    Serial.println(errMsg);
    if (wsClientNum >= 0) webSocket.sendTXT(wsClientNum, errMsg);
    return;
  }

  const char* cmd = doc["cmd"] | "";

  if (strcmp(cmd, "estop") == 0) {
    estopActive = true;
    for (int i = 0; i < SERVO_COUNT; i++) {
      servos[i].detach();
    }
    String res = "{\\"ok\\":true,\\"cmd\\":\\"estop\\"}";
    Serial.println(res);
    if (wsClientNum >= 0) webSocket.sendTXT(wsClientNum, res);
    return;
  }

  if (strcmp(cmd, "ping") == 0) {
    String res = "{\\"ok\\":true,\\"cmd\\":\\"pong\\",\\"estop\\":" + String(estopActive ? "true" : "false") + "}";
    Serial.println(res);
    if (wsClientNum >= 0) webSocket.sendTXT(wsClientNum, res);
    return;
  }

  if (strcmp(cmd, "home") == 0) {
    if (estopActive) {
      for (int i = 0; i < SERVO_COUNT; i++) servos[i].attach(SERVO_PINS[i]);
      estopActive = false;
    }
    moveHome();
    String res = "{\\"ok\\":true,\\"cmd\\":\\"home\\"}";
    Serial.println(res);
    if (wsClientNum >= 0) webSocket.sendTXT(wsClientNum, res);
    return;
  }

  if (strcmp(cmd, "move") == 0) {
    if (estopActive) {
      for (int i = 0; i < SERVO_COUNT; i++) servos[i].attach(SERVO_PINS[i]);
      estopActive = false;
    }
    JsonArray arr = doc["servos"].as<JsonArray>();
    for (JsonObject item : arr) {
      int ch = item["ch"] | -1;
      int angle = constrain((int)(item["angle"] | 90), 0, 180);
      if (ch >= 0 && ch < SERVO_COUNT) {
        currentAngles[ch] = angle;
        servos[ch].write(angle);
      }
    }
    String res = "{\\"ok\\":true,\\"cmd\\":\\"move\\"}";
    Serial.println(res);
    if (wsClientNum >= 0) webSocket.sendTXT(wsClientNum, res);
  }
}

void onWebSocketEvent(uint8_t num, WStype_t type, uint8_t* payload, size_t length) {
  if (type == WStype_TEXT) {
    String msg = String((char*)payload).substring(0, length);
    handleJsonCommand(msg, num);
  }
}

void setup() {
  Serial.begin(${baudRate});
  ESP32PWM::allocateTimer(0);
  ESP32PWM::allocateTimer(1);
  ESP32PWM::allocateTimer(2);
  ESP32PWM::allocateTimer(3);

  for (int i = 0; i < SERVO_COUNT; i++) {
    servos[i].setPeriodHertz(50);
    servos[i].attach(SERVO_PINS[i], 500, 2400);
  }
  moveHome();

  if (String(WIFI_SSID) != "YOUR_WIFI_SSID") {
    WiFi.begin(WIFI_SSID, WIFI_PASS);
    unsigned long startWait = millis();
    while (WiFi.status() != WL_CONNECTED && millis() - startWait < 8000) {
      delay(250);
    }
    if (WiFi.status() == WL_CONNECTED) {
      Serial.print("{\\"ok\\":true,\\"ip\\":\\"");
      Serial.print(WiFi.localIP());
      Serial.println("\\"}");
      webSocket.begin();
      webSocket.onEvent(onWebSocketEvent);
    }
  }
}

void loop() {
  webSocket.loop();
  while (Serial.available() > 0) {
    char c = (char)Serial.read();
    if (c == '\\n') {
      serialBuffer.trim();
      if (serialBuffer.length() > 0) {
        handleJsonCommand(serialBuffer);
      }
      serialBuffer = "";
    } else if (c != '\\r') {
      serialBuffer += c;
    }
  }
}
`;
}
