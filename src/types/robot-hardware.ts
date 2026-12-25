export type ArmTransportProtocol = 'simulation' | 'serial' | 'websocket' | 'http' | 'ble';

export type ArmSide = 'left' | 'right' | 'center';

export type JointRole = 'shoulder' | 'elbow' | 'wrist' | 'gripper' | 'neck' | 'custom';

export type RobotSyncStateKey = 'idle' | 'listening' | 'thinking' | 'speaking' | 'greeting';

export interface ServoChannelConfig {
  id: string;
  channel: number;
  pin: number;
  label: string;
  side: ArmSide;
  joint: JointRole;
  minAngle: number;
  maxAngle: number;
  homeAngle: number;
  defaultAngle: number;
  invert: boolean;
}

export interface ArmGestureKeyframe {
  id: string;
  durationMs: number;
  speed: number;
  angles: Record<string, number>;
}

export interface ArmGesture {
  id: string;
  name: string;
  nameTh: string;
  description: string;
  icon: string;
  builtIn?: boolean;
  loop?: boolean;
  keyframes: ArmGestureKeyframe[];
}

export interface RobotArmHardwareConfig {
  enabled: boolean;
  activeProtocol: ArmTransportProtocol;
  serialBaudRate: number;
  wsUrl: string;
  httpUrl: string;
  bleServiceUuid: string;
  bleCharUuid: string;
  defaultSpeed: number;
  channels: ServoChannelConfig[];
  gestures: ArmGesture[];
  stateMapping: Record<RobotSyncStateKey, string | null>;
  updatedAt?: string;
}

export interface ArmSyncBroadcastMessage {
  type: 'robot_state_change' | 'trigger_gesture' | 'estop' | 'ping' | 'pir_motion';
  state?: RobotSyncStateKey;
  gestureId?: string;
  pirMotion?: boolean;
  pirPin?: number;
  source?: string;
  timestamp: number;
}

export interface ArmLogEntry {
  id: string;
  timestamp: string;
  direction: 'TX' | 'RX' | 'SYS';
  protocol: ArmTransportProtocol;
  message: string;
}

export const DEFAULT_SERVO_CHANNELS: ServoChannelConfig[] = [
  {
    id: 'l-shoulder',
    channel: 0,
    pin: 13,
    label: 'ไหล่ซ้าย (Left Shoulder)',
    side: 'left',
    joint: 'shoulder',
    minAngle: 15,
    maxAngle: 165,
    homeAngle: 90,
    defaultAngle: 90,
    invert: false,
  },
  {
    id: 'l-elbow',
    channel: 1,
    pin: 12,
    label: 'ศอกซ้าย (Left Elbow)',
    side: 'left',
    joint: 'elbow',
    minAngle: 20,
    maxAngle: 160,
    homeAngle: 90,
    defaultAngle: 90,
    invert: false,
  },
  {
    id: 'l-wrist',
    channel: 2,
    pin: 14,
    label: 'ข้อมือซ้าย (Left Wrist)',
    side: 'left',
    joint: 'wrist',
    minAngle: 15,
    maxAngle: 165,
    homeAngle: 90,
    defaultAngle: 90,
    invert: false,
  },
  {
    id: 'r-shoulder',
    channel: 3,
    pin: 27,
    label: 'ไหล่ขวา (Right Shoulder)',
    side: 'right',
    joint: 'shoulder',
    minAngle: 15,
    maxAngle: 165,
    homeAngle: 90,
    defaultAngle: 90,
    invert: true,
  },
  {
    id: 'r-elbow',
    channel: 4,
    pin: 26,
    label: 'ศอกขวา (Right Elbow)',
    side: 'right',
    joint: 'elbow',
    minAngle: 20,
    maxAngle: 160,
    homeAngle: 90,
    defaultAngle: 90,
    invert: true,
  },
  {
    id: 'r-wrist',
    channel: 5,
    pin: 25,
    label: 'ข้อมือขวา (Right Wrist)',
    side: 'right',
    joint: 'wrist',
    minAngle: 15,
    maxAngle: 165,
    homeAngle: 90,
    defaultAngle: 90,
    invert: true,
  },
];

