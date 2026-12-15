// RSS / Atom 피드를 내려받아 기사 목록으로 바꾼다 (외부 라이브러리 없음)
import { createHash } from 'node:crypto';

const UA = 'Mozilla/5.0 (compatible; MarketTimeline/1.0; personal news reader)';

export async function fetchFeed(src, { timeout = 15000 } = {}) {
  const res = await fetch(src.url, {
    headers: {
      'User-Agent': UA,
      Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5',
      'Accept-Language': src.lang === 'en' ? 'en-US,en;q=0.8' : 'ko-KR,ko;q=0.9,en;q=0.5',
    },
    signal: AbortSignal.timeout(timeout),
    redirect: 'follow',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = new Uint8Array(await res.arrayBuffer());
  const xml = decode(buf, res.headers.get('content-type'));
  return parseFeed(xml, src);
}

function decode(buf, contentType) {
  let charset = /charset=["']?([\w-]+)/i.exec(contentType || '')?.[1];
  if (!charset) {
    const head = new TextDecoder('latin1').decode(buf.subarray(0, 300));
    charset = /encoding=["']([\w-]+)["']/i.exec(head)?.[1];
  }
  try {
    return new TextDecoder((charset || 'utf-8').toLowerCase()).decode(buf);
  } catch {
    return new TextDecoder('utf-8').decode(buf);
  }
}

// ── XML 파싱 ────────────────────────────────────────

export function parseFeed(xml, src) {
  const blocks = xml.match(/<item\b[\s\S]*?<\/item>/gi) || xml.match(/<entry\b[\s\S]*?<\/entry>/gi) || [];
  const out = [];
  for (const b of blocks) {
    let title = clean(tag(b, 'title'));
    let link = clean(tag(b, 'link')) || attr(b, 'link', 'href') || '';
    if (!/^https?:\/\//i.test(link)) {
      const guid = clean(tag(b, 'guid'));
      if (/^https?:\/\//i.test(guid)) link = guid;
    }
    if (!title || !link) continue;

    let source = src.name;
    let desc = clean(tag(b, 'description') || tag(b, 'summary') || tag(b, 'content:encoded') || tag(b, 'content'));
    if (src.type === 'aggregator') {
      // 구글 뉴스: "제목 - 매체명" 형태, 설명은 링크 묶음이라 버림
      const outlet = clean(tag(b, 'source'));
      if (outlet) {
        source = outlet;
        const suffix = ' - ' + outlet;
        if (title.endsWith(suffix)) title = title.slice(0, -suffix.length).trim();
      } else {
        title = title.replace(/\s+-\s+[^-]{1,30}$/, '').trim();
      }
      desc = '';
    }
    // "(서울=연합뉴스) 홍길동 기자 =" / "[헤럴드경제=홍길동 기자]" 같은 머리말 제거
    desc = desc
      .replace(/^\s*\([^)]{1,20}=[^)]{1,20}\)\s*[^=]{0,25}?기자\s*=\s*/, '')
      .replace(/^\s*\[[^\]]{1,40}기자\]\s*/, '');

    const rawDate = clean(tag(b, 'pubDate') || tag(b, 'dc:date') || tag(b, 'published') || tag(b, 'updated'));
    out.push({
      id: hashId(canonicalLink(link)),
      title: title.replace(/\s+/g, ' ').trim(),
      link,
      source,
      sourceId: src.id,
      sourceType: src.type,
      lang: src.lang || 'ko',
      desc: desc.slice(0, 300),
      pubTime: parseDate(rawDate, src.tz || '+09:00'),
    });
  }
  return out;
}

function tag(block, name) {
  const re = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, 'i');
  return re.exec(block)?.[1] ?? '';
}

function attr(block, name, attrName) {
  const re = new RegExp(`<${name}\\b[^>]*\\b${attrName}=["']([^"']+)["']`, 'i');
  return decodeEntities(re.exec(block)?.[1] ?? '');
}

const NAMED = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·', hellip: '…',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', bull: '•',
  rarr: '→', larr: '←', uarr: '↑', darr: '↓', times: '×', laquo: '«', raquo: '»', sim: '∼', trade: '™', reg: '®', copy: '©',
};

export function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const cp = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      try { return String.fromCodePoint(cp); } catch { return ''; }
    }
    return NAMED[e.toLowerCase()] ?? m;
  });
}

function clean(s) {
  if (!s) return '';
  s = s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  s = decodeEntities(s);
  s = s.replace(/<[^>]*>/g, ' ');
  s = decodeEntities(s); // 이중 인코딩 대비
  return s.replace(/\s+/g, ' ').trim();
}

// ── 날짜 ───────────────────────────────────────────

export function parseDate(str, tz = '+09:00') {
  if (!str) return null;
  let s = str.trim();
  // 2026-12-15 19:19:38  또는  2026-12-15T19:19:38 (시간대 없음)
  const m = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2})?)(\.\d+)?$/.exec(s);
  if (m) s = `${m[1]}T${m[2]}${tz}`;
  // 20250921170645+0900 (머니투데이형)
  const c = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})([+-]\d{4})?$/.exec(s);
  if (c) s = `${c[1]}-${c[2]}-${c[3]}T${c[4]}:${c[5]}:${c[6]}${c[7] ? c[7].slice(0, 3) + ':' + c[7].slice(3) : tz}`;
  const t = Date.parse(s);
  return Number.isFinite(t) ? t : null;
}

// ── 링크 / 아이디 ──────────────────────────────────

function canonicalLink(link) {
  try {
    const u = new URL(link);
    for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid|oc$)/i.test(k)) u.searchParams.delete(k);
    u.hash = '';
    return u.toString().replace(/^http:/, 'https:');
  } catch {
    return link;
  }
}

function hashId(s) {
  return createHash('sha1').update(s).digest('base64url').slice(0, 12);
}
