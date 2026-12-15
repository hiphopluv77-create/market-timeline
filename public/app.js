// 자본시장 타임라인 — 화면 로직 (빌드 도구 없음)
const DATA_URL = 'data/news.json';
const REFRESH_URL = 'api/refresh';
const CHUNK = 80; // 한 번에 그리는 스토리 수
const MAJOR_MIN = 3; // '주요' = 3개 이상 매체가 다룬 스토리

const $ = (s, el = document) => el.querySelector(s);
const store = {
  get(k, d) {
    try {
      const v = localStorage.getItem('mt:' + k);
      return v == null ? d : JSON.parse(v);
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem('mt:' + k, JSON.stringify(v));
    } catch {}
  },
};

const state = {
  data: null,
  etag: null,
  cat: store.get('cat', 'all'),
  theme: store.get('theme', null),
  q: '',
  showEn: store.get('showEn', false),
  read: new Set(store.get('read', [])),
  open: new Set(),
  list: [],
  rendered: 0,
  lastKey: '',
  lastDay: '',
  pending: null,
  catMap: new Map(),
  themeMap: new Map(),
};

const el = {
  top: $('#top'),
  bar: $('#bar'),
  status: $('#status'),
  chips: $('#chips'),
  themes: $('#themes'),
  feed: $('#feed'),
  sentinel: $('#sentinel'),
  newPill: $('#newPill'),
  newCount: $('#newCount'),
  searchBox: $('#searchBox'),
  q: $('#q'),
  sheet: $('#sheet'),
  btnRefresh: $('#btnRefresh'),
};

// ── 표시 설정 ──────────────────────────────────────

function applyLook() {
  const mode = store.get('look', 'auto');
  const dark = mode === 'dark' || (mode === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.dataset.size = store.get('size', 'm');
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => (m.content = dark ? '#101216' : '#ffffff'));
}
applyLook();
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyLook);

// ── 유틸 ───────────────────────────────────────────

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pad = (n) => String(n).padStart(2, '0');
const hm = (t) => {
  const d = new Date(t);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const dayKey = (t) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};
