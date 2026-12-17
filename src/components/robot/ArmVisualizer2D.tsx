'use client';

import React from 'react';
import { RobotSyncStateKey, ServoChannelConfig } from '@/types/robot-hardware';
import { ShieldAlert, Wifi, Radio } from 'lucide-react';

interface ArmVisualizer2DProps {
  channels: ServoChannelConfig[];
  angles: Record<string, number>;
  connected: boolean;
  estopped: boolean;
  activeGestureName?: string | null;
  syncedRobotState?: RobotSyncStateKey | null;
}

function findJointAngle(
  channels: ServoChannelConfig[],
  angles: Record<string, number>,
  side: 'left' | 'right',
  joint: 'shoulder' | 'elbow' | 'wrist'
): number {
  const exactId = `${side === 'left' ? 'l' : 'r'}-${joint}`;
  if (angles[exactId] !== undefined) return angles[exactId];
  const matched = channels.find((c) => c.side === side && c.joint === joint);
  if (matched) return angles[matched.id] ?? matched.homeAngle;
  return 90;
}

export default function ArmVisualizer2D({
  channels,
  angles,
  connected,
  estopped,
  activeGestureName,
  syncedRobotState,
}: ArmVisualizer2DProps) {
  const lShoulder = findJointAngle(channels, angles, 'left', 'shoulder');
  const lElbow = findJointAngle(channels, angles, 'left', 'elbow');
  const lWrist = findJointAngle(channels, angles, 'left', 'wrist');

  const rShoulder = findJointAngle(channels, angles, 'right', 'shoulder');
  const rElbow = findJointAngle(channels, angles, 'right', 'elbow');
  const rWrist = findJointAngle(channels, angles, 'right', 'wrist');

  // Map 90 deg -> neutral arm hanging/resting slightly outward
  // Left arm extends to viewer's left (negative X), rotating upward as angle increases
  const lShoulderRot = (lShoulder - 90) * 0.95;
  const lElbowRot = (lElbow - 90) * 0.85;
  const lWristRot = (lWrist - 90) * 0.7;

  // Right arm mirrors on viewer's right
  const rShoulderRot = -(rShoulder - 90) * 0.95;
  const rElbowRot = -(rElbow - 90) * 0.85;
  const rWristRot = -(rWrist - 90) * 0.7;

  const stateBadgeLabel: Record<RobotSyncStateKey, string> = {
    idle: 'Idle (พัก)',
    greeting: 'Greeting (ต้อนรับ)',
    listening: 'Listening (กำลังฟัง)',
    thinking: 'Thinking (กำลังคิด)',
    speaking: 'Speaking (กำลังพูด)',
  };

  return (
    <div className="relative rounded-2xl border border-outline bg-gradient-to-b from-surface via-white to-surface-variant/60 p-4 overflow-hidden">
      {/* Top Status Overlay */}
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
              estopped
                ? 'bg-red-50 text-red-700 border-red-200'
                : connected
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-gray-100 text-gray-600 border-gray-200'
            }`}
          >
            {estopped ? (
              <ShieldAlert className="w-3.5 h-3.5" />
            ) : (
              <Wifi className="w-3.5 h-3.5" />
            )}
            <span>
              {estopped ? 'E-STOP ACTIVE' : connected ? 'Hardware Online' : 'Standby (Preview)'}
            </span>
          </span>

          {syncedRobotState && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium bg-primary-container text-primary border border-primary/20">
              <Radio className="w-3 h-3 animate-pulse" />
              <span>Sync: {stateBadgeLabel[syncedRobotState]}</span>
            </span>
          )}
        </div>

        {activeGestureName && (
          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-secondary-container text-secondary-onContainer border border-secondary/30">
            ท่าทาง: {activeGestureName}
          </span>
        )}
      </div>

      {/* 2D SVG Dual-Arm Robot */}
      <div className="w-full flex items-center justify-center py-2">
        <svg
          viewBox="0 0 360 250"
          className="w-full max-w-[360px] h-auto select-none"
          role="img"
          aria-label="Live 2D Dual-Arm Robot Preview"
        >
          <defs>
            <linearGradient id="torsoGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#800000" />
              <stop offset="100%" stopColor="#520000" />
            </linearGradient>
            <linearGradient id="armGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4A4844" />
              <stop offset="100%" stopColor="#262523" />
            </linearGradient>
          </defs>

          {/* Subtle Floor Grid */}
          <ellipse cx="180" cy="236" rx="115" ry="10" fill="#E5E7EB" opacity="0.65" />

          {/* Robot Head */}
          <g>
            <rect x="148" y="16" width="64" height="44" rx="14" fill="#FFFFFF" stroke="#800000" strokeWidth="3" />
            <rect x="156" y="24" width="48" height="26" rx="8" fill="#1C1B1A" />
            {/* Eyes */}
            <circle cx="170" cy="37" r="4.5" fill={estopped ? '#EF4444' : '#34D399'} />
            <circle cx="190" cy="37" r="4.5" fill={estopped ? '#EF4444' : '#34D399'} />
            {/* Antenna */}
            <line x1="180" y1="16" x2="180" y2="7" stroke="#d97706" strokeWidth="3" strokeLinecap="round" />
            <circle cx="180" cy="6" r="4" fill="#d97706" />
            {/* Neck */}
            <rect x="172" y="60" width="16" height="12" rx="3" fill="#9CA3AF" />
          </g>

          {/* Robot Torso */}
          <g>
            <rect x="134" y="72" width="92" height="106" rx="18" fill="url(#torsoGrad)" />
            <rect x="146" y="88" width="68" height="44" rx="10" fill="#FFFFFF" fillOpacity="0.14" stroke="#d97706" strokeOpacity="0.5" strokeWidth="1.5" />
            <text x="180" y="114" textAnchor="middle" fill="#FEF3C7" fontSize="11" fontWeight="700">
              PR4FANG
            </text>
            {/* Base Stand */}
            <rect x="164" y="178" width="32" height="48" rx="6" fill="#6B7280" />
            <rect x="140" y="220" width="80" height="12" rx="6" fill="#374151" />
          </g>

          {/* LEFT ARM (Viewer's Left) */}
          <g
            transform={`translate(128, 86) rotate(${lShoulderRot})`}
            style={{ transition: 'transform 180ms ease-out' }}
          >
            {/* Upper Arm */}
            <rect x="-24" y="-8" width="24" height="58" rx="10" fill="url(#armGrad)" />
            {/* Shoulder Joint */}
            <circle cx="-12" cy="4" r="9" fill="#d97706" stroke="#FFFFFF" strokeWidth="2" />
            {/* Forearm Group */}
            <g
              transform={`translate(-12, 48) rotate(${lElbowRot})`}
              style={{ transition: 'transform 180ms ease-out' }}
            >
              <rect x="-9" y="0" width="18" height="50" rx="8" fill="#6B7280" />
              <circle cx="0" cy="4" r="7.5" fill="#800000" stroke="#FFFFFF" strokeWidth="2" />
              {/* Wrist & Hand */}
              <g
                transform={`translate(0, 48) rotate(${lWristRot})`}
                style={{ transition: 'transform 180ms ease-out' }}
              >
                <circle cx="0" cy="2" r="6" fill="#d97706" stroke="#FFFFFF" strokeWidth="1.5" />
                <rect x="-8" y="6" width="16" height="20" rx="6" fill="#1C1B1A" />
              </g>
            </g>
          </g>

          {/* RIGHT ARM (Viewer's Right) */}
          <g
            transform={`translate(232, 86) rotate(${rShoulderRot})`}
            style={{ transition: 'transform 180ms ease-out' }}
          >
            {/* Upper Arm */}
            <rect x="0" y="-8" width="24" height="58" rx="10" fill="url(#armGrad)" />
            {/* Shoulder Joint */}
            <circle cx="12" cy="4" r="9" fill="#d97706" stroke="#FFFFFF" strokeWidth="2" />
            {/* Forearm Group */}
            <g
              transform={`translate(12, 48) rotate(${rElbowRot})`}
              style={{ transition: 'transform 180ms ease-out' }}
            >
              <rect x="-9" y="0" width="18" height="50" rx="8" fill="#6B7280" />
              <circle cx="0" cy="4" r="7.5" fill="#800000" stroke="#FFFFFF" strokeWidth="2" />
              {/* Wrist & Hand */}
              <g
                transform={`translate(0, 48) rotate(${rWristRot})`}
                style={{ transition: 'transform 180ms ease-out' }}
              >
                <circle cx="0" cy="2" r="6" fill="#d97706" stroke="#FFFFFF" strokeWidth="1.5" />
                <rect x="-8" y="6" width="16" height="20" rx="6" fill="#1C1B1A" />
              </g>
            </g>
          </g>
        </svg>
      </div>

      {/* Live Angle Summary Pills */}
      <div className="grid grid-cols-2 gap-2 mt-2 text-[11px] font-mono">
        <div className="p-2 rounded-xl bg-white border border-outline/80 flex items-center justify-between">
          <span className="text-onSurface-muted font-sans font-semibold">แขนซ้าย:</span>
          <span className="text-onSurface font-bold">
            {lShoulder}° / {lElbow}° / {lWrist}°
          </span>
        </div>
        <div className="p-2 rounded-xl bg-white border border-outline/80 flex items-center justify-between">
          <span className="text-onSurface-muted font-sans font-semibold">แขนขวา:</span>
          <span className="text-onSurface font-bold">
            {rShoulder}° / {rElbow}° / {rWrist}°
          </span>
        </div>
      </div>

      {/* E-STOP Overlay */}
      {estopped && (
        <div className="absolute inset-0 bg-red-900/20 backdrop-blur-[1px] flex items-center justify-center pointer-events-none">
          <div className="px-4 py-2 rounded-xl bg-red-600 text-white font-heading font-bold text-sm shadow-lg flex items-center gap-2">
            <ShieldAlert className="w-4 h-4" />
            <span>หยุดฉุกเฉิน (E-STOP) — มอเตอร์ถูกล็อก</span>
          </div>
        </div>
      )}
    </div>
  );
}
