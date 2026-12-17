'use client';

import React, { useState, useEffect } from 'react';
import { ServoChannelConfig } from '@/types/robot-hardware';
import { generateEsp32Firmware } from '@/lib/robot-arm-firmware';
import {
  FlashProgressInfo,
  flashEsp32Binary,
  isWebSerialSupported,
} from '@/lib/esp-web-flasher';
import {
  X,
  Copy,
  Check,
  Download,
  Cpu,
  Terminal,
  Usb,
  Wifi,
  Upload,
  Sliders,
  Code2,
  AlertTriangle,
  CheckCircle2,
  FileCode,
} from 'lucide-react';

interface FirmwareTemplateModalProps {
  isOpen: boolean;
  onClose: () => void;
  channels: ServoChannelConfig[];
  baudRate: number;
  connected: boolean;
  onPushConfigToBoard: () => Promise<{ ok: boolean; error?: string }>;
  onPushWifiToBoard: (ssid: string, pass: string) => Promise<{ ok: boolean; error?: string }>;
}

type ModalTab = 'flash' | 'push' | 'source';

export default function FirmwareTemplateModal({
  isOpen,
  onClose,
  channels,
  baudRate,
  connected,
  onPushConfigToBoard,
  onPushWifiToBoard,
}: FirmwareTemplateModalProps) {
  const [activeTab, setActiveTab] = useState<ModalTab>('flash');
  const [copied, setCopied] = useState(false);

  // Web Flasher state
  const [builtInBinAvailable, setBuiltInBinAvailable] = useState<boolean | null>(null);
  const [binSource, setBinSource] = useState<'builtin' | 'file'>('file');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [flashOffset, setFlashOffset] = useState<number>(0x0);
  const [flashBaudRate, setFlashBaudRate] = useState<number>(115200);
  const [eraseAll, setEraseAll] = useState<boolean>(false);
  const [isFlashing, setIsFlashing] = useState<boolean>(false);
  const [flashProgress, setFlashProgress] = useState<FlashProgressInfo>({
    stage: 'idle',
    percent: 0,
    message: '',
  });
  const [flashLogs, setFlashLogs] = useState<string[]>([]);

  // Push Config & Wi-Fi state
  const [pushingConfig, setPushingConfig] = useState(false);
  const [pushingWifi, setPushingWifi] = useState(false);
  const [wifiSsid, setWifiSsid] = useState('');
  const [wifiPass, setWifiPass] = useState('');
  const [pushFeedback, setPushFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    fetch('/firmware/pr4fang_robot_arm_esp32.bin', { method: 'HEAD' })
      .then((res) => {
        if (!active) return;
        const ok = res.ok;
        setBuiltInBinAvailable(ok);
        if (ok) {
          setBinSource('builtin');
          setFlashOffset(0x0);
        }
      })
      .catch(() => {
        if (active) setBuiltInBinAvailable(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const code = generateEsp32Firmware(channels, baudRate);
  const serialSupported = isWebSerialSupported();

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

  const handleStartFlash = async () => {
    setFlashLogs([]);
    let buffer: ArrayBuffer | null = null;

    try {
      if (binSource === 'builtin') {
        setFlashProgress({
          stage: 'connecting',
          percent: 2,
          message: 'กำลังโหลดไฟล์ Firmware จากระบบ...',
        });
        const res = await fetch('/firmware/pr4fang_robot_arm_esp32.bin');
        if (!res.ok) {
          setFlashProgress({
            stage: 'error',
            percent: 0,
            message: 'ไม่พบไฟล์ /firmware/pr4fang_robot_arm_esp32.bin ในระบบ กรุณาเลือกไฟล์ .bin จากเครื่อง',
          });
          return;
        }
        buffer = await res.arrayBuffer();
      } else {
        if (!selectedFile) {
          setFlashProgress({
            stage: 'error',
            percent: 0,
            message: 'กรุณาเลือกไฟล์ .bin จากเครื่องก่อนกดแฟลช',
          });
          return;
        }
        buffer = await selectedFile.arrayBuffer();
      }

      setIsFlashing(true);
      await flashEsp32Binary({
        binaryData: buffer,
        address: flashOffset,
        baudRate: flashBaudRate,
        eraseAll,
        onLog: (line) => setFlashLogs((prev) => [...prev.slice(-80), line]),
        onProgress: (info) => setFlashProgress(info),
      });
    } catch (err: any) {
      setFlashProgress({
        stage: 'error',
        percent: 0,
        message: err?.message || 'ไม่สามารถอ่านไฟล์ Firmware ได้',
      });
    } finally {
      setIsFlashing(false);
    }
  };

  const handlePushConfig = async () => {
    setPushingConfig(true);
    setPushFeedback(null);
    const res = await onPushConfigToBoard();
    setPushingConfig(false);
    if (res.ok) {
      setPushFeedback({
        type: 'success',
        text: 'ส่งค่า GPIO Pin และ Home Angle ทั้งหมดเข้าสู่หน่วยความจำ NVS ของบอร์ด ESP32 สำเร็จ!',
      });
    } else {
      setPushFeedback({
        type: 'error',
        text: res.error || 'ไม่สามารถส่งค่าเข้าบอร์ดได้',
      });
    }
  };

  const handlePushWifi = async () => {
    if (!wifiSsid.trim()) {
      setPushFeedback({ type: 'error', text: 'กรุณาระบุชื่อ Wi-Fi (SSID)' });
      return;
    }
    setPushingWifi(true);
    setPushFeedback(null);
    const res = await onPushWifiToBoard(wifiSsid.trim(), wifiPass);
    setPushingWifi(false);
    if (res.ok) {
      setPushFeedback({
        type: 'success',
        text: 'ส่งการตั้งค่า Wi-Fi เข้าบอร์ด ESP32 แล้ว (ดูหมายเลข IP ที่ตอบกลับใน Console)',
      });
    } else {
      setPushFeedback({
        type: 'error',
        text: res.error || 'ไม่สามารถส่งการตั้งค่า Wi-Fi ได้',
      });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-fadeIn">
      <div className="bg-surface-card rounded-2xl max-w-3xl w-full border border-outline shadow-level3 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-outline flex items-center justify-between bg-surface">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary-container text-primary flex items-center justify-center border border-primary/20">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-heading font-bold text-base text-onSurface">
                แฟลชและตั้งค่าบอร์ด ESP32 ผ่านหน้าเว็บ
              </h3>
              <p className="text-xs text-onSurface-muted">
                อัปโหลด Firmware (.bin) ผ่าน USB Web Serial และส่งค่า Pin / Wi-Fi เข้าบอร์ดได้โดยตรง
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isFlashing}
            className="p-2 rounded-xl text-onSurface-muted hover:text-onSurface hover:bg-surface-variant transition-colors disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-outline px-6 bg-surface/60 overflow-x-auto">
          {[
            { id: 'flash', label: '1. แฟลชลงบอร์ดผ่านเว็บ (USB)', icon: Upload },
            { id: 'push', label: '2. ส่งค่า Pin & Wi-Fi เข้าบอร์ด', icon: Sliders },
            { id: 'source', label: '3. โค้ดต้นฉบับ (.ino) & JSON', icon: Code2 },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as ModalTab)}
                className={`py-3 px-4 text-xs font-semibold border-b-2 flex items-center gap-2 whitespace-nowrap transition-colors ${
                  active
                    ? 'border-primary text-primary'
                    : 'border-transparent text-onSurface-muted hover:text-onSurface'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          {/* TAB 1: WEB FLASHER */}
          {activeTab === 'flash' && (
            <div className="space-y-4">
              {!serialSupported && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                  <span>
                    เบราว์เซอร์นี้ไม่รองรับ Web Serial API กรุณาเปิดผ่าน Google Chrome หรือ Microsoft Edge บน Desktop
                  </span>
                </div>
              )}

              {connected && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                  <span>
                    ขณะนี้หน้าหลักกำลังเชื่อมต่ออุปกรณ์อยู่ หากใช้สาย USB เดียวกันกรุณากด <strong>ตัดการเชื่อมต่อ</strong> ก่อนแฟลชเพื่อไม่ให้พอร์ตถูกจอง
                  </span>
                </div>
              )}

              {/* Firmware Source */}
              <div className="p-4 rounded-xl border border-outline bg-surface space-y-3">
                <div className="text-xs font-bold text-onSurface">เลือกไฟล์ Firmware (.bin) ที่จะแฟลช</div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label
                    className={`p-3 rounded-xl border cursor-pointer transition-all flex items-start gap-2.5 ${
                      binSource === 'builtin'
                        ? 'border-primary bg-primary-container/50'
                        : 'border-outline bg-white'
                    } ${!builtInBinAvailable ? 'opacity-60' : ''}`}
                  >
                    <input
                      type="radio"
                      name="binSource"
                      checked={binSource === 'builtin'}
                      disabled={!builtInBinAvailable}
                      onChange={() => {
                        setBinSource('builtin');
                        setFlashOffset(0x0);
                      }}
                      className="mt-0.5 accent-primary"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-onSurface">Firmware ในระบบ (1 คลิก)</div>
                      <div className="text-[11px] text-onSurface-muted mt-0.5">
                        {builtInBinAvailable
                          ? 'พร้อมใช้งาน: /firmware/pr4fang_robot_arm_esp32.bin'
                          : 'ยังไม่มีไฟล์ .bin ในระบบ (รัน scripts/build-esp32-firmware.sh เพื่อสร้าง)'}
                      </div>
                    </div>
                  </label>

                  <label
                    className={`p-3 rounded-xl border cursor-pointer transition-all flex items-start gap-2.5 ${
                      binSource === 'file'
                        ? 'border-primary bg-primary-container/50'
                        : 'border-outline bg-white'
                    }`}
                  >
                    <input
                      type="radio"
                      name="binSource"
                      checked={binSource === 'file'}
                      onChange={() => setBinSource('file')}
                      className="mt-0.5 accent-primary"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-onSurface">เลือกไฟล์ .bin จากเครื่อง</div>
                      <div className="text-[11px] text-onSurface-muted mt-0.5">
                        อัปโหลดไฟล์ .bin ที่ Export จาก Arduino IDE
                      </div>
                    </div>
                  </label>
                </div>

                {binSource === 'file' && (
                  <div className="pt-1">
                    <input
                      type="file"
                      accept=".bin"
                      onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                      className="block w-full text-xs text-onSurface-muted file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border file:border-outline file:text-xs file:font-semibold file:bg-white file:text-onSurface hover:file:bg-surface-variant cursor-pointer"
                    />
                    {selectedFile && (
                      <p className="text-[11px] text-emerald-700 font-medium mt-1.5 flex items-center gap-1">
                        <FileCode className="w-3.5 h-3.5" />
                        <span>
                          เลือกไฟล์: {selectedFile.name} ({Math.round(selectedFile.size / 1024)} KB)
                        </span>
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Flash Options */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl border border-outline bg-surface">
                <div>
                  <label className="block text-[11px] font-bold text-onSurface-muted mb-1">
                    Flash Address Offset
                  </label>
                  <select
                    value={flashOffset}
                    onChange={(e) => setFlashOffset(Number(e.target.value))}
                    className="w-full h-9 px-2.5 rounded-lg border border-outline bg-white text-xs font-mono"
                  >
                    <option value={0x0}>0x0 (Merged Full .bin)</option>
                    <option value={0x10000}>0x10000 (App-only .bin)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-onSurface-muted mb-1">
                    Upload Baud Rate
                  </label>
                  <select
                    value={flashBaudRate}
                    onChange={(e) => setFlashBaudRate(Number(e.target.value))}
                    className="w-full h-9 px-2.5 rounded-lg border border-outline bg-white text-xs font-mono"
                  >
                    <option value={115200}>115200 (เสถียรสุด)</option>
                    <option value={460800}>460800 (เร็ว)</option>
                    <option value={921600}>921600 (เร็วมาก)</option>
                  </select>
                </div>

                <div className="flex items-end pb-1.5">
                  <label className="flex items-center gap-2 text-xs font-semibold text-onSurface cursor-pointer">
                    <input
                      type="checkbox"
                      checked={eraseAll}
                      onChange={(e) => setEraseAll(e.target.checked)}
                      className="w-4 h-4 accent-primary"
                    />
                    <span>ล้าง Flash เดิมทั้งหมด</span>
                  </label>
                </div>
              </div>

              {/* Action Button & Progress */}
              <button
                type="button"
                disabled={isFlashing || !serialSupported}
                onClick={handleStartFlash}
                className="w-full py-3 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 transition-colors"
              >
                <Usb className="w-4 h-4" />
                <span>
                  {isFlashing ? 'กำลังแฟลช Firmware ลงบอร์ด ESP32...' : 'เสียบ USB และแฟลชลง ESP32 ทันที'}
                </span>
              </button>

              {flashProgress.stage !== 'idle' && (
                <div className="p-3.5 rounded-xl border border-outline bg-surface space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span
                      className={`font-bold ${
                        flashProgress.stage === 'error'
                          ? 'text-red-600'
                          : flashProgress.stage === 'done'
                          ? 'text-emerald-700'
                          : 'text-primary'
                      }`}
                    >
                      {flashProgress.message}
                    </span>
                    <span className="font-mono font-bold text-onSurface">{flashProgress.percent}%</span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-gray-200 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-200 ${
                        flashProgress.stage === 'error'
                          ? 'bg-red-500'
                          : flashProgress.stage === 'done'
                          ? 'bg-emerald-600'
                          : 'bg-primary'
                      }`}
                      style={{ width: `${flashProgress.percent}%` }}
                    />
                  </div>
                </div>
              )}

              {flashLogs.length > 0 && (
                <pre className="p-3 rounded-xl bg-[#111111] text-emerald-300 text-[11px] font-mono max-h-40 overflow-y-auto leading-relaxed">
                  {flashLogs.join('\n')}
                </pre>
              )}
            </div>
          )}

          {/* TAB 2: PUSH CONFIG & WIFI TO BOARD */}
          {activeTab === 'push' && (
            <div className="space-y-4">
              {!connected && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                  <span>
                    กรุณากด <strong>เชื่อมต่อ Hardware</strong> (USB Serial หรือ Wi-Fi) บนหน้าหลักก่อนส่งค่าเข้าบอร์ด
                  </span>
                </div>
              )}

              {pushFeedback && (
                <div
                  className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
                    pushFeedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-red-50 border-red-200 text-red-700'
                  }`}
                >
                  {pushFeedback.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                  )}
                  <span>{pushFeedback.text}</span>
                </div>
              )}

              {/* Card A: Push Pin & Home Config */}
              <div className="p-4 rounded-xl border border-outline bg-surface space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-onSurface">
                      ส่งค่า GPIO Pin และ Home Angle เข้าบอร์ด (ไม่ต้องแฟลชใหม่)
                    </h4>
                    <p className="text-[11px] text-onSurface-muted">
                      บอร์ดจะบันทึกค่าลง NVS Preferences และเริ่มใช้ Pin ใหม่ทันที
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!connected || pushingConfig}
                    onClick={handlePushConfig}
                    className="px-3.5 py-2 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-semibold disabled:opacity-50"
                  >
                    {pushingConfig ? 'กำลังส่ง...' : 'ส่งค่า Pin เข้าบอร์ด'}
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  {channels.map((ch) => (
                    <span
                      key={ch.id}
                      className="px-2.5 py-1 rounded-lg bg-white border border-outline text-[11px] font-mono"
                    >
                      CH{ch.channel}: GPIO{ch.pin} (Home {ch.homeAngle}°)
                    </span>
                  ))}
                </div>
              </div>

              {/* Card B: Push Wi-Fi Credentials */}
              <div className="p-4 rounded-xl border border-outline bg-surface space-y-3">
                <div className="flex items-center gap-2">
                  <Wifi className="w-4 h-4 text-primary" />
                  <h4 className="text-xs font-bold text-onSurface">
                    ตั้งค่า Wi-Fi ของบอร์ด ESP32 (บันทึกถาวรลง NVS)
                  </h4>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={wifiSsid}
                    onChange={(e) => setWifiSsid(e.target.value)}
                    placeholder="ชื่อ Wi-Fi (SSID)"
                    className="h-9 px-3 rounded-lg border border-outline bg-white text-xs"
                  />
                  <input
                    type="password"
                    value={wifiPass}
                    onChange={(e) => setWifiPass(e.target.value)}
                    placeholder="รหัสผ่าน Wi-Fi"
                    className="h-9 px-3 rounded-lg border border-outline bg-white text-xs"
                  />
                </div>
                <button
                  type="button"
                  disabled={!connected || pushingWifi}
                  onClick={handlePushWifi}
                  className="px-4 py-2 rounded-xl bg-secondary hover:bg-secondary-dark text-white text-xs font-semibold disabled:opacity-50"
                >
                  {pushingWifi ? 'กำลังบันทึก Wi-Fi...' : 'บันทึก Wi-Fi เข้าบอร์ด ESP32'}
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: SOURCE CODE & JSON PROTOCOL */}
          {activeTab === 'source' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-surface-variant/70 border border-outline space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-onSurface">
                  <Terminal className="w-4 h-4 text-primary" />
                  <span>รูปแบบคำสั่ง JSON มาตรฐาน (รองรับ NVS Live Config)</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] font-mono">
                  <div className="p-2 rounded-lg bg-white border border-outline">
                    <span className="text-primary font-bold">move / home / estop / ping:</span>{' '}
                    <span className="text-onSurface-variant">
                      {`{"cmd":"move","speed":60,"servos":[{"ch":0,"pin":13,"angle":120}]}`}
                    </span>
                  </div>
                  <div className="p-2 rounded-lg bg-white border border-outline">
                    <span className="text-primary font-bold">config / wifi (NVS):</span>{' '}
                    <span className="text-onSurface-variant">
                      {`{"cmd":"config","pins":[13,12,14,27,26,25],"homes":[90,90,90,90,90,90]}`}
                    </span>
                  </div>
                </div>
              </div>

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
                <pre className="p-4 rounded-b-xl bg-[#111111] text-emerald-300 text-[11px] font-mono overflow-x-auto max-h-[340px] leading-relaxed">
                  <code>{code}</code>
                </pre>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-outline bg-surface flex items-center justify-between">
          <span className="text-[11px] text-onSurface-muted">
            {connected ? 'สถานะบอร์ด: เชื่อมต่ออยู่' : 'สถานะบอร์ด: ยังไม่ได้เชื่อมต่อ'}
          </span>
          <button
            type="button"
            onClick={onClose}
            disabled={isFlashing}
            className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-semibold hover:bg-primary-dark transition-colors disabled:opacity-40"
          >
            ปิดหน้าต่าง
          </button>
        </div>
      </div>
    </div>
  );
}