const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
function dayLabel(t) {
  const d = new Date(t);
  const today = new Date();
  const y = new Date(today);
  y.setDate(today.getDate() - 1);
  const when = dayKey(t) === dayKey(today) ? '오늘' : dayKey(t) === dayKey(y) ? '어제' : '';
  return { when, text: `${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEK[d.getDay()]})` };
}
function hourLabel(t) {
  const h = new Date(t).getHours();
  return `${h < 12 ? '오전' : '오후'} ${h % 12 === 0 ? 12 : h % 12}시`;
}
function ago(t) {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return '방금';
  if (m < 60) return `${m}분 전`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}시간 전` : `${Math.floor(h / 24)}일 전`;
}
const num = (n) => n.toLocaleString('ko-KR');

// ── 데이터 ─────────────────────────────────────────

async function loadData({ initial = false } = {}) {
  const res = await fetch(DATA_URL, { cache: 'no-cache' });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const data = await res.json();
  if (state.data && data.updatedAt <= state.data.updatedAt) return false;

  if (initial || !state.data) {
    setData(data);
    renderAll();
    return true;
  }

  // 새 데이터: 맨 위에서 보고 있으면 바로 반영, 아니면 알림만
  const known = new Set(state.data.stories.map((s) => s.id));
  const fresh = data.stories.filter((s) => !known.has(s.id) && passes(s));
  const nearTop = scrollY < 120 && !state.open.size && !el.sheet.open;
  if (nearTop) {
    setData(data);
    renderAll({ freshIds: new Set(fresh.map((s) => s.id)) });
  } else if (!fresh.length) {
    // 새 스토리가 없으면 읽던 화면을 흔들지 않고 데이터만 교체
    setData(data);
    renderStatus(data);
  } else {
    state.pending = { data, freshIds: new Set(fresh.map((s) => s.id)) };
    el.newCount.textContent = fresh.length;
    el.newPill.hidden = false;
    renderStatus(data);
  }
  return true;
}

function setData(data) {
  state.data = data;
  state.pending = null;
  el.newPill.hidden = true;
  state.catMap = new Map(data.categories.map((c) => [c.id, c]));
  state.themeMap = new Map(data.themes.map((t) => [t.id, t]));
  if (state.cat !== 'all' && state.cat !== 'top' && !state.catMap.has(state.cat)) state.cat = 'all';
  if (state.theme && !state.themeMap.has(state.theme)) state.theme = null;
}

function applyPending() {
  if (!state.pending) return;
  const { data, freshIds } = state.pending;
  setData(data);
  renderAll({ freshIds });
  scrollTo({ top: 0, behavior: 'smooth' });
}

// ── 필터 ───────────────────────────────────────────

function matchQuery(s, q) {
  if (!q) return true;
  if (s.title.toLowerCase().includes(q) || s.src.toLowerCase().includes(q)) return true;
  return s.rel.some((r) => r.title.toLowerCase().includes(q) || r.src.toLowerCase().includes(q));
}

function passes(s, { ignoreCat = false, ignoreTheme = false } = {}) {
  if (!state.showEn && s.lang === 'en') return false;
  if (!matchQuery(s, state.q)) return false;
  if (!ignoreCat) {
    if (state.cat === 'top' && s.n < MAJOR_MIN) return false;
    if (state.cat !== 'all' && state.cat !== 'top' && !s.cats.includes(state.cat)) return false;
  }
  if (!ignoreTheme && state.theme && !s.themes.includes(state.theme)) return false;
  return true;
}

// ── 렌더링 ─────────────────────────────────────────

function renderAll({ freshIds = null } = {}) {
  renderStatus(state.data);
  renderChips();
  renderFeed({ freshIds });
}

function renderStatus(data) {
  if (!data) return;
  const late = Date.now() - data.updatedAt > (data.intervalMin * 3 + 2) * 60000;
  const next = data.nextAt > Date.now() ? ` · 다음 ${hm(data.nextAt)}` : '';
  el.status.innerHTML = late
    ? `<span class="warn">${hm(data.updatedAt)} 업데이트 (${ago(data.updatedAt)}) · 수집 지연</span>`
    : `${hm(data.updatedAt)} 업데이트 · ${ago(data.updatedAt)}${next}`;
}

function renderChips() {
  const { data } = state;
  const catCount = new Map();
  let all = 0;
  let top = 0;
  for (const s of data.stories) {
    if (!passes(s, { ignoreCat: true })) continue;
    all++;
    if (s.n >= MAJOR_MIN) top++;
    for (const c of s.cats) catCount.set(c, (catCount.get(c) || 0) + 1);
  }
  const chip = (id, label, n, color) =>
    `<button class="chip" data-cat="${id}" aria-pressed="${state.cat === id}" ${color ? `style="--c:${color}"` : ''}>` +
    `${color ? '<span class="dot"></span>' : ''}${esc(label)}<span class="n">${num(n)}</span></button>`;
  let html = chip('all', '전체', all) + chip('top', '주요', top);
  for (const c of data.categories) {
    const n = catCount.get(c.id) || 0;
    if (n || state.cat === c.id) html += chip(c.id, c.name, n, c.color);
  }
  el.chips.innerHTML = html;

  // 테마: 현재 분야 안에서의 개수
  const themeCount = new Map();
  for (const s of data.stories) {
    if (!passes(s, { ignoreTheme: true })) continue;
    for (const t of s.themes) themeCount.set(t, (themeCount.get(t) || 0) + 1);
  }
  const themes = data.themes
    .map((t) => ({ ...t, n: themeCount.get(t.id) || 0 }))
    .filter((t) => t.n || state.theme === t.id)
    .sort((a, b) => b.n - a.n);
  el.themes.innerHTML = themes
    .map((t) => `<button class="chip" data-theme="${t.id}" aria-pressed="${state.theme === t.id}">#${esc(t.name)}<span class="n">${num(t.n)}</span></button>`)
    .join('');
  el.themes.hidden = !themes.length;

  // 선택한 칩이 보이도록
  requestAnimationFrame(() => {
    for (const box of [el.chips, el.themes]) {
      const on = box.querySelector('[aria-pressed="true"]');
      if (on && (on.offsetLeft < box.scrollLeft || on.offsetLeft + on.offsetWidth > box.scrollLeft + box.clientWidth)) {
        box.scrollTo({ left: on.offsetLeft - 12 });
      }
    }
  });
}

function renderFeed({ freshIds = null } = {}) {
  state.list = state.data.stories.filter((s) => passes(s));
  state.rendered = 0;
  state.lastKey = '';
  state.lastDay = '';
  state.freshIds = freshIds;
  el.feed.innerHTML = '';
  if (!state.list.length) {
    el.feed.innerHTML = `<div class="empty"><b>조건에 맞는 뉴스가 없어요</b>${
      state.q ? `‘${esc(state.q)}’ 검색 결과가 없습니다.` : '다른 분야나 테마를 골라 보세요.'
    }<br><button id="btnReset">필터 초기화</button></div>`;
    return;
  }
  appendChunk();
  updateStickyTop();
}

