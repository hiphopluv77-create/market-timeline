// 같은 사건을 다룬 기사들을 하나의 '스토리'로 묶는다
//
// 제목을 정규화해 글자 2-gram 집합을 만들고, 일정 시간 안에 나온 기사끼리
// 유사도(Dice 계수)가 기준 이상이면 같은 스토리로 본다.

const WINDOW_MS = 6 * 3600 * 1000; // 같은 스토리로 묶을 수 있는 최대 시간 간격
const THRESHOLD = 0.5;

// [속보] [단독] (종합) (상보) 같은 말머리, 기호 제거
const TAGS = /\[[^\]]{1,15}\]|【[^】]{1,15}】|\((?:종합|상보|1보|2보|3보|속보|단독|영상|사진|인터뷰|르포|일문일답|표|그래픽|fn마켓워치|마켓뷰|이슈|특징주|공시|마감|개장|장중|오전|오후|\d+보)[^)]{0,6}\)|<[^>]{1,15}>/g;
const STOP = new Set(['속보', '단독', '종합', '상보', '마감', '개장', '특징주', '시황']);

export function normTitle(t) {
  return t
    .replace(TAGS, ' ')
    .replace(/[^\p{L}\p{N}%.]+/gu, ' ')
    .toLowerCase()
    .split(' ')
    .filter((w) => w && !STOP.has(w))
    .join(' ');
}

function grams(norm) {
  const s = norm.replace(/\s/g, '');
  const g = new Set();
  for (let i = 0; i < s.length - 1; i++) g.add(s.slice(i, i + 2));
  return g;
}

function dice(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  const [small, big] = a.size < b.size ? [a, b] : [b, a];
  for (const x of small) if (big.has(x)) inter++;
  return (2 * inter) / (a.size + b.size);
}

/**
 * @param {Array<{id,title,time,source,lang}>} articles
 * @returns {Array<{members: Array}>} 시간순(오래된 것 먼저)으로 만든 묶음
 */
export function clusterArticles(articles) {
  const sorted = [...articles].sort((a, b) => a.time - b.time);
  const clusters = [];
  const byNorm = new Map();

  for (const a of sorted) {
    const norm = normTitle(a.title);
    const g = grams(norm);

    // 1) 정규화한 제목이 완전히 같으면 무조건 같은 스토리 (동일 기사 재전송, 구글 뉴스 중복)
    let target = norm.length >= 6 ? byNorm.get(norm) : undefined;

    // 2) 최근 스토리 중 가장 비슷한 것
    if (!target) {
      let best = 0;
      for (let i = clusters.length - 1; i >= 0; i--) {
        const c = clusters[i];
        if (a.time - c.last > WINDOW_MS) continue;
        if (c.lang !== a.lang) continue;
        for (const m of c.grams) {
          const s = dice(g, m);
          if (s > best) { best = s; if (best >= THRESHOLD) target = c; }
        }
      }
      if (best < THRESHOLD) target = undefined;
    }

    if (target) {
      target.members.push(a);
      if (target.grams.length < 8) target.grams.push(g);
      target.last = Math.max(target.last, a.time);
    } else {
      target = { members: [a], grams: [g], last: a.time, lang: a.lang };
      clusters.push(target);
    }
    if (norm.length >= 6 && !byNorm.has(norm)) byNorm.set(norm, target);
  }
  return clusters;
}
