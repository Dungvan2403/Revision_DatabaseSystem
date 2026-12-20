'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const QUIZ_BANK_DIR = path.resolve(__dirname, '..', 'quiz-bank');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon'
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-cache'
  });
  res.end(body);
}

function sendError(res, statusCode, message) {
  sendJson(res, statusCode, { error: message });
}

function extractShortCode(chapterId) {
  const match = String(chapterId).match(/^([0-9]+[A-Za-z]?)/);
  return match ? match[1].toUpperCase() : String(chapterId).slice(0, 3).toUpperCase();
}

function safeResolve(baseDir, relativePath) {
  const cleaned = relativePath.replace(/^[/\\]+/, '');
  const resolved = path.resolve(baseDir, cleaned);
  if (!resolved.startsWith(baseDir + path.sep) && resolved !== baseDir) {
    return null;
  }
  return resolved;
}

function serveFile(res, filePath) {
  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': ext === '.png' || ext === '.svg' ? 'public, max-age=3600' : 'no-cache'
    });
    fs.createReadStream(filePath).pipe(res);
  });
}

const COURSE_ORDER = [
  '1_DatabaseSystem_Overview',
  '2A_EntityRelationshipModel',
  '2B_EERD',
  '3A_RelationalDataModelAndRelationalMapping',
  '3B_RelationaAlgebra',
  '4A_SQL',
  '4B_AdvancedSQL',
  '5_Normalization',
  '6_DataStorageIndexingStructures',
  '7_DatabaseSecurity'
];

function chapterSortIndex(id) {
  const idx = COURSE_ORDER.indexOf(id);
  return idx === -1 ? COURSE_ORDER.length : idx;
}

function handleChaptersApi(res) {
  const indexPath = path.join(QUIZ_BANK_DIR, 'index.json');
  fs.readFile(indexPath, 'utf-8', (err, raw) => {
    if (err) {
      sendError(res, 500, 'Không thể đọc quiz-bank/index.json');
      return;
    }
    try {
      const indexData = JSON.parse(raw);
      const ready = (indexData.chapters || []).map((ch) => ({
        id: ch.id,
        shortCode: extractShortCode(ch.id),
        title: ch.title,
        status: ch.status || 'ready',
        questionCount: ch.questionCount || 0
      }));
      const readyIds = new Set(ready.map((c) => c.id));
      const planned = (indexData.plannedChapters || [])
        .filter((id) => !readyIds.has(id))
        .map((id) => ({
          id,
          shortCode: extractShortCode(id),
          title: id.replace(/_/g, ' '),
          status: 'planned',
          questionCount: 0
        }));

      const ordered = [...ready, ...planned].sort(
        (a, b) => chapterSortIndex(a.id) - chapterSortIndex(b.id)
      );

      sendJson(res, 200, {
        course: indexData.course || 'CO2013',
        chapters: ordered
      });
    } catch (parseErr) {
      sendError(res, 500, 'Dữ liệu quiz-bank/index.json không hợp lệ');
    }
  });
}

function handleSingleChapterApi(res, chapterId) {
  if (!/^[A-Za-z0-9_-]+$/.test(chapterId)) {
    sendError(res, 400, 'Mã chương không hợp lệ');
    return;
  }
  const filePath = safeResolve(path.join(QUIZ_BANK_DIR, 'data'), `${chapterId}.json`);
  if (!filePath) {
    sendError(res, 400, 'Đường dẫn không hợp lệ');
    return;
  }
  fs.readFile(filePath, 'utf-8', (err, raw) => {
    if (err) {
      sendError(res, 404, `Không tìm thấy dữ liệu cho chương ${chapterId}`);
      return;
    }
    try {
      const data = JSON.parse(raw);
      sendJson(res, 200, data);
    } catch (parseErr) {
      sendError(res, 500, `Tệp dữ liệu chương ${chapterId} bị lỗi JSON`);
    }
  });
}

const server = http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendError(res, 405, 'Method Not Allowed');
    return;
  }

  const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(reqUrl.pathname);

  if (pathname === '/api/chapters') {
    handleChaptersApi(res);
    return;
  }

  if (pathname.startsWith('/api/chapters/')) {
    const chapterId = pathname.slice('/api/chapters/'.length);
    handleSingleChapterApi(res, chapterId);
    return;
  }

  if (pathname.startsWith('/assets/')) {
    const assetRel = pathname.slice('/assets/'.length);
    const assetPath = safeResolve(path.join(QUIZ_BANK_DIR, 'assets'), assetRel);
    if (!assetPath) {
      sendError(res, 403, 'Forbidden');
      return;
    }
    serveFile(res, assetPath);
    return;
  }

  const staticRel = pathname === '/' ? 'index.html' : pathname;
  const staticPath = safeResolve(PUBLIC_DIR, staticRel);
  if (!staticPath) {
    sendError(res, 403, 'Forbidden');
    return;
  }
  serveFile(res, staticPath);
});

server.listen(PORT, () => {
  console.log(`CO2013 Quiz Web đang chạy tại http://localhost:${PORT}`);
  console.log(`Kết nối ngân hàng câu hỏi: ${QUIZ_BANK_DIR}`);
});
