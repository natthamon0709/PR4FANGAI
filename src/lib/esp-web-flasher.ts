export interface FlashProgressInfo {
  stage: 'idle' | 'connecting' | 'erasing' | 'flashing' | 'resetting' | 'done' | 'error';
  percent: number;
  chip?: string;
  message: string;
}

export function isWebSerialSupported(): boolean {
  return typeof window !== 'undefined' && typeof navigator !== 'undefined' && 'serial' in (navigator as any);
}

export async function flashEsp32Binary(options: {
  binaryData: ArrayBuffer;
  address: number;
  baudRate: number;
  eraseAll?: boolean;
  onLog: (line: string) => void;
  onProgress: (info: FlashProgressInfo) => void;
}): Promise<{ ok: boolean; chip?: string; error?: string }> {
  const { binaryData, address, baudRate, eraseAll = false, onLog, onProgress } = options;

  if (!isWebSerialSupported()) {
    const reason =
      'เบราว์เซอร์นี้ไม่รองรับ Web Serial API (กรุณาใช้ Google Chrome หรือ Microsoft Edge บน Desktop)';
    onProgress({ stage: 'error', percent: 0, message: reason });
    return { ok: false, error: reason };
  }

  let port: any = null;
  let transport: any = null;

  try {
    onProgress({
      stage: 'connecting',
      percent: 5,
      message: 'กรุณาเลือกพอร์ต USB ของบอร์ด ESP32 ในหน้าต่างเบราว์เซอร์...',
    });

    const navSerial = (navigator as any).serial;
    port = await navSerial.requestPort();

    const { ESPLoader, Transport } = await import('esptool-js');
    transport = new Transport(port, false);

    const terminal = {
      clean: () => {},
      writeLine: (data: string) => {
        if (data?.trim()) onLog(data.trim());
      },
      write: (data: string) => {
        if (data?.trim()) onLog(data.trim());
      },
    };

    const loader = new ESPLoader({
      transport,
      baudrate: baudRate || 115200,
      terminal,
    });

    onProgress({
      stage: 'connecting',
      percent: 15,
      message: 'กำลังเชื่อมต่อ Bootloader ของ ESP32 (หากค้างให้กดปุ่ม BOOT บนบอร์ดค้างไว้)...',
    });

    const chipName = await loader.main('default_reset');
    onLog(`ตรวจพบบอร์ด: ${chipName}`);

    if (eraseAll) {
      onProgress({
        stage: 'erasing',
        percent: 25,
        chip: chipName,
        message: 'กำลังล้างหน่วยความจำ Flash เดิม...',
      });
      await loader.eraseFlash();
    }

    const firmwareBytes = new Uint8Array(binaryData);
    onProgress({
      stage: 'flashing',
      percent: 30,
      chip: chipName,
      message: `กำลังเขียน Firmware (${Math.round(firmwareBytes.byteLength / 1024)} KB) ที่ตำแหน่ง 0x${address.toString(16)}...`,
    });

    await loader.writeFlash({
      fileArray: [
        {
          data: firmwareBytes,
          address,
        },
      ],
      flashSize: 'keep',
      flashMode: 'keep',
      flashFreq: 'keep',
      eraseAll: false,
      compress: true,
      reportProgress: (_fileIndex: number, written: number, total: number) => {
        const ratio = total > 0 ? written / total : 0;
        const pct = Math.min(95, Math.max(30, Math.round(30 + ratio * 65)));
        onProgress({
          stage: 'flashing',
          percent: pct,
          chip: chipName,
          message: `กำลังแฟลช Firmware: ${Math.round(ratio * 100)}% (${Math.round(written / 1024)} / ${Math.round(total / 1024)} KB)`,
        });
      },
    });

    onProgress({
      stage: 'resetting',
      percent: 97,
      chip: chipName,
      message: 'กำลังรีเซ็ตบอร์ด ESP32 เพื่อเริ่มทำงาน...',
    });

    await loader.after('hard_reset');

    onProgress({
      stage: 'done',
      percent: 100,
      chip: chipName,
      message: `แฟลช Firmware ลง ${chipName} สำเร็จ! สามารถกดเชื่อมต่อ Hardware ได้เลย`,
    });

    return { ok: true, chip: chipName };
  } catch (err: any) {
    const msg = err?.message || 'เกิดข้อผิดพลาดระหว่างแฟลชบอร์ด ESP32';
    onLog(`ERROR: ${msg}`);
    onProgress({ stage: 'error', percent: 0, message: msg });
    return { ok: false, error: msg };
  } finally {
    try {
      await transport?.disconnect();
    } catch {}
    try {
      await port?.close();
    } catch {}
  }
}