function appendChunk() {
  const end = Math.min(state.rendered + CHUNK, state.list.length);
  let html = '';
  for (let i = state.rendered; i < end; i++) {
    const s = state.list[i];
    const dk = dayKey(s.t);
    if (dk !== state.lastDay) {
      state.lastDay = dk;
      const { when, text } = dayLabel(s.t);
      html += `<h2 class="day">${when ? `<span class="when">${when}</span>` : ''}${text}</h2>`;
    }
    const hk = dk + '-' + new Date(s.t).getHours();
    if (hk !== state.lastKey) {
      state.lastKey = hk;
      const cnt = countHour(i, hk);
      html += `<h3 class="hour">${hourLabel(s.t)}<span class="cnt">${cnt}건</span></h3>`;
    }
    html += itemHtml(s);
  }
  state.rendered = end;
  if (end >= state.list.length) html += `<p class="end">최근 ${state.data.windowHours}시간 뉴스를 모두 봤어요 · ${num(state.list.length)}건</p>`;
  el.feed.insertAdjacentHTML('beforeend', html);
}

function countHour(from, hk) {
  let n = 0;
  for (let i = from; i < state.list.length; i++) {
    const t = state.list[i].t;
    if (dayKey(t) + '-' + new Date(t).getHours() !== hk) break;
    n++;
  }
  return n;
}

