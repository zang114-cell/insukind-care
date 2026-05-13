const express = require('express');
const fs      = require('fs');
const path    = require('path');
const https   = require('https');

const app  = express();
const PORT = process.env.PORT || 3000;

const GAS_URL = process.env.GAS_URL || '';

// ── 미들웨어 (모든 Content-Type 처리) ─────────────
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.text({ type: '*/*' }));        // ← no-cors 대비 raw text 파싱
app.use(express.static(path.join(__dirname, 'public')));

// CORS 허용 (same-origin 및 외부 모두)
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});

// ── 메인 페이지 ───────────────────────────────────
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ── 상담 신청 API ─────────────────────────────────
app.post('/submit', async (req, res) => {

  // body가 문자열로 올 수도 있음 (no-cors 모드)
  let parsed = req.body;
  if (typeof parsed === 'string') {
    try { parsed = JSON.parse(parsed); } catch(e) { parsed = {}; }
  }
  if (!parsed || typeof parsed !== 'object') parsed = {};

  const data = {
    name:     parsed.name     || '',
    tel:      parsed.tel      || '',
    age:      parsed.age      || '',
    gender:   parsed.gender   || '',
    type:     parsed.type     || '',
    submitAt: parsed.submitAt || new Date().toLocaleString('ko-KR', {timeZone:'Asia/Seoul'}),
    savedAt:  new Date().toLocaleString('ko-KR', {timeZone:'Asia/Seoul'})
  };

  console.log(`✅ 신청: ${data.name} / ${data.tel} / ${data.age}세 / ${data.gender} / ${data.type}`);

  // 1. 로컬 JSON 백업
  const backupFile = path.join(__dirname, 'submissions.json');
  let list = [];
  try {
    if (fs.existsSync(backupFile)) list = JSON.parse(fs.readFileSync(backupFile, 'utf8'));
  } catch(e) {}
  list.push(data);
  try { fs.writeFileSync(backupFile, JSON.stringify(list, null, 2), 'utf8'); } catch(e) {}

  // 2. Google Sheets 전송
  if (GAS_URL) {
    forwardToSheets(data).catch(e => console.warn('Sheets 전송 실패:', e.message));
  }

  res.json({ success: true });
});

// ── 신청 목록 조회 (관리자) ───────────────────────
app.get('/admin/submissions', (req, res) => {
  if (req.query.pw !== (process.env.ADMIN_PW || 'insukind2026')) {
    return res.status(401).json({ error: '인증 실패' });
  }
  const f = path.join(__dirname, 'submissions.json');
  const list = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : [];
  res.json({ count: list.length, data: list });
});

// ── Google Sheets 전송 ────────────────────────────
function forwardToSheets(data) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(data);
    const url  = new URL(GAS_URL);
    const opts = {
      hostname: url.hostname,
      path: url.pathname + url.search,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body)
      }
    };
    const req = https.request(opts, r => {
      let raw = '';
      r.on('data', c => raw += c);
      r.on('end', () => { console.log('Sheets 응답:', raw); resolve(raw); });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

// ── 서버 시작 ─────────────────────────────────────
app.listen(PORT, () => {
  console.log(`🚀 보험카인드 서버: http://localhost:${PORT}`);
  console.log(`📋 신청 목록: http://localhost:${PORT}/admin/submissions?pw=insukind2026`);
});
