import {
  ArmGesture,
  ArmLogEntry,
  ArmSyncBroadcastMessage,
  ArmTransportProtocol,
  RobotArmHardwareConfig,
  ServoChannelConfig,
  mapToHardwareAngle,
} from '@/types/robot-hardware';

export const ROBOT_ARM_BROADCAST_CHANNEL = 'pr4fang_robot_arm_sync';

export interface ServoMoveItem {
  ch: number;
  pin: number;
  angle: number;
}

export function buildMovePayload(
  channels: ServoChannelConfig[],
  angles: Record<string, number>,
  speed: number
): { cmd: 'move'; speed: number; servos: ServoMoveItem[] } {
  const safeSpeed = Math.max(1, Math.min(100, Math.round(speed || 60)));
  const servos: ServoMoveItem[] = channels.map((channel) => {
    const logical = angles[channel.id] ?? channel.homeAngle;
    return {
      ch: channel.channel,
      pin: channel.pin,
      angle: mapToHardwareAngle(channel, logical),
    };
  });
  return { cmd: 'move', speed: safeSpeed, servos };
}

export function publishRobotArmEvent(msg: ArmSyncBroadcastMessage): void {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return;
  }
  try {
    const channel = new BroadcastChannel(ROBOT_ARM_BROADCAST_CHANNEL);
    channel.postMessage(msg);
    channel.close();
  } catch {
    // Ignore BroadcastChannel errors in restricted contexts
  }
}

export function isProtocolSupportedInBrowser(protocol: ArmTransportProtocol): {
  supported: boolean;
  reason?: string;
} {
  if (typeof window === 'undefined') {
    return { supported: false, reason: 'SSR environment' };
  }
  if (protocol === 'serial') {
    const ok = typeof navigator !== 'undefined' && 'serial' in (navigator as any);
    return ok
      ? { supported: true }
      : {
          supported: false,
          reason: 'เบราว์เซอร์นี้ไม่รองรับ Web Serial API (แนะนำ Google Chrome หรือ Microsoft Edge บน Desktop)',
        };
  }
  if (protocol === 'ble') {
    const ok = typeof navigator !== 'undefined' && 'bluetooth' in (navigator as any);
    return ok
      ? { supported: true }
      : {
          supported: false,
          reason: 'เบราว์เซอร์นี้ไม่รองรับ Web Bluetooth API (แนะนำ Google Chrome หรือ Microsoft Edge)',
        };
  }
  return { supported: true };
}

export class RobotArmTransportClient {
  public protocol: ArmTransportProtocol = 'simulation';
  public connected = false;
  public deviceLabel = 'ไม่ได้เชื่อมต่อ';
  public lastLatencyMs: number | null = null;
  public estopped = false;

  private serialPort: any = null;
  private serialWriter: WritableStreamDefaultWriter<Uint8Array> | null = null;
  private serialReader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private serialReadAbort = false;

  private ws: WebSocket | null = null;
  private httpUrl = '';

  private bleDevice: any = null;
  private bleChar: any = null;

  private onLog?: (entry: ArmLogEntry) => void;
  private onStatusChange?: (connected: boolean, label: string) => void;
  private onPirEvent?: (evt: { motion: boolean; pin?: number; ts?: number }) => void;

  constructor(callbacks?: {
    onLog?: (entry: ArmLogEntry) => void;
    onStatusChange?: (connected: boolean, label: string) => void;
    onPirEvent?: (evt: { motion: boolean; pin?: number; ts?: number }) => void;
  }) {
    this.onLog = callbacks?.onLog;
    this.onStatusChange = callbacks?.onStatusChange;
    this.onPirEvent = callbacks?.onPirEvent;
  }

