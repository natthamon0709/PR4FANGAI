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
 * PR4Fang AI - Dual Robot Arm Controller Firmware (ESP32 + NVS Live Config)
 * รองรับโปรโตคอล JSON ผ่าน USB Serial (${baudRate} bps) และ Wi-Fi WebSocket (:81)
 *
 * จุดเด่นเวอร์ชัน NVS:
 *   - แฟลชลงบอร์ดครั้งเดียว จากนั้นสามารถส่งค่า GPIO Pin, Home Angle และ Wi-Fi
 *     จากหน้าเว็บ /robot-hardware เข้ามาบันทึกในหน่วยความจำถาวร (NVS Preferences) ได้ทันที
 *
 * ไลบรารีที่ต้องติดตั้งใน Arduino IDE (กรณีคอมไพล์เอง):
 *   1. ESP32Servo (by Kevin Harrington)
 *   2. ArduinoJson (by Benoit Blanchon, v6/v7)
 *   3. WebSockets (by Markus Sattler) - สำหรับโหมด Wi-Fi
 *
 * การต่อสาย Servo Channels เริ่มต้น:
${commentsList}
 * การต่อสาย PIR Motion Sensor เริ่มต้น:
 *   OUT -> GPIO 34 (input-only, เปลี่ยนขาผ่านคำสั่ง {"cmd":"pir_config","pin":34,"enabled":true} ได้)
 *   VCC -> 3.3V / 5V (ตามรุ่นโมดูล เช่น HC-SR501)
 *   GND -> GND
 */

#include <WiFi.h>
#include <WebSocketsServer.h>
#include <ESP32Servo.h>
#include <ArduinoJson.h>
#include <Preferences.h>

// ค่าเริ่มต้น Wi-Fi (สามารถอัปเดตผ่านคำสั่ง {"cmd":"wifi","ssid":"...","pass":"..."} จากหน้าเว็บได้)
const char* DEFAULT_WIFI_SSID = "";
const char* DEFAULT_WIFI_PASS = "";

const int MAX_SERVOS = 12;
const int DEFAULT_SERVO_COUNT = ${servoCount};
const int DEFAULT_PINS[DEFAULT_SERVO_COUNT] = { ${pinsList} };
const int DEFAULT_HOMES[DEFAULT_SERVO_COUNT] = { ${homesList} };
const int DEFAULT_PIR_PIN = 34;
const unsigned long PIR_DEBOUNCE_MS = 200;
const unsigned long PIR_COOLDOWN_MS = 3000;

Preferences prefs;
int servoCount = DEFAULT_SERVO_COUNT;
int servoPins[MAX_SERVOS];
int homeAngles[MAX_SERVOS];
int currentAngles[MAX_SERVOS];
Servo servos[MAX_SERVOS];
bool estopActive = false;
bool wsStarted = false;

int pirPin = DEFAULT_PIR_PIN;
bool pirEnabled = true;
bool lastPirState = false;
unsigned long lastPirChangeMs = 0;
unsigned long lastPirTriggerMs = 0;

String savedSsid = "";
String savedPass = "";

WebSocketsServer webSocket = WebSocketsServer(81);
String serialBuffer = "";

void attachAllServos() {
  for (int i = 0; i < servoCount; i++) {
    servos[i].setPeriodHertz(50);
    servos[i].attach(servoPins[i], 500, 2400);
  }
}

void detachAllServos() {
  for (int i = 0; i < MAX_SERVOS; i++) {
    if (servos[i].attached()) {
      servos[i].detach();
    }
  }
}

void moveHome() {
  for (int i = 0; i < servoCount; i++) {
    currentAngles[i] = homeAngles[i];
    servos[i].write(currentAngles[i]);
  }
}

void loadConfigFromNvs() {
  prefs.begin("pr4fang_arm", true);
  int storedCount = prefs.getInt("count", 0);
  if (storedCount > 0 && storedCount <= MAX_SERVOS) {
    servoCount = storedCount;
    for (int i = 0; i < servoCount; i++) {
      servoPins[i] = prefs.getInt(("pin_" + String(i)).c_str(), i < DEFAULT_SERVO_COUNT ? DEFAULT_PINS[i] : 32);
      homeAngles[i] = prefs.getInt(("home_" + String(i)).c_str(), i < DEFAULT_SERVO_COUNT ? DEFAULT_HOMES[i] : 90);
    }
  } else {
    servoCount = DEFAULT_SERVO_COUNT;
    for (int i = 0; i < servoCount; i++) {
      servoPins[i] = DEFAULT_PINS[i];
      homeAngles[i] = DEFAULT_HOMES[i];
    }
  }
  savedSsid = prefs.getString("ssid", DEFAULT_WIFI_SSID);
  savedPass = prefs.getString("pass", DEFAULT_WIFI_PASS);
  pirPin = prefs.getInt("pir_pin", DEFAULT_PIR_PIN);
  pirEnabled = prefs.getBool("pir_on", true);
  prefs.end();
}

