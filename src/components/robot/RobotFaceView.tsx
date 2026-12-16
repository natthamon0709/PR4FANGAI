'use client';

import React, { useEffect, useState } from 'react';
import {
  Bluetooth,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  Smile,
  Square,
  Volume2,
  VolumeX
} from 'lucide-react';

interface RobotFaceViewProps {
  status: 'idle' | 'listening' | 'thinking' | 'speaking';
  speakingLevel: number;
  micVolume: number;
  isRecording: boolean;
  hasSpoken: boolean;
  recordingSeconds: number;
  botGender: 'female' | 'male';
  latestAiText: string;
  latestAudioUrl: string | null;
  autoplayBlocked: boolean;
  autoSpeak: boolean;
  handsFreeEnabled: boolean;
  micPermissionNeeded: boolean;
  isFullscreen: boolean;
  btDeviceName: string | null;
  onStartRecording: () => void;
  onStopRecording: () => void;
  onSwitchToKiosk: () => void;
  onToggleGender: (gender: 'female' | 'male') => void;
  onToggleAutoSpeak: () => void;
  onToggleHandsFree: () => void;
  onEnableMic: () => void;
  onToggleFullscreen: () => void;
  onOpenBluetooth: () => void;
  onReplayAudio: () => void;
  onUnlockAutoplay: () => void;
}

/**
 * Full-screen animated robot face display with 4 emotional states and real-time audio lip-sync.
 */
