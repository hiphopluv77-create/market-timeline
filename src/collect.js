// 한 번의 수집: 모든 피드를 받아 → 새 기사 저장 → 분류·묶기 → public/data/news.json 생성
//
//   node src/collect.js     한 번만 수집 (스케줄러·GitHub Actions 등에서 사용)
import { fileURLToPath } from 'node:url';
import { join, dirname, resolve } from 'node:path';
import { SOURCES, isOff } from './sources.js';
import { fetchFeed } from './feed.js';
import { classify, CATEGORIES, THEMES, OTHER } from './classify.js';
import { clusterArticles } from './cluster.js';
import { readJson, writeJsonAtomic } from './store.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const PATHS = {
  state: process.env.STATE_FILE || join(ROOT, 'data', 'articles.json'),
  output: process.env.OUTPUT_FILE || join(ROOT, 'public', 'data', 'news.json'),
};
export const INTERVAL_MIN = Number(process.env.INTERVAL_MIN || 10);
// GitHub Actions처럼 정각에서 몇 분 늦게 도는 경우, 다음 수집 예정 시각을 그만큼 늦춰 표시
const OFFSET_MIN = Number(process.env.SCHEDULE_OFFSET_MIN || 0);
// SUMMARY=0 이면 언론사 요약문을 앱에 내보내지 않는다 (공개 배포용)
const SHOW_SUMMARY = !isOff(process.env.SUMMARY);
const ACTIVE = new Set(SOURCES.map((s) => s.id));
const KEEP_HOURS = 72; // 원본 보관 기간
const SHOW_HOURS = 48; // 앱에 내보내는 기간
const HOUR = 3600 * 1000;

const kst = (t) => new Date(t + 9 * HOUR).toISOString().slice(11, 19);

