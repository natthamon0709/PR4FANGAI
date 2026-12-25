'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import DashboardLayout from '@/components/DashboardLayout';
import SessionAlert from '@/components/SessionAlert';
import ArmVisualizer2D from '@/components/robot/ArmVisualizer2D';
import FirmwareTemplateModal from '@/components/robot/FirmwareTemplateModal';
import { SessionUser } from '@/types';
import {
  ArmGesture,
  ArmGestureKeyframe,
  ArmLogEntry,
  ArmSyncBroadcastMessage,
  ArmTransportProtocol,
  DEFAULT_ROBOT_ARM_CONFIG,
  DEFAULT_SERVO_CHANNELS,
  RobotArmHardwareConfig,
  RobotSyncStateKey,
  ServoChannelConfig,
  clampServoAngle,
  getHomeAnglesMap,
} from '@/types/robot-hardware';
import {
  ROBOT_ARM_BROADCAST_CHANNEL,
  RobotArmTransportClient,
  isProtocolSupportedInBrowser,
  playGestureSequence,
  publishRobotArmEvent,
} from '@/lib/robot-arm-transport';
import {
  Cpu,
  Usb,
  Wifi,
  Globe,
  Bluetooth,
  Activity,
  Home,
  ShieldAlert,
  Save,
  Code2,
  Sliders,
  Radio,
  Wrench,
  Terminal,
  Play,
  Square,
  Plus,
  Trash2,
  RotateCcw,
  RefreshCw,
  CheckCircle2,
  Zap,
  ExternalLink,
} from 'lucide-react';
import Link from 'next/link';

type ActiveTab = 'control' | 'sync' | 'calibration' | 'studio';
type SaveStatus = 'saved' | 'unsaved' | 'saving' | 'error';

const HARDWARE_CONFIG_BACKUP_KEY = 'pr4fang_robot_arm_config_backup';

function serializeConfigForDiff(cfg: RobotArmHardwareConfig): string {
  const { updatedAt: _ignored, ...rest } = cfg;
  return JSON.stringify(rest);
}

function isConfigValidForAutoSave(cfg: RobotArmHardwareConfig): boolean {
  if (!Array.isArray(cfg.channels) || cfg.channels.length === 0) return false;
  return cfg.channels.every((ch) => {
    const min = Number(ch.minAngle);
    const max = Number(ch.maxAngle);
    const home = Number(ch.homeAngle);
    const pin = Number(ch.pin);
    return (
      Number.isFinite(min) &&
      Number.isFinite(max) &&
      Number.isFinite(home) &&
      Number.isFinite(pin) &&
      min >= 0 &&
      max <= 180 &&
      min < max &&
      home >= min &&
      home <= max &&
      pin >= 0 &&
      pin <= 48
    );
  });
}

const PROTOCOL_OPTIONS: {
  id: ArmTransportProtocol;
  label: string;
  sub: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'simulation', label: 'Simulation', sub: 'โหมดจำลอง', icon: Activity },
  { id: 'serial', label: 'Web Serial', sub: 'สาย USB / ESP32', icon: Usb },
  { id: 'websocket', label: 'WebSocket', sub: 'Wi-Fi LAN', icon: Wifi },
  { id: 'http', label: 'HTTP API', sub: 'REST POST', icon: Globe },
  { id: 'ble', label: 'Bluetooth BLE', sub: 'ไร้สาย GATT', icon: Bluetooth },
];

const ROBOT_STATE_LABELS: {
  key: RobotSyncStateKey;
  title: string;
  desc: string;
  badgeColor: string;
}[] = [
  {
    key: 'idle',
    title: 'ว่าง / เตรียมพร้อม (Idle)',
    desc: 'เมื่อหุ่นยนต์รอรับคำถามหรือสนทนาจบแล้ว',
    badgeColor: 'bg-gray-100 text-gray-700',
  },
  {
    key: 'greeting',
    title: 'ต้อนรับ (Greeting)',
    desc: 'เมื่อเปิดหน้า /robot หรือรีเซ็ตต้อนรับผู้มาติดต่อใหม่',
    badgeColor: 'bg-amber-100 text-amber-800',
  },
  {
    key: 'listening',
    title: 'กำลังรับฟัง (Listening)',
    desc: 'เมื่อผู้ใช้กดไมโครโฟนหรือหุ่นยนต์กำลังรับฟังเสียงพูด',
    badgeColor: 'bg-emerald-100 text-emerald-800',
  },
  {
    key: 'thinking',
    title: 'กำลังประมวลผล (Thinking)',
    desc: 'เมื่อ AI Engine กำลังค้นหาคำตอบจากคลังความรู้',
    badgeColor: 'bg-blue-100 text-blue-800',
  },
  {
    key: 'speaking',
    title: 'กำลังพูดตอบกลับ (Speaking)',
    desc: 'ระหว่างหุ่นยนต์กำลังพูดเสียงสังเคราะห์ตอบคำถาม',
    badgeColor: 'bg-primary-container text-primary',
  },
];