export default function RobotFaceView({
  status,
  speakingLevel,
  micVolume,
  isRecording,
  hasSpoken,
  recordingSeconds,
  botGender,
  latestAiText,
  latestAudioUrl,
  autoplayBlocked,
  autoSpeak,
  handsFreeEnabled,
  micPermissionNeeded,
  isFullscreen,
  btDeviceName,
  onStartRecording,
  onStopRecording,
  onSwitchToKiosk,
  onToggleGender,
  onToggleAutoSpeak,
  onToggleHandsFree,
  onEnableMic,
  onToggleFullscreen,
  onOpenBluetooth,
  onReplayAudio,
  onUnlockAutoplay
}: RobotFaceViewProps) {
  const [isBlinking, setIsBlinking] = useState(false);
  const [thinkingGlance, setThinkingGlance] = useState<-14 | 14>(-14);
  const [showSubtitle, setShowSubtitle] = useState(false);

  // Natural randomized eye blink while idle
  useEffect(() => {
    if (status !== 'idle') {
      setIsBlinking(false);
      return;
    }

    let blinkTimeout: NodeJS.Timeout;
    let unblinkTimeout: NodeJS.Timeout;

    const scheduleBlink = () => {
      const delay = 2500 + Math.random() * 3000;
      blinkTimeout = setTimeout(() => {
        setIsBlinking(true);
        unblinkTimeout = setTimeout(() => {
          setIsBlinking(false);
          scheduleBlink();
        }, 150);
      }, delay);
    };

    scheduleBlink();
    return () => {
      clearTimeout(blinkTimeout);
      clearTimeout(unblinkTimeout);
    };
  }, [status]);

  // Gentle eye glance animation while thinking
  useEffect(() => {
    if (status !== 'thinking') {
      setThinkingGlance(-14);
      return;
    }
    const interval = setInterval(() => {
      setThinkingGlance((prev) => (prev < 0 ? 14 : -14));
    }, 900);
    return () => clearInterval(interval);
  }, [status]);

  // Auto-hiding translucent subtitle when idle
  useEffect(() => {
    if (status === 'listening' || status === 'thinking' || status === 'speaking') {
      setShowSubtitle(true);
      return;
    }

    if (!latestAiText) {
      setShowSubtitle(false);
      return;
    }

    const timer = setTimeout(() => {
      setShowSubtitle(false);
    }, 8000);
    return () => clearTimeout(timer);
  }, [status, latestAiText]);

  const handleFaceStageClick = () => {
    if (micPermissionNeeded) {
      onEnableMic();
      return;
    }
    if (autoplayBlocked) {
      onUnlockAutoplay();
      return;
    }
    if (isRecording) {
      onStopRecording();
      return;
    }
    if (status === 'idle' || status === 'speaking') {
      onStartRecording();
    }
  };

  // Derived animation values
  const openness = status === 'speaking' ? Math.max(0.12, Math.min(1, speakingLevel)) : 0;
  const micScale = status === 'listening' ? 1 + (Math.min(100, micVolume) / 100) * 0.08 : 1;

  // Eyebrow lift & tilt
  const browLift =
    status === 'speaking'
      ? -openness * 10
      : status === 'listening'
      ? -6 - (Math.min(100, micVolume) / 100) * 6
      : status === 'thinking'
      ? -4
      : 0;

  // Speaking mouth geometry (D-shaped happy smile expanding with speakingLevel)
  const halfW = 78 + openness * 24;
  const topY = 308 - openness * 6;
  const bottomY = topY + 18 + openness * 92;
  const speakingMouthPath = `M ${400 - halfW} ${topY} Q 400 ${topY + 18} ${400 + halfW} ${topY} Q ${400 + halfW * 0.85} ${bottomY} 400 ${bottomY} Q ${400 - halfW * 0.85} ${bottomY} ${400 - halfW} ${topY} Z`;

  // Cheek blush opacity
  const cheekOpacity = status === 'speaking' || status === 'listening' ? 0.34 : 0.18;

  // Speaking eye joyful bounce
  const speakingEyeOffsetY = status === 'speaking' ? -openness * 8 : 0;

  const formatTimer = (sec: number) => `0:${sec < 10 ? '0' : ''}${sec}`;

  return (
    <div
      className="min-h-screen w-full relative overflow-hidden flex flex-col justify-between select-none"
      style={{
        background: 'radial-gradient(circle at 50% 45%, #f0f5ff 0%, #dce6fb 48%, #c3d3f3 100%)',
        boxShadow: 'inset 0 0 80px rgba(130, 152, 205, 0.28)'
      }}
    >
      {/* Top Floating Translucent Control Bar */}
      <header
        onClick={(e) => e.stopPropagation()}
        className="z-20 px-4 sm:px-6 pt-4 flex items-center justify-between gap-2 opacity-45 hover:opacity-100 focus-within:opacity-100 transition-opacity duration-300"
      >
        {/* Left: Mode Switcher Pill */}
        <div className="flex items-center rounded-2xl bg-white/60 backdrop-blur-md border border-white/80 p-1 shadow-sm">
          <button
            type="button"
            onClick={onSwitchToKiosk}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold text-[#334155] hover:text-[#1c2340] hover:bg-white/70 transition-all flex items-center gap-1.5"
            title="สลับกลับโหมดแชทคีออส"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>แชทคีออส</span>
          </button>
          <button
            type="button"
            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-[#1c2340] text-white shadow-xs flex items-center gap-1.5"
            aria-current="page"
          >
            <Smile className="w-3.5 h-3.5" />
            <span>หน้าตาหุ่นยนต์</span>
          </button>
        </div>

        {/* Right: Quick Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Gender Switcher */}
          <div className="flex items-center rounded-2xl bg-white/60 backdrop-blur-md border border-white/80 p-1 shadow-sm">
            <button
              type="button"
              onClick={() => onToggleGender('female')}
              className={`px-2.5 py-1 rounded-xl text-xs font-bold transition-all ${
                botGender === 'female'
                  ? 'bg-[#1c2340] text-white shadow-xs'
                  : 'text-[#334155] hover:bg-white/70'
              }`}
              title="เสียงผู้หญิง (ค่ะ/เจ้า)"
            >
              👧
            </button>
            <button
              type="button"
              onClick={() => onToggleGender('male')}
              className={`px-2.5 py-1 rounded-xl text-xs font-bold transition-all ${
                botGender === 'male'
                  ? 'bg-[#1c2340] text-white shadow-xs'
                  : 'text-[#334155] hover:bg-white/70'
              }`}
              title="เสียงผู้ชาย (ครับ)"
            >
              👦
            </button>
          </div>

          {/* Hands-Free Auto-Listen Toggle */}
          <button
            type="button"
            onClick={onToggleHandsFree}
            className={`p-2 sm:px-3 sm:py-2 rounded-2xl backdrop-blur-md border shadow-sm transition-all flex items-center gap-1.5 text-xs font-semibold ${
              handsFreeEnabled
                ? 'bg-white/75 border-white/90 text-[#1c2340]'
                : 'bg-white/45 border-white/70 text-[#64748b]'
            }`}
            title={handsFreeEnabled ? 'ปิดรับเสียงอัตโนมัติ (ต้องกดปุ่มไมค์เอง)' : 'เปิดรับเสียงอัตโนมัติไม่ต้องกด'}
          >
            {handsFreeEnabled ? <Mic className="w-4 h-4 text-emerald-700" /> : <MicOff className="w-4 h-4" />}
            <span className="hidden lg:inline">{handsFreeEnabled ? 'ฟังอัตโนมัติ' : 'พักไมค์'}</span>
          </button>

          {/* Auto-Speak Toggle */}
          <button
            type="button"
            onClick={onToggleAutoSpeak}
            className={`p-2 rounded-2xl backdrop-blur-md border shadow-sm transition-all ${
              autoSpeak
                ? 'bg-white/70 border-white/90 text-[#1c2340]'
                : 'bg-white/45 border-white/70 text-[#64748b]'
            }`}
            title={autoSpeak ? 'ปิดเสียงพูดอัตโนมัติ' : 'เปิดเสียงพูดอัตโนมัติ'}
          >
            {autoSpeak ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          {/* Bluetooth Config */}
          <button
            type="button"
            onClick={onOpenBluetooth}
            className={`p-2 sm:px-3 sm:py-2 rounded-2xl backdrop-blur-md border shadow-sm transition-all flex items-center gap-1.5 text-xs font-semibold ${
              btDeviceName
                ? 'bg-emerald-50/80 border-emerald-200 text-emerald-800'
                : 'bg-white/60 border-white/80 text-[#1c2340] hover:bg-white/80'
            }`}
            title="ตั้งค่าเชื่อมต่ออุปกรณ์บลูทูธ"
          >
            <Bluetooth className="w-4 h-4" />
            {btDeviceName && <span className="hidden md:inline max-w-[100px] truncate">{btDeviceName}</span>}
          </button>

          {/* Fullscreen Toggle */}
          <button
            type="button"
            onClick={onToggleFullscreen}
            className="p-2 rounded-2xl bg-white/60 backdrop-blur-md border border-white/80 text-[#1c2340] hover:bg-white/80 shadow-sm transition-all"
            title={isFullscreen ? 'ออกจากโหมดเต็มจอ' : 'แสดงเต็มหน้าจอ'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Center Animated Robot Face Stage */}
      <div
        onClick={handleFaceStageClick}
        className="flex-1 flex items-center justify-center cursor-pointer px-4 py-2 relative"
        role="button"
        tabIndex={0}
        aria-label={isRecording ? 'แตะเพื่อหยุดพูดและส่งคำถาม' : 'แตะหน้าจอเพื่อพูดกับหุ่นยนต์'}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleFaceStageClick();
          }
        }}
      >
        <svg
          viewBox="0 0 800 500"
          className="w-full max-w-[780px] max-h-[62vh] drop-shadow-sm transition-transform duration-300"
        >
          <defs>
            <clipPath id="robot-mouth-clip">
              <path d={speakingMouthPath} />
            </clipPath>
          </defs>

          {/* Listening Outer Sound Waves */}
          {status === 'listening' && (
            <g opacity={0.25 + (Math.min(100, micVolume) / 100) * 0.35}>
              <path
                d="M 105 180 Q 75 240 105 300"
                stroke="#5b7ce0"
                strokeWidth="7"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d="M 75 150 Q 35 240 75 330"
                stroke="#5b7ce0"
                strokeWidth="5"
                strokeLinecap="round"
                fill="none"
                opacity="0.6"
              />
              <path
                d="M 695 180 Q 725 240 695 300"
                stroke="#5b7ce0"
                strokeWidth="7"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d="M 725 150 Q 765 240 725 330"
                stroke="#5b7ce0"
                strokeWidth="5"
                strokeLinecap="round"
                fill="none"
                opacity="0.6"
              />
            </g>
          )}

          {/* Subtle Cheek Blushes */}
          <ellipse cx="175" cy="278" rx="38" ry="20" fill="#f09bb8" opacity={cheekOpacity} />
          <ellipse cx="625" cy="278" rx="38" ry="20" fill="#f09bb8" opacity={cheekOpacity} />

          {/* Eyebrows */}
          <g
            transform={`translate(0, ${browLift})`}
            stroke="#9cb0dc"
            strokeWidth="9"
            strokeLinecap="round"
            fill="none"
            opacity="0.75"
          >
            {status === 'thinking' ? (
              <>
                <path d="M 190 152 Q 245 128 302 146" />
                <path d="M 498 140 Q 555 122 610 148" />
              </>
            ) : (
              <>
                <path d="M 192 146 Q 250 120 308 146" />
                <path d="M 492 146 Q 550 120 608 146" />
              </>
            )}
          </g>

          {/* Eyes */}
          {status === 'speaking' ? (
            /* Happy Smiling Arches ^ ^ */
            <g
              transform={`translate(0, ${speakingEyeOffsetY})`}
              stroke="#1c2340"
              strokeWidth="22"
              strokeLinecap="round"
              fill="none"
            >
              <path d="M 185 240 Q 250 175 315 240" />
              <path d="M 485 240 Q 550 175 615 240" />
            </g>
          ) : status === 'listening' ? (
            /* Wide Attentive Eyes */
            <g>
              <g transform={`translate(250, 224) scale(${micScale}) translate(-250, -224)`}>
                <ellipse cx="250" cy="224" rx="38" ry="46" fill="#1c2340" />
                <circle cx="236" cy="204" r="11" fill="#ffffff" opacity="0.95" />
                <circle cx="264" cy="240" r="5" fill="#ffffff" opacity="0.7" />
              </g>
              <g transform={`translate(550, 224) scale(${micScale}) translate(-550, -224)`}>
                <ellipse cx="550" cy="224" rx="38" ry="46" fill="#1c2340" />
                <circle cx="536" cy="204" r="11" fill="#ffffff" opacity="0.95" />
                <circle cx="564" cy="240" r="5" fill="#ffffff" opacity="0.7" />
              </g>
            </g>
          ) : status === 'thinking' ? (
            /* Thinking Glance Eyes + Floating Dots */
            <g>
              <g transform={`translate(${thinkingGlance}, -10)`}>
                <ellipse cx="250" cy="224" rx="34" ry="30" fill="#1c2340" />
                <circle cx="240" cy="212" r="8" fill="#ffffff" opacity="0.9" />
                <ellipse cx="550" cy="224" rx="34" ry="30" fill="#1c2340" />
                <circle cx="540" cy="212" r="8" fill="#ffffff" opacity="0.9" />
              </g>
              <g fill="#5c73b8">
                <circle cx="660" cy="130" r="7" className="animate-bounce" />
                <circle cx="685" cy="116" r="9" className="animate-bounce" style={{ animationDelay: '0.15s' }} />
                <circle cx="714" cy="100" r="11" className="animate-bounce" style={{ animationDelay: '0.3s' }} />
              </g>
            </g>
          ) : isBlinking ? (
            /* Idle Blinking Closed Lines */
            <g stroke="#1c2340" strokeWidth="16" strokeLinecap="round" fill="none">
              <path d="M 205 228 Q 250 242 295 228" />
              <path d="M 505 228 Q 550 242 595 228" />
            </g>
          ) : (
            /* Idle Friendly Rounded Eyes */
            <g>
              <ellipse cx="250" cy="224" rx="34" ry="40" fill="#1c2340" />
              <circle cx="238" cy="206" r="10" fill="#ffffff" opacity="0.95" />
              <circle cx="262" cy="238" r="4" fill="#ffffff" opacity="0.75" />

              <ellipse cx="550" cy="224" rx="34" ry="40" fill="#1c2340" />
              <circle cx="538" cy="206" r="10" fill="#ffffff" opacity="0.95" />
              <circle cx="562" cy="238" r="4" fill="#ffffff" opacity="0.75" />
            </g>
          )}

          {/* Dynamic Lip-Sync Mouth */}
          {status === 'speaking' ? (
            <g>
              <path d={speakingMouthPath} fill="#1c2340" />
              <g clipPath="url(#robot-mouth-clip)">
                {/* Upper Smile Highlight / Teeth */}
                <path
                  d={`M ${400 - halfW * 0.78} ${topY - 2} Q 400 ${topY + 26} ${400 + halfW * 0.78} ${topY - 2} L ${400 + halfW * 0.78} ${topY - 14} L ${400 - halfW * 0.78} ${topY - 14} Z`}
                  fill="#dce6fa"
                  opacity="0.88"
                />
                {/* Soft Inner Tongue when mouth opens wide */}
                {openness > 0.3 && (
                  <ellipse
                    cx="400"
                    cy={bottomY - 6}
                    rx={halfW * 0.45}
                    ry={14 + openness * 18}
                    fill="#d96e8c"
                    opacity="0.55"
                  />
                )}
              </g>
            </g>
          ) : status === 'listening' ? (
            <path
              d="M 355 328 Q 400 352 445 328"
              stroke="#1c2340"
              strokeWidth="12"
              strokeLinecap="round"
              fill="none"
            />
          ) : status === 'thinking' ? (
            <path
              d="M 372 332 Q 400 324 428 334"
              stroke="#1c2340"
              strokeWidth="12"
              strokeLinecap="round"
              fill="none"
            />
          ) : (
            <path
              d="M 335 322 Q 400 364 465 322"
              stroke="#1c2340"
              strokeWidth="14"
              strokeLinecap="round"
              fill="none"
            />
          )}
        </svg>
      </div>

      {/* Bottom Translucent Subtitle & Minimal Controls */}
      <footer
        onClick={(e) => e.stopPropagation()}
        className="z-20 px-4 sm:px-8 pb-6 pt-2 flex flex-col items-center gap-3"
      >
        {/* Mic Permission Prompt Pill (when browser requires tap to allow mic) */}
        {micPermissionNeeded && (
          <button
            type="button"
            onClick={onEnableMic}
            className="px-4 py-2 rounded-full bg-[#9b1008] text-white text-xs sm:text-sm font-semibold shadow-lg flex items-center gap-2 hover:bg-[#790b04] active:scale-95 transition-all animate-bounce"
          >
            <Mic className="w-4 h-4" />
            <span>แตะเพื่อเปิดไมโครโฟนรับเสียงอัตโนมัติ</span>
          </button>
        )}

        {/* Autoplay Blocked Unlock Pill */}
        {autoplayBlocked && (
          <button
            type="button"
            onClick={onUnlockAutoplay}
            className="px-4 py-2 rounded-full bg-[#1c2340] text-white text-xs sm:text-sm font-semibold shadow-lg flex items-center gap-2 hover:bg-[#2a355e] active:scale-95 transition-all animate-bounce"
          >
            <Volume2 className="w-4 h-4" />
            <span>แตะเพื่อเปิดเสียงต้อนรับ</span>
          </button>
        )}

        {/* Translucent Auto-Hiding Subtitle */}
        <div
          className={`bg-white/65 backdrop-blur-md border border-white/80 text-[#1c2340] rounded-2xl px-5 py-3 shadow-lg max-w-2xl w-full text-center transition-all duration-500 ${
            showSubtitle ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3 pointer-events-none'
          }`}
        >
          {status === 'listening' ? (
            <div className="space-y-2">
              <div className="flex items-center justify-center gap-2 text-xs sm:text-sm font-bold text-[#9b1008]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#9b1008] animate-ping" />
                <span>
                  {hasSpoken
                    ? 'กำลังฟัง... (ส่งอัตโนมัติเมื่อหยุดพูด)'
                    : `กำลังรอฟังเสียง... พูดได้เลย${botGender === 'female' ? 'ค่ะ' : 'ครับ'}`}
                </span>
                <span className="font-mono text-xs text-[#475569]">{formatTimer(recordingSeconds)}</span>
              </div>
              <div className="w-full max-w-xs mx-auto h-1.5 bg-[#1c2340]/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#1c2340] transition-all duration-75 rounded-full"
                  style={{ width: `${Math.max(8, Math.min(100, micVolume))}%` }}
                />
              </div>
            </div>
          ) : status === 'thinking' ? (
            <div className="flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold text-[#1c2340]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#5c73b8] animate-ping" />
              <span>กำลังค้นหาข้อมูลและเตรียมคำตอบ...</span>
            </div>
          ) : (
            <p className="text-xs sm:text-sm md:text-base font-medium leading-relaxed line-clamp-3 overflow-y-auto">
              {latestAiText}
            </p>
          )}
        </div>

        {/* Floating Minimal Action Row */}
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={isRecording ? onStopRecording : onStartRecording}
            disabled={status === 'thinking'}
            className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full flex items-center justify-center shadow-lg transition-all active:scale-95 disabled:opacity-40 ${
              isRecording
                ? 'bg-[#9b1008] text-white ring-4 ring-[#9b1008]/30 animate-pulse'
                : 'bg-white/80 hover:bg-white text-[#1c2340] border border-white backdrop-blur-md'
            }`}
            title={isRecording ? 'หยุดพูดและส่งคำถาม' : 'แตะเพื่อพูดถามหุ่นยนต์'}
          >
            {isRecording ? <Square className="w-6 h-6 fill-current" /> : <Mic className="w-6 h-6 sm:w-7 sm:h-7" />}
          </button>

          {latestAudioUrl && !isRecording && status !== 'thinking' && (
            <button
              type="button"
              onClick={onReplayAudio}
              className="w-11 h-11 rounded-full bg-white/70 hover:bg-white text-[#1c2340] border border-white/90 backdrop-blur-md flex items-center justify-center shadow-md active:scale-95 transition-all"
              title="ฟังเสียงคำตอบล่าสุดอีกครั้ง"
            >
              <Volume2 className="w-5 h-5" />
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
