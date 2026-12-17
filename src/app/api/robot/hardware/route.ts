import { NextRequest, NextResponse } from 'next/server';
import getDb from '@/lib/db';
import { getSessionFromRequest } from '@/lib/auth';
import { logSystemAction } from '@/lib/settings-service';
import { supabaseAdmin, isSupabaseConfigured } from '@/lib/supabase';
import {
  DEFAULT_ROBOT_ARM_CONFIG,
  RobotArmHardwareConfig,
  ServoChannelConfig,
} from '@/types/robot-hardware';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const SETTINGS_KEY = 'robot_arm_hardware_config';

function mergeWithDefaults(raw: any): RobotArmHardwareConfig {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_ROBOT_ARM_CONFIG;
  }

  return {
    ...DEFAULT_ROBOT_ARM_CONFIG,
    ...raw,
    channels:
      Array.isArray(raw.channels) && raw.channels.length > 0
        ? raw.channels
        : DEFAULT_ROBOT_ARM_CONFIG.channels,
    gestures:
      Array.isArray(raw.gestures) && raw.gestures.length > 0
        ? raw.gestures
        : DEFAULT_ROBOT_ARM_CONFIG.gestures,
    stateMapping: {
      ...DEFAULT_ROBOT_ARM_CONFIG.stateMapping,
      ...(raw.stateMapping || {}),
    },
  };
}

async function loadHardwareConfig(): Promise<{
  config: RobotArmHardwareConfig;
  updatedAt: string | null;
}> {
  const db = getDb();
  try {
    const row = db
      .prepare('SELECT value, updated_at FROM system_settings WHERE key = ?')
      .get(SETTINGS_KEY) as { value: string; updated_at: string } | undefined;

    if (row?.value) {
      return {
        config: mergeWithDefaults(JSON.parse(row.value)),
        updatedAt: row.updated_at || null,
      };
    }
  } catch (err) {
    console.warn('Failed to read robot hardware config from SQLite:', err);
  }

  if (isSupabaseConfigured()) {
    try {
      const { data, error } = await supabaseAdmin
        .from('system_settings')
        .select('value, updated_at')
        .eq('key', SETTINGS_KEY)
        .maybeSingle();

      if (!error && data?.value) {
        const parsed = typeof data.value === 'string' ? JSON.parse(data.value) : data.value;
        return {
          config: mergeWithDefaults(parsed),
          updatedAt: data.updated_at || null,
        };
      }
    } catch (sbErr) {
      console.warn('Failed to read robot hardware config from Supabase:', sbErr);
    }
  }

  return {
    config: DEFAULT_ROBOT_ARM_CONFIG,
    updatedAt: null,
  };
}

function validateConfig(input: any): { valid: boolean; error?: string; config?: RobotArmHardwareConfig } {
  if (!input || typeof input !== 'object') {
    return { valid: false, error: 'ข้อมูลการตั้งค่าไม่ถูกต้อง' };
  }

  if (!Array.isArray(input.channels) || input.channels.length === 0) {
    return { valid: false, error: 'ต้องมีอย่างน้อย 1 ช่อง Servo Channel' };
  }

  const sanitizedChannels: ServoChannelConfig[] = [];
  for (let i = 0; i < input.channels.length; i++) {
    const ch = input.channels[i];
    const minAngle = Number(ch.minAngle);
    const maxAngle = Number(ch.maxAngle);
    const homeAngle = Number(ch.homeAngle);
    const pin = Number(ch.pin);
    const channelNum = Number(ch.channel);

    if (
      !Number.isFinite(minAngle) ||
      !Number.isFinite(maxAngle) ||
      minAngle < 0 ||
      maxAngle > 180 ||
      minAngle >= maxAngle
    ) {
      return {
        valid: false,
        error: `ช่อง ${ch.label || i + 1}: มุม Min/Max ต้องอยู่ระหว่าง 0–180° และ Min < Max`,
      };
    }

    if (!Number.isFinite(homeAngle) || homeAngle < minAngle || homeAngle > maxAngle) {
      return {
        valid: false,
        error: `ช่อง ${ch.label || i + 1}: มุม Home (${homeAngle}°) ต้องอยู่ระหว่าง Min–Max`,
      };
    }

    if (!Number.isFinite(pin) || pin < 0 || pin > 48) {
      return {
        valid: false,
        error: `ช่อง ${ch.label || i + 1}: หมายเลข GPIO Pin ไม่ถูกต้อง`,
      };
    }

    sanitizedChannels.push({
      id: String(ch.id || `ch-${i}`),
      channel: Number.isFinite(channelNum) ? channelNum : i,
      pin,
      label: String(ch.label || `Servo ${i + 1}`).trim(),
      side: ch.side === 'left' || ch.side === 'right' ? ch.side : 'center',
      joint: ch.joint || 'custom',
      minAngle,
      maxAngle,
      homeAngle,
      defaultAngle: Number.isFinite(Number(ch.defaultAngle)) ? Number(ch.defaultAngle) : homeAngle,
      invert: Boolean(ch.invert),
    });
  }

  const defaultSpeed = Math.max(1, Math.min(100, Number(input.defaultSpeed) || 60));
  const merged = mergeWithDefaults({
    ...input,
    defaultSpeed,
    channels: sanitizedChannels,
    updatedAt: new Date().toISOString(),
  });

  return { valid: true, config: merged };
}

export async function GET() {
  try {
    const { config, updatedAt } = await loadHardwareConfig();
    return NextResponse.json({ config, updatedAt });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'ไม่สามารถโหลดการตั้งค่าแขนหุ่นยนต์ได้' },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session || session.role !== 'administrator') {
      return NextResponse.json(
        { error: 'สงวนสิทธิ์เฉพาะผู้ดูแลระบบ (Administrator) เท่านั้น' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const validation = validateConfig(body?.config ?? body);
    if (!validation.valid || !validation.config) {
      return NextResponse.json(
        { error: validation.error || 'ข้อมูลไม่ถูกต้อง' },
        { status: 400 }
      );
    }

    const configToSave = validation.config;
    const serialized = JSON.stringify(configToSave);

    const db = getDb();
    db.prepare(`
      INSERT INTO system_settings (key, value, updated_at)
      VALUES (?, ?, datetime('now', 'localtime'))
      ON CONFLICT(key) DO UPDATE SET
        value = excluded.value,
        updated_at = datetime('now', 'localtime')
    `).run(SETTINGS_KEY, serialized);

    if (isSupabaseConfigured()) {
      try {
        await supabaseAdmin.from('system_settings').upsert(
          {
            key: SETTINGS_KEY,
            value: serialized,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'key' }
        );
      } catch (sbErr) {
        console.warn('Best-effort Supabase mirror for robot hardware config skipped:', sbErr);
      }
    }

    logSystemAction(
      session.user_id,
      'update_robot_hardware_config',
      'system_settings',
      SETTINGS_KEY,
      {
        enabled: configToSave.enabled,
        activeProtocol: configToSave.activeProtocol,
        channelCount: configToSave.channels.length,
        gestureCount: configToSave.gestures.length,
      }
    );

    return NextResponse.json({
      success: true,
      config: configToSave,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'ไม่สามารถบันทึกการตั้งค่าแขนหุ่นยนต์ได้' },
      { status: 500 }
    );
  }
}
