// 수집 대상 RSS 피드 목록
//
// type
//   market     : 증권·금융 전용 피드. 분류가 안 돼도 '기타 시장'으로 보관
//   general    : 경제 일반 피드. 자본시장 분야로 분류된 기사만 보관
//   aggregator : 구글 뉴스 검색 피드. general 과 같고, 제목 끝의 " - 매체명" 을 떼어 냄
// tz     : 피드 날짜에 시간대 표기가 없을 때 쓸 시간대
// everyMin : 이 피드만 덜 자주 받기 (분). 구글 뉴스는 너무 자주 요청하면 429(요청 제한)로 막힌다
// lang   : 'ko' | 'en'  (영문 기사는 앱 설정에서 켜고 끌 수 있음)

const gnews = (q) =>
  `https://news.google.com/rss/search?q=${encodeURIComponent(q + ' when:1d')}&hl=ko&gl=KR&ceid=KR:ko`;
const GN = { name: 'Google 뉴스', type: 'aggregator', everyMin: 20 };

const ALL_SOURCES = [
  // ── 증권·금융 전용 ─────────────────────────────
  { id: 'hk_finance', name: '한국경제', url: 'https://www.hankyung.com/feed/finance', type: 'market' },
  { id: 'mk_stock', name: '매일경제', url: 'https://www.mk.co.kr/rss/50200011/', type: 'market' },
  { id: 'yna_market', name: '연합뉴스', url: 'https://www.yna.co.kr/rss/market.xml', type: 'market' },
  { id: 'einfomax', name: '연합인포맥스', url: 'https://news.einfomax.co.kr/rss/allArticle.xml', type: 'market', tz: '+09:00' },
  { id: 'edaily_stock', name: '이데일리', url: 'http://rss.edaily.co.kr/stock_news.xml', type: 'market' },
  { id: 'edaily_finance', name: '이데일리', url: 'http://rss.edaily.co.kr/finance_news.xml', type: 'general' },
  { id: 'chosunbiz_stock', name: '조선비즈', url: 'https://biz.chosun.com/arc/outboundfeeds/rss/category/stock/?outputType=xml', type: 'market' },
  { id: 'fn_stock', name: '파이낸셜뉴스', url: 'https://www.fnnews.com/rss/r20/fn_realnews_stock.xml', type: 'market' },
  { id: 'fn_finance', name: '파이낸셜뉴스', url: 'https://www.fnnews.com/rss/r20/fn_realnews_finance.xml', type: 'general' },
  { id: 'asiae_stock', name: '아시아경제', url: 'https://www.asiae.co.kr/rss/stock.htm', type: 'market' },
  { id: 'etoday_finance', name: '이투데이', url: 'https://rss.etoday.co.kr/eto/finance_news.xml', type: 'general' },

  // ── 경제 일반 (자본시장 관련만 남김) ───────────
  { id: 'hk_economy', name: '한국경제', url: 'https://www.hankyung.com/feed/economy', type: 'general' },
  { id: 'mk_economy', name: '매일경제', url: 'https://www.mk.co.kr/rss/30100041/', type: 'general' },
  { id: 'yna_economy', name: '연합뉴스', url: 'https://www.yna.co.kr/rss/economy.xml', type: 'general' },
  { id: 'heraldbiz', name: '헤럴드경제', url: 'https://biz.heraldcorp.com/rss/google/finance', type: 'general', tz: '+09:00' },
  { id: 'donga_econ', name: '동아일보', url: 'https://rss.donga.com/economy.xml', type: 'general' },
  { id: 'khan_econ', name: '경향신문', url: 'https://www.khan.co.kr/rss/rssdata/economy_news.xml', type: 'general' },
  { id: 'hani_econ', name: '한겨레', url: 'https://www.hani.co.kr/rss/economy/', type: 'general' },

  // ── 구글 뉴스 검색 (여러 매체를 한 번에) ────────
  { ...GN, id: 'gn_stock', url: gnews('코스피 OR 코스닥 OR 증시 OR 특징주') },
  { ...GN, id: 'gn_rates', url: gnews('금리 OR 국채 OR 채권 OR 환율') },
  { ...GN, id: 'gn_ipo', url: gnews('공모주 OR IPO OR 상장 OR 유상증자') },
  { ...GN, id: 'gn_policy', url: gnews('금융위 OR 금감원 OR 자본시장 OR 공매도') },
  { ...GN, id: 'gn_global', url: gnews('뉴욕증시 OR 나스닥 OR 연준 OR 월가') },
  { ...GN, id: 'gn_crypto', url: gnews('비트코인 OR 가상자산 OR 스테이블코인') },

  // ── 해외 (영문) ────────────────────────────────
  { id: 'cnbc_markets', name: 'CNBC', url: 'https://www.cnbc.com/id/20910258/device/rss/rss.html', type: 'market', lang: 'en' },
  { id: 'mw_top', name: 'MarketWatch', url: 'https://feeds.content.dowjones.io/public/rss/mw_topstories', type: 'general', lang: 'en' },
  { id: 'ft_markets', name: 'Financial Times', url: 'https://www.ft.com/markets?format=rss', type: 'market', lang: 'en' },
  { id: 'investing_stock', name: 'Investing.com', url: 'https://www.investing.com/rss/news_25.rss', type: 'market', lang: 'en', tz: 'Z' },
];

// 환경변수 GOOGLE_NEWS=0 이면 구글 뉴스 검색 피드를 쓰지 않는다
// (구글 뉴스 RSS는 개인용 피드 리더 용도로만 허용 → 여러 사람이 보는 공개 배포에서는 끄기)
export const isOff = (v) => /^(0|false|no|off)$/i.test(String(v ?? '').trim());
export const SOURCES = ALL_SOURCES.filter((s) => !(s.type === 'aggregator' && isOff(process.env.GOOGLE_NEWS)));