  private handleIncomingLine(raw: string) {
    this.emitLog('RX', raw);
    if (!raw.startsWith('{')) return;
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.event === 'pir' && typeof parsed.motion === 'boolean') {
        this.onPirEvent?.({
          motion: parsed.motion,
          pin: typeof parsed.pin === 'number' ? parsed.pin : undefined,
          ts: typeof parsed.ts === 'number' ? parsed.ts : undefined,
        });
      }
    } catch {
      // Ignore non-JSON or partial lines
    }
  }

  private emitLog(direction: ArmLogEntry['direction'], message: string) {
    if (!this.onLog) return;
    this.onLog({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toLocaleTimeString('th-TH', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
      direction,
      protocol: this.protocol,
      message,
    });
  }

  private updateStatus(connected: boolean, label: string) {
    this.connected = connected;
    this.deviceLabel = label;
    this.onStatusChange?.(connected, label);
  }

  public async connect(
    config: RobotArmHardwareConfig
  ): Promise<{ ok: boolean; label: string; error?: string }> {
    await this.disconnect();
    this.protocol = config.activeProtocol;
    this.estopped = false;

    if (config.activeProtocol === 'simulation') {
      const label = 'Virtual Dual-Arm Simulator';
      this.updateStatus(true, label);
      this.emitLog('SYS', 'เชื่อมต่อโหมดจำลอง (Simulation Mode) พร้อมทดสอบคำสั่ง');
      return { ok: true, label };
    }

    if (config.activeProtocol === 'serial') {
      const support = isProtocolSupportedInBrowser('serial');
      if (!support.supported) {
        return { ok: false, label: 'ไม่รองรับ Web Serial', error: support.reason };
      }
      try {
        const navSerial = (navigator as any).serial;
        const port = await navSerial.requestPort();
        const baudRate = Number(config.serialBaudRate) || 115200;
        await port.open({ baudRate });
        this.serialPort = port;
        if (port.writable) {
          this.serialWriter = port.writable.getWriter();
        }
        this.startSerialReadLoop(port);
        const info = port.getInfo?.() || {};
        const label = info.usbVendorId
          ? `USB Serial (VID:${info.usbVendorId.toString(16)}) @ ${baudRate}`
          : `USB Serial @ ${baudRate} bps`;
        this.updateStatus(true, label);
        this.emitLog('SYS', `เชื่อมต่อ ${label} สำเร็จ`);
        return { ok: true, label };
      } catch (err: any) {
        const msg = err?.message || 'ไม่สามารถเปิดพอร์ต Serial ได้';
        this.emitLog('SYS', `เชื่อมต่อ Serial ไม่สำเร็จ: ${msg}`);
        return { ok: false, label: 'เชื่อมต่อไม่สำเร็จ', error: msg };
      }
    }

    if (config.activeProtocol === 'websocket') {
      const wsUrl = (config.wsUrl || '').trim();
      if (!wsUrl.startsWith('ws://') && !wsUrl.startsWith('wss://')) {
        return { ok: false, label: 'URL ไม่ถูกต้อง', error: 'WebSocket URL ต้องขึ้นต้นด้วย ws:// หรือ wss://' };
      }
      return await new Promise((resolve) => {
        try {
          const ws = new WebSocket(wsUrl);
          const timeout = setTimeout(() => {
            try {
              ws.close();
            } catch {}
            this.emitLog('SYS', `หมดเวลาการเชื่อมต่อ WebSocket (${wsUrl})`);
            resolve({ ok: false, label: 'Timeout', error: `เชื่อมต่อ ${wsUrl} ไม่สำเร็จ (Timeout 4s)` });
          }, 4000);

          ws.onopen = () => {
            clearTimeout(timeout);
            this.ws = ws;
            this.updateStatus(true, `WebSocket (${wsUrl})`);
            this.emitLog('SYS', `เชื่อมต่อ WebSocket สำเร็จ: ${wsUrl}`);
            resolve({ ok: true, label: `WebSocket (${wsUrl})` });
          };
          ws.onmessage = (evt) => {
            this.handleIncomingLine(String(evt.data));
          };
          ws.onerror = () => {
            clearTimeout(timeout);
            this.emitLog('SYS', `WebSocket ขัดข้อง (${wsUrl})`);
            resolve({ ok: false, label: 'WebSocket Error', error: `ไม่สามารถเชื่อมต่อ ${wsUrl}` });
          };
          ws.onclose = () => {
            if (this.ws === ws) {
              this.ws = null;
              this.updateStatus(false, 'ตัดการเชื่อมต่อ WebSocket แล้ว');
              this.emitLog('SYS', 'WebSocket ถูกตัดการเชื่อมต่อ');
            }
          };
        } catch (err: any) {
          resolve({ ok: false, label: 'Error', error: err?.message || 'WebSocket connection failed' });
        }
      });
    }

    if (config.activeProtocol === 'http') {
      const url = (config.httpUrl || '').trim();
      if (!url.startsWith('http://') && !url.startsWith('https://')) {
        return { ok: false, label: 'URL ไม่ถูกต้อง', error: 'HTTP URL ต้องขึ้นต้นด้วย http:// หรือ https://' };
      }
      this.httpUrl = url;
      const pingRes = await this.sendRawHttp({ cmd: 'ping' }, url);
      if (pingRes.ok) {
        this.updateStatus(true, `HTTP API (${url})`);
        this.emitLog('SYS', `เชื่อมต่อ HTTP Endpoint สำเร็จ (${pingRes.latencyMs}ms)`);
        return { ok: true, label: `HTTP API (${url})` };
      }
      return {
        ok: false,
        label: 'HTTP ไม่ตอบสนอง',
        error: pingRes.error || `ไม่สามารถติดต่อ ${url}`,
      };
    }

    if (config.activeProtocol === 'ble') {
      const support = isProtocolSupportedInBrowser('ble');
      if (!support.supported) {
        return { ok: false, label: 'ไม่รองรับ BLE', error: support.reason };
      }
      try {
        const navBt = (navigator as any).bluetooth;
        const serviceUuid = config.bleServiceUuid || '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
        const charUuid = config.bleCharUuid || '6e400002-b5a3-f393-e0a9-e50e24dcca9e';
        const device = await navBt.requestDevice({
          acceptAllDevices: true,
          optionalServices: [serviceUuid, 'generic_access', 'battery_service'],
        });
        const server = await device.gatt.connect();
        const service = await server.getPrimaryService(serviceUuid);
        const char = await service.getCharacteristic(charUuid);
        this.bleDevice = device;
        this.bleChar = char;
        device.addEventListener('gattserverdisconnected', () => {
          this.updateStatus(false, 'BLE ตัดการเชื่อมต่อ');
          this.emitLog('SYS', 'อุปกรณ์ BLE ตัดการเชื่อมต่อแล้ว');
        });
        const label = `BLE: ${device.name || 'ESP32 Arm'}`;
        this.updateStatus(true, label);
        this.emitLog('SYS', `เชื่อมต่อ ${label} สำเร็จ`);
        return { ok: true, label };
      } catch (err: any) {
        const msg = err?.message || 'เชื่อมต่อ Web Bluetooth ไม่สำเร็จ';
        this.emitLog('SYS', `BLE Error: ${msg}`);
        return { ok: false, label: 'BLE Error', error: msg };
      }
    }

    return { ok: false, label: 'ไม่รู้จักโปรโตคอล', error: 'Unknown protocol' };
  }

  private async startSerialReadLoop(port: any) {
    if (!port?.readable) return;
    this.serialReadAbort = false;
    const decoder = new TextDecoder();
    let buffer = '';
    try {
      this.serialReader = port.readable.getReader();
      while (!this.serialReadAbort && this.serialReader) {
        const { value, done } = await this.serialReader.read();
        if (done) break;
        if (value) {
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';
          for (const line of lines) {
            const trimmed = line.trim();
            if (trimmed) this.handleIncomingLine(trimmed);
          }
        }
      }
    } catch {
      // Port closed or read aborted
    } finally {
      try {
        this.serialReader?.releaseLock();
      } catch {}
      this.serialReader = null;
    }
  }

  public async disconnect(): Promise<void> {
    this.serialReadAbort = true;
    try {
      await this.serialReader?.cancel();
    } catch {}
    try {
      this.serialReader?.releaseLock();
    } catch {}
    this.serialReader = null;

    try {
      this.serialWriter?.releaseLock();
    } catch {}
    this.serialWriter = null;

    try {
      await this.serialPort?.close();
    } catch {}
    this.serialPort = null;

    try {
      this.ws?.close();
    } catch {}
    this.ws = null;

    try {
      if (this.bleDevice?.gatt?.connected) {
        this.bleDevice.gatt.disconnect();
      }
    } catch {}
    this.bleDevice = null;
    this.bleChar = null;
    this.httpUrl = '';

    if (this.connected) {
      this.updateStatus(false, 'ไม่ได้เชื่อมต่อ');
      this.emitLog('SYS', 'ตัดการเชื่อมต่อฮาร์ดแวร์แล้ว');
    }
  }

  private async sendRawHttp(
    payload: Record<string, any>,
    overrideUrl?: string
  ): Promise<{ ok: boolean; latencyMs?: number; error?: string }> {
    const targetUrl = overrideUrl || this.httpUrl;
    if (!targetUrl) return { ok: false, error: 'ไม่ได้ระบุ HTTP URL' };
    const start = performance.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    try {
      const res = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      clearTimeout(timer);
      const latencyMs = Math.round(performance.now() - start);
      const text = await res.text().catch(() => '');
      this.emitLog('RX', text || `HTTP ${res.status}`);
      return res.ok ? { ok: true, latencyMs } : { ok: false, latencyMs, error: `HTTP ${res.status}` };
    } catch (err: any) {
      clearTimeout(timer);
      return { ok: false, error: err?.message || 'HTTP request failed' };
    }
  }

  public async sendCommand(
    payload: Record<string, any>
  ): Promise<{ ok: boolean; latencyMs?: number; error?: string }> {
    if (this.estopped && payload.cmd === 'move') {
      return { ok: false, error: 'ระบบอยู่ในสถานะหยุดฉุกเฉิน (E-STOP) กรุณาปลดล็อกก่อนสั่งเคลื่อนที่' };
    }

    const jsonStr = JSON.stringify(payload);
    this.emitLog('TX', jsonStr);
    const start = performance.now();

    if (!this.connected) {
      return { ok: false, error: 'ยังไม่ได้เชื่อมต่ออุปกรณ์' };
    }

    if (this.protocol === 'simulation') {
      const simLatency = 18 + Math.round(Math.random() * 14);
      this.lastLatencyMs = simLatency;
      this.emitLog('RX', JSON.stringify({ ok: true, cmd: payload.cmd, mode: 'simulation' }));
      return { ok: true, latencyMs: simLatency };
    }

    if (this.protocol === 'serial' && this.serialWriter) {
      try {
        const data = new TextEncoder().encode(jsonStr + '\n');
        await this.serialWriter.write(data);
        const latencyMs = Math.round(performance.now() - start);
        this.lastLatencyMs = latencyMs;
        return { ok: true, latencyMs };
      } catch (err: any) {
        return { ok: false, error: err?.message || 'Serial write failed' };
      }
    }

    if (this.protocol === 'websocket' && this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(jsonStr);
        const latencyMs = Math.round(performance.now() - start);
        this.lastLatencyMs = latencyMs;
        return { ok: true, latencyMs };
      } catch (err: any) {
        return { ok: false, error: err?.message || 'WebSocket send failed' };
      }
    }

    if (this.protocol === 'http') {
      const res = await this.sendRawHttp(payload);
      if (res.latencyMs !== undefined) this.lastLatencyMs = res.latencyMs;
      return res;
    }

    if (this.protocol === 'ble' && this.bleChar) {
      try {
        const bytes = new TextEncoder().encode(jsonStr + '\n');
        // BLE MTU safe chunking (20 bytes per packet)
        for (let i = 0; i < bytes.length; i += 20) {
          const chunk = bytes.slice(i, i + 20);
          await this.bleChar.writeValue(chunk);
        }
        const latencyMs = Math.round(performance.now() - start);
        this.lastLatencyMs = latencyMs;
        return { ok: true, latencyMs };
      } catch (err: any) {
        return { ok: false, error: err?.message || 'BLE write failed' };
      }
    }

    return { ok: false, error: 'ช่องทางเชื่อมต่อไม่พร้อมใช้งาน' };
  }

  public async moveServos(
    channels: ServoChannelConfig[],
    angles: Record<string, number>,
    speed: number
  ) {
    return this.sendCommand(buildMovePayload(channels, angles, speed));
  }

  public async homeAll(channels: ServoChannelConfig[], speed = 50) {
    const homeAngles: Record<string, number> = {};
    for (const ch of channels) {
      homeAngles[ch.id] = ch.homeAngle;
    }
    return this.moveServos(channels, homeAngles, speed);
  }

  public async emergencyStop() {
    this.estopped = true;
    this.emitLog('SYS', '⚠️ สั่งหยุดฉุกเฉิน (E-STOP) ทันที!');
    if (this.connected) {
      return this.sendCommand({ cmd: 'estop' });
    }
    return { ok: true };
  }

  public clearEstop() {
    this.estopped = false;
    this.emitLog('SYS', 'ปลดล็อก E-STOP แล้ว พร้อมรับคำสั่ง');
  }

  public async ping() {
    return this.sendCommand({ cmd: 'ping', ts: Date.now() });
  }
}

export async function playGestureSequence(options: {
  gesture: ArmGesture;
  channels: ServoChannelConfig[];
  onApplyAngles: (angles: Record<string, number>, speed: number) => Promise<void> | void;
  shouldAbort: () => boolean;
}): Promise<void> {
  const { gesture, channels, onApplyAngles, shouldAbort } = options;
  if (!gesture.keyframes.length) return;

  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  do {
    for (const kf of gesture.keyframes) {
      if (shouldAbort()) return;
      const merged: Record<string, number> = {};
      for (const ch of channels) {
        merged[ch.id] = kf.angles[ch.id] ?? ch.homeAngle;
      }
      await onApplyAngles(merged, kf.speed || 60);
      const waitMs = Math.max(120, kf.durationMs || 500);
      const step = 60;
      for (let elapsed = 0; elapsed < waitMs; elapsed += step) {
        if (shouldAbort()) return;
        await sleep(Math.min(step, waitMs - elapsed));
      }
    }
  } while (gesture.loop && !shouldAbort());
}
