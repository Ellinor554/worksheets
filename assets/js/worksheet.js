/* =====================================================================
   Arbetsblad – motorkoppling och renderare
   ===================================================================== */

/* ── Kapiteldefinitioner (ordning = visningsordning i sidofältet) ── */
const WS_CHAPTERS = [
  { id: 'taluppfattning', name: 'Taluppfattning' },
  { id: 'brak',           name: 'Bråk och procent' },
  { id: 'algebra',        name: 'Algebra' },
  { id: 'geometri',       name: 'Geometri' },
];

/* ── State ── */
let wsChapterId  = 'taluppfattning';
let wsTopicId    = 'uppst-add';
let wsLevel      = 1;
let wsCount      = 12;
let wsCols       = 3;
let wsShowFacit  = false;
let wsShowHeader = true;

/* ── Initiering ── */
document.addEventListener('DOMContentLoaded', () => {
  const allIds = WS_CHAPTERS.map(c => c.id);
  loadChapters(allIds, () => {
    buildSidebar();
    buildLevelBtns();
    bindControls();
    updateSettingsTitle();
    generate();
  });
});

/* ── Sidofält: accordion med ett kapitel per sektion ── */
function buildSidebar() {
  const nav = document.getElementById('topicNav');
  nav.innerHTML = '';

  for (const ch of WS_CHAPTERS) {
    const chData = CHAPTERS[ch.id];
    if (!chData) continue;

    /* Kapitelhuvud */
    const header = document.createElement('button');
    const isOpen = ch.id === wsChapterId;
    header.className = 'ch-header' + (isOpen ? ' open' : '');
    header.dataset.chId = ch.id;
    header.innerHTML =
      `<span class="ch-name">${ch.name}</span>` +
      `<span class="ch-count">${chData.topics.length}</span>` +
      `<span class="ch-arrow"></span>`;
    header.addEventListener('click', () => openChapter(ch.id));

    /* Topicslista */
    const list = document.createElement('div');
    list.className = 'ch-topics' + (isOpen ? '' : ' ch-hidden');
    list.dataset.chId = ch.id;

    for (const T of chData.topics) {
      const btn = document.createElement('button');
      const isActive = ch.id === wsChapterId && T.id === wsTopicId;
      btn.className = 'topic-btn' + (isActive ? ' active' : '');
      btn.dataset.chId = ch.id;
      btn.dataset.topicId = T.id;
      btn.innerHTML =
        `<span class="topic-icon" style="background:${T.cl||'#eee'};color:${T.c||'#333'}">${T.icon || '·'}</span>` +
        `<span>${T.name}</span>`;
      btn.addEventListener('click', () => selectTopic(ch.id, T.id));
      list.appendChild(btn);
    }

    nav.appendChild(header);
    nav.appendChild(list);
  }
}

/* Öppna ett kapitel (accordion – stänger de övriga) */
function openChapter(chId) {
  document.querySelectorAll('.ch-header').forEach(h => {
    const open = h.dataset.chId === chId;
    h.classList.toggle('open', open);
  });
  document.querySelectorAll('.ch-topics').forEach(l => {
    l.classList.toggle('ch-hidden', l.dataset.chId !== chId);
  });
}

/* ── Nivåknappar ── */
function buildLevelBtns() {
  useChapter(wsChapterId);
  const T = TOPIC[wsTopicId];
  const container = document.getElementById('levelBtns');
  container.innerHTML = '';
  if (!T || !T.lv || T.lv.length <= 1) return;

  const names = T.levels?.names || [];
  T.lv.forEach((_, i) => {
    const label = names[i] || `Nivå ${i + 1}`;
    const btn = document.createElement('button');
    btn.className = 'btn-opt' + (i + 1 === wsLevel ? ' active' : '');
    btn.dataset.val = String(i + 1);
    btn.textContent = label;
    btn.title = label;
    btn.addEventListener('click', () => {
      wsLevel = i + 1;
      container.querySelectorAll('.btn-opt').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      generate();
    });
    container.appendChild(btn);
  });
}