void setupPirSensor() {
  if (pirEnabled && pirPin >= 0) {
    pinMode(pirPin, INPUT);
    lastPirState = (digitalRead(pirPin) == HIGH);
  }
}

void broadcastEvent(const String& evt) {
  Serial.println(evt);
  if (wsStarted) {
    webSocket.broadcastTXT(evt);
  }
}

void pollPirSensor() {
  if (!pirEnabled || pirPin < 0) return;
  bool motion = (digitalRead(pirPin) == HIGH);
  unsigned long now = millis();
  if (motion != lastPirState && (now - lastPirChangeMs) >= PIR_DEBOUNCE_MS) {
    lastPirChangeMs = now;
    lastPirState = motion;
    if (motion) {
      if ((now - lastPirTriggerMs) >= PIR_COOLDOWN_MS || lastPirTriggerMs == 0) {
        lastPirTriggerMs = now;
        String evt = "{\\"event\\":\\"pir\\",\\"motion\\":true,\\"pin\\":" + String(pirPin) +
                     ",\\"ts\\":" + String(now) + "}";
        broadcastEvent(evt);
      }
    } else {
      String evt = "{\\"event\\":\\"pir\\",\\"motion\\":false,\\"pin\\":" + String(pirPin) +
                   ",\\"ts\\":" + String(now) + "}";
      broadcastEvent(evt);
    }
  }
}

void connectWifiAndStartWs() {
  if (savedSsid.length() == 0 || savedSsid == "YOUR_WIFI_SSID") return;
  WiFi.mode(WIFI_STA);
  WiFi.begin(savedSsid.c_str(), savedPass.c_str());
  unsigned long startWait = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - startWait < 8000) {
    delay(250);
  }
  if (WiFi.status() == WL_CONNECTED) {
    Serial.print("{\\"ok\\":true,\\"ip\\":\\"");
    Serial.print(WiFi.localIP());
    Serial.println("\\"}");
    if (!wsStarted) {
      webSocket.begin();
      wsStarted = true;
    }
  }
}

void sendReply(const String& res, int wsClientNum) {
  Serial.println(res);
  if (wsClientNum >= 0 && wsStarted) {
    webSocket.sendTXT(wsClientNum, res);
  }
}