export const DEFAULT_ARM_GESTURES: ArmGesture[] = [
  {
    id: 'rest',
    name: 'Rest / Idle',
    nameTh: 'พักแขน (Idle)',
    description: 'ท่าเตรียมพร้อมมาตรฐาน แขนทั้งสองข้างวางสบายๆ ข้างลำตัว',
    icon: '🤖',
    builtIn: true,
    loop: false,
    keyframes: [
      {
        id: 'rest-kf-1',
        durationMs: 600,
        speed: 45,
        angles: {
          'l-shoulder': 90,
          'l-elbow': 90,
          'l-wrist': 90,
          'r-shoulder': 90,
          'r-elbow': 90,
          'r-wrist': 90,
        },
      },
    ],
  },
  {
    id: 'wai',
    name: 'Wai Greeting',
    nameTh: 'ไหว้สวัสดี (Wai)',
    description: 'ยกแขนทั้งสองข้างประกบด้านหน้าอย่างนอบน้อมเพื่อต้อนรับผู้มาติดต่อ',
    icon: '🙏',
    builtIn: true,
    loop: false,
    keyframes: [
      {
        id: 'wai-kf-1',
        durationMs: 750,
        speed: 55,
        angles: {
          'l-shoulder': 132,
          'l-elbow': 142,
          'l-wrist': 115,
          'r-shoulder': 132,
          'r-elbow': 142,
          'r-wrist': 115,
        },
      },
      {
        id: 'wai-kf-2',
        durationMs: 900,
        speed: 40,
        angles: {
          'l-shoulder': 132,
          'l-elbow': 142,
          'l-wrist': 115,
          'r-shoulder': 132,
          'r-elbow': 142,
          'r-wrist': 115,
        },
      },
      {
        id: 'wai-kf-3',
        durationMs: 650,
        speed: 45,
        angles: {
          'l-shoulder': 90,
          'l-elbow': 90,
          'l-wrist': 90,
          'r-shoulder': 90,
          'r-elbow': 90,
          'r-wrist': 90,
        },
      },
    ],
  },
  {
    id: 'wave',
    name: 'Wave Hand',
    nameTh: 'โบกมือทักทาย (Wave)',
    description: 'ยกแขนขวาขึ้นโบกมือทักทายอย่างเป็นกันเอง',
    icon: '👋',
    builtIn: true,
    loop: false,
    keyframes: [
      {
        id: 'wave-kf-1',
        durationMs: 500,
        speed: 70,
        angles: {
          'l-shoulder': 90,
          'l-elbow': 90,
          'l-wrist': 90,
          'r-shoulder': 150,
          'r-elbow': 130,
          'r-wrist': 65,
        },
      },
      {
        id: 'wave-kf-2',
        durationMs: 420,
        speed: 75,
        angles: {
          'l-shoulder': 90,
          'l-elbow': 90,
          'l-wrist': 90,
          'r-shoulder': 150,
          'r-elbow': 130,
          'r-wrist': 125,
        },
      },
      {
        id: 'wave-kf-3',
        durationMs: 420,
        speed: 75,
        angles: {
          'l-shoulder': 90,
          'l-elbow': 90,
          'l-wrist': 90,
          'r-shoulder': 150,
          'r-elbow': 130,
          'r-wrist': 65,
        },
      },
      {
        id: 'wave-kf-4',
        durationMs: 550,
        speed: 55,
        angles: {
          'l-shoulder': 90,
          'l-elbow': 90,
          'l-wrist': 90,
          'r-shoulder': 90,
          'r-elbow': 90,
          'r-wrist': 90,
        },
      },
    ],
  },
  {
    id: 'welcome',
    name: 'Welcome Present',
    nameTh: 'ผายมือต้อนรับ (Present)',
    description: 'กางแขนผายมือต้อนรับสู่วิทยาลัยการอาชีพฝาง',
    icon: '🤲',
    builtIn: true,
    loop: false,
    keyframes: [
      {
        id: 'welcome-kf-1',
        durationMs: 700,
        speed: 55,
        angles: {
          'l-shoulder': 125,
          'l-elbow': 65,
          'l-wrist': 75,
          'r-shoulder': 125,
          'r-elbow': 65,
          'r-wrist': 75,
        },
      },
      {
        id: 'welcome-kf-2',
        durationMs: 800,
        speed: 45,
        angles: {
          'l-shoulder': 125,
          'l-elbow': 65,
          'l-wrist': 75,
          'r-shoulder': 125,
          'r-elbow': 65,
          'r-wrist': 75,
        },
      },
    ],
  },
  {
    id: 'think',
    name: 'Listening / Thinking',
    nameTh: 'ท่าตั้งใจฟัง/คิด (Thinking)',
    description: 'ยกแขนขวาแตะระดับคางเล็กน้อย แสดงอาการกำลังรับฟังหรือประมวลผล',
    icon: '🤔',
    builtIn: true,
    loop: false,
    keyframes: [
      {
        id: 'think-kf-1',
        durationMs: 650,
        speed: 50,
        angles: {
          'l-shoulder': 95,
          'l-elbow': 105,
          'l-wrist': 90,
          'r-shoulder': 120,
          'r-elbow': 145,
          'r-wrist': 110,
        },
      },
    ],
  },
  {
    id: 'explain',
    name: 'Speaking Explain',
    nameTh: 'ท่าอธิบายขณะพูด (Explain)',
    description: 'ขยับแขนสลับจังหวะอย่างเป็นธรรมชาติระหว่างกำลังพูดตอบกลับ',
    icon: '💬',
    builtIn: true,
    loop: true,
    keyframes: [
      {
        id: 'explain-kf-1',
        durationMs: 650,
        speed: 55,
        angles: {
          'l-shoulder': 112,
          'l-elbow': 118,
          'l-wrist': 85,
          'r-shoulder': 105,
          'r-elbow': 102,
          'r-wrist': 95,
        },
      },
      {
        id: 'explain-kf-2',
        durationMs: 650,
        speed: 55,
        angles: {
          'l-shoulder': 102,
          'l-elbow': 100,
          'l-wrist': 95,
          'r-shoulder': 118,
          'r-elbow': 122,
          'r-wrist': 82,
        },
      },
    ],
  },
];

