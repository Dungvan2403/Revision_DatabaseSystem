import { highlightSQL } from './sql-highlight.js';

const TYPE_LABELS = {
  single_choice: { title: 'Trắc nghiệm 1 đáp án', hint: 'Chọn một phương án đúng nhất' },
  multi_select: { title: 'Chọn nhiều đáp án', hint: 'Chọn tất cả đáp án đúng rồi bấm Kiểm tra' },
  true_false: { title: 'Đúng / Sai', hint: 'Chọn Đúng hoặc Sai' },
  matching: { title: 'Ghép cặp', hint: 'Kéo thả để nối cột trái với cột phải (hoặc click cặp); chuột phải vào dây/ô để hủy nối' },
  short_answer: { title: 'Điền khuyết / Trả lời ngắn', hint: 'Nhập câu trả lời rồi nhấn Enter hoặc Kiểm tra' }
};

const DIFF_LABELS = { easy: 'Dễ', medium: 'Trung bình', hard: 'Khó' };
const CAT_LABELS = { theory: 'Lý thuyết', exercise: 'Bài tập' };

const state = {
  chapters: [],
  currentChapterId: null,
  allQuestions: [],
  filteredQuestions: [],
  currentIndex: 0,
  filter: 'all',
  shuffled: false,
  // Per-chapter saved attempts: { [questionId]: { userAnswer, isCorrect } }
  attempts: {},
  // Draft selections before clicking "Kiểm tra đáp án" (multi_select, matching, short_answer)
  draftMulti: new Set(),
  draftMatching: {},
  activeMatchLeft: null
};

const el = {
  chapterList: document.getElementById('chapterList'),
  questionCounter: document.getElementById('questionCounter'),
  questionBadge: document.getElementById('questionBadge'),
  questionTopic: document.getElementById('questionTopic'),
  questionText: document.getElementById('questionText'),
  questionCodeWrap: document.getElementById('questionCodeWrap'),
  questionImages: document.getElementById('questionImages'),
  answerTypeTitle: document.getElementById('answerTypeTitle'),
  answerHint: document.getElementById('answerHint'),
  answerContainer: document.getElementById('answerContainer'),
  submitBar: document.getElementById('submitBar'),
  submitAnswerBtn: document.getElementById('submitAnswerBtn'),
  scoreText: document.getElementById('scoreText'),
  prevBtn: document.getElementById('prevBtn'),
  nextBtn: document.getElementById('nextBtn'),
  shuffleBtn: document.getElementById('shuffleBtn'),
  resetProgressBtn: document.getElementById('resetProgressBtn'),
  themeToggleBtn: document.getElementById('themeToggleBtn'),
  themeIconSun: document.getElementById('themeIconSun'),
  themeIconMoon: document.getElementById('themeIconMoon'),
  explanationBar: document.getElementById('explanationBar'),
  explanationEmpty: document.getElementById('explanationEmpty'),
  explanationContent: document.getElementById('explanationContent'),
  resultPill: document.getElementById('resultPill'),
  correctAnswerText: document.getElementById('correctAnswerText'),
  slideRefBadge: document.getElementById('slideRefBadge'),
  explanationText: document.getElementById('explanationText'),
  trapNoteBox: document.getElementById('trapNoteBox'),
  trapNoteText: document.getElementById('trapNoteText'),
  lightbox: document.getElementById('lightbox'),
  lightboxImg: document.getElementById('lightboxImg'),
  lightboxCaption: document.getElementById('lightboxCaption'),
  lightboxClose: document.getElementById('lightboxClose')
};

function storageKey(chapterId) {
  return `co2013_quiz_attempts_${chapterId}`;
}

