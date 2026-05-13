const express = require('express');
const fs      = require('fs');
const path    = require('path');
const https   = require('https');

const app  = express();
const PORT = process.env.PORT || 3000;

// Google Apps Script URL (환경변수 or 하드코딩)
const GAS_URL = process.env.GAS_URL ||
  'https://script.google.com/macros/s/AKfycbz5Uti0dufREyMd8sIbpWHIcyfGF4KQRg7VsJ0jR-9q5uL2Cx00vrjaLIQ9QxF3OMMrpg/exec';

// ── 미들웨어 ──────────────────────────────────────
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ── 메인 페이지 ───────────────────────────────────
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ── 상담 신청 API ─────────────────────────────────
app.post('/submit', async (req, res) => {
  const data = {
    ...req.body,
    savedAt: new Date().toLocaleString('ko-KR', {timeZone: 'Asia/Seoul'})
  };

  // 1. 로컬 JSON 백업 (서버에 저장)
  const backupFile = path.join(__dirname, 'submissions.json');
  let list = [];
  try {
    if (fs.existsSync(backupFile)) {
      list = JSON.parse(fs.readFileSync(backupFile, 'utf8'));
    }
  } catch(e) {}
  list.push(data);
  fs.writeFileSync(backupFile, JSON.stringify(list, null, 2), 'utf8');

  console.log(`✅ 신청 저장: ${data.name} / ${data.tel} / ${data.age}세 ${data.gender} / ${data.type}`);

  // 2. Google Sheets 전송 (Apps Script 경유)
  forwardToSheets(data).catch(e => console.warn('Sheets 전송 실패 (무시됨):', e.message));

  res.json({ success: true, message: '상담 신청이 완료되었습니다.' });
});

// ── 신청 목록 조회 (관리자용) ─────────────────────
app.get('/admin/submissions', (req, res) => {
  const pw = req.query.pw;
  if (pw !== (process.env.ADMIN_PW || 'insukind2026')) {
    return res.status(401).json({ error: '인증 실패' });
  }
  const backupFile = path.join(__dirname, 'submissions.json');
  let list = [];
  if (fs.existsSync(backupFile)) {
    list = JSON.parse(fs.readFileSync(backupFile, 'utf8'));
  }
  res.json({ count: list.length, data: list });
});

// ── Google Sheets 전송 함수 ───────────────────────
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
    const req = https.request(opts, res => {
      let raw = '';
      res.on('data', c => raw += c);
      res.on('end', () => resolve(raw));
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

// ── 서버 시작 ─────────────────────────────────────
app.listen(PORT, () => {
  console.log(`🚀 보험카인드 서버 실행 중: http://localhost:${PORT}`);
  console.log(`📋 신청 목록: http://localhost:${PORT}/admin/submissions?pw=insukind2026`);
});