export default function RobotHardwarePage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [alert, setAlert] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [config, setConfig] = useState<RobotArmHardwareConfig>(DEFAULT_ROBOT_ARM_CONFIG);
  const [angles, setAngles] = useState<Record<string, number>>(() =>
    getHomeAnglesMap(DEFAULT_ROBOT_ARM_CONFIG.channels)
  );
  const [activeTab, setActiveTab] = useState<ActiveTab>('control');

  // Hardware connection state
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [deviceLabel, setDeviceLabel] = useState('ไม่ได้เชื่อมต่อ');
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [estopped, setEstopped] = useState(false);

  // Gesture & Sync state
  const [playingGestureId, setPlayingGestureId] = useState<string | null>(null);
  const [syncedRobotState, setSyncedRobotState] = useState<RobotSyncStateKey | null>(null);
  const [lastSyncEventAt, setLastSyncEventAt] = useState<string | null>(null);
  const [logs, setLogs] = useState<ArmLogEntry[]>([]);
  const [firmwareModalOpen, setFirmwareModalOpen] = useState(false);

  // Custom gesture studio state
  const [newGestureNameTh, setNewGestureNameTh] = useState('');
  const [newGestureNameEn, setNewGestureNameEn] = useState('');
  const [newGestureLoop, setNewGestureLoop] = useState(false);
  const [draftKeyframes, setDraftKeyframes] = useState<ArmGestureKeyframe[]>([]);
  const [manualJsonInput, setManualJsonInput] = useState('{"cmd":"ping"}');

  const transportRef = useRef<RobotArmTransportClient | null>(null);
  const gestureAbortRef = useRef<boolean>(false);
  const moveThrottleRef = useRef<number>(0);
  const configRef = useRef<RobotArmHardwareConfig>(config);
  const hasLoadedConfigRef = useRef<boolean>(false);
  const lastSavedSnapshotRef = useRef<string>(serializeConfigForDiff(DEFAULT_ROBOT_ARM_CONFIG));
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    configRef.current = config;
  }, [config]);

  const appendLog = useCallback((entry: ArmLogEntry) => {
    setLogs((prev) => [entry, ...prev].slice(0, 120));
  }, []);

  // Initialize transport client
  useEffect(() => {
    const client = new RobotArmTransportClient({
      onLog: appendLog,
      onStatusChange: (isConn, label) => {
        setConnected(isConn);
        setDeviceLabel(label);
      },
      onPirEvent: (evt) => {
        publishRobotArmEvent({
          type: 'pir_motion',
          pirMotion: evt.motion,
          pirPin: evt.pin,
          source: 'robot-hardware',
          timestamp: Date.now(),
        });
      },
    });
    transportRef.current = client;

    return () => {
      gestureAbortRef.current = true;
      client.disconnect();
    };
  }, [appendLog]);

  // Auth & Load DB Config
  useEffect(() => {
    async function init() {
      try {
        const authRes = await fetch('/api/auth/me');
        if (!authRes.ok) {
          router.push('/login');
          return;
        }
        const authData = await authRes.json();
        if (authData.user?.role !== 'administrator') {
          router.push('/dashboard');
          return;
        }
        setCurrentUser(authData.user);

        const hwRes = await fetch('/api/robot/hardware', { cache: 'no-store' });
        if (hwRes.ok) {
          const hwData = await hwRes.json();
          let loadedConfig: RobotArmHardwareConfig | null = hwData.config || null;

          // หากฐานข้อมูลยังไม่เคยมีการบันทึก (source === 'default') ให้ลองกู้คืนจาก localStorage backup
          if (hwData.source === 'default') {
            try {
              const rawBackup = localStorage.getItem(HARDWARE_CONFIG_BACKUP_KEY);
              if (rawBackup) {
                const parsedBackup = JSON.parse(rawBackup);
                if (parsedBackup && Array.isArray(parsedBackup.channels) && parsedBackup.channels.length > 0) {
                  loadedConfig = { ...DEFAULT_ROBOT_ARM_CONFIG, ...parsedBackup };
                }
              }
            } catch {
              // Ignore corrupt localStorage backup
            }
          }

          if (loadedConfig) {
            lastSavedSnapshotRef.current = serializeConfigForDiff(loadedConfig);
            setConfig(loadedConfig);
            setAngles(getHomeAnglesMap(loadedConfig.channels));
            setSaveStatus('saved');
          }
        }
        hasLoadedConfigRef.current = true;
      } catch {
        router.push('/login');
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [router]);

  const runGesture = useCallback(
    async (gesture: ArmGesture) => {
      if (estopped) {
        setAlert({ type: 'error', text: 'ระบบอยู่ในสถานะ E-STOP กรุณาปลดล็อกก่อนเล่นท่าทาง' });
        return;
      }

      // Abort any currently playing gesture first
      gestureAbortRef.current = true;
      await new Promise((r) => setTimeout(r, 70));
      gestureAbortRef.current = false;
      setPlayingGestureId(gesture.id);

      await playGestureSequence({
        gesture,
        channels: configRef.current.channels,
        shouldAbort: () => gestureAbortRef.current,
        onApplyAngles: async (nextAngles, speed) => {
          setAngles(nextAngles);
          if (transportRef.current?.connected) {
            await transportRef.current.moveServos(
              configRef.current.channels,
              nextAngles,
              speed || configRef.current.defaultSpeed
            );
            setLatencyMs(transportRef.current.lastLatencyMs);
          }
        },
      });

      setPlayingGestureId((curr) => (curr === gesture.id ? null : curr));
    },
    [estopped]
  );

  // Listen to BroadcastChannel events from /robot
  useEffect(() => {
    if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel(ROBOT_ARM_BROADCAST_CHANNEL);
    channel.onmessage = (event: MessageEvent<ArmSyncBroadcastMessage>) => {
      const msg = event.data;
      if (!msg) return;

      if (msg.type === 'estop') {
        gestureAbortRef.current = true;
        setEstopped(true);
        transportRef.current?.emergencyStop();
        return;
      }

      if (msg.type === 'robot_state_change' && msg.state) {
        setSyncedRobotState(msg.state);
        setLastSyncEventAt(
          new Date(msg.timestamp || Date.now()).toLocaleTimeString('th-TH', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })
        );

        const cfg = configRef.current;
        if (!cfg.enabled) return;

        const mappedGestureId = msg.gestureId || cfg.stateMapping[msg.state];
        if (!mappedGestureId) return;

        const gesture = cfg.gestures.find((g) => g.id === mappedGestureId);
        if (gesture) {
          appendLog({
            id: `sync-${Date.now()}`,
            timestamp: new Date().toLocaleTimeString('th-TH'),
            direction: 'SYS',
            protocol: cfg.activeProtocol,
            message: `Auto-Sync จาก /robot [${msg.state}] -> ท่าทาง "${gesture.nameTh}"`,
          });
          runGesture(gesture);
        }
      }
    };

    return () => {
      channel.close();
    };
  }, [appendLog, runGesture]);

  const handleConnect = async () => {
    if (!transportRef.current) return;
    const support = isProtocolSupportedInBrowser(config.activeProtocol);
    if (!support.supported) {
      setAlert({ type: 'error', text: support.reason || 'เบราว์เซอร์ไม่รองรับโปรโตคอลนี้' });
      return;
    }
    setConnecting(true);
    setAlert(null);
    const res = await transportRef.current.connect(config);
    setConnecting(false);
    if (res.ok) {
      setEstopped(false);
      setAlert({ type: 'success', text: `เชื่อมต่อ ${res.label} สำเร็จ` });
    } else {
      setAlert({ type: 'error', text: res.error || 'เชื่อมต่อไม่สำเร็จ' });
    }
  };

  const handleDisconnect = async () => {
    gestureAbortRef.current = true;
    setPlayingGestureId(null);
    await transportRef.current?.disconnect();
    setLatencyMs(null);
  };

  const handlePing = async () => {
    if (!transportRef.current?.connected) {
      setAlert({ type: 'error', text: 'กรุณาเชื่อมต่ออุปกรณ์ก่อนทดสอบ Ping' });
      return;
    }
    const res = await transportRef.current.ping();
    if (res.ok) {
      setLatencyMs(res.latencyMs ?? null);
    } else {
      setAlert({ type: 'error', text: res.error || 'Ping ไม่สำเร็จ' });
    }
  };

  const handleHomeAll = async () => {
    gestureAbortRef.current = true;
    setPlayingGestureId(null);
    const homeMap = getHomeAnglesMap(config.channels);
    setAngles(homeMap);
    if (transportRef.current?.connected) {
      if (estopped) {
        transportRef.current.clearEstop();
        setEstopped(false);
      }
      await transportRef.current.homeAll(config.channels, config.defaultSpeed);
      setLatencyMs(transportRef.current.lastLatencyMs);
    }
  };

  const handleEmergencyStop = async () => {
    gestureAbortRef.current = true;
    setPlayingGestureId(null);
    if (estopped) {
      transportRef.current?.clearEstop();
      setEstopped(false);
      setAlert({ type: 'success', text: 'ปลดล็อก E-STOP แล้ว' });
    } else {
      setEstopped(true);
      await transportRef.current?.emergencyStop();
      setAlert({ type: 'error', text: 'สั่งหยุดฉุกเฉิน (E-STOP) แล้ว มอเตอร์ถูกล็อก!' });
    }
  };

  const handleAngleChange = (channel: ServoChannelConfig, rawVal: number) => {
    const clamped = clampServoAngle(channel, rawVal);
    const nextAngles = { ...angles, [channel.id]: clamped };
    setAngles(nextAngles);

    const now = Date.now();
    if (transportRef.current?.connected && !estopped && now - moveThrottleRef.current >= 45) {
      moveThrottleRef.current = now;
      transportRef.current.moveServos(config.channels, nextAngles, config.defaultSpeed);
    }
  };

  const persistConfig = useCallback(async (targetConfig: RobotArmHardwareConfig, silent: boolean) => {
    setSaving(true);
    setSaveStatus('saving');
    if (!silent) setAlert(null);
    try {
      const res = await fetch('/api/robot/hardware', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ config: targetConfig }),
      });
      const data = await res.json();
      if (res.ok && data.config) {
        const savedSnapshot = serializeConfigForDiff(data.config);
        lastSavedSnapshotRef.current = savedSnapshot;
        try {
          localStorage.setItem(HARDWARE_CONFIG_BACKUP_KEY, JSON.stringify(data.config));
        } catch {}
        if (!silent) {
          setConfig(data.config);
          setAlert({ type: 'success', text: 'บันทึกการตั้งค่าแขนหุ่นยนต์และ Sync Mapping ลงฐานข้อมูลเรียบร้อยแล้ว' });
        }
        setSaveStatus('saved');
      } else {
        setSaveStatus('error');
        setAlert({ type: 'error', text: data.error || 'บันทึกการตั้งค่าไม่สำเร็จ' });
      }
    } catch (err: any) {
      setSaveStatus('error');
      setAlert({ type: 'error', text: err?.message || 'เกิดข้อผิดพลาดในการบันทึก' });
    } finally {
      setSaving(false);
    }
  }, []);

  const handleSaveConfig = async () => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    await persistConfig(config, false);
  };

  // Auto-save แบบ debounce เมื่อมีการแก้ค่า Servo / Calibration / Sync Mapping
  useEffect(() => {
    if (!hasLoadedConfigRef.current) return;
    const currentSnapshot = serializeConfigForDiff(config);
    if (currentSnapshot === lastSavedSnapshotRef.current) {
      return;
    }

    setSaveStatus('unsaved');
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
    }

    if (!isConfigValidForAutoSave(config)) {
      return;
    }

    autoSaveTimerRef.current = setTimeout(() => {
      autoSaveTimerRef.current = null;
      persistConfig(configRef.current, true);
    }, 700);

    return () => {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, [config, persistConfig]);

  // เตือนผู้ใช้หากพยายามปิดหรือรีเฟรชหน้าขณะที่กำลังบันทึกหรือยังมีค่าที่ไม่สมบูรณ์
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (saveStatus === 'unsaved' || saveStatus === 'saving') {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [saveStatus]);

  // Channel calibration helpers
  const handleAddChannel = () => {
    const nextIndex = config.channels.length;
    const newCh: ServoChannelConfig = {
      id: `custom-${Date.now()}`,
      channel: nextIndex,
      pin: 32,
      label: `แกนเพิ่มเติม ${nextIndex + 1}`,
      side: 'center',
      joint: 'custom',
      minAngle: 0,
      maxAngle: 180,
      homeAngle: 90,
      defaultAngle: 90,
      invert: false,
    };
    setConfig((prev) => ({ ...prev, channels: [...prev.channels, newCh] }));
    setAngles((prev) => ({ ...prev, [newCh.id]: 90 }));
  };

  const handleUpdateChannel = (id: string, patch: Partial<ServoChannelConfig>) => {
    setConfig((prev) => ({
      ...prev,
      channels: prev.channels.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
  };

  const handleDeleteChannel = (id: string) => {
    if (config.channels.length <= 1) {
      setAlert({ type: 'error', text: 'ต้องเหลืออย่างน้อย 1 แกน Servo' });
      return;
    }
    setConfig((prev) => ({
      ...prev,
      channels: prev.channels.filter((c) => c.id !== id),
    }));
  };

  // Custom gesture studio helpers
  const handleCaptureKeyframe = () => {
    const kf: ArmGestureKeyframe = {
      id: `kf-${Date.now()}`,
      durationMs: 650,
      speed: config.defaultSpeed,
      angles: { ...angles },
    };
    setDraftKeyframes((prev) => [...prev, kf]);
  };

  const handleCreateCustomGesture = () => {
    if (!newGestureNameTh.trim()) {
      setAlert({ type: 'error', text: 'กรุณาระบุชื่อท่าทางภาษาไทย' });
      return;
    }
    if (draftKeyframes.length === 0) {
      setAlert({ type: 'error', text: 'กรุณาบันทึกอย่างน้อย 1 Keyframe ก่อนสร้างท่าทาง' });
      return;
    }
    const newGesture: ArmGesture = {
      id: `custom-${Date.now()}`,
      name: newGestureNameEn.trim() || newGestureNameTh.trim(),
      nameTh: newGestureNameTh.trim(),
      description: `ท่าทางกำหนดเอง (${draftKeyframes.length} Keyframes)`,
      icon: '✨',
      builtIn: false,
      loop: newGestureLoop,
      keyframes: draftKeyframes,
    };
    setConfig((prev) => ({ ...prev, gestures: [...prev.gestures, newGesture] }));
    setNewGestureNameTh('');
    setNewGestureNameEn('');
    setNewGestureLoop(false);
    setDraftKeyframes([]);
    setAlert({ type: 'success', text: `เพิ่มท่าทาง "${newGesture.nameTh}" แล้ว (อย่าลืมกดบันทึกการตั้งค่าลงฐานข้อมูล)` });
  };

  const handleDeleteGesture = (gestureId: string) => {
    setConfig((prev) => ({
      ...prev,
      gestures: prev.gestures.filter((g) => g.id !== gestureId),
    }));
  };

  const handleSendManualJson = async () => {
    if (!transportRef.current?.connected) {
      setAlert({ type: 'error', text: 'กรุณาเชื่อมต่ออุปกรณ์ก่อนส่งคำสั่ง' });
      return;
    }
    try {
      const parsed = JSON.parse(manualJsonInput);
      const res = await transportRef.current.sendCommand(parsed);
      if (!res.ok) setAlert({ type: 'error', text: res.error || 'ส่งคำสั่งไม่สำเร็จ' });
    } catch {
      setAlert({ type: 'error', text: 'รูปแบบ JSON ไม่ถูกต้อง' });
    }
  };

  const handlePushConfigToBoard = async () => {
    if (!transportRef.current?.connected) {
      return { ok: false, error: 'กรุณาเชื่อมต่อ Hardware บนหน้าหลักก่อนส่งค่า' };
    }
    const sorted = [...config.channels].sort((a, b) => a.channel - b.channel);
    const pins = sorted.map((c) => c.pin);
    const homes = sorted.map((c) => c.homeAngle);
    return transportRef.current.sendCommand({ cmd: 'config', pins, homes });
  };

  const handlePushWifiToBoard = async (ssid: string, pass: string) => {
    if (!transportRef.current?.connected) {
      return { ok: false, error: 'กรุณาเชื่อมต่อ Hardware บนหน้าหลักก่อนส่งค่า Wi-Fi' };
    }
    return transportRef.current.sendCommand({ cmd: 'wifi', ssid, pass });
  };

  if (loading || !currentUser) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface">
        <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const leftChannels = config.channels.filter((c) => c.side === 'left');
  const rightChannels = config.channels.filter((c) => c.side === 'right');
  const otherChannels = config.channels.filter((c) => c.side === 'center');
  const activeGestureObj = config.gestures.find((g) => g.id === playingGestureId) || null;

  return (
    <DashboardLayout
      user={currentUser}
      breadcrumbs={[
        { label: 'หุ่นยนต์และฮาร์ดแวร์' },
        { label: 'ควบคุมและ Sync แขนหุ่นยนต์' },
      ]}
    >
      <div className="space-y-6">
        {/* Page Header */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-heading font-bold text-onSurface">
                Interface ควบคุมและ Sync แขนหุ่นยนต์ (Hardware Arm)
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-primary-container text-primary border border-primary/20">
                {config.channels.length}-DOF
              </span>
            </div>
            <p className="text-xs text-onSurface-muted mt-1">
              เชื่อมต่อบอร์ดควบคุมแขนหุ่นยนต์ (ESP32 / Arduino) ผ่าน USB Serial, Wi-Fi หรือ BLE และซิงก์ท่าทางเข้ากับหน้าหุ่นยนต์ต้อนรับอัตโนมัติ
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Link
              href="/robot"
              target="_blank"
              className="px-3.5 py-2 rounded-xl border border-outline bg-surface-card hover:bg-surface-variant text-xs font-semibold text-onSurface flex items-center gap-1.5 transition-colors shadow-xs"
            >
              <ExternalLink className="w-3.5 h-3.5 text-primary" />
              <span>เปิดหน้า /robot</span>
            </Link>

            <button
              type="button"
              onClick={() => setFirmwareModalOpen(true)}
              className="px-3.5 py-2 rounded-xl border border-outline bg-surface-card hover:bg-surface-variant text-xs font-semibold text-onSurface flex items-center gap-1.5 transition-colors shadow-xs"
            >
              <Code2 className="w-3.5 h-3.5 text-secondary-dark" />
              <span>แฟลช &amp; ตั้งค่าบอร์ด ESP32</span>
            </button>

            <button
              type="button"
              onClick={handleSaveConfig}
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่า'}</span>
            </button>
          </div>
        </div>

        {alert && (
          <SessionAlert
            type={alert.type}
            message={alert.text}
            onClose={() => setAlert(null)}
          />
        )}

        {/* Hardware Connection & Safety Control Card */}
        <div className="p-5 bg-surface-card rounded-2xl border border-outline shadow-level1 space-y-4">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
            {/* Protocol Selector Pills */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 flex-1">
              {PROTOCOL_OPTIONS.map((p) => {
                const Icon = p.icon;
                const active = config.activeProtocol === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={connected}
                    onClick={() => setConfig((prev) => ({ ...prev, activeProtocol: p.id }))}
                    className={`p-2.5 rounded-xl border text-left transition-all flex items-center gap-2.5 disabled:opacity-60 ${
                      active
                        ? 'bg-primary-container border-primary text-primary shadow-xs'
                        : 'bg-surface border-outline text-onSurface-variant hover:bg-surface-variant'
                    }`}
                  >
                    <Icon className={`w-4 h-4 flex-shrink-0 ${active ? 'text-primary' : 'text-onSurface-muted'}`} />
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{p.label}</div>
                      <div className="text-[10px] opacity-80 truncate">{p.sub}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Safety & Connection Action Buttons */}
            <div className="flex items-center gap-2 flex-wrap">
              {connected ? (
                <button
                  type="button"
                  onClick={handleDisconnect}
                  className="px-4 py-2.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold flex items-center gap-1.5 transition-colors"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>ตัดการเชื่อมต่อ</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleConnect}
                  disabled={connecting}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs disabled:opacity-50"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>{connecting ? 'กำลังเชื่อมต่อ...' : 'เชื่อมต่อ Hardware'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handlePing}
                disabled={!connected}
                className="px-3 py-2.5 rounded-xl border border-outline bg-surface hover:bg-surface-variant text-xs font-semibold text-onSurface disabled:opacity-40 flex items-center gap-1.5"
              >
                <Activity className="w-3.5 h-3.5 text-primary" />
                <span>Ping{latencyMs !== null ? ` (${latencyMs}ms)` : ''}</span>
              </button>

              <button
                type="button"
                onClick={handleHomeAll}
                className="px-3.5 py-2.5 rounded-xl border border-outline bg-surface hover:bg-surface-variant text-xs font-semibold text-onSurface flex items-center gap-1.5"
              >
                <Home className="w-3.5 h-3.5 text-secondary-dark" />
                <span>Home All</span>
              </button>

              <button
                type="button"
                onClick={handleEmergencyStop}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs ${
                  estopped
                    ? 'bg-amber-500 hover:bg-amber-600 text-white'
                    : 'bg-red-600 hover:bg-red-700 text-white'
                }`}
              >
                <ShieldAlert className="w-4 h-4" />
                <span>{estopped ? 'ปลดล็อก E-STOP' : 'E-STOP'}</span>
              </button>
            </div>
          </div>

          {/* Protocol Parameters & Connection Status Bar */}
          <div className="pt-3 border-t border-outline flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-wrap flex-1">
              {config.activeProtocol === 'serial' && (
                <div className="flex items-center gap-2">
                  <label className="text-xs font-semibold text-onSurface-muted">Baud Rate:</label>
                  <select
                    disabled={connected}
                    value={config.serialBaudRate}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, serialBaudRate: Number(e.target.value) }))
                    }
                    className="h-9 px-3 rounded-lg border border-outline bg-white text-xs font-mono text-onSurface"
                  >
                    <option value={9600}>9600</option>
                    <option value={57600}>57600</option>
                    <option value={115200}>115200</option>
                    <option value={921600}>921600</option>
                  </select>
                </div>
              )}

              {config.activeProtocol === 'websocket' && (
                <div className="flex items-center gap-2 flex-1 max-w-md">
                  <label className="text-xs font-semibold text-onSurface-muted whitespace-nowrap">
                    WebSocket URL:
                  </label>
                  <input
                    type="text"
                    disabled={connected}
                    value={config.wsUrl}
                    onChange={(e) => setConfig((prev) => ({ ...prev, wsUrl: e.target.value }))}
                    placeholder="ws://192.168.1.50:81"
                    className="h-9 px-3 rounded-lg border border-outline bg-white text-xs font-mono text-onSurface flex-1"
                  />
                </div>
              )}

              {config.activeProtocol === 'http' && (
                <div className="flex items-center gap-2 flex-1 max-w-md">
                  <label className="text-xs font-semibold text-onSurface-muted whitespace-nowrap">
                    HTTP Endpoint:
                  </label>
                  <input
                    type="text"
                    disabled={connected}
                    value={config.httpUrl}
                    onChange={(e) => setConfig((prev) => ({ ...prev, httpUrl: e.target.value }))}
                    placeholder="http://192.168.1.50/api/arm"
                    className="h-9 px-3 rounded-lg border border-outline bg-white text-xs font-mono text-onSurface flex-1"
                  />
                </div>
              )}

              {config.activeProtocol === 'ble' && (
                <div className="flex items-center gap-2 flex-wrap">
                  <label className="text-xs font-semibold text-onSurface-muted">BLE Service UUID:</label>
                  <input
                    type="text"
                    disabled={connected}
                    value={config.bleServiceUuid}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, bleServiceUuid: e.target.value }))
                    }
                    className="h-9 px-3 rounded-lg border border-outline bg-white text-xs font-mono text-onSurface w-64"
                  />
                </div>
              )}

              {config.activeProtocol === 'simulation' && (
                <span className="text-xs text-onSurface-muted">
                  โหมดจำลองสำหรับทดสอบการขยับแขน 2D, ท่าทาง และ Auto-Sync กับหน้า /robot ก่อนต่อบอร์ดจริง
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  connected ? 'bg-emerald-500 animate-pulse' : 'bg-gray-300'
                }`}
              />
              <span className="font-semibold text-onSurface">{deviceLabel}</span>
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-1 border-b border-outline overflow-x-auto">
          {[
            { id: 'control', label: 'ควบคุมสด & ท่าทาง', icon: Sliders },
            { id: 'sync', label: 'การ Sync กับหน้า /robot', icon: Radio },
            { id: 'calibration', label: 'ปรับเทียบแกน Servo', icon: Wrench },
            { id: 'studio', label: 'สร้างท่าทาง & Console', icon: Terminal },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as ActiveTab)}
                className={`px-4 py-3 text-xs font-semibold border-b-2 flex items-center gap-2 whitespace-nowrap transition-colors ${
                  active
                    ? 'border-primary text-primary'
                    : 'border-transparent text-onSurface-muted hover:text-onSurface'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: LIVE CONTROL & GESTURES */}
        {activeTab === 'control' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Column: 2D Visualizer & Presets */}
            <div className="lg:col-span-5 space-y-5">
              <ArmVisualizer2D
                channels={config.channels}
                angles={angles}
                connected={connected}
                estopped={estopped}
                activeGestureName={activeGestureObj?.nameTh || null}
                syncedRobotState={syncedRobotState}
              />

              {/* Speed & Gestures Card */}
              <div className="p-5 bg-surface-card rounded-2xl border border-outline shadow-level1 space-y-4">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-onSurface">
                    ความเร็วการเคลื่อนที่ (Servo Speed)
                  </label>
                  <span className="text-xs font-mono font-bold text-primary">
                    {config.defaultSpeed}%
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={config.defaultSpeed}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, defaultSpeed: Number(e.target.value) }))
                  }
                  className="w-full accent-primary cursor-pointer"
                />

                <div className="pt-2 border-t border-outline space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-onSurface">
                      ท่าทางสำเร็จรูป (Quick Gestures)
                    </span>
                    {playingGestureId && (
                      <button
                        type="button"
                        onClick={() => {
                          gestureAbortRef.current = true;
                          setPlayingGestureId(null);
                        }}
                        className="text-[11px] font-bold text-red-600 hover:underline flex items-center gap-1"
                      >
                        <Square className="w-3 h-3 fill-current" />
                        <span>หยุดเล่นท่าทาง</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {config.gestures.map((g) => {
                      const isPlaying = playingGestureId === g.id;
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => runGesture(g)}
                          className={`p-2.5 rounded-xl border text-left transition-all flex items-center gap-2 ${
                            isPlaying
                              ? 'bg-primary text-white border-primary shadow-sm'
                              : 'bg-surface hover:bg-surface-variant border-outline text-onSurface'
                          }`}
                        >
                          <span className="text-base">{g.icon}</span>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold truncate">{g.nameTh}</div>
                            <div
                              className={`text-[10px] truncate ${
                                isPlaying ? 'text-white/80' : 'text-onSurface-muted'
                              }`}
                            >
                              {g.loop ? 'วนซ้ำต่อเนื่อง' : `${g.keyframes.length} จังหวะ`}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Dual Arm Joint Sliders */}
            <div className="lg:col-span-7 space-y-5">
              {[
                { title: 'แขนซ้าย (Left Arm)', items: leftChannels, accent: 'text-primary' },
                { title: 'แขนขวา (Right Arm)', items: rightChannels, accent: 'text-secondary-dark' },
                ...(otherChannels.length > 0
                  ? [{ title: 'แกนเพิ่มเติม / ส่วนกลาง', items: otherChannels, accent: 'text-onSurface' }]
                  : []),
              ].map((group) => (
                <div
                  key={group.title}
                  className="p-5 bg-surface-card rounded-2xl border border-outline shadow-level1 space-y-4"
                >
                  <div className="flex items-center justify-between border-b border-outline pb-2.5">
                    <h3 className={`text-sm font-heading font-bold ${group.accent}`}>
                      {group.title}
                    </h3>
                    <span className="text-[11px] text-onSurface-muted">
                      {group.items.length} Servos
                    </span>
                  </div>

                  <div className="space-y-4">
                    {group.items.map((ch) => {
                      const currentAngle = angles[ch.id] ?? ch.homeAngle;
                      return (
                        <div key={ch.id} className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="px-1.5 py-0.5 rounded bg-surface-variant text-[10px] font-mono font-bold text-onSurface-muted">
                                CH{ch.channel} · GPIO{ch.pin}
                              </span>
                              <span className="text-xs font-semibold text-onSurface truncate">
                                {ch.label}
                              </span>
                              {ch.invert && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                                  Invert
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-2">
                              <span className="text-xs font-mono font-bold text-primary w-10 text-right">
                                {currentAngle}°
                              </span>
                              <button
                                type="button"
                                onClick={() => handleAngleChange(ch, ch.homeAngle)}
                                title={`รีเซ็ตเป็น ${ch.homeAngle}°`}
                                className="p-1 rounded-lg hover:bg-surface-variant text-onSurface-muted hover:text-onSurface"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="flex items-center gap-3">
                            <span className="text-[10px] font-mono text-onSurface-muted w-7">
                              {ch.minAngle}°
                            </span>
                            <input
                              type="range"
                              min={ch.minAngle}
                              max={ch.maxAngle}
                              value={currentAngle}
                              onChange={(e) => handleAngleChange(ch, Number(e.target.value))}
                              className="flex-1 accent-primary cursor-pointer"
                            />
                            <span className="text-[10px] font-mono text-onSurface-muted w-7 text-right">
                              {ch.maxAngle}°
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 2: ROBOT STATE SYNC */}
        {activeTab === 'sync' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 p-6 bg-surface-card rounded-2xl border border-outline shadow-level1 space-y-5">
              <div className="flex items-center justify-between gap-4 pb-4 border-b border-outline">
                <div>
                  <h3 className="text-base font-heading font-bold text-onSurface">
                    จับคู่สถานะหน้า /robot กับท่าทางแขนหุ่นยนต์
                  </h3>
                  <p className="text-xs text-onSurface-muted mt-0.5">
                    เมื่อหน้าหุ่นยนต์ต้อนรับเปลี่ยนสถานะ ระบบจะสั่งแขนขยับตามท่าทางที่ผูกไว้โดยอัตโนมัติ
                  </p>
                </div>

                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={config.enabled}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, enabled: e.target.checked }))
                    }
                    className="w-4 h-4 accent-primary rounded"
                  />
                  <span className="text-xs font-bold text-onSurface">
                    {config.enabled ? 'เปิด Auto-Sync' : 'ปิด Auto-Sync'}
                  </span>
                </label>
              </div>

              <div className="space-y-3">
                {ROBOT_STATE_LABELS.map((item) => {
                  const mappedId = config.stateMapping[item.key] || '';
                  const mappedGesture = config.gestures.find((g) => g.id === mappedId);
                  return (
                    <div
                      key={item.key}
                      className="p-4 rounded-xl border border-outline bg-surface flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${item.badgeColor}`}>
                            {item.key.toUpperCase()}
                          </span>
                          <span className="text-xs font-bold text-onSurface">{item.title}</span>
                        </div>
                        <p className="text-[11px] text-onSurface-muted">{item.desc}</p>
                      </div>

                      <div className="flex items-center gap-2">
                        <select
                          value={mappedId}
                          onChange={(e) =>
                            setConfig((prev) => ({
                              ...prev,
                              stateMapping: {
                                ...prev.stateMapping,
                                [item.key]: e.target.value || null,
                              },
                            }))
                          }
                          className="h-9 px-3 rounded-lg border border-outline bg-white text-xs text-onSurface min-w-[190px]"
                        >
                          <option value="">-- ไม่ขยับแขน --</option>
                          {config.gestures.map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.icon} {g.nameTh}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          disabled={!mappedGesture}
                          onClick={() => mappedGesture && runGesture(mappedGesture)}
                          className="h-9 px-3 rounded-lg border border-outline bg-white hover:bg-surface-variant text-xs font-semibold text-primary disabled:opacity-40 flex items-center gap-1"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>ทดสอบ</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-4 space-y-5">
              <div className="p-5 bg-surface-card rounded-2xl border border-outline shadow-level1 space-y-3">
                <div className="flex items-center gap-2 text-sm font-heading font-bold text-onSurface">
                  <Radio className="w-4 h-4 text-primary animate-pulse" />
                  <span>Live Sync Bridge Status</span>
                </div>
                <p className="text-xs text-onSurface-muted leading-relaxed">
                  รองรับ 2 ช่องทางพร้อมกัน:
                </p>
                <ul className="text-xs text-onSurface-variant space-y-1.5 list-disc pl-4">
                  <li>
                    <strong>Same-Machine Tab Sync (BroadcastChannel):</strong> เปิดหน้า{' '}
                    <code className="font-mono text-primary">/robot</code> อีกแท็บหนึ่งในเบราว์เซอร์เดียวกัน แล้วต่อบอร์ดที่หน้านี้
                  </li>
                  <li>
                    <strong>Direct Wi-Fi Sync (WS / HTTP):</strong> หน้า{' '}
                    <code className="font-mono text-primary">/robot</code> ส่งคำสั่งตรงไปที่บอร์ด ESP32 บน LAN
                  </li>
                </ul>

                <div className="p-3 rounded-xl bg-surface-variant border border-outline space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-onSurface-muted">สถานะล่าสุดจาก /robot:</span>
                    <span className="font-mono font-bold text-primary">
                      {syncedRobotState || 'ยังไม่มีสัญญาณ'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-onSurface-muted">เวลาที่ได้รับล่าสุด:</span>
                    <span className="font-mono text-onSurface">{lastSyncEventAt || '-'}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: SERVO CALIBRATION & CHANNELS */}
        {activeTab === 'calibration' && (
          <div className="p-6 bg-surface-card rounded-2xl border border-outline shadow-level1 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-outline">
              <div>
                <h3 className="text-base font-heading font-bold text-onSurface">
                  ปรับเทียบและตั้งค่าแกน Servo (Calibration & Pin Mapping)
                </h3>
                <p className="text-xs text-onSurface-muted">
                  กำหนดหมายเลข Channel, GPIO Pin, ขอบเขตมุมปลอดภัย (Min/Max) และทิศทางการหมุน
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1 ${
                    saveStatus === 'saved'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : saveStatus === 'saving'
                        ? 'bg-blue-50 text-blue-700 border border-blue-200'
                        : saveStatus === 'error'
                          ? 'bg-red-50 text-red-700 border border-red-200'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    {saveStatus === 'saved'
                      ? 'บันทึกอัตโนมัติแล้ว'
                      : saveStatus === 'saving'
                        ? 'กำลังบันทึก...'
                        : saveStatus === 'error'
                          ? 'บันทึกไม่สำเร็จ'
                          : 'รอการบันทึก...'}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={handleSaveConfig}
                  disabled={saving}
                  className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? 'กำลังบันทึก...' : 'บันทึกค่า Servo'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (
                      typeof window !== 'undefined' &&
                      !window.confirm('ต้องการรีเซ็ตการตั้งค่าแกน Servo ทั้งหมดกลับเป็นค่าเริ่มต้น 6 แกนใช่หรือไม่?')
                    ) {
                      return;
                    }
                    setConfig((prev) => ({ ...prev, channels: DEFAULT_SERVO_CHANNELS }));
                    setAngles(getHomeAnglesMap(DEFAULT_SERVO_CHANNELS));
                  }}
                  className="px-3 py-2 rounded-xl border border-outline bg-surface hover:bg-surface-variant text-xs font-semibold text-onSurface flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>รีเซ็ตเป็น 6 แกนเริ่มต้น</span>
                </button>
                <button
                  type="button"
                  onClick={handleAddChannel}
                  className="px-3.5 py-2 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>เพิ่มแกน Servo</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-surface-variant text-onSurface-muted uppercase text-[10px]">
                  <tr>
                    <th className="p-2.5 rounded-l-lg">ชื่อแกน</th>
                    <th className="p-2.5">ฝั่ง</th>
                    <th className="p-2.5">ข้อต่อ</th>
                    <th className="p-2.5">CH</th>
                    <th className="p-2.5">GPIO Pin</th>
                    <th className="p-2.5">Min°</th>
                    <th className="p-2.5">Home°</th>
                    <th className="p-2.5">Max°</th>
                    <th className="p-2.5 text-center">Invert</th>
                    <th className="p-2.5 rounded-r-lg text-right">ลบ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline">
                  {config.channels.map((ch) => (
                    <tr key={ch.id} className="hover:bg-surface/60">
                      <td className="p-2">
                        <input
                          type="text"
                          value={ch.label}
                          onChange={(e) => handleUpdateChannel(ch.id, { label: e.target.value })}
                          className="h-8 px-2 rounded border border-outline bg-white w-44"
                        />
                      </td>
                      <td className="p-2">
                        <select
                          value={ch.side}
                          onChange={(e) =>
                            handleUpdateChannel(ch.id, { side: e.target.value as any })
                          }
                          className="h-8 px-2 rounded border border-outline bg-white"
                        >
                          <option value="left">ซ้าย</option>
                          <option value="right">ขวา</option>
                          <option value="center">กลาง</option>
                        </select>
                      </td>
                      <td className="p-2">
                        <select
                          value={ch.joint}
                          onChange={(e) =>
                            handleUpdateChannel(ch.id, { joint: e.target.value as any })
                          }
                          className="h-8 px-2 rounded border border-outline bg-white"
                        >
                          <option value="shoulder">ไหล่</option>
                          <option value="elbow">ศอก</option>
                          <option value="wrist">ข้อมือ</option>
                          <option value="gripper">มือจับ</option>
                          <option value="neck">คอ</option>
                          <option value="custom">กำหนดเอง</option>
                        </select>
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          value={ch.channel}
                          onChange={(e) =>
                            handleUpdateChannel(ch.id, { channel: Number(e.target.value) })
                          }
                          className="h-8 px-2 rounded border border-outline bg-white w-14 font-mono"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          value={ch.pin}
                          onChange={(e) =>
                            handleUpdateChannel(ch.id, { pin: Number(e.target.value) })
                          }
                          className="h-8 px-2 rounded border border-outline bg-white w-16 font-mono"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          min={0}
                          max={179}
                          value={ch.minAngle}
                          onChange={(e) =>
                            handleUpdateChannel(ch.id, { minAngle: Number(e.target.value) })
                          }
                          className="h-8 px-2 rounded border border-outline bg-white w-16 font-mono"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          min={0}
                          max={180}
                          value={ch.homeAngle}
                          onChange={(e) =>
                            handleUpdateChannel(ch.id, { homeAngle: Number(e.target.value) })
                          }
                          className="h-8 px-2 rounded border border-outline bg-white w-16 font-mono"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          min={1}
                          max={180}
                          value={ch.maxAngle}
                          onChange={(e) =>
                            handleUpdateChannel(ch.id, { maxAngle: Number(e.target.value) })
                          }
                          className="h-8 px-2 rounded border border-outline bg-white w-16 font-mono"
                        />
                      </td>
                      <td className="p-2 text-center">
                        <input
                          type="checkbox"
                          checked={ch.invert}
                          onChange={(e) =>
                            handleUpdateChannel(ch.id, { invert: e.target.checked })
                          }
                          className="w-4 h-4 accent-primary"
                        />
                      </td>
                      <td className="p-2 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteChannel(ch.id)}
                          className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: GESTURE STUDIO & CONSOLE */}
        {activeTab === 'studio' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Custom Gesture Builder */}
            <div className="lg:col-span-6 p-5 bg-surface-card rounded-2xl border border-outline shadow-level1 space-y-4">
              <h3 className="text-sm font-heading font-bold text-onSurface border-b border-outline pb-2.5">
                สร้างท่าทางใหม่ (Custom Gesture Studio)
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={newGestureNameTh}
                  onChange={(e) => setNewGestureNameTh(e.target.value)}
                  placeholder="ชื่อท่าทาง (ไทย) เช่น ชี้ไปทางซ้าย"
                  className="h-9 px-3 rounded-lg border border-outline bg-white text-xs"
                />
                <input
                  type="text"
                  value={newGestureNameEn}
                  onChange={(e) => setNewGestureNameEn(e.target.value)}
                  placeholder="ชื่อภาษาอังกฤษ (ไม่บังคับ)"
                  className="h-9 px-3 rounded-lg border border-outline bg-white text-xs"
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-xs text-onSurface cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newGestureLoop}
                    onChange={(e) => setNewGestureLoop(e.target.checked)}
                    className="w-4 h-4 accent-primary"
                  />
                  <span>เล่นวนซ้ำต่อเนื่อง (Loop)</span>
                </label>

                <button
                  type="button"
                  onClick={handleCaptureKeyframe}
                  className="px-3 py-1.5 rounded-lg bg-secondary text-white text-xs font-semibold hover:bg-secondary-dark flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>บันทึกมุมแขนปัจจุบันเป็น Keyframe</span>
                </button>
              </div>

              <div className="space-y-2 max-h-48 overflow-y-auto">
                {draftKeyframes.length === 0 ? (
                  <div className="p-4 rounded-xl border border-dashed border-outline text-center text-xs text-onSurface-muted">
                    ปรับมุมแขนในแท็บ "ควบคุมสด" แล้วกดบันทึก Keyframe เพื่อสร้างลำดับการเคลื่อนไหว
                  </div>
                ) : (
                  draftKeyframes.map((kf, idx) => (
                    <div
                      key={kf.id}
                      className="p-2.5 rounded-xl border border-outline bg-surface flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="font-bold text-primary">#{idx + 1}</span>
                      <div className="flex items-center gap-2">
                        <span>ค้าง (ms):</span>
                        <input
                          type="number"
                          min={150}
                          step={50}
                          value={kf.durationMs}
                          onChange={(e) =>
                            setDraftKeyframes((prev) =>
                              prev.map((item) =>
                                item.id === kf.id
                                  ? { ...item, durationMs: Number(e.target.value) }
                                  : item
                              )
                            )
                          }
                          className="w-16 h-7 px-2 rounded border border-outline bg-white font-mono"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setDraftKeyframes((prev) => prev.filter((item) => item.id !== kf.id))
                        }
                        className="p-1 text-red-600 hover:bg-red-50 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              <button
                type="button"
                onClick={handleCreateCustomGesture}
                className="w-full py-2.5 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>เพิ่มท่าทางเข้าสู่รายการ</span>
              </button>

              {/* Custom Gestures List */}
              {config.gestures.some((g) => !g.builtIn) && (
                <div className="pt-3 border-t border-outline space-y-2">
                  <div className="text-xs font-bold text-onSurface-muted">ท่าทางที่สร้างเอง:</div>
                  {config.gestures
                    .filter((g) => !g.builtIn)
                    .map((g) => (
                      <div
                        key={g.id}
                        className="p-2.5 rounded-xl border border-outline bg-surface flex items-center justify-between text-xs"
                      >
                        <span className="font-semibold">
                          {g.icon} {g.nameTh} ({g.keyframes.length} Keyframes)
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => runGesture(g)}
                            className="px-2 py-1 rounded bg-white border border-outline text-primary font-semibold"
                          >
                            เล่น
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteGesture(g.id)}
                            className="p-1 text-red-600 hover:bg-red-50 rounded"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>

            {/* Live TX/RX JSON Console */}
            <div className="lg:col-span-6 p-5 bg-surface-card rounded-2xl border border-outline shadow-level1 flex flex-col space-y-3">
              <div className="flex items-center justify-between border-b border-outline pb-2.5">
                <h3 className="text-sm font-heading font-bold text-onSurface">
                  JSON Hardware Command Console (TX / RX)
                </h3>
                <button
                  type="button"
                  onClick={() => setLogs([])}
                  className="text-xs text-onSurface-muted hover:text-onSurface"
                >
                  ล้าง Log
                </button>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={manualJsonInput}
                  onChange={(e) => setManualJsonInput(e.target.value)}
                  className="flex-1 h-9 px-3 rounded-lg border border-outline bg-white text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={handleSendManualJson}
                  className="h-9 px-3.5 rounded-lg bg-primary text-white text-xs font-semibold hover:bg-primary-dark"
                >
                  ส่ง JSON
                </button>
              </div>

              <div className="flex-1 min-h-[280px] max-h-[380px] overflow-y-auto rounded-xl bg-[#111111] p-3 font-mono text-[11px] space-y-1.5">
                {logs.length === 0 ? (
                  <div className="text-gray-500 text-center py-10">
                    ยังไม่มีบันทึกคำสั่ง (เชื่อมต่อ Hardware แล้วขยับแขนเพื่อดูข้อมูล)
                  </div>
                ) : (
                  logs.map((log) => (
                    <div key={log.id} className="flex items-start gap-2 leading-relaxed">
                      <span className="text-gray-500 flex-shrink-0">[{log.timestamp}]</span>
                      <span
                        className={`font-bold flex-shrink-0 ${
                          log.direction === 'TX'
                            ? 'text-amber-400'
                            : log.direction === 'RX'
                            ? 'text-emerald-400'
                            : 'text-sky-400'
                        }`}
                      >
                        {log.direction}
                      </span>
                      <span className="text-gray-200 break-all">{log.message}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      <FirmwareTemplateModal
        isOpen={firmwareModalOpen}
        onClose={() => setFirmwareModalOpen(false)}
        channels={config.channels}
        baudRate={config.serialBaudRate}
        connected={connected}
        onPushConfigToBoard={handlePushConfigToBoard}
        onPushWifiToBoard={handlePushWifiToBoard}
      />
    </DashboardLayout>
  );
}
