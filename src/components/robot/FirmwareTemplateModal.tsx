'use client';

import React, { useState } from 'react';
import { ServoChannelConfig } from '@/types/robot-hardware';
import { generateEsp32Firmware } from '@/lib/robot-arm-firmware';
import { X, Copy, Check, Download, Cpu, Terminal } from 'lucide-react';

interface FirmwareTemplateModalProps {
  isOpen: boolean;
  onClose: () => void;
  channels: ServoChannelConfig[];
  baudRate: number;
}

export default function FirmwareTemplateModal({
  isOpen,
  onClose,
  channels,
  baudRate,
}: FirmwareTemplateModalProps) {
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const code = generateEsp32Firmware(channels, baudRate);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pr4fang_robot_arm_esp32.ino';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-fadeIn">
      <div className="bg-surface-card rounded-2xl max-w-3xl w-full border border-outline shadow-level3 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-outline flex items-center justify-between bg-surface">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary-container text-primary flex items-center justify-center border border-primary/20">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-heading font-bold text-base text-onSurface">
                ESP32 / Arduino Firmware & JSON Protocol
              </h3>
              <p className="text-xs text-onSurface-muted">
                โค้ดตัวอย่างสำหรับอัปโหลดลงบอร์ด ESP32 (ปรับค่า Pin และ Servo Channels ตามที่ตั้งค่าไว้ให้อัตโนมัติ)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-onSurface-muted hover:text-onSurface hover:bg-surface-variant transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          {/* Protocol Cheat-sheet */}
          <div className="p-4 rounded-xl bg-surface-variant/70 border border-outline space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-onSurface">
              <Terminal className="w-4 h-4 text-primary" />
              <span>รูปแบบคำสั่ง JSON มาตรฐาน (ลงท้ายด้วย \n สำหรับ Serial/BLE)</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] font-mono">
              <div className="p-2 rounded-lg bg-white border border-outline">
                <span className="text-primary font-bold">move:</span>{' '}
                <span className="text-onSurface-variant">
                  {`{"cmd":"move","speed":60,"servos":[{"ch":0,"pin":13,"angle":120}]}`}
                </span>
              </div>
              <div className="p-2 rounded-lg bg-white border border-outline">
                <span className="text-primary font-bold">home / estop / ping:</span>{' '}
                <span className="text-onSurface-variant">
                  {`{"cmd":"home"} | {"cmd":"estop"} | {"cmd":"ping"}`}
                </span>
              </div>
            </div>
          </div>

          {/* Code Block */}
          <div className="relative">
            <div className="flex items-center justify-between px-4 py-2 rounded-t-xl bg-[#1C1B1A] text-gray-300 text-xs font-mono border-b border-gray-700">
              <span>pr4fang_robot_arm_esp32.ino ({channels.length} Servos @ {baudRate} bps)</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-sans font-semibold flex items-center gap-1.5 transition-colors"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'คัดลอกแล้ว' : 'คัดลอกโค้ด'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="px-2.5 py-1 rounded-lg bg-primary hover:bg-primary-dark text-white text-[11px] font-sans font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>ดาวน์โหลด .ino</span>
                </button>
              </div>
            </div>
            <pre className="p-4 rounded-b-xl bg-[#111111] text-emerald-300 text-[11px] font-mono overflow-x-auto max-h-[380px] leading-relaxed">
              <code>{code}</code>
            </pre>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-outline bg-surface flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-semibold hover:bg-primary-dark transition-colors"
          >
            ปิดหน้าต่าง
          </button>
        </div>
      </div>
    </div>
  );
}
