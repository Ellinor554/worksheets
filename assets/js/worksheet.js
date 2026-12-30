/* =====================================================================
   Arbetsblad – motorkoppling och renderare
   ===================================================================== */

/* ── Instruktioner per ämne (visas en gång ovanför uppgiftsrutan) ── */
const WS_TOPIC_INSTRUCTIONS = {
  /* taluppfattning */
  'uppst-add':  { label: 'Beräkna',                      strip: true },
  'uppst-sub':  { label: 'Beräkna',                      strip: true },
  'uppst-mul':  { label: 'Beräkna',                      strip: true },
  'mul10':      { label: 'Beräkna',                      strip: true },
  'div10':      { label: 'Beräkna',                      strip: true },
  'huvud':      { label: 'Beräkna',                      strip: true },
  /* algebra */
  'num':        { label: 'Beräkna värdet av uttrycket',  strip: true },
  'ekv':        { label: 'Lös ekvationen',               strip: true },
  'forenk':     { label: 'Förenkla uttrycket',           strip: true },
  /* bråk */
  'forkorta':   { label: 'Förkorta bråket',              strip: true },
  'forlanga':   { label: 'Förläng bråket',               strip: true },
  'addsub':     { label: 'Beräkna',                      strip: true },
};

/* ── Standardinställningar per ämne (cols + count) ── */
const WS_TOPIC_DEFAULTS = {
  /* ämnen med SVG-bilder eller långa textuppgifter behöver färre kolumner */
  'grundtal': { cols: 2, count: 8 },
  'negativa': { cols: 2, count: 8 },
  /* bråk */
  'grund':    { cols: 2, count: 6 },
  'delantal': { cols: 2, count: 8 },
  'sannol':   { cols: 2, count: 6 },
  /* algebra */
  'alg':      { cols: 2, count: 8 },
  'monster':  { cols: 2, count: 6 },
  'prop':     { cols: 2, count: 8 },
  /* geometri */
  'figurer':  { cols: 2, count: 8 },
  'vinklar':  { cols: 2, count: 6 },
  'omkrets':  { cols: 2, count: 8 },
  'area':     { cols: 2, count: 8 },
  'volym':    { cols: 2, count: 6 },
};

/* ── Kapiteldefinitioner ── */
const WS_CHAPTERS = [
  { id: 'taluppfattning', name: 'Taluppfattning' },
  { id: 'brak',           name: 'Bråk och procent' },
  { id: 'algebra',        name: 'Algebra' },
  { id: 'geometri',       name: 'Geometri' },
];

/*
 * Topics som är dolda tills en print-specifik generator är klar.
 * Anledning:
 *   koord   – saknar lv-array, kraschar
 *   jamfora – 2,7 KB SVG, för stor för kolumnlayout
 *   blandat – 5 KB med 5 SVG:er
 *   procent – 9 KB 100-rutors-SVG
 */
const WS_HIDDEN_TOPICS = new Set(['koord', 'jamfora', 'blandat', 'procent']);

/* ── State: arbetsblad ── */
let wsChapterId   = 'taluppfattning';
let wsTopicId     = 'uppst-add';
let wsLevel       = 1;
let wsCount       = 12;
let wsCols        = 3;
let wsShowFacit   = false;
let wsShowHeader  = true;
let wsCurrentItems = [];   // senaste genererade uppgifter (för snapshot)

/* ── State: häfte ── */
let wsBooklet        = [];   // [{id, title, html, answers}]
let wsBookletCounter = 0;
let wsCoverEnabled   = false;
let wsCoverTitle     = '';
let wsBookletFacit   = false;
let wsPrintBooklet   = false;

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