void handleJsonCommand(const String& jsonStr, int wsClientNum = -1) {
  StaticJsonDocument<1536> doc;
  DeserializationError err = deserializeJson(doc, jsonStr);
  if (err) {
    sendReply("{\\"ok\\":false,\\"error\\":\\"invalid_json\\"}", wsClientNum);
    return;
  }

  const char* cmd = doc["cmd"] | "";

  if (strcmp(cmd, "estop") == 0) {
    estopActive = true;
    detachAllServos();
    sendReply("{\\"ok\\":true,\\"cmd\\":\\"estop\\"}", wsClientNum);
    return;
  }

  if (strcmp(cmd, "ping") == 0) {
    String ip = (WiFi.status() == WL_CONNECTED) ? WiFi.localIP().toString() : "";
    bool pirMotion = (pirEnabled && pirPin >= 0) ? (digitalRead(pirPin) == HIGH) : false;
    String res = "{\\"ok\\":true,\\"cmd\\":\\"pong\\",\\"estop\\":" + String(estopActive ? "true" : "false") +
                 ",\\"servos\\":" + String(servoCount) +
                 ",\\"pir\\":" + String(pirMotion ? "true" : "false") +
                 ",\\"pirPin\\":" + String(pirPin) +
                 ",\\"pirEnabled\\":" + String(pirEnabled ? "true" : "false") +
                 ",\\"ip\\":\\"" + ip + "\\"}";
    sendReply(res, wsClientNum);
    return;
  }

  if (strcmp(cmd, "pir") == 0) {
    bool pirMotion = (pirEnabled && pirPin >= 0) ? (digitalRead(pirPin) == HIGH) : false;
    String res = "{\\"ok\\":true,\\"cmd\\":\\"pir\\",\\"motion\\":" + String(pirMotion ? "true" : "false") +
                 ",\\"pin\\":" + String(pirPin) +
                 ",\\"enabled\\":" + String(pirEnabled ? "true" : "false") + "}";
    sendReply(res, wsClientNum);
    return;
  }

  if (strcmp(cmd, "pir_config") == 0) {
    if (doc.containsKey("pin")) {
      pirPin = doc["pin"] | DEFAULT_PIR_PIN;
    }
    if (doc.containsKey("enabled")) {
      pirEnabled = doc["enabled"] | true;
    }
    prefs.begin("pr4fang_arm", false);
    prefs.putInt("pir_pin", pirPin);
    prefs.putBool("pir_on", pirEnabled);
    prefs.end();
    setupPirSensor();
    String res = "{\\"ok\\":true,\\"cmd\\":\\"pir_config\\",\\"pin\\":" + String(pirPin) +
                 ",\\"enabled\\":" + String(pirEnabled ? "true" : "false") + "}";
    sendReply(res, wsClientNum);
    return;
  }

  if (strcmp(cmd, "home") == 0) {
    if (estopActive) {
      attachAllServos();
      estopActive = false;
    }
    moveHome();
    sendReply("{\\"ok\\":true,\\"cmd\\":\\"home\\"}", wsClientNum);
    return;
  }

  if (strcmp(cmd, "config") == 0) {
    JsonArray pinsArr = doc["pins"].as<JsonArray>();
    JsonArray homesArr = doc["homes"].as<JsonArray>();
    int nextCount = pinsArr.size();
    if (nextCount > 0 && nextCount <= MAX_SERVOS) {
      detachAllServos();
      servoCount = nextCount;
      prefs.begin("pr4fang_arm", false);
      prefs.putInt("count", servoCount);
      for (int i = 0; i < servoCount; i++) {
        servoPins[i] = pinsArr[i] | 13;
        homeAngles[i] = (i < (int)homesArr.size()) ? constrain((int)(homesArr[i] | 90), 0, 180) : 90;
        prefs.putInt(("pin_" + String(i)).c_str(), servoPins[i]);
        prefs.putInt(("home_" + String(i)).c_str(), homeAngles[i]);
      }
      prefs.end();
      estopActive = false;
      attachAllServos();
      moveHome();
      sendReply("{\\"ok\\":true,\\"cmd\\":\\"config\\",\\"count\\":" + String(servoCount) + "}", wsClientNum);
    } else {
      sendReply("{\\"ok\\":false,\\"error\\":\\"invalid_pins\\"}", wsClientNum);
    }
    return;
  }

  if (strcmp(cmd, "wifi") == 0) {
    const char* ssid = doc["ssid"] | "";
    const char* pass = doc["pass"] | "";
    savedSsid = String(ssid);
    savedPass = String(pass);
    prefs.begin("pr4fang_arm", false);
    prefs.putString("ssid", savedSsid);
    prefs.putString("pass", savedPass);
    prefs.end();
    connectWifiAndStartWs();
    String ip = (WiFi.status() == WL_CONNECTED) ? WiFi.localIP().toString() : "";
    sendReply("{\\"ok\\":true,\\"cmd\\":\\"wifi\\",\\"ip\\":\\"" + ip + "\\"}", wsClientNum);
    return;
  }

  if (strcmp(cmd, "move") == 0) {
    if (estopActive) {
      attachAllServos();
      estopActive = false;
    }
    JsonArray arr = doc["servos"].as<JsonArray>();
    for (JsonObject item : arr) {
      int ch = item["ch"] | -1;
      int angle = constrain((int)(item["angle"] | 90), 0, 180);
      if (ch >= 0 && ch < servoCount) {
        currentAngles[ch] = angle;
        servos[ch].write(angle);
      }
    }
    sendReply("{\\"ok\\":true,\\"cmd\\":\\"move\\"}", wsClientNum);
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

  loadConfigFromNvs();
  setupPirSensor();
  attachAllServos();
  moveHome();

  webSocket.onEvent(onWebSocketEvent);
  connectWifiAndStartWs();
}

void loop() {
  if (wsStarted) {
    webSocket.loop();
  }
  pollPirSensor();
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