export async function collect({ log = console.log } = {}) {
  const started = Date.now();
  const state = await readJson(PATHS.state, { articles: {} });
  const arts = state.articles || {};
  // 피드별 기록: first = 첫 수집 시각, last = 마지막 성공 시각, until = 이 시각까지 쉬기(429 등)
  const feeds = state.feeds || {};

  // 1) 피드 수집 — 언론사 피드는 동시에, 구글 뉴스는 차단을 피하려고 하나씩 간격을 두고
  const fetchOne = async (src) => {
    const f = (feeds[src.id] ||= {});
    const t0 = Date.now();
    if (f.until && f.until > t0) return { src, items: [], ok: true, skipped: 'backoff', ms: 0 };
    if (src.everyMin && f.last && t0 - f.last < src.everyMin * 60 * 1000 - 60 * 1000) {
      return { src, items: [], ok: true, skipped: 'interval', ms: 0 };
    }
    try {
      const items = await fetchFeed(src);
      f.last = Date.now();
      delete f.until;
      return { src, items, ok: true, ms: Date.now() - t0 };
    } catch (e) {
      const error = String(e?.cause?.code || e?.message || e).slice(0, 80);
      if (/HTTP (429|403|503)/.test(error)) f.until = Date.now() + 30 * 60 * 1000; // 30분 쉬기
      return { src, items: [], ok: false, error, ms: Date.now() - t0 };
    }
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const direct = SOURCES.filter((s) => s.type !== 'aggregator');
  const searched = SOURCES.filter((s) => s.type === 'aggregator');
  const [a, b] = await Promise.all([
    Promise.all(direct.map(fetchOne)),
    (async () => {
      const out = [];
      for (const src of searched) {
        const r = await fetchOne(src);
        out.push(r);
        if (!r.skipped) await sleep(1500);
      }
      return out;
    })(),
  ]);
  const health = [...a, ...b];

  // 2) 새 기사만 추가
  const now = Date.now();
  let added = 0;
  for (const h of health) {
    if (!h.ok || h.skipped) continue;
    // 이 피드를 처음 수집하는 회차인가? (날짜 없는 기사의 실제 시각을 알 수 없는 회차)
    const f = feeds[h.src.id];
    const firstRun = !f.first;
    f.first ||= now;
    for (const it of h.items) {
      if (arts[it.id]) continue;
      let time = it.pubTime;
      if (time && time < now - KEEP_HOURS * HOUR) continue; // 너무 오래된 기사
      const approx = !time || time > now + 5 * 60 * 1000; // 날짜 없음 / 미래 시각 → 처음 본 시각으로
      if (approx) time = now;
      arts[it.id] = {
        id: it.id, title: it.title, link: it.link, source: it.source, sourceId: it.sourceId,
        sourceType: it.sourceType, lang: it.lang, desc: it.desc, time, seen: now,
        ...(approx ? { approx: 1 } : {}),
        // 첫 회차의 날짜 없는 기사는 언제 나온 기사인지 몰라 앱에 보이지 않게 기억만 해 둔다
        ...(approx && firstRun ? { hidden: 1 } : {}),
      };
      if (!(approx && firstRun)) added++;
    }
  }

  // 3) 오래된 기사 정리
  for (const [id, a] of Object.entries(arts)) if (a.time < now - KEEP_HOURS * HOUR) delete arts[id];
  await writeJsonAtomic(PATHS.state, { savedAt: now, feeds, articles: arts });

  // 4) 분류·묶기 → 앱용 JSON
  const out = build(Object.values(arts), now, health, added);
  out.stats.durationMs = Date.now() - started;
  await writeJsonAtomic(PATHS.output, out);

  const failed = health.filter((h) => !h.ok);
  const skipped = health.filter((h) => h.skipped === 'backoff');
  log(
    `[${kst(now)}] 수집 완료 · 신규 ${added}건 · 스토리 ${out.stories.length}개 (기사 ${out.stats.articles}건)` +
      (failed.length ? ` · 실패 ${failed.length}곳: ${failed.map((f) => `${f.src.id}(${f.error})`).join(', ')}` : '') +
      (skipped.length ? ` · 쉬는 중 ${skipped.map((f) => f.src.id).join(', ')}` : '') +
      ` · ${((Date.now() - started) / 1000).toFixed(1)}s`,
  );
  return out;
}

export function build(all, now, health = [], added = 0) {
  const since = now - SHOW_HOURS * HOUR;
  const list = [];
  for (const a of all) {
    if (a.time < since || a.hidden || !ACTIVE.has(a.sourceId)) continue; // 꺼 둔 피드의 기사는 숨김
    const c = classify(a, { market: a.sourceType === 'market', searched: a.sourceType === 'aggregator' });
    if (!c.relevant) continue; // 경제 일반·검색 피드는 자본시장 관련 기사만
    const cats = c.cats.length ? c.cats : [OTHER.id];
    list.push({ ...a, cats, themes: c.themes });
  }

  const stories = clusterArticles(list).map(({ members }) => {
    // 대표 기사: 언론사 직접 피드의 가장 이른 기사 (없으면 가장 이른 기사)
    const rep = members.find((m) => m.sourceType !== 'aggregator') || members[0];
    const n = members.length;
    const pick = (key, max) => {
      const votes = new Map();
      for (const m of members) m[key].forEach((k, i) => votes.set(k, (votes.get(k) || 0) + (i === 0 ? 1.5 : 1)));
      let ids = [...votes.entries()]
        .filter(([, v]) => n === 1 || v >= n / 2)
        .sort((a, b) => b[1] - a[1])
        .map(([k]) => k);
      if (key === 'cats') {
        if (ids.length > 1) ids = ids.filter((k) => k !== OTHER.id);
        if (!ids.length) ids = rep.cats;
      }
      return ids.slice(0, max);
    };
    const sources = [...new Set(members.map((m) => m.source))];
    return {
      id: rep.id,
      t: members[0].time,
      title: rep.title,
      link: rep.link,
      src: rep.source,
      lang: rep.lang,
      ...(rep.approx ? { approx: 1 } : {}),
      sum: SHOW_SUMMARY && rep.desc ? rep.desc.slice(0, 140) : '',
      cats: pick('cats', 3),
      themes: pick('themes', 3),
      n: sources.length,
      rel: members
        .filter((m) => m !== rep)
        .sort((a, b) => b.time - a.time)
        .slice(0, 20)
        .map((m) => ({ title: m.title, link: m.link, src: m.source, t: m.time })),
    };
  });
  stories.sort((a, b) => b.t - a.t);

  const step = INTERVAL_MIN * 60 * 1000;
  const off = OFFSET_MIN * 60 * 1000;
  return {
    v: 1,
    updatedAt: now,
    nextAt: Math.ceil((now - off + 1000) / step) * step + off,
    intervalMin: INTERVAL_MIN,
    windowHours: SHOW_HOURS,
    categories: [...CATEGORIES, OTHER].map(({ id, name, color }) => ({ id, name, color })),
    themes: THEMES.map(({ id, name }) => ({ id, name })),
    sources: health.map((h) => ({
      id: h.src.id, name: h.src.name, lang: h.src.lang || 'ko', ok: h.ok, count: h.items.length, ms: h.ms,
      ...(h.error ? { error: h.error } : {}), ...(h.skipped ? { skipped: h.skipped } : {}),
    })),
    stats: { articles: list.length, stories: stories.length, added },
    stories,
  };
}

// 직접 실행했을 때만 한 번 수집
if (resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  collect().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
