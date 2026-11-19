# PR4Fang AI — ระบบ AI Assistant คลังองค์ความรู้ดิจิทัลและหุ่นยนต์ต้อนรับอัจฉริยะ
### วิทยาลัยการอาชีพฝาง (Fang Industrial and Community Education College)

ระบบ **PR4Fang AI** เป็นแพลตฟอร์มบริหารจัดการองค์ความรู้และการให้บริการสารสนเทศอัจฉริยะแบบบูรณาการ (Omnichannel AI Ecosystem) สำหรับวิทยาลัยการอาชีพฝาง ผสานการทำงานร่วมกันระหว่าง **หุ่นยนต์ต้อนรับอัจฉริยะ (Robot Reception Kiosk)**, **LINE Official Account (@fang_ai)**, **คลังองค์ความรู้ดิจิทัล (Digital Knowledge Base & AI RAG Engine)**, **เว็บพอร์ทัลจัดการข้อมูล (Web Management Portal & CMS)** และ **ระบบวิเคราะห์ข้อมูลสถิติ (Admin Dashboard & Analytics)**

พัฒนาด้วยสถาปัตยกรรมระดับองค์กร: **Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS (Material Design 3 Theme), SQLite (WAL Mode via better-sqlite3) / Supabase Cloud DB, Google Gemini AI และ Microsoft Edge TTS**

---

## 🏛️ สถาปัตยกรรมระบบภาพรวม (Omnichannel Architecture)

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                        PR4FANG AI OMNICHANNEL ECOSYSTEM                         │
└────────────────────────────────────────┬────────────────────────────────────────┘
                                         │
        ┌────────────────────────────────┼────────────────────────────────┐
        ▼                                ▼                                ▼
┌─────────────────┐            ┌───────────────────┐            ┌──────────────────┐
│  Robot Kiosk    │            │  LINE OA Service  │            │  Web Management  │
│  (Physical Hub) │            │  (Mobile Hub)     │            │  (Portal & CMS)  │
└───────┬─────────┘            └─────────┬─────────┘            └────────┬─────────┘
        │                                │                               │
 ผู้มาติดต่อ / นักศึกษา            นักศึกษา / ผู้ปกครอง            ครู-บุคลากร / ผู้ดูแลระบบ
        │                                │                               │
        └────────────────────────────────┼───────────────────────────────┘
                                         ▼
                      ┌────────────────────────────────────┐
                      │    Core Application & Services     │
                      │  Next.js 14 API Gateway & Security │
                      └──────────────────┬─────────────────┘
                                         │
        ┌────────────────────────────────┼────────────────────────────────┐
        ▼                                ▼                                ▼