function loadAttempts(chapterId) {
  try {
    const raw = localStorage.getItem(storageKey(chapterId));
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveAttempts() {
  if (!state.currentChapterId) return;
  try {
    localStorage.setItem(storageKey(state.currentChapterId), JSON.stringify(state.attempts));
  } catch {
    // Ignore storage quota errors
  }
}

const SESSION_KEY = 'co2013_quiz_session';

function loadSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveSession() {
  if (!state.currentChapterId) return;
  try {
    localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({
        chapterId: state.currentChapterId,
        filter: state.filter,
        currentIndex: state.currentIndex
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('co2013_quiz_theme', theme);
  const isDark = theme === 'dark';
  el.themeIconSun.classList.toggle('icon-hidden', !isDark);
  el.themeIconMoon.classList.toggle('icon-hidden', isDark);
}

function openLightbox(src, alt, caption) {
  el.lightboxImg.src = src;
  el.lightboxImg.alt = alt || '';
  el.lightboxCaption.textContent = caption || alt || '';
  el.lightbox.classList.remove('hidden');
}

function closeLightbox() {
  el.lightbox.classList.add('hidden');
  el.lightboxImg.src = '';
}

function normalizeImageSrc(src) {
  if (!src) return '';
  return src.startsWith('/') || src.startsWith('http') ? src : `/${src}`;
}

function zoomSvg() {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line><line x1="11" y1="8" x2="11" y2="14"></line><line x1="8" y1="11" x2="14" y2="11"></line></svg>`;
}

function renderChapterRail() {
  el.chapterList.innerHTML = '';
  for (const ch of state.chapters) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chapter-btn';
    btn.textContent = ch.shortCode;
    const isReady = ch.status === 'ready';
    btn.disabled = !isReady;
    btn.title = isReady ? `${ch.title} (${ch.questionCount} câu)` : `${ch.title} — Chưa có dữ liệu`;
    btn.setAttribute('aria-label', btn.title);
    if (ch.id === state.currentChapterId) {
      btn.classList.add('active');
      btn.setAttribute('aria-current', 'page');
    }
    if (isReady) {
      btn.addEventListener('click', () => loadChapter(ch.id));
    }
    el.chapterList.appendChild(btn);
  }
}

async function loadChapter(chapterId, restoredIndex = 0) {
  state.currentChapterId = chapterId;
  renderChapterRail();
  el.questionBadge.textContent = 'Đang tải...';

  try {
    const res = await fetch(`/api/chapters/${encodeURIComponent(chapterId)}`);
    if (!res.ok) throw new Error('Không thể tải chương');
    const data = await res.json();
    state.allQuestions = data.questions || [];
    state.attempts = loadAttempts(chapterId);
    state.shuffled = false;
    el.shuffleBtn.classList.remove('active');
    applyFilter(state.filter, restoredIndex);
  } catch (err) {
    el.questionText.textContent = `Lỗi tải dữ liệu chương ${chapterId}: ${err.message}`;
  }
}

function applyFilter(filterName, targetIndex = 0) {
  state.filter = filterName;
  document.querySelectorAll('.filter-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.filter === filterName);
  });

  let list = state.allQuestions.slice();
  if (filterName !== 'all') {
    list = list.filter((q) => q.category === filterName);
  }
  if (state.shuffled) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
  }
  state.filteredQuestions = list;
  const maxIdx = Math.max(0, list.length - 1);
  state.currentIndex = Math.min(Math.max(0, Number(targetIndex) || 0), maxIdx);
  saveSession();
  resetDraft();
  renderCurrentQuestion();
}

function resetDraft() {
  state.draftMulti = new Set();
  state.draftMatching = {};
  state.activeMatchLeft = null;
}

function updateScorePill() {
  const entries = Object.values(state.attempts);
  const correct = entries.filter((a) => a.isCorrect).length;
  el.scoreText.textContent = `${correct} / ${entries.length}`;
}

function formatCorrectAnswer(q) {
  if (q.type === 'single_choice') {
    return `Đáp án đúng: ${String(q.answer).toUpperCase()}`;
  }
  if (q.type === 'multi_select') {
    return `Đáp án đúng: ${q.answer.map((id) => id.toUpperCase()).join(', ')}`;
  }
  if (q.type === 'true_false') {
    return `Đáp án đúng: ${q.answer ? 'Đúng' : 'Sai'}`;
  }
  if (q.type === 'matching') {
    const pairs = Object.entries(q.answer).map(([l, r]) => `${l} → ${r}`);
    return `Đáp án đúng: ${pairs.join(' · ')}`;
  }
  if (q.type === 'short_answer') {
    return `Đáp án chấp nhận: ${q.answer.accepted[0]}`;
  }
  return '';
}

function renderExplanationBar(q, attempt) {
  el.explanationBar.classList.remove('state-correct', 'state-wrong');
  if (!attempt) {
    el.explanationEmpty.classList.remove('hidden');
    el.explanationContent.classList.add('hidden');
    return;
  }

  el.explanationEmpty.classList.add('hidden');
  el.explanationContent.classList.remove('hidden');
  el.explanationBar.classList.add(attempt.isCorrect ? 'state-correct' : 'state-wrong');

  el.resultPill.textContent = attempt.isCorrect ? 'Chính xác' : 'Chưa chính xác';
  el.resultPill.className = `result-pill ${attempt.isCorrect ? 'is-correct' : 'is-wrong'}`;
  el.correctAnswerText.textContent = formatCorrectAnswer(q);
  el.slideRefBadge.textContent = q.explanation?.slideRef || '';
  el.explanationText.textContent = q.explanation?.text || '';

  if (q.explanation?.trapNote) {
    el.trapNoteText.textContent = q.explanation.trapNote;
    el.trapNoteBox.classList.remove('hidden');
  } else {
    el.trapNoteBox.classList.add('hidden');
  }
}

function renderCurrentQuestion() {
  updateScorePill();
  const total = state.filteredQuestions.length;
  if (total === 0) {
    el.questionCounter.textContent = 'Câu 0 / 0';
    el.questionText.textContent = 'Không có câu hỏi nào khớp bộ lọc hiện tại.';
    el.answerContainer.innerHTML = '';
    el.submitBar.classList.add('hidden');
    renderExplanationBar(null, null);
    return;
  }

  const q = state.filteredQuestions[state.currentIndex];
  const attempt = state.attempts[q.id] || null;

  el.questionCounter.textContent = `Câu ${state.currentIndex + 1} / ${total}`;
  el.questionBadge.textContent = `${CAT_LABELS[q.category] || q.category} · ${DIFF_LABELS[q.difficulty] || q.difficulty}`;
  el.prevBtn.disabled = state.currentIndex === 0;
  el.nextBtn.disabled = state.currentIndex === total - 1;

  // Question Box
  el.questionTopic.textContent = `${q.id} — ${q.topic}`;
  el.questionText.textContent = q.prompt.text;

  if (q.prompt.code && q.prompt.code.content) {
    el.questionCodeWrap.innerHTML = `<pre class="sql-pre"><code>${highlightSQL(q.prompt.code.content)}</code></pre>`;
    el.questionCodeWrap.classList.remove('hidden');
  } else {
    el.questionCodeWrap.innerHTML = '';
    el.questionCodeWrap.classList.add('hidden');
  }

  el.questionImages.innerHTML = '';
  if (q.prompt.images && q.prompt.images.length > 0) {
    for (const img of q.prompt.images) {
      const src = normalizeImageSrc(img.src);
      const fig = document.createElement('figure');
      fig.className = 'img-figure';
      fig.innerHTML = `
        <span class="zoom-badge">${zoomSvg()}</span>
        <img src="${src}" alt="${img.alt || ''}" loading="lazy" />
        ${img.caption ? `<figcaption class="img-caption">${img.caption}</figcaption>` : ''}
      `;
      fig.addEventListener('click', () => openLightbox(src, img.alt, img.caption));
      el.questionImages.appendChild(fig);
    }
    el.questionImages.classList.remove('hidden');
  } else {
    el.questionImages.classList.add('hidden');
  }

  // Answer Box
  const typeMeta = TYPE_LABELS[q.type] || { title: 'Đáp án', hint: '' };
  el.answerTypeTitle.textContent = typeMeta.title;
  el.answerHint.textContent = typeMeta.hint;
  el.answerContainer.innerHTML = '';

  if (q.type === 'single_choice') {
    el.submitBar.classList.add('hidden');
    renderSingleChoice(q, attempt);
  } else if (q.type === 'multi_select') {
    el.submitBar.classList.toggle('hidden', Boolean(attempt));
    renderMultiSelect(q, attempt);
  } else if (q.type === 'true_false') {
    el.submitBar.classList.add('hidden');
    renderTrueFalse(q, attempt);
  } else if (q.type === 'matching') {
    el.submitBar.classList.toggle('hidden', Boolean(attempt));
    renderMatching(q, attempt);
  } else if (q.type === 'short_answer') {
    el.submitBar.classList.toggle('hidden', Boolean(attempt));
    renderShortAnswer(q, attempt);
  }

  renderExplanationBar(q, attempt);
}

function createOptionBoxContent(opt) {
  const main = document.createElement('div');
  main.className = 'option-main';

  if (opt.text) {
    const textDiv = document.createElement('div');
    textDiv.className = 'option-text';
    textDiv.textContent = opt.text;
    main.appendChild(textDiv);
  }

  if (opt.code && opt.code.content) {
    const pre = document.createElement('pre');
    pre.className = 'option-code';
    pre.innerHTML = `<code>${highlightSQL(opt.code.content)}</code>`;
    main.appendChild(pre);
  }

  if (opt.image && opt.image.src) {
    const src = normalizeImageSrc(opt.image.src);
    const wrap = document.createElement('div');
    wrap.className = 'option-img-wrap';
    wrap.innerHTML = `<img src="${src}" alt="${opt.image.alt || ''}" loading="lazy" />`;

    const zoomBtn = document.createElement('button');
    zoomBtn.type = 'button';
    zoomBtn.className = 'option-zoom-btn';
    zoomBtn.title = 'Phóng to ảnh đáp án';
    zoomBtn.setAttribute('aria-label', 'Phóng to ảnh đáp án');
    zoomBtn.innerHTML = zoomSvg();
    zoomBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openLightbox(src, opt.image.alt, opt.text);
    });
    wrap.appendChild(zoomBtn);
    main.appendChild(wrap);
  }

  return main;
}

function renderSingleChoice(q, attempt) {
  q.options.forEach((opt) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'option-box';
    if (attempt) {
      btn.classList.add('locked');
      if (opt.id === q.answer) btn.classList.add('correct');
      else if (opt.id === attempt.userAnswer) btn.classList.add('wrong');
    }

    const key = document.createElement('span');
    key.className = 'option-key';
    key.textContent = opt.id.toUpperCase();
    btn.appendChild(key);
    btn.appendChild(createOptionBoxContent(opt));

    if (!attempt) {
      btn.addEventListener('click', () => {
        state.attempts[q.id] = {
          userAnswer: opt.id,
          isCorrect: opt.id === q.answer
        };
        saveAttempts();
        renderCurrentQuestion();
      });
    }
    el.answerContainer.appendChild(btn);
  });
}

function renderMultiSelect(q, attempt) {
  const correctSet = new Set(q.answer);
  const userSet = attempt ? new Set(attempt.userAnswer) : state.draftMulti;

  q.options.forEach((opt) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'option-box';

    if (attempt) {
      btn.classList.add('locked');
      if (correctSet.has(opt.id)) btn.classList.add('correct');
      else if (userSet.has(opt.id)) btn.classList.add('wrong');
    } else if (userSet.has(opt.id)) {
      btn.classList.add('selected');
    }

    const key = document.createElement('span');
    key.className = 'option-key';
    key.textContent = opt.id.toUpperCase();
    btn.appendChild(key);
    btn.appendChild(createOptionBoxContent(opt));

    if (!attempt) {
      btn.addEventListener('click', () => {
        if (state.draftMulti.has(opt.id)) state.draftMulti.delete(opt.id);
        else state.draftMulti.add(opt.id);
        renderCurrentQuestion();
      });
    }
    el.answerContainer.appendChild(btn);
  });

  el.submitAnswerBtn.disabled = state.draftMulti.size === 0;
}

function renderTrueFalse(q, attempt) {
  const grid = document.createElement('div');
  grid.className = 'tf-grid';
  const choices = [
    { val: true, label: 'Đúng', key: 'Đ' },
    { val: false, label: 'Sai', key: 'S' }
  ];

  choices.forEach((c) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'option-box';
    if (attempt) {
      btn.classList.add('locked');
      if (c.val === q.answer) btn.classList.add('correct');
      else if (c.val === attempt.userAnswer) btn.classList.add('wrong');
    }
    btn.innerHTML = `<span class="option-key">${c.key}</span><span class="option-text">${c.label}</span>`;
    if (!attempt) {
      btn.addEventListener('click', () => {
        state.attempts[q.id] = {
          userAnswer: c.val,
          isCorrect: c.val === q.answer
        };
        saveAttempts();
        renderCurrentQuestion();
      });
    }
    grid.appendChild(btn);
  });

  el.answerContainer.appendChild(grid);
}

let activeMatchingRedraw = null;

function createCurvePath(x1, y1, x2, y2) {
  const dx = Math.max(24, Math.abs(x2 - x1) * 0.45);
  const c1x = x1 <= x2 ? x1 + dx : x1 - dx;
  const c2x = x1 <= x2 ? x2 - dx : x2 + dx;
  return `M ${x1} ${y1} C ${c1x} ${y1}, ${c2x} ${y2}, ${x2} ${y2}`;
}

function getPortCenter(stageEl, itemEl) {
  const stageRect = stageEl.getBoundingClientRect();
  const port = itemEl.querySelector('.match-port');
  const rect = (port || itemEl).getBoundingClientRect();
  return {
    x: rect.left + rect.width / 2 - stageRect.left,
    y: rect.top + rect.height / 2 - stageRect.top
  };
}

function connectMatchPair(leftId, rightId) {
  for (const k of Object.keys(state.draftMatching)) {
    if (state.draftMatching[k] === rightId) delete state.draftMatching[k];
  }
  state.draftMatching[leftId] = rightId;
  state.activeMatchLeft = null;
}

function disconnectMatchPair(leftId) {
  if (state.draftMatching[leftId]) {
    delete state.draftMatching[leftId];
    renderCurrentQuestion();
  }
}

function renderMatching(q, attempt) {
  const pairs = attempt ? attempt.userAnswer : state.draftMatching;
  const stage = document.createElement('div');
  stage.className = 'matching-stage';

  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('class', 'matching-svg');
  stage.appendChild(svg);

  const grid = document.createElement('div');
  grid.className = 'matching-grid';

  const leftCol = document.createElement('div');
  leftCol.className = 'matching-col';
  leftCol.innerHTML = '<div class="matching-col-title">Cột trái</div>';

  const rightCol = document.createElement('div');
  rightCol.className = 'matching-col';
  rightCol.innerHTML = '<div class="matching-col-title">Cột phải</div>';

  const leftEls = new Map();
  const rightEls = new Map();

  function startDrag(e, side, itemId, sourceEl) {
    if (attempt || e.button !== 0) return;
    const startX = e.clientX;
    const startY = e.clientY;
    let moved = false;
    let previewPath = null;
    let hoveredTarget = null;

    const onMove = (ev) => {
      const dist = Math.hypot(ev.clientX - startX, ev.clientY - startY);
      if (!moved && dist > 5) {
        moved = true;
        previewPath = document.createElementNS(svgNS, 'path');
        previewPath.setAttribute('class', 'match-line preview');
        svg.appendChild(previewPath);
      }
      if (!moved) return;

      const stageRect = stage.getBoundingClientRect();
      const startPt = getPortCenter(stage, sourceEl);
      const curX = ev.clientX - stageRect.left;
      const curY = ev.clientY - stageRect.top;
      previewPath.setAttribute('d', createCurvePath(startPt.x, startPt.y, curX, curY));

      const hitEl = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.match-item');
      if (hoveredTarget && hoveredTarget !== hitEl) {
        hoveredTarget.classList.remove('drop-target');
        hoveredTarget = null;
      }
      if (hitEl && hitEl.dataset.side !== side) {
        hoveredTarget = hitEl;
        hoveredTarget.classList.add('drop-target');
      }
    };

    const onUp = (ev) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (previewPath) previewPath.remove();
      if (hoveredTarget) hoveredTarget.classList.remove('drop-target');

      if (moved) {
        sourceEl.dataset.justDragged = '1';
        const hitEl = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.match-item');
        if (hitEl && hitEl.dataset.side !== side) {
          const leftId = side === 'left' ? itemId : hitEl.dataset.id;
          const rightId = side === 'right' ? itemId : hitEl.dataset.id;
          connectMatchPair(leftId, rightId);
          renderCurrentQuestion();
        }
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  q.leftItems.forEach((item) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'match-item';
    btn.dataset.side = 'left';
    btn.dataset.id = item.id;
    const pairedRight = pairs[item.id];

    if (attempt) {
      btn.classList.add('locked');
      btn.classList.add(pairedRight === q.answer[item.id] ? 'correct' : 'wrong');
    } else {
      if (state.activeMatchLeft === item.id) btn.classList.add('active-left');
      else if (pairedRight) btn.classList.add('paired');
      btn.title = pairedRight ? 'Kéo để nối lại · Chuột phải để hủy đường nối' : 'Kéo sang cột phải hoặc click để nối';
    }

    btn.innerHTML = `<span class="pair-tag">${item.id}</span><span>${item.text}</span><span class="match-port" aria-hidden="true"></span>`;

    if (!attempt) {
      btn.addEventListener('pointerdown', (e) => startDrag(e, 'left', item.id, btn));
      btn.addEventListener('click', () => {
        if (btn.dataset.justDragged === '1') {
          delete btn.dataset.justDragged;
          return;
        }
        state.activeMatchLeft = state.activeMatchLeft === item.id ? null : item.id;
        renderCurrentQuestion();
      });
      btn.addEventListener('contextmenu', (e) => {
        if (state.draftMatching[item.id]) {
          e.preventDefault();
          disconnectMatchPair(item.id);
        }
      });
    }
    leftEls.set(item.id, btn);
    leftCol.appendChild(btn);
  });

  q.rightItems.forEach((item) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'match-item';
    btn.dataset.side = 'right';
    btn.dataset.id = item.id;
    const matchedLeft = Object.keys(pairs).find((k) => pairs[k] === item.id);

    if (attempt) {
      btn.classList.add('locked');
      const expectedLeft = Object.keys(q.answer).find((k) => q.answer[k] === item.id);
      btn.classList.add(matchedLeft === expectedLeft ? 'correct' : 'wrong');
    } else {
      if (matchedLeft) btn.classList.add('paired');
      btn.title = matchedLeft ? 'Kéo để nối lại · Chuột phải để hủy đường nối' : 'Thả dây nối vào đây hoặc click để ghép';
    }

    btn.innerHTML = `<span class="match-port" aria-hidden="true"></span><span class="pair-tag">${item.id}</span><span>${item.text}</span>`;

    if (!attempt) {
      btn.addEventListener('pointerdown', (e) => startDrag(e, 'right', item.id, btn));
      btn.addEventListener('click', () => {
        if (btn.dataset.justDragged === '1') {
          delete btn.dataset.justDragged;
          return;
        }
        if (!state.activeMatchLeft) return;
        connectMatchPair(state.activeMatchLeft, item.id);
        renderCurrentQuestion();
      });
      btn.addEventListener('contextmenu', (e) => {
        const ownerLeft = Object.keys(state.draftMatching).find((k) => state.draftMatching[k] === item.id);
        if (ownerLeft) {
          e.preventDefault();
          disconnectMatchPair(ownerLeft);
        }
      });
    }
    rightEls.set(item.id, btn);
    rightCol.appendChild(btn);
  });

  grid.appendChild(leftCol);
  grid.appendChild(rightCol);
  stage.appendChild(grid);
  el.answerContainer.appendChild(stage);

  function drawLines() {
    svg.innerHTML = '';
    for (const [lId, rId] of Object.entries(pairs)) {
      const lEl = leftEls.get(lId);
      const rEl = rightEls.get(rId);
      if (!lEl || !rEl) continue;

      const p1 = getPortCenter(stage, lEl);
      const p2 = getPortCenter(stage, rEl);
      const d = createCurvePath(p1.x, p1.y, p2.x, p2.y);

      const g = document.createElementNS(svgNS, 'g');
      g.setAttribute('class', 'match-line-group');

      const line = document.createElementNS(svgNS, 'path');
      const statusCls = attempt ? (rId === q.answer[lId] ? ' correct locked' : ' wrong locked') : '';
      line.setAttribute('class', `match-line${statusCls}`);
      line.setAttribute('d', d);
      g.appendChild(line);

      if (!attempt) {
        const hit = document.createElementNS(svgNS, 'path');
        hit.setAttribute('class', 'match-hit');
        hit.setAttribute('d', d);
        const title = document.createElementNS(svgNS, 'title');
        title.textContent = 'Nhấp chuột phải để hủy đường nối';
        hit.appendChild(title);
        hit.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          disconnectMatchPair(lId);
        });
        g.appendChild(hit);
      }
      svg.appendChild(g);
    }
  }

  activeMatchingRedraw = drawLines;
  requestAnimationFrame(drawLines);

  const allPaired = q.leftItems.every((l) => Boolean(state.draftMatching[l.id]));
  el.submitAnswerBtn.disabled = !allPaired;
}

window.addEventListener('resize', () => {
  if (activeMatchingRedraw) activeMatchingRedraw();
});

function renderShortAnswer(q, attempt) {
  const wrap = document.createElement('div');
  wrap.className = 'short-answer-wrap';

  const label = document.createElement('label');
  label.className = 'short-answer-label';
  label.htmlFor = 'shortAnswerInput';
  label.textContent = 'Nhập câu trả lời của bạn:';

  const input = document.createElement('input');
  input.id = 'shortAnswerInput';
  input.type = 'text';
  input.className = 'short-answer-input';
  input.placeholder = 'Ví dụ: DROP CONSTRAINT hoặc 9 ...';
  input.autocomplete = 'off';

  if (attempt) {
    input.value = attempt.userAnswer;
    input.disabled = true;
    input.classList.add(attempt.isCorrect ? 'correct' : 'wrong');
  } else {
    input.addEventListener('input', () => {
      el.submitAnswerBtn.disabled = input.value.trim().length === 0;
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && input.value.trim().length > 0) {
        submitCurrentDraft();
      }
    });
    el.submitAnswerBtn.disabled = true;
  }

  wrap.appendChild(label);
  wrap.appendChild(input);
  el.answerContainer.appendChild(wrap);
  if (!attempt) setTimeout(() => input.focus(), 30);
}

function submitCurrentDraft() {
  const q = state.filteredQuestions[state.currentIndex];
  if (!q || state.attempts[q.id]) return;

  if (q.type === 'multi_select') {
    const userArr = Array.from(state.draftMulti).sort();
    const expectedArr = [...q.answer].sort();
    const isCorrect =
      userArr.length === expectedArr.length &&
      userArr.every((v, idx) => v === expectedArr[idx]);
    state.attempts[q.id] = { userAnswer: userArr, isCorrect };
  } else if (q.type === 'matching') {
    const userPairs = { ...state.draftMatching };
    const isCorrect = q.leftItems.every((l) => userPairs[l.id] === q.answer[l.id]);
    state.attempts[q.id] = { userAnswer: userPairs, isCorrect };
  } else if (q.type === 'short_answer') {
    const input = document.getElementById('shortAnswerInput');
    const raw = (input?.value || '').trim();
    if (!raw) return;
    const norm = (s) => s.trim().replace(/\s+/g, ' ');
    const accepted = q.answer.accepted || [];
    const caseSensitive = Boolean(q.answer.caseSensitive);
    const isCorrect = accepted.some((acc) =>
      caseSensitive ? norm(raw) === norm(acc) : norm(raw).toLowerCase() === norm(acc).toLowerCase()
    );
    state.attempts[q.id] = { userAnswer: raw, isCorrect };
  }

  saveAttempts();
  resetDraft();
  renderCurrentQuestion();
}

function goPrev() {
  if (state.currentIndex > 0) {
    state.currentIndex -= 1;
    saveSession();
    resetDraft();
    renderCurrentQuestion();
  }
}

function goNext() {
  if (state.currentIndex < state.filteredQuestions.length - 1) {
    state.currentIndex += 1;
    saveSession();
    resetDraft();
    renderCurrentQuestion();
  }
}

// Event Listeners
el.prevBtn.addEventListener('click', goPrev);
el.nextBtn.addEventListener('click', goNext);
el.submitAnswerBtn.addEventListener('click', submitCurrentDraft);

document.querySelectorAll('.filter-btn').forEach((btn) => {
  btn.addEventListener('click', () => applyFilter(btn.dataset.filter));
});

el.shuffleBtn.addEventListener('click', () => {
  state.shuffled = !state.shuffled;
  el.shuffleBtn.classList.toggle('active', state.shuffled);
  applyFilter(state.filter);
});

el.resetProgressBtn.addEventListener('click', () => {
  if (!state.currentChapterId) return;
  if (!window.confirm('Xóa toàn bộ tiến độ làm bài của chương này để làm lại từ đầu?')) return;
  state.attempts = {};
  state.currentIndex = 0;
  saveAttempts();
  saveSession();
  resetDraft();
  renderCurrentQuestion();
});

el.themeToggleBtn.addEventListener('click', () => {
  const curr = document.documentElement.getAttribute('data-theme') || 'light';
  applyTheme(curr === 'dark' ? 'light' : 'dark');
});

el.lightboxClose.addEventListener('click', closeLightbox);
el.lightbox.addEventListener('click', (e) => {
  if (e.target === el.lightbox) closeLightbox();
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !el.lightbox.classList.contains('hidden')) {
    closeLightbox();
    return;
  }
  if (document.activeElement && document.activeElement.tagName === 'INPUT') return;

  if (e.key === 'ArrowLeft') goPrev();
  else if (e.key === 'ArrowRight') goNext();
  else if (/^[1-6]$/.test(e.key)) {
    const q = state.filteredQuestions[state.currentIndex];
    if (q && q.type === 'single_choice' && !state.attempts[q.id]) {
      const idx = Number(e.key) - 1;
      const opt = q.options[idx];
      if (opt) {
        state.attempts[q.id] = { userAnswer: opt.id, isCorrect: opt.id === q.answer };
        saveAttempts();
        renderCurrentQuestion();
      }
    }
  }
});

// Bootstrap
async function init() {
  const savedTheme = localStorage.getItem('co2013_quiz_theme') || 'light';
  applyTheme(savedTheme);
  const savedSession = loadSession();

  try {
    const res = await fetch('/api/chapters');
    if (!res.ok) throw new Error('Không thể kết nối Backend /api/chapters');
    const data = await res.json();
    state.chapters = data.chapters || [];
    renderChapterRail();

    const savedChapter = state.chapters.find(
      (c) => c.id === savedSession.chapterId && c.status === 'ready'
    );
    const targetChapter = savedChapter || state.chapters.find((c) => c.status === 'ready');
    if (targetChapter) {
      if (['all', 'theory', 'exercise'].includes(savedSession.filter)) {
        state.filter = savedSession.filter;
      }
      const startIndex = savedChapter ? savedSession.currentIndex : 0;
      await loadChapter(targetChapter.id, startIndex);
    }
  } catch (err) {
    el.questionText.textContent = `Lỗi khởi tạo ứng dụng: ${err.message}`;
  }
}

init();