/* ── Sidofält: accordion ── */
function buildSidebar() {
  const nav = document.getElementById('topicNav');
  nav.innerHTML = '';

  for (const ch of WS_CHAPTERS) {
    const chData = CHAPTERS[ch.id];
    if (!chData) continue;

    const isOpen = ch.id === wsChapterId;

    const header = document.createElement('button');
    header.className = 'ch-header' + (isOpen ? ' open' : '');
    header.dataset.chId = ch.id;
    header.innerHTML =
      `<span class="ch-name">${ch.name}</span>` +
      `<span class="ch-count">${chData.topics.length}</span>` +
      `<span class="ch-arrow"></span>`;
    header.addEventListener('click', () => openChapter(ch.id));

    const list = document.createElement('div');
    list.className = 'ch-topics' + (isOpen ? '' : ' ch-hidden');
    list.dataset.chId = ch.id;

    for (const T of chData.topics) {
      if (WS_HIDDEN_TOPICS.has(T.id)) continue;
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

function openChapter(chId) {
  document.querySelectorAll('.ch-header').forEach(h =>
    h.classList.toggle('open', h.dataset.chId === chId));
  document.querySelectorAll('.ch-topics').forEach(l =>
    l.classList.toggle('ch-hidden', l.dataset.chId !== chId));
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

/* ── UI-kontroller ── */
function bindControls() {
  document.getElementById('countSelect').addEventListener('change', e => {
    wsCount = parseInt(e.target.value); generate();
  });
  document.getElementById('facitToggle').addEventListener('change', e => {
    wsShowFacit = e.target.checked; generate();
  });
  document.getElementById('headerToggle').addEventListener('change', e => {
    wsShowHeader = e.target.checked; generate();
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

  /* Häfte */
  document.getElementById('addToBookletBtn').addEventListener('click', addToBooklet);
  document.getElementById('printBookletBtn').addEventListener('click', printBooklet);
  document.getElementById('clearBookletBtn').addEventListener('click', clearBooklet);

  document.getElementById('coverToggle').addEventListener('change', e => {
    wsCoverEnabled = e.target.checked;
    document.getElementById('coverTitleRow').style.display = wsCoverEnabled ? 'block' : 'none';
    renderAllPages();
  });
  document.getElementById('coverTitleInput').addEventListener('input', e => {
    wsCoverTitle = e.target.value;
    renderAllPages();
  });
  document.getElementById('bookletFacitToggle').addEventListener('change', e => {
    wsBookletFacit = e.target.checked;
  });
}

/* ── Byt topic ── */
function selectTopic(chId, topicId) {
  const chChanged = chId !== wsChapterId;
  wsChapterId = chId;
  wsTopicId   = topicId;
  wsLevel     = 1;

  /* Tillämpa ämnesspecifika standardvärden om de finns */
  const defaults = WS_TOPIC_DEFAULTS[topicId];
  if (defaults) {
    if (defaults.cols !== undefined) {
      wsCols = defaults.cols;
      document.querySelectorAll('#colBtns .btn-opt').forEach(b =>
        b.classList.toggle('active', parseInt(b.dataset.val) === wsCols));
    }
    if (defaults.count !== undefined) {
      wsCount = defaults.count;
      const sel = document.getElementById('countSelect');
      if (sel) sel.value = String(defaults.count);
    }
  } else {
    /* Återställ till standardvärden för ämnen utan specifika defaults */
    wsCols  = 3;
    wsCount = 12;
    document.querySelectorAll('#colBtns .btn-opt').forEach(b =>
      b.classList.toggle('active', parseInt(b.dataset.val) === 3));
    const sel = document.getElementById('countSelect');
    if (sel) sel.value = '12';
  }

  if (chChanged) openChapter(chId);
  document.querySelectorAll('.topic-btn').forEach(b =>
    b.classList.toggle('active', b.dataset.chId === chId && b.dataset.topicId === topicId));

  updateSettingsTitle();
  buildLevelBtns();
  generate();
}

function updateSettingsTitle() {
  useChapter(wsChapterId);
  document.querySelector('.settings-title').textContent = TOPIC[wsTopicId]?.name || wsTopicId;
}

/* ── Generera uppgifter ── */
function generate() {
  useChapter(wsChapterId);
  const T = TOPIC[wsTopicId];
  if (!T) return;

  const lv = T.lv || [[() => ({ q: T.name, type: 'num', ans: 0, show: '–' })]];
  const G  = lv[Math.min(wsLevel - 1, lv.length - 1)];
  if (!G || !G.length) return;

  const items = [];
  let lastGen = null;
  for (let i = 0; i < wsCount; i++) {
    let g;
    do { g = pick(G); } while (G.length > 1 && g === lastGen);
    lastGen = g;
    try { items.push(taskToWorksheetItem(g(), i + 1)); }
    catch(e) { console.warn('Generator misslyckades:', e); }
  }

  wsCurrentItems = items;
  renderAllPages();
}

/* ── Adapter: engine-uppgift → utskriftsformat ── */
function taskToWorksheetItem(task, num) {
  let printQ = (task.q || '')
    /* cells-typ: byt ut inmatningsfält mot tomma celler */
    .replace(
      /<td[^>]*>\s*<input class="cell-ans"[^>]*>\s*<\/td>/g,
      '<td style="padding:2px 8px;border:1px solid #ccc;font-size:16px;min-width:28px">&nbsp;</td>'
    )
    /* ta bort ev. vanliga input-fält */
    .replace(/<input(?!.*class="cell-ans")[^>]*>/g, '');

  /* Ta bort fast instruktionsprefix och avslutande formathint */
  const topicInfo = WS_TOPIC_INSTRUCTIONS[wsTopicId];
  if (topicInfo?.strip) {
    printQ = printQ.replace(/^[^<]+/, '');      // ta bort prefix ("Beräkna: " etc.)
    printQ = printQ.replace(/>([^<]+)$/, '>');  // ta bort avslutande textrad ("Skriv t.ex.")
    /* Ersätt ? i bråktäljare/nämnare med visuell blank */
    printQ = printQ.replace(/<span>\?<\/span>/g,
      '<span class="ws-frac-q"></span>');
  }

  /* Lägg till inline svarslinje för allt utom kolumntabeller */
  if (task.type !== 'cells') {
    printQ += '<span class="ws-ans-line"></span>';
  }

  const answer = task.show != null
    ? String(task.show).replace(/<[^>]+>/g, '')
    : typeof task.ans === 'number'
      ? String(task.ans).replace('.', ',')
      : Array.isArray(task.ans) ? String(task.ans[0]) : String(task.ans ?? '');

  return { num, html: printQ, answer, cells: task.type === 'cells' };
}

/* ── Bygg en A4-sidas HTML ── */
function buildPageHTML(items, title, subTitle, cssClass) {
  let html = `<div class="ws-page ${cssClass || ''}" style="--cols:${wsCols}">`;

  if (wsShowHeader) {
    html += `
<div class="ws-header">
  <div class="ws-title">
    <span class="ws-ch">${esc(WS_CHAPTERS.find(c => c.id === wsChapterId)?.name || '')}</span>
    <h1>${esc(title)}</h1>
    ${subTitle ? `<span class="ws-sub">${esc(subTitle)}</span>` : ''}
  </div>
  <div class="ws-namerow">
    Namn:&nbsp;<span class="ws-nameline"></span>
    &nbsp;&nbsp;Datum:&nbsp;<span class="ws-dateline"></span>
  </div>
</div>`;
  }

  const topicInfo = WS_TOPIC_INSTRUCTIONS[wsTopicId];
  if (topicInfo) {
    html += `<div class="ws-instruction">${esc(topicInfo.label)}</div>`;
  }

  html += `<div class="ws-grid">`;
  for (const item of items) {
    const centered = item.cells ? ' ws-task-centered' : '';
    html += `<div class="ws-task${centered}"><div class="ws-num">${item.num}.</div>${item.html}</div>`;
  }
  html += `</div>`;

  if (wsShowFacit) {
    html += buildInlineFacit(items);
  }

  html += `</div>`;
  return html;
}

function buildInlineFacit(items) {
  let html = `<div class="ws-facit"><h3>Facit</h3><ol class="facit-list">`;
  for (const item of items) html += `<li>${esc(item.answer)}</li>`;
  return html + `</ol></div>`;
}

/* ── Rendera alla sidor i förhandsgranskningen ── */
function renderAllPages() {
  useChapter(wsChapterId);
  const T = TOPIC[wsTopicId];
  const levelNames = T?.levels?.names || [];
  const levelName  = levelNames[wsLevel - 1] || (T?.lv?.length > 1 ? `Nivå ${wsLevel}` : '');

  let html = '';

  /* Omslag */
  if (wsCoverEnabled) html += buildCoverHTML();

  /* Häftessidor (snapshot) */
  for (const page of wsBooklet) {
    html += page.html;
  }

  /* Utkastsidan (alltid sist, döljs vid häftesutskrift) */
  html += buildPageHTML(wsCurrentItems, T?.name || '', levelName, 'ws-draft');

  document.getElementById('pages').innerHTML = html;
}

/* ── Omslag ── */
function buildCoverHTML() {
  const title = wsCoverTitle.trim() || 'Matematik – Arbetsblad';
  const today = new Date().toLocaleDateString('sv-SE');
  return `<div class="ws-page ws-cover">
  <div class="cover-body">
    <div class="cover-kicker">Matematik Åk 4–6 · Lgr22</div>
    <h1 class="cover-title">${esc(title)}</h1>
    <div class="cover-fields">
      <div class="cover-field">
        <span class="cover-field-label">Namn</span>
        <span class="cover-field-line"></span>
      </div>
      <div class="cover-field">
        <span class="cover-field-label">Klass</span>
        <span class="cover-field-line"></span>
      </div>
      <div class="cover-field">
        <span class="cover-field-label">Datum</span>
        <span class="cover-field-line" style="width:32mm"></span>
      </div>
    </div>
  </div>
  <div class="cover-footer">${today}</div>
</div>`;
}

/* ── Häfte: lägg till ── */
function addToBooklet() {
  if (!wsCurrentItems.length) return;
  useChapter(wsChapterId);
  const T = TOPIC[wsTopicId];
  const levelNames = T?.levels?.names || [];
  const levelName  = levelNames[wsLevel - 1] || (T?.lv?.length > 1 ? `Nivå ${wsLevel}` : '');
  const title      = T?.name || wsTopicId;

  wsBookletCounter++;
  const id = wsBookletCounter;

  /* Spara snapshot-HTML med booklet-klass istället för draft */
  const pageHtml = buildPageHTML(wsCurrentItems, title, levelName, 'ws-booklet-page');

  wsBooklet.push({
    id,
    title: levelName ? `${title} – ${levelName}` : title,
    html: pageHtml,
    answers: wsCurrentItems.map(it => it.answer),
  });

  renderBookletList();
  renderAllPages();
  generate();   /* generera nytt utkast direkt */
}

/* ── Häfte: ta bort ── */
function removeFromBooklet(id) {
  wsBooklet = wsBooklet.filter(p => p.id !== id);
  renderBookletList();
  renderAllPages();
}

/* ── Häfte: rensa ── */
function clearBooklet() {
  if (!wsBooklet.length) return;
  if (!confirm('Rensa alla sidor i häftet?')) return;
  wsBooklet = [];
  wsBookletCounter = 0;
  renderBookletList();
  renderAllPages();
}

/* ── Häfte: lista i inställningspanelen ── */
function renderBookletList() {
  const list   = document.getElementById('bookletList');
  const count  = document.getElementById('bookletCount');
  const printB = document.getElementById('printBookletBtn');

  const n = wsBooklet.length;
  count.textContent = `${n} ${n === 1 ? 'sida' : 'sidor'}`;
  printB.disabled = n === 0;

  if (!n) {
    list.innerHTML = '<p class="booklet-empty">Inga sidor tillagda ännu.</p>';
    return;
  }

  list.innerHTML = wsBooklet.map(p => `
    <div class="booklet-item">
      <span class="booklet-item-title">${esc(p.title)}</span>
      <button class="booklet-item-remove" onclick="removeFromBooklet(${p.id})" title="Ta bort">✕</button>
    </div>`).join('');
}

/* ── Häfte: skriv ut ── */
function printBooklet() {
  wsPrintBooklet = true;
  window.print();
}

/* ── Facit-sida vid utskrift ── */
window.addEventListener('beforeprint', () => {
  const showFacit = wsPrintBooklet
    ? wsBookletFacit
    : document.getElementById('facitToggle').checked;

  /* Bygg facit-sida om vi ska ha med den */
  const facitContainer = document.getElementById('facitPages');
  if (showFacit && wsPrintBooklet && wsBooklet.length) {
    facitContainer.innerHTML = buildFacitPageHTML(wsBooklet);
    facitContainer.classList.add('facit-visible');
  }

  if (wsPrintBooklet) document.body.classList.add('printing-booklet');
});

window.addEventListener('afterprint', () => {
  document.body.classList.remove('printing-booklet');
  document.getElementById('facitPages').classList.remove('facit-visible');
  document.getElementById('facitPages').innerHTML = '';
  wsPrintBooklet = false;
});

/* ── Bygg facit-sida (lärardel) ── */
function buildFacitPageHTML(pages) {
  const today = new Date().toLocaleDateString('sv-SE');
  const PER_PAGE = 5;
  let out = '';

  for (let i = 0; i < pages.length; i += PER_PAGE) {
    const chunk = pages.slice(i, i + PER_PAGE);
    let body = '';
    chunk.forEach((page, ci) => {
      if (!page.answers.length) return;
      const pageNum = i + ci + 1;
      const items = page.answers
        .map((a, j) => `<span class="facit-item"><b>${j+1}.</b> ${esc(a)}</span>`)
        .join('');
      body += `<div class="facit-block">
        <div class="facit-block-title">Sida ${pageNum}: ${esc(page.title)}</div>
        <div class="facit-items">${items}</div>
      </div>`;
    });
    if (!body) continue;
    out += `<div class="ws-page ws-facit-page">
      <div class="facit-page-header">
        <h2>Facit – Lärardel</h2>
        <span>${today}</span>
      </div>
      ${body}
    </div>`;
  }
  return out;
}

// esc() är definierad globalt i engine.js