function highlight(text) {
  const safe = esc(text);
  if (!state.q) return safe;
  const q = esc(state.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return safe.replace(new RegExp(q, 'gi'), (m) => `<mark>${m}</mark>`);
}

function itemHtml(s) {
  const cats = s.cats.map((id) => state.catMap.get(id)).filter(Boolean);
  const color = cats[0]?.color || '#868e96';
  const open = state.open.has(s.id);
  const cls = ['item'];
  if (state.read.has(s.id)) cls.push('read');
  if (s.n >= MAJOR_MIN) cls.push('major');
  if (open) cls.push('open');
  if (state.freshIds?.has(s.id)) cls.push('fresh');
  const hasMore = s.rel.length > 0 || s.sum;
  const moreLabel = s.n > 1 ? `${s.n}개 매체` : s.rel.length ? `관련 ${s.rel.length}` : '요약';

  return `<article class="${cls.join(' ')}" data-id="${s.id}" style="--c:${color}">
<div class="time">${hm(s.t)}</div>
<div class="body">
<a class="title" href="${esc(s.link)}" target="_blank" rel="noopener noreferrer">${highlight(s.title)}</a>
<div class="meta">
<span class="src">${esc(s.src)}</span>${s.lang === 'en' ? '<span class="lang">EN</span>' : ''}
${cats.map((c) => `<span class="cat" style="--c:${c.color}">${esc(c.name)}</span>`).join('')}
${s.themes.map((t) => `<button class="tag" data-theme="${t}">#${esc(state.themeMap.get(t)?.name || t)}</button>`).join('')}
${hasMore ? `<button class="more${s.n >= MAJOR_MIN ? ' hot' : ''}" aria-expanded="${open}">${moreLabel}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>` : ''}
</div>
${open ? detailHtml(s) : ''}
</div>
</article>`;
}

function detailHtml(s) {
  return `<div class="detail">
${s.sum ? `<p class="sum">${esc(s.sum)}${s.sum.length >= 140 ? '…' : ''}</p>` : ''}
<a class="orig" href="${esc(s.link)}" target="_blank" rel="noopener noreferrer">${esc(s.src)} 원문 보기 →</a>
${
  s.rel.length
    ? `<ul class="rel">${s.rel
        .map(
          (r) =>
            `<li><a href="${esc(r.link)}" target="_blank" rel="noopener noreferrer"><span class="rm">${esc(r.src)} · ${hm(r.t)}</span>${highlight(r.title)}</a></li>`,
        )
        .join('')}</ul>`
    : ''
}
</div>`;
}

function toggleItem(article) {
  const id = article.dataset.id;
  const s = state.data.stories.find((x) => x.id === id);
  if (!s) return;
  const open = !state.open.has(id);
  if (open) state.open.add(id);
  else state.open.delete(id);
  article.classList.toggle('open', open);
  article.querySelector('.more')?.setAttribute('aria-expanded', open);
  const cur = article.querySelector('.detail');
  if (open && !cur) article.querySelector('.body').insertAdjacentHTML('beforeend', detailHtml(s));
  if (!open && cur) cur.remove();
}

function markRead(id) {
  state.read.add(id);
  if (state.read.size > 3000) state.read = new Set([...state.read].slice(-2000));
  store.set('read', [...state.read]);
}

// ── 이벤트 ─────────────────────────────────────────

function setCat(cat) {
  state.cat = cat;
  store.set('cat', cat);
  rerender();
}
function setTheme(theme) {
  state.theme = state.theme === theme ? null : theme;
  store.set('theme', state.theme);
  rerender();
}
function rerender() {
  renderChips();
  renderFeed();
  if (scrollY > 0) scrollTo({ top: 0 });
}

el.chips.addEventListener('click', (e) => {
  const b = e.target.closest('[data-cat]');
  if (b) setCat(b.dataset.cat);
});
el.themes.addEventListener('click', (e) => {
  const b = e.target.closest('[data-theme]');
  if (b) setTheme(b.dataset.theme);
});

el.feed.addEventListener('click', (e) => {
  if (e.target.id === 'btnReset') {
    state.cat = 'all';
    state.theme = null;
    state.q = '';
    el.q.value = '';
    store.set('cat', 'all');
    store.set('theme', null);
    return rerender();
  }
  const article = e.target.closest('.item');
  if (!article) return;
  const link = e.target.closest('a');
  if (link) {
    if (link.classList.contains('title') || link.classList.contains('orig')) {
      markRead(article.dataset.id);
      article.classList.add('read');
    }
    return;
  }
  const tag = e.target.closest('.tag');
  if (tag) return setTheme(tag.dataset.theme);
  if (e.target.closest('.more') || !e.target.closest('.detail')) toggleItem(article);
});

el.newPill.addEventListener('click', applyPending);

// 무한 스크롤
new IntersectionObserver(
  (entries) => {
    if (entries[0].isIntersecting && state.data && state.rendered < state.list.length) appendChunk();
  },
  { rootMargin: '1200px 0px' },
).observe(el.sentinel);

// 검색
let qTimer;
$('#btnSearch').addEventListener('click', () => {
  el.searchBox.hidden = !el.searchBox.hidden;
  if (!el.searchBox.hidden) el.q.focus();
  else closeSearch();
  updateStickyTop();
});
function closeSearch() {
  el.searchBox.hidden = true;
  if (state.q) {
    state.q = '';
    el.q.value = '';
    rerender();
  }
  updateStickyTop();
}
$('#btnSearchClose').addEventListener('click', closeSearch);
el.q.addEventListener('input', () => {
  clearTimeout(qTimer);
  qTimer = setTimeout(() => {
    state.q = el.q.value.trim().toLowerCase();
    rerender();
  }, 180);
});
el.searchBox.addEventListener('submit', (e) => {
  e.preventDefault();
  el.q.blur();
});

// 새로고침 버튼: 서버가 있으면 즉시 수집 요청, 없으면(정적 호스팅) 최신 파일만 다시 받기
el.btnRefresh.addEventListener('click', async () => {
  if (el.btnRefresh.classList.contains('spin')) return;
  el.btnRefresh.classList.add('spin');
  try {
    await fetch(REFRESH_URL, { method: 'POST' }).catch(() => {});
    if (state.pending) applyPending();
    const changed = await loadData();
    if (changed && state.pending) applyPending();
    renderStatus(state.data);
  } catch (e) {
    toastStatus('새로고침 실패 · 네트워크를 확인해 주세요');
  } finally {
    el.btnRefresh.classList.remove('spin');
  }
});

function toastStatus(msg) {
  el.status.innerHTML = `<span class="warn">${esc(msg)}</span>`;
  setTimeout(() => renderStatus(state.data), 4000);
}

// 스크롤 내리면 상단바 숨기기
let lastY = scrollY;
let ticking = false;
addEventListener(
  'scroll',
  () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      const y = scrollY;
      const searching = !el.searchBox.hidden;
      if (!searching && y > lastY + 8 && y > 160) setCollapsed(true);
      else if (y < lastY - 8 || y < 60) setCollapsed(false);
      lastY = y;
      ticking = false;
    });
  },
  { passive: true },
);
function setCollapsed(on) {
  if (el.top.classList.contains('collapsed') === on) return;
  el.top.classList.toggle('collapsed', on);
  updateStickyTop();
}
function updateStickyTop() {
  const h = el.top.offsetHeight - (el.top.classList.contains('collapsed') ? el.bar.offsetHeight : 0);
  document.documentElement.style.setProperty('--sticky-top', h + 'px');
  document.documentElement.style.setProperty('--bar-h', el.bar.offsetHeight + 'px');
}
new ResizeObserver(updateStickyTop).observe(el.top);

// ── 설정 시트 ──────────────────────────────────────

const optEn = $('#optEn');
$('#btnMenu').addEventListener('click', () => {
  optEn.checked = state.showEn;
  syncSeg('#optTheme', store.get('look', 'auto'));
  syncSeg('#optSize', store.get('size', 'm'));
  renderCollectInfo();
  el.sheet.showModal();
});
$('#btnSheetClose').addEventListener('click', () => el.sheet.close());
el.sheet.addEventListener('click', (e) => {
  if (e.target === el.sheet) el.sheet.close(); // 바깥(배경) 누르면 닫기
});
optEn.addEventListener('change', () => {
  state.showEn = optEn.checked;
  store.set('showEn', state.showEn);
  rerender();
});
function syncSeg(sel, v) {
  for (const b of $(sel).querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.v === v);
}
$('#optTheme').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  store.set('look', b.dataset.v);
  syncSeg('#optTheme', b.dataset.v);
  applyLook();
});
$('#optSize').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  store.set('size', b.dataset.v);
  syncSeg('#optSize', b.dataset.v);
  applyLook();
  updateStickyTop();
});

function renderCollectInfo() {
  const d = state.data;
  if (!d) return;
  const ok = d.sources.filter((s) => s.ok).length;
  $('#collectInfo').innerHTML =
    `마지막 수집 <b>${new Date(d.updatedAt).toLocaleString('ko-KR')}</b><br>` +
    `수집 주기 ${d.intervalMin}분 · 최근 ${d.windowHours}시간 · 기사 ${num(d.stats.articles)}건 → 스토리 ${num(d.stats.stories)}개<br>` +
    `피드 ${ok}/${d.sources.length}곳 정상 · 이번 수집 신규 ${num(d.stats.added)}건`;
  // 같은 이름의 피드는 합쳐서 보여준다
  const merged = new Map();
  for (const s of d.sources) {
    const key = s.name;
    const m = merged.get(key) || { name: s.name, ok: true, count: 0, errors: [], waiting: 0, total: 0 };
    m.count += s.count;
    m.total++;
    if (s.skipped) m.waiting++;
    if (!s.ok) {
      m.ok = false;
      m.errors.push(s.error);
    }
    merged.set(key, m);
  }
  $('#sourceList').innerHTML = [...merged.values()]
    .map((m) => `<li title="${esc(m.errors.join(', '))}"><i class="${m.ok ? 'ok' : 'bad'}"></i><span>${esc(m.name)}</span><em>${!m.ok ? '오류' : m.waiting === m.total ? '대기' : m.count}</em></li>`)
    .join('');
}

// 홈 화면 설치
let installEvt = null;
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installEvt = e;
  $('#installRow').hidden = false;
});
$('#btnInstall').addEventListener('click', async () => {
  if (!installEvt) return;
  installEvt.prompt();
  await installEvt.userChoice.catch(() => {});
  installEvt = null;
  $('#installRow').hidden = true;
});
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent);
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
if (isIOS && !standalone) $('#iosHint').hidden = false;

// ── 자동 갱신 ──────────────────────────────────────
// 서버가 알려준 다음 수집 시각 20초 뒤에 확인하고, 아직이면 1분 뒤 다시 확인

let pollTimer;
function schedulePoll() {
  clearTimeout(pollTimer);
  const d = state.pending?.data || state.data;
  let wait = 60000;
  if (d?.nextAt) {
    const until = d.nextAt + 20000 - Date.now();
    if (until > 0) wait = Math.min(until, 10 * 60000);
  }
  pollTimer = setTimeout(poll, Math.max(wait, 15000));
}
async function poll() {
  if (document.visibilityState === 'visible') {
    try {
      await loadData();
    } catch {}
  }
  schedulePoll();
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    renderStatus(state.pending?.data || state.data);
    poll();
  }
});
setInterval(() => renderStatus(state.pending?.data || state.data), 30000);

// ── 시작 ───────────────────────────────────────────

(async function start() {
  try {
    await loadData({ initial: true });
  } catch (e) {
    el.feed.innerHTML = `<div class="empty"><b>뉴스를 불러오지 못했어요</b>서버가 켜져 있는지, 네트워크가 연결되어 있는지 확인해 주세요.<br><button onclick="location.reload()">다시 시도</button></div>`;
    el.status.textContent = '연결 실패';
  }
  schedulePoll();
  updateStickyTop();
})();

if ('serviceWorker' in navigator && isSecureContext) {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
