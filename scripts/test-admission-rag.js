const Database = require('better-sqlite3');
const path = require('path');
const assert = require('assert');

const dbPath = path.join(__dirname, '..', 'data', 'pr4fang.db');
const db = new Database(dbPath);

console.log('🧪 Testing Admission & Core Topics Knowledge Retrieval in pr4fang.db...\n');

const testQueries = [
  'สมัครเรียนตรงไหนครับ',
  'สมัครเรียนตรงไหนเจ้า',
  'สมัครเรียนต้องเตรียมเอกสารอะไรบ้างครับ',
  'ค่าเทอม ปวช ปวส กี่บาท',
  'ปฏิทินกิจกรรมภาคเรียนที่ 2 มีอะไรบ้าง',
  'แบบฟอร์มใบสมัครเข้าเรียน',
  'ขั้นตอนการขอใบรับรองผลการเรียน'
];

for (const q of testQueries) {
  console.log(`\n========================================`);
  console.log(`🔍 Test Query: "${q}"`);
  
  // Test search logic on SQLite
  const items = db.prepare(`
    SELECT knowledge_id, title, tags, summary, substr(content, 1, 200) as preview
    FROM knowledge_items
    WHERE status = 'published' AND ai_retrieval_enabled = 1
  `).all();

  // Test keyword matching
  const qLow = q.toLowerCase();
  const matched = items.map(item => {
    let score = 0;
    const titleLow = (item.title || '').toLowerCase();
    const tagsLow = (item.tags || '').toLowerCase();
    const contentLow = (item.summary || '').toLowerCase() + ' ' + (item.preview || '').toLowerCase();

    if (qLow.includes('สมัคร') && (titleLow.includes('สมัคร') || tagsLow.includes('สมัคร'))) score += 100;
    if (qLow.includes('ตรงไหน') && (titleLow.includes('ตรงไหน') || tagsLow.includes('ตรงไหน') || contentLow.includes('ตรงไหน'))) score += 80;
    if (qLow.includes('เอกสาร') && (titleLow.includes('เอกสาร') || tagsLow.includes('เอกสาร') || contentLow.includes('เอกสาร'))) score += 80;
    if (qLow.includes('ค่าเทอม') && (titleLow.includes('ค่า') || tagsLow.includes('ค่าเทอม'))) score += 100;
    if (qLow.includes('ปฏิทิน') && (titleLow.includes('ปฏิทิน') || tagsLow.includes('ปฏิทิน'))) score += 100;
    if (qLow.includes('แบบฟอร์ม') && (titleLow.includes('แบบฟอร์ม') || tagsLow.includes('แบบฟอร์ม'))) score += 100;
    if (qLow.includes('ใบรับรอง') && (titleLow.includes('ใบรับรอง') || tagsLow.includes('ใบรับรอง'))) score += 100;

    return { id: item.knowledge_id, title: item.title, score };
  }).filter(i => i.score > 0).sort((a, b) => b.score - a.score);

  console.log(`Matched Top Items:`);
  matched.slice(0, 3).forEach((m, idx) => {
    console.log(`  #${idx + 1} [Score: ${m.score}] (${m.id}) ${m.title}`);
  });
}

console.log('\n✅ Knowledge Base search test complete!');