export const DEFAULT_STATE_MAPPING: Record<RobotSyncStateKey, string | null> = {
  idle: 'rest',
  greeting: 'wai',
  listening: 'think',
  thinking: 'think',
  speaking: 'explain',
};

export const DEFAULT_ROBOT_ARM_CONFIG: RobotArmHardwareConfig = {
  enabled: true,
  activeProtocol: 'simulation',
  serialBaudRate: 115200,
  wsUrl: 'ws://192.168.1.50:81',
  httpUrl: 'http://192.168.1.50/api/arm',
  bleServiceUuid: '6e400001-b5a3-f393-e0a9-e50e24dcca9e',
  bleCharUuid: '6e400002-b5a3-f393-e0a9-e50e24dcca9e',
  defaultSpeed: 60,
  channels: DEFAULT_SERVO_CHANNELS,
  gestures: DEFAULT_ARM_GESTURES,
  stateMapping: DEFAULT_STATE_MAPPING,
};

export function clampServoAngle(channel: ServoChannelConfig, angle: number): number {
  const num = Number.isFinite(angle) ? angle : channel.homeAngle;
  const min = Math.max(0, Math.min(180, channel.minAngle));
  const max = Math.max(min, Math.min(180, channel.maxAngle));
  return Math.round(Math.max(min, Math.min(max, num)));
}

export function mapToHardwareAngle(channel: ServoChannelConfig, logicalAngle: number): number {
  const clamped = clampServoAngle(channel, logicalAngle);
  return channel.invert ? 180 - clamped : clamped;
}

export function getHomeAnglesMap(channels: ServoChannelConfig[]): Record<string, number> {
  const map: Record<string, number> = {};
  for (const ch of channels) {
    map[ch.id] = clampServoAngle(ch, ch.homeAngle);
  }
  return map;
}

export const PIR_SHORT_GREETINGS: Record<'female' | 'male', readonly string[]> = {
  female: [
    'สวัสดีค่ะ วิทยาลัยฝางยินดีต้อนรับ',
    'สวัสดีค่ะ ติดปัญหาด้านใดสามารถสอบถามได้เลยนะคะ',
    'สวัสดีค่ะ ยินดีต้อนรับสู่วิทยาลัยการอาชีพฝาง มีอะไรสอบถามได้เลยนะคะ',
  ],
  male: [
    'สวัสดีครับ วิทยาลัยฝางยินดีต้อนรับ',
    'สวัสดีครับ ติดปัญหาด้านใดสามารถสอบถามได้เลยนะครับ',
    'สวัสดีครับ ยินดีต้อนรับสู่วิทยาลัยการอาชีพฝาง มีอะไรสอบถามได้เลยนะครับ',
  ],
};
