import { NextRequest, NextResponse } from 'next/server';
import { generateAudioReply } from '@/lib/tts-service';
import { PIR_SHORT_GREETINGS } from '@/types/robot-hardware';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const genderParam = searchParams.get('gender') || 'female';
    const mode = searchParams.get('mode') || 'full';
    const variantParam = searchParams.get('variant');
    const voiceGender: 'female' | 'male' = genderParam === 'male' ? 'male' : 'female';

    const shortList = PIR_SHORT_GREETINGS[voiceGender];
    const parsedVariant = variantParam !== null ? Number.parseInt(variantParam, 10) : 0;
    const variantIndex = Number.isFinite(parsedVariant) && parsedVariant >= 0
      ? parsedVariant % shortList.length
      : 0;

    const welcomeText = mode === 'short'
      ? shortList[variantIndex]
      : (voiceGender === 'female'
          ? 'ยินดีต้อนรับสู่วิทยาลัยการอาชีพฝางค่ะ หนูคือหุ่นยนต์ผู้ช่วยประชาสัมพันธ์อัตโนมัติ สอบถามข้อมูลการเรียน แผนกวิชา หรือการสมัครเรียนได้เลยค่ะ แตะปุ่มไมโครโฟนเพื่อพูด หรือพิมพ์ข้อความคำถามได้เลยนะคะ'
          : 'ยินดีต้อนรับสู่วิทยาลัยการอาชีพฝางครับ ผมคือหุ่นยนต์ผู้ช่วยประชาสัมพันธ์อัตโนมัติ สอบถามข้อมูลการเรียน แผนกวิชา หรือการสมัครเรียนได้เลยครับ แตะปุ่มไมโครโฟนเพื่อพูด หรือพิมพ์ข้อความคำถามได้เลยครับ');

    const publicBaseUrl = req.nextUrl.origin;

    const audioRes = await generateAudioReply({
      text: welcomeText,
      voiceGender,
      speed: 1.0,
      dialect: 'central',
      publicBaseUrl
    });

    if (audioRes.success && audioRes.audioUrl) {
      return NextResponse.json({
        success: true,
        audioUrl: audioRes.audioUrl,
        durationMs: audioRes.durationMs,
        gender: voiceGender,
        text: welcomeText,
        variant: mode === 'short' ? variantIndex : undefined,
        variantCount: mode === 'short' ? shortList.length : undefined,
        diagnostic: audioRes.diagnostic
      });
    }

    return NextResponse.json({
      success: false,
      error: audioRes.error || 'ไม่สามารถสังเคราะห์เสียงต้อนรับได้'
    }, { status: 500 });
  } catch (err: any) {
    console.error('Welcome audio error:', err);
    return NextResponse.json({
      success: false,
      error: err.message || 'Internal error'
    }, { status: 500 });
  }
}