┌─────────────────┐            ┌───────────────────┐            ┌──────────────────┐
│  AI RAG Engine  │            │   Database Layer  │            │   Integrations   │
│  Gemini 1.5 &   │            │ SQLite WAL /      │            │ Google Sheets CMS│
│  Edge TTS Voice │            │ Supabase Cloud DB │            │ & n8n Automation │
└─────────────────┘            └───────────────────┘            └──────────────────┘
```

---

## 📌 คุณสมบัติเด่นของระบบ (Key Features)

### 1. ระบบหุ่นยนต์ต้อนรับอัจฉริยะ (Robot Reception Kiosk & Voice Synthesis)
- **โหมดต้อนรับและห้องจำลองเสมือนจริง:** หน้าระบบหุ่นยนต์ต้อนรับ (`/robot`, `/robot-reception`, `/playground/robot`) รองรับการโต้ตอบด้วยเสียงและหน้าจอสัมผัสแบบ Kiosk
- **ระบบสังเคราะห์เสียง Edge TTS สองภาษา/สำเนียง:** รองรับทั้ง **ภาษาไทยกลาง** และ **ภาษาไทยถิ่นเหนือ (คำเมือง)** พร้อมการเว้นวรรคประโยคธรรมชาติและปรับระดับความเร็วเสียง
- **Dynamic QR Code Handover:** ส่งข้อมูลสรุปหรือลิงก์เข้าสมาร์ทโฟนของผู้รับบริการผ่าน QR Code เพื่อศึกษาข้อมูลต่อได้อย่างต่อเนื่อง

### 2. คลังองค์ความรู้ดิจิทัลและ AI RAG Engine (Knowledge Base & Semantic Search)
- **Retrieval-Augmented Generation (RAG):** ประมวลผลคำถามด้วย Google Gemini AI ควบคู่กับ Hybrid Semantic Search ค้นหาข้อมูลจากคลังความรู้ที่ตรงจุด
- **โครงสร้างคลังความรู้ 4 ฝ่าย 23 งาน:** จัดหมวดหมู่เอกสารและระเบียบปฏิบัติอย่างเป็นระบบตามโครงสร้างของวิทยาลัยการอาชีพฝาง
- **ระบบติดตามประวัติและเอกสารแนบ:** รองรับ Version History, การกู้คืนข้อมูล และการจัดการเอกสารอ้างอิง
- **ระบบตรวจจับช่องว่างองค์ความรู้ (Knowledge Gap Detection):** บันทึกคำถามที่ AI ไม่มั่นใจหรือไม่พบคำตอบลง `knowledge_gap_logs` อัตโนมัติ เพื่อให้เจ้าหน้าที่นำมาปรับปรุงฐานข้อมูลอย่างต่อเนื่อง

### 3. ระบบเชื่อมต่อ LINE Official Account (@fang_ai Integration)
- **บริการสารสนเทศ 24/7:** บริการตอบคำถามอัตโนมัติผ่าน LINE Messaging API ตลอด 24 ชั่วโมง
- **Dynamic Rich Menu & Flex Messages:** การ์ดข้อมูลและเมนูอำนวยความสะดวกสำหรับผู้ปกครอง นักเรียน และบุคลากร
- **ระบบผูกบัญชีบุคลากร (Account Linking):** ยืนยันตัวตนเจ้าหน้าที่ผ่าน OTP 6 หลัก เพื่อเข้าถึงข้อมูลและรับการแจ้งเตือนตามสิทธิ์ฝ่ายงาน
- **ระบบกระจายข่าวสาร (Broadcast):** ส่งข้อความประชาสัมพันธ์แบบเฉพาะกลุ่มหรือทั่วทั้งสถานศึกษา

### 4. แดชบอร์ดผู้บริหารและระบบวิเคราะห์ข้อมูล (Admin Dashboard & Analytics)
- **KPI & Performance Monitoring:** ตรวจสอบความถูกต้องและประสิทธิภาพของ AI (Target Success Rate ≥ 85%)
- **สถิติการใช้งานระบบ (Usage Trends):** วิเคราะห์ปริมาณคำถาม ช่วงเวลาที่มีการใช้งานหนาแน่น และหมวดหมู่คำถามยอดนิยม
- **ระบบรายงานและส่งออกข้อมูล (Export Reports):** สร้างและดาวน์โหลดรายงานสรุปทั้งในรูปแบบ PDF และ Excel

### 5. ระบบบริหารจัดการผู้ใช้งานและความปลอดภัย (Authentication & RBAC)
- **Role-based Access Control (RBAC):** กำหนดบทบาทสิทธิ์ชัดเจนระหว่าง `Administrator` และ `Staff`
- **โครงสร้างองค์กรแบบ Dependent:** เชื่อมโยง 4 ฝ่ายหลัก 23 งาน ของวิทยาลัยการอาชีพฝาง
- **มาตรฐานความปลอดภัยระดับสูง:** เข้ารหัสผ่านด้วย bcrypt (Cost ≥ 12), ระบบ Session หมดอายุอัตโนมัติ, ระบบป้องกัน Brute Force Lockout (5 ครั้ง ล็อก 15 นาที) และบันทึก Login Audit Logs ทุกครั้ง

### 6. การเชื่อมต่อข้อมูลอัตโนมัติ (Google Sheets CMS & n8n Automation)
- **Google Sheets CMS Integration:** ระบบซิงค์ข้อมูลแบบสองทาง (Two-way Sync) ระหว่างฐานข้อมูลระบบและสเปรดชีต พร้อมระบบตรวจสอบความขัดแย้งของข้อมูล (Conflict Resolution)
- **n8n Automation Webhooks:** รองรับการเชื่อมต่อ REST API กับ n8n Workflow เพื่อขยายขีดความสามารถการทำงานอัตโนมัติ
- **Template Workflow:** มีไฟล์ `n8n-workflow-pr4fang-ai.json` สำหรับนำเข้าใช้งานได้ทันที

---

## 👥 บัญชีผู้ใช้งานเริ่มต้นสำหรับการทดสอบ (Initial Seed Accounts)

| บทบาท (Role) | บัญชีผู้ใช้งาน (Email) | ฝ่าย / งานที่สังกัด | รหัสผ่านเริ่มต้น | สถานะ |
|---|---|---|---|---|
| **Administrator** | `admin@fang.ac.th` | ฝ่ายยุทธศาสตร์และแผนงาน / ศูนย์ข้อมูลสารสนเทศและดิจิทัล | `[กำหนดในขั้นตอน Seed / .env]` | 🟢 เปิดใช้งาน |
| **Administrator** | `orawan@fang.ac.th` | ฝ่ายยุทธศาสตร์และแผนงาน / ศูนย์ข้อมูลสารสนเทศและดิจิทัล | `[กำหนดในขั้นตอน Seed / .env]` | 🟢 เปิดใช้งาน |
| **Staff** | `somchai@fang.ac.th` | ฝ่ายบริหารทรัพยากร / บริหารและพัฒนาบุคคล | `[กำหนดในขั้นตอน Seed / .env]` | 🟢 เปิดใช้งาน |
| **Staff** | `wichai@fang.ac.th` | ฝ่ายวิชาการ / งานทะเบียน | `[กำหนดในขั้นตอน Seed / .env]` | 🔴 ระงับการใช้งานชั่วคราว |
| **Staff** | `siriporn@fang.ac.th` | ฝ่ายกิจการนักเรียนนักศึกษา / งานแนะแนว | `[กำหนดในขั้นตอน Seed / .env]` | 🟢 เปิดใช้งาน |

> ⚠️ **หมายเหตุเพื่อความปลอดภัย:** รหัสผ่านเริ่มต้นสำหรับการทดสอบจะถูกสร้างขึ้นอัตโนมัติผ่านสคริปต์ `npm run seed` โดยอ้างอิงค่าความปลอดภัยที่กำหนดไว้ กรุณาเปลี่ยนรหัสผ่านทันทีหลังเข้าสู่ระบบครั้งแรกในสภาพแวดล้อม Production

---

## 🛠️ วิธีการติดตั้งและเริ่มใช้งานระบบ (Getting Started)

### ความต้องการของระบบ (Prerequisites)
- **Node.js**: เวอร์ชั่น 20.x หรือ 22.x (แนะนำ LTS)
- **Package Manager**: npm หรือ yarn

### 1. คัดลอกและตั้งค่า Environment Variables
คัดลอกไฟล์ตัวอย่าง `.env.example` เป็น `.env.local`:
```bash
cp .env.example .env.local
```
กำหนดค่าตัวแปรสำคัญใน `.env.local`:
- `PORT`: พอร์ตสำหรับรันระบบ (ค่าเริ่มต้น `3005`)
- `GEMINI_API_KEY`: API Key จาก Google AI Studio สำหรับระบบ RAG
- `JWT_SECRET`: รหัสลับสำหรับสร้างและตรวจสอบ JSON Web Token
- `LINE_CHANNEL_ID`, `LINE_CHANNEL_SECRET`, `LINE_CHANNEL_ACCESS_TOKEN`: ข้อมูล LINE Messaging API (กรณีเชื่อมต่อ LINE OA)
- `N8N_API_KEY`: API Key สำหรับความปลอดภัยในการเชื่อมต่อกับ n8n

### 2. ติดตั้ง Dependencies
```bash
npm install
```

### 3. สร้างและ Seed ฐานข้อมูลเริ่มต้น
```bash
npm run seed
```

### 4. รันระบบในโหมดพัฒนา (Development Mode)
```bash
npm run dev
```
ระบบจะเปิดให้บริการที่: `http://localhost:3005`