/* ── Koppla UI-kontroller ── */
function bindControls() {
  document.getElementById('countSelect').addEventListener('change', e => {
    wsCount = parseInt(e.target.value);
    generate();
  });

  document.getElementById('facitToggle').addEventListener('change', e => {
    wsShowFacit = e.target.checked;
    generate();
  });

  document.getElementById('headerToggle').addEventListener('change', e => {
    wsShowHeader = e.target.checked;
    generate();
  });

  document.getElementById('regenerate').addEventListener('click', generate);
  document.getElementById('printBtn').addEventListener('click', () => window.print());

  document.querySelectorAll('#colBtns .btn-opt').forEach(btn => {
    btn.addEventListener('click', () => {
      wsCols = parseInt(btn.dataset.val);
      document.querySelectorAll('#colBtns .btn-opt').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      generate();
    });
  });
}

/* ── Byt topic ── */
function selectTopic(chId, topicId) {
  const chChanged = chId !== wsChapterId;
  wsChapterId = chId;
  wsTopicId   = topicId;
  wsLevel     = 1;

  if (chChanged) openChapter(chId);

  document.querySelectorAll('.topic-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.chId === chId && b.dataset.topicId === topicId);
  });

  updateSettingsTitle();
  buildLevelBtns();
  generate();
}

function updateSettingsTitle() {
  useChapter(wsChapterId);
  const T = TOPIC[wsTopicId];
  document.querySelector('.settings-title').textContent = T?.name || wsTopicId;
}

/* ── Generera uppgifter ── */
function generate() {
  useChapter(wsChapterId);
  const T = TOPIC[wsTopicId];
  if (!T) return;

  const lv = T.lv || [[() => ({q: T.name, type:'num', ans: 0, show:'–'})]];
  const G  = lv[Math.min(wsLevel - 1, lv.length - 1)];
  if (!G || !G.length) return;

  const tasks = [];
  let lastGen = null;
  for (let i = 0; i < wsCount; i++) {
    let g;
    do { g = pick(G); } while (G.length > 1 && g === lastGen);
    lastGen = g;
    try {
      tasks.push(taskToWorksheetItem(g(), i + 1));
    } catch(e) {
      console.warn('Generator misslyckades:', e);
    }
  }

  renderPage(tasks, T);
}

/* ── Adapter: engine-uppgift → utskriftsformat ── */
function taskToWorksheetItem(task, num) {
  const printQ = (task.q || '')
    .replace(
      /<td[^>]*>\s*<input class="cell-ans"[^>]*>\s*<\/td>/g,
      '<td style="padding:2px 8px;border:1px solid #ccc;font-size:16px;min-width:28px">&nbsp;</td>'
    );

  const answer = task.show != null
    ? String(task.show).replace(/<[^>]+>/g, '')
    : typeof task.ans === 'number'
      ? String(task.ans).replace('.', ',')
      : Array.isArray(task.ans)
        ? String(task.ans[0])
        : String(task.ans ?? '');

  return { num, html: printQ, answer };
}

/* ── Rendera A4-sida ── */
function renderPage(items, T) {
  const levelNames = T?.levels?.names || [];
  const levelName  = levelNames[wsLevel - 1] || (T?.lv?.length > 1 ? `Nivå ${wsLevel}` : '');
  const chName     = WS_CHAPTERS.find(c => c.id === wsChapterId)?.name || '';

  let html = `<div class="ws-page" style="--cols:${wsCols}">`;

  if (wsShowHeader) {
    html += `
<div class="ws-header">
  <div class="ws-title">
    <span class="ws-ch">${esc(chName)}</span>
    <h1>${esc(T?.name || '')}</h1>
    ${levelName ? `<span class="ws-sub">${esc(levelName)}</span>` : ''}
  </div>
  <div class="ws-namerow">
    Namn:&nbsp;<span class="ws-nameline"></span>
    &nbsp;&nbsp;Datum:&nbsp;<span class="ws-dateline"></span>
  </div>
</div>`;
  }

  html += `<div class="ws-grid">`;
  for (const item of items) {
    html += `<div class="ws-task"><div class="ws-num">${item.num}.</div>${item.html}</div>`;
  }
  html += `</div>`;

  if (wsShowFacit) {
    html += `<div class="ws-facit"><h3>Facit</h3><ol class="facit-list">`;
    for (const item of items) {
      html += `<li>${esc(item.answer)}</li>`;
    }
    html += `</ol></div>`;
  }

  html += `</div>`;
  document.getElementById('pages').innerHTML = html;
}

// esc() är definierad globalt i engine.js