### 5. การ Build และรันในโหมด Production
```bash
npm run build
npm run start
```

---

## 🧪 ชุดคำสั่งทดสอบระบบ (Test Suites)

ระบบมีสคริปต์ทดสอบอัตโนมัติครอบคลุมฟังก์ชันสำคัญ:

```bash
# 1. ทดสอบ Backend REST API พื้นฐาน
npm run test:api

# 2. ทดสอบระบบแดชบอร์ดและการรวมรวมสถิติ (KPI Aggregation)
npm run test:dashboard

# 3. ทดสอบการดึงข้อมูลองค์ความรู้และการทำงานของ RAG Engine
npm run test:knowledge

# 4. ทดสอบการสังเคราะห์เสียงภาษาไทยถิ่นเหนือ (Kam Mueang Edge TTS)
npm run test:dialect

# 5. ทดสอบการรักษาความปลอดภัยของเส้นทาง (Security Routes & Access Control)
npm run test:security
```

---

## 📡 REST API Reference สำหรับการเชื่อมต่อภายนอก (Integrations)

### 1. ตรวจสอบ LINE User ID สำหรับ AI Agent / n8n
```http
POST /api/v1/n8n/verify-line-user
Content-Type: application/json
X-API-Key: <YOUR_N8N_API_KEY>

{
  "line_user_id": "<TARGET_LINE_USER_ID>"
}
```

### 2. ซิงค์ข้อมูลกับระบบ Google Sheets CMS
```http
POST /api/sheets-cms/sync-all
Content-Type: application/json
X-API-Key: <YOUR_API_KEY>
```
*(การตั้งค่า Spreadsheet ID และการจับคู่ตาราง สามารถกำหนดได้ผ่านหน้าเว็บพอร์ทัล Settings > Integrations หรือ Environment Variables)*

---

## 📂 โครงสร้างโปรเจกต์ (Project Structure)

```
PR4Fang_AI/
├── data/                              # ไดเรกทอรีจัดเก็บ SQLite Database และ Cache
│   └── pr4fang.db                     # SQLite Database File (WAL Mode)
├── docs/                              # เอกสารคู่มือ, แผนภาพสถาปัตยกรรม และภาคผนวก
│   ├── APPENDIX_TECHNICAL_DOCUMENTATION.md
│   ├── USER_JOURNEY_PR4FANG_AI_DRAFT1.md
│   ├── appendix-gallery.html
│   ├── schema.dbml
│   └── images/appendix/               # ภาพแผนผังระบบสถาปัตยกรรม (SVG)
├── google-apps-script/                # สคริปต์ Google Apps Script สำหรับเชื่อมต่อ Sheets
├── public/                            # ไฟล์ Static Assets, ภาพประกอบ และ Audio Cache
├── scripts/                           # สคริปต์ Seed ฐานข้อมูล และชุดทดสอบระบบอัตโนมัติ
│   ├── seed.js                        # Database Seeding Script (4 ฝ่าย 23 งาน)
│   ├── test-api.js                    # Automated API Test Suite
│   ├── test-dashboard.js              # Dashboard KPI Test Suite
│   ├── test-knowledge.js              # RAG Knowledge Retrieval Test Suite
│   ├── test-dialect-voice.js          # Edge TTS Dialect Voice Test Suite
│   └── test-security-routes.js        # Security & Authentication Route Test Suite
├── src/
│   ├── app/                           # Next.js App Router (Pages & API Routes)
│   │   ├── api/                       # REST API Endpoints (Auth, Robot, RAG, LINE, CMS)
│   │   ├── (auth)/                    # login, forgot-password, reset-password
│   │   ├── dashboard/                 # ภาพรวมระบบและตัวชี้วัดหลัก
│   │   ├── robot/ & robot-reception/  # ส่วนแสดงผลสำหรับหุ่นยนต์ต้อนรับอัจฉริยะ (Kiosk)
│   │   ├── playground/                # ห้องทดสอบหุ่นยนต์และ AI Engine
│   │   ├── knowledge/                 # คลังองค์ความรู้ดิจิทัล (CRUD, Categories, History)
│   │   ├── line-oa/                   # การจัดการ LINE Official Account และ Rich Menu
│   │   ├── analytics/                 # รายงานสถิติและผลการวิเคราะห์
│   │   ├── sheets-cms/                # ตัวจัดการเชื่อมต่อ Google Sheets CMS
│   │   ├── users/ & profile/          # จัดการข้อมูลและสิทธิ์ผู้ใช้งาน (RBAC)
│   │   ├── audit-logs/                # บันทึกประวัติการเข้าใช้งานและกิจกรรมในระบบ
│   │   ├── settings/                  # การตั้งค่าระบบ, ฝ่ายงาน และความปลอดภัย
│   │   └── docs/                      # หน้านำเสนอเอกสารประกอบและสถาปัตยกรรมระบบ
│   ├── components/                    # UI Components (Material Design 3 Palette)
│   ├── lib/                           # Core Libraries & Services (db, rag-engine, tts, line, auth)
│   └── types/                         # TypeScript Type Definitions
├── supabase/                          # สคริปต์ Migration & Seed สำหรับ Supabase Cloud DB
├── n8n-workflow-pr4fang-ai.json       # เทมเพลต n8n Workflow พร้อม Import
├── tailwind.config.js                 # การตั้งค่าโทนสี Material Design 3
├── tsconfig.json                      # การตั้งค่า TypeScript
└── README.md
```
