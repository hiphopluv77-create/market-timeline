// 키워드 규칙 기반 자동 분류
//
// 각 분야(category)·테마(theme)는 strong / weak 키워드를 가진다.
//   제목에 strong 1개 = 3점, weak 1개 = 1.5점, 본문 요약에 strong = 1점, weak = 0.5점
//   3점 이상이면 그 분야로 분류 (여러 분야에 동시에 속할 수 있음, 최대 3개)
// 키워드는 정규식 조각이다. 고치거나 늘린 뒤 수집을 다시 돌리면 전체 기사가 새 규칙으로 재분류된다.

const FOREIGN = '뉴욕|美|미국|미|中|중국|日|일본|유럽|亞|아시아|홍콩|대만|글로벌|해외|세계|獨|英|印|인도|베트남';

export const CATEGORIES = [
  {
    id: 'kr', name: '국내증시', color: '#2f6fed',
    strong: [
      '코스피', '코스닥', 'KOSPI', 'KOSDAQ', '유가증권시장', `(?<!(?:${FOREIGN})\\s?)증시`, '국내\\s?증시', '특징주', '상한가', '하한가',
      '외국인[이은들]?\\s?(순매수|순매도|매수|매도|팔자|사자|이탈|귀환)', '外人', '기관[이은]?\\s?(순매수|순매도)', '동학개미', '개미[들]?',
      '\\d?천피', '[삼사오육]천피', '천스닥', '사천스닥', '서킷브레이커', '사이드카', '빚투', '신용융자', '투자자\\s?예탁금',
      '마감\\s?시황', '장중\\s?시황', '시황', '넥스트레이드', '대체거래소', '코리아\\s?디스카운트', '밸류업', '시가총액', '시총',
      '삼전닉스', '공매도',
    ],
    weak: ['주가', '종목', '급등', '급락', '반등', '약세', '강세', '주주', '투자자', '목표주가', '수급', '거래대금', '랠리', '테마주', '관련주', '\\d+선', '상장사', '매(수|도)\\s?신호', '신고가', '신저가', '거래\\s?재개', '거래\\s?정지', '주식\\s?병합', '액면\\s?분할'],
    en: ['KOSPI', 'KOSDAQ', 'Korea(n)? stocks?', 'Seoul (stocks|shares)'],
  },
  {
    id: 'global', name: '해외증시', color: '#7c5cff',
    strong: [
      '뉴욕\\s?증시', '美\\s?증시', '미국\\s?증시', '미\\s?증시', '나스닥', '다우(?!기술|데이타|키움)', 'S&P\\s?500', 'S&P', '월가', '월스트리트',
      '亞\\s?증시', '아시아\\s?증시', '中\\s?증시', '중국\\s?증시', '상하이\\s?(종합|증시)', '항셍', '홍콩\\s?증시', '닛케이', '日\\s?증시', '일본\\s?증시',
      '유럽\\s?증시', '대만\\s?증시', '가권지수', '프리마켓', '애프터마켓', '(나스닥|S&P|다우)\\s?선물', '美\\s?(주식|증시|선물|기술주|빅테크|증권)', '미국\\s?(기술주|빅테크)', '서학개미', '미국\\s?주식', '해외\\s?주식', '빅테크', '매그니피센트', 'M7', '필라델피아\\s?반도체', '나스닥100',
      '엔비디아', '테슬라', '애플(?!리)', '마이크로소프트', '알파벳', '아마존', '브로드컴', '오라클', '팔란티어', '앤트로픽', '오픈AI', '버크셔', '버핏',
    ],
    weak: ['\\bMS\\b', '메타(?!버스)', 'TSMC', '마이크론', '현지시간', '\\([A-Z]{2,5}\\)', '달러\\)'],
    en: ['stocks?', 'markets?', 'Wall Street', 'S&P( 500)?', 'Nasdaq', 'Dow', 'equit(y|ies)', 'shares', 'Nikkei', 'Hang Seng', 'Stoxx', 'FTSE', 'DAX', 'Magnificent Seven'],
  },
  {
    id: 'rates', name: '금리·채권', color: '#0f9d8a',
    strong: [
      '금리', '국채', '국고채', '채권', '회사채', '여전채', '은행채', '크레딧', '신용등급', '금통위', '통화정책', '통화\\s?정책', 'FOMC', '연준', '\\bFed\\b',
      '파월', 'BOJ', '일본은행', 'ECB', '유럽중앙은행', '한국은행', '(?<![가-힣])한은(?!행)', '기준금리', '\\d+년물', '수익률\\s?곡선', '단기자금', '\\bCP\\b', '전단채', '\\bRP\\b',
      '채권시장', '국채\\s?발행', '금리\\s?(인하|인상|동결)', '빅컷', '베이비\\s?스텝', '양적\\s?(완화|긴축)', 'WGBI', '세계국채지수', '코픽스', 'COFIX', '통화량', '\\bM2\\b',
    ],
    weak: ['긴축', '완화', '매파', '비둘기', '이자', '대출금리', '예금금리', '수익률'],
    en: ['yields?', 'Treasur(y|ies)', 'bonds?', 'rates?', 'Federal Reserve', 'Fed', 'Powell', 'FOMC', 'ECB', 'BOJ', 'credit', 'debt'],
  },
  {
    id: 'fx', name: '외환', color: '#12a4d9',
    strong: [
      '환율', '원[/·-]?달러', '달러[/·-]원', 'FX\\s?스와프', '스와프\\s?(포인트|시장|레이트)', '서울\\s?외환', '달러화', '달러\\s?인덱스', '달러\\s?(강세|약세)', '강달러', '약달러', '엔화', '엔저', '엔고', '슈퍼\\s?엔저', '엔[/·]?달러',
      '위안화', '유로화', '외환', '외환보유액', '외환시장', '환헤지', '역외', '원화\\s?(약세|강세|가치)', '킹달러', '\\d{4}원(대|선)?\\s?(돌파|하회|상회|마감|위)',
    ],
    weak: ['달러', '원화', '환전', '통화스와프'],
    en: ['dollar', 'yen', 'euros?', 'yuan', 'currenc(y|ies)', 'FX', 'forex'],
  },
  {
    id: 'commodity', name: '원자재', color: '#c98a00',
    strong: [
      '국제\\s?유가', '유가(?!증권)', 'WTI', '브렌트', '원유', 'OPEC', '오펙', '(?<![가-힣])금\\s?(값|가격|시세|선물|현물)', '金값', '국제\\s?금(값|\\s?가격|\\s?시세)', '은값', '은\\s?가격',
      '구리(?!시)', '원자재', '천연가스', '곡물', '니켈', '철광석', '광물', '희토류', '팔라듐', '백금', '코코아', '커피\\s?가격',
    ],
    weak: ['LNG', '리튬', '산유국', '정유'],
    en: ['oil', 'crude', 'Brent', 'WTI', 'OPEC', 'gold', 'silver', 'copper', 'commodit(y|ies)', 'natural gas'],
  },
  {
    id: 'crypto', name: '디지털자산', color: '#f2711c',
    strong: [
      '비트코인', '\\bBTC\\b', '이더리움', '\\bETH\\b', '가상자산', '가상화폐', '암호화폐', '코인', '스테이블\\s?코인', '업비트', '빗썸', '코인베이스', '바이낸스',
      '리플', 'XRP', '솔라나', '디지털\\s?자산', '토큰\\s?증권', '\\bSTO\\b', '알트코인', '밈코인', '두나무', '블록체인', 'CBDC',
    ],
    weak: ['채굴', '거래소\\s?상장', '토큰'],
    en: ['bitcoin', 'crypto\\w*', 'ether(eum)?', 'stablecoins?', 'blockchain', 'Coinbase', 'Binance', 'tokens?'],
  },
  {
    id: 'ipo', name: 'IPO·상장', color: '#d6336c',
    strong: [
      '\\bIPO\\b', '기업공개', '공모주', '공모가', '공모\\s?청약', '일반\\s?청약', '청약\\s?경쟁률', '수요예측', '상장\\s?첫날', '신규\\s?상장', '코스닥\\s?상장',
      '유가증권시장\\s?상장', '코스피\\s?상장', '상장\\s?예비\\s?심사', '예비심사', '증권신고서', '스팩', 'SPAC', '따상', '상장\\s?(추진|철회|도전|목표|주관)',
      '상장\\s?폐지', '상폐', '재상장', '이전\\s?상장', '기술특례', '프리\\s?IPO', '중복\\s?상장', '쪼개기\\s?상장',
    ],
    weak: ['상장', '주관사', '청약'],
    en: ['IPOs?', 'listings?', 'debut\\w*', 'go(es|ing)? public', 'SPACs?'],
  },
  {
    id: 'corp', name: '기업·M&A', color: '#8e44ad',
    strong: [
      'M&A', '인수\\s?합병', '인수(?!위)', '합병', '매각', '경영권', '지분\\s?(매각|인수|확보|취득|매입|투자|정리)', '공개매수', '행동주의', '사모펀드', '\\bPEF\\b',
      'MBK', '한앤컴퍼니', 'IMM', '어피니티', '지배구조', '물적\\s?분할', '인적\\s?분할', '지주사', '자사주', '소각(?!장)', '주주\\s?환원', '배당', '주주총회', '주총',
      '위임장', '최대주주', '대주주', '지분율', '블록딜', '오버행', '유상\\s?증자', '무상\\s?증자', '전환사채', '\\bCB\\b', '\\bBW\\b', '교환사채', '메자닌', '(무상|유상)\\s?감자', '감자\\s?(결정|추진)', '상법\\s?개정',
    ],
    weak: ['이사회', '지분', '분할', '투자\\s?유치', '자회사', '계열사', '취득', '대표이사', '신종자본증권'],
    en: ['mergers?', 'acquisitions?', 'acquir\\w*', 'takeover\\w*', 'buyout\\w*', 'M&A', 'stakes?', 'deals?', 'buyback\\w*', 'dividends?', 'activist\\w*', 'private equity'],
  },
  {
    id: 'earnings', name: '실적·전망', color: '#2b8a3e',
    strong: [
      '실적', '영업이익', '영업익', '순이익', '순익', '매출', '어닝\\s?(서프라이즈|쇼크|시즌)', '컨센서스', '가이던스', '목표\\s?주가', '목표가', '투자\\s?의견',
      '흑자\\s?전환', '적자\\s?전환', '사상\\s?최대', '최대\\s?실적', '분기\\s?(실적|최대)', '잠정\\s?실적', '증권가', '리포트', '애널리스트', '매수\\s?의견', '하향\\s?조정', '상향\\s?조정',
    ],
    weak: ['전망', '흑자', '적자', '수주', '성장', '턴어라운드', '분기'],
    en: ['earnings', 'revenues?', 'profits?', 'guidance', 'forecasts?', 'outlook', 'analysts?', 'upgrade[sd]?', 'downgrade[sd]?', 'price targets?', 'quarter(ly)?'],
  },
  {
    id: 'fund', name: '펀드·ETF·연금', color: '#5c7cfa',
    strong: [
      '\\bETF\\b', '\\bETN\\b', '펀드', '자산운용', '운용사', '퇴직연금', '\\bIRP\\b', '\\bISA\\b', '국민연금', '연기금', '\\bTDF\\b', '랩어카운트', '커버드콜',
      '레버리지', '인버스', '순자산', '\\bAUM\\b', '운용\\s?자산', '자금\\s?(유입|유출)', '머니\\s?무브', '\\bMMF\\b', '개인연금', '연금저축', '디폴트옵션', '\\bELS\\b', '\\bDLS\\b', '파생결합', '\\bELB\\b',
    ],
    weak: ['연금', '기금', '운용', '포트폴리오', '자산배분'],
    en: ['ETFs?', 'funds?', 'asset managers?', 'pensions?', 'inflows?', 'outflows?', 'BlackRock', 'Vanguard'],
  },
  {
    id: 'policy', name: '정책·규제', color: '#5f6b7a',
    strong: [
      '금융위', '금융위원회', '금감원', '금융감독원', '금융당국', '거래소', '한국거래소', '\\bKRX\\b', '자본시장법', '상법', '금투세', '금융투자소득세', '배당소득',
      '분리과세', '양도세', '규제', '제재', '과징금', '불공정거래', '주가조작', '시세조종', '미공개\\s?정보', '내부자\\s?거래', '증선위', '증권선물위원회',
      '밸류업\\s?프로그램', '자본시장', 'MSCI', '선진지수', '공매도\\s?(재개|금지|전면)', '자본시장\\s?(활성화|선진화|개혁)', '투자자\\s?보호', '공시\\s?(의무|위반|강화)',
    ],
    weak: ['정부', '당국', '법안', '개정안', '시행', '세제', '기재부', '기획재정부', '국회', '대책', '수사', '감독', '검사'],
    en: ['SEC', 'regulat\\w*', 'Treasury Secretary', 'tariffs?', 'White House', 'Congress', 'probe[sd]?', 'antitrust'],
  },
  {
    id: 'finance', name: '금융업계', color: '#1971c2',
    strong: [
      '증권사', '증권업계', '은행권', '금융지주', '보험사', '카드사', '저축은행', '캐피탈', '금융권', '인터넷\\s?은행', '카카오뱅크', '케이뱅크', '토스(뱅크|증권)',
      '(KB|신한|하나|우리|NH|BNK|DGB|JB|iM)\\s?(금융|은행|증권|투자증권|라이프|손해보험|카드)', '미래에셋', '한국투자증권', '한투', '삼성증권', '키움', '대신증권',
      '메리츠', '금투협', '금융투자협회', '투자은행', '\\bIB\\b', '종투사', '종합투자계좌', '\\bIMA\\b', '발행어음', '\\[인사\\]', '임원\\s?인사', '대표\\s?(선임|연임)', '행장', 'CEO\\s?(선임|연임)',
      '시중은행', '지방은행', '보험업계', '생명보험', '손해보험', '(?<!한국|중앙|일본|유럽|세계)은행(?!나무)',
    ],
    weak: ['증권', '보험', '카드', '대출', '예금', '금융'],
    en: ['banks?', 'banking', 'insurance', 'JPMorgan', 'Goldman', 'Morgan Stanley', 'Citi(group)?', 'insurers?', 'lenders?', 'brokerages?'],
  },
  {
    id: 'realestate', name: '부동산·PF', color: '#a0522d',
    strong: [
      '부동산', '\\bPF\\b', '프로젝트\\s?파이낸싱', '리츠', 'REITs?', '아파트', '분양', '주택', '전세(?!계|기)', '집값', '재건축', '재개발', '건설사', '공시가',
      '오피스\\s?(시장|빌딩)', '상업용\\s?부동산', '주택담보대출', '주담대', '토지',
    ],
    weak: ['건설', '부지', '임대'],
    en: ['real estate', 'housing', 'mortgages?', 'REITs?', 'propert(y|ies)', 'home sales', 'homebuilders?'],
  },
  {
    id: 'macro', name: '거시경제', color: '#0b7285',
    strong: [
      '\\bGDP\\b', '성장률', '경제\\s?성장', '물가', '\\bCPI\\b', '\\bPCE\\b', '\\bPPI\\b', '인플레(이션)?', '디플레', '고용\\s?(지표|보고서|시장)', '실업률', '비농업',
      '일자리', '경기\\s?(침체|둔화|회복|부양|전망|지표|선행|하강|반등|민감)', '경기침체', '리세션', '소비자\\s?물가', '소비\\s?(심리|둔화|위축|회복)', '소매판매',
      '수출', '무역수지', '경상수지', '관세', '\\bPMI\\b', '경제\\s?지표', '추경', '재정(?!비)', '국가\\s?채무', '세수', '\\bIMF\\b', '\\bOECD\\b', '스태그플레이션', '양극화',
    ],
    weak: ['경기(?!도)', '경제', '소비', '무역', '예산', '기재부', '수입'],
    en: ['inflation', '\\bCPI\\b', '\\bGDP\\b', 'jobs report', 'payrolls', 'unemployment', 'recession', 'econom(y|ic)', 'tariffs?', 'trade'],
  },
];

export const OTHER = { id: 'etc', name: '기타 시장', color: '#868e96' };

export const THEMES = [
  { id: 'semi', name: '반도체', strong: ['반도체', '\\bHBM\\d?', 'D램', 'DRAM', '낸드', 'NAND', '파운드리', '삼성전자', 'SK하이닉스', '하이닉스', '삼전', '닉스', '엔비디아', 'TSMC', '마이크론', 'ASML', '팹리스', '메모리', '칩(?!스법)'], en: ['chip\\w*', 'semiconductors?', 'Nvidia', 'TSMC', 'Micron', 'memory', 'AMD', 'Intel', 'Broadcom'] },
  { id: 'ai', name: 'AI·IT', strong: ['\\bAI\\b', '인공지능', '생성형', '챗GPT', 'ChatGPT', '오픈AI', 'OpenAI', '\\bLLM\\b', '데이터\\s?센터', '클라우드', '소프트웨어', '네이버', '카카오(?!뱅크|페이)', '빅테크', '팔란티어', '오라클', '앤트로픽', '마이크로소프트', '구글', '알파벳', '애플(?!리)', '메타(?!버스)', '아마존'], en: ['AI', 'artificial intelligence', 'OpenAI', 'Anthropic', 'data cent(er|re)s?', 'cloud', 'software', 'Microsoft', 'Google', 'Alphabet', 'Apple', 'Meta', 'Amazon', 'Oracle'] },
  { id: 'battery', name: '2차전지', strong: ['2차\\s?전지', '이차전지', '배터리', '양극재', '음극재', '전해질', '분리막', '리튬', '에코프로', 'LG에너지솔루션', 'LG엔솔', '엔솔', '삼성SDI', 'SK온', '포스코퓨처엠', '전고체', '\\bESS\\b'], en: ['batter(y|ies)', 'lithium', 'EVs?'] },
  { id: 'auto', name: '자동차', strong: ['자동차', '현대차', '기아(?!자)', '완성차', '전기차', '테슬라', '자율\\s?주행', '모빌리티', '현대모비스', '車'], en: ['Tesla', 'automakers?', 'autos?', 'cars?', 'GM', 'Ford', 'Toyota'] },
  { id: 'bio', name: '바이오', strong: ['바이오', '제약', '신약', '임상', '\\bFDA\\b', '셀트리온', '삼성바이오', '헬스케어', '비만\\s?(약|치료제)', '위고비', 'GLP-1', '알테오젠', '유한양행', '\\bADC\\b', '기술\\s?수출', '의료기기'], en: ['pharma\\w*', 'biotech\\w*', 'drug\\w*', '\\bFDA\\b', 'Eli Lilly', 'Novo Nordisk', 'Pfizer', 'obesity'] },
  { id: 'ship', name: '조선', strong: ['조선(업|주|사|소|株|\\s?3사|\\s?빅3)', 'K-?조선', '선박', 'LNG선', '컨테이너선', 'HD한국조선해양', 'HD현대중공업', 'HD현대미포', '한화오션', '삼성중공업', 'MASGA', '마스가'], en: ['shipbuild\\w*'] },
  { id: 'defense', name: '방산', strong: ['방산', '방위\\s?산업', 'K-?방산', '한화에어로스페이스', 'LIG넥스원', '현대로템', '\\bKAI\\b', '한국항공우주', '무기(?!한|명|력|질)', '전투기', '방위비'], en: ['defen[cs]e', 'Lockheed', 'weapons?'] },
  { id: 'power', name: '원전·전력', strong: ['원전', '원자력', '\\bSMR\\b', '두산에너빌리티', '전력\\s?(기기|망|수요|설비)', '변압기', 'HD현대일렉트릭', '효성중공업', 'LS일렉트릭', '한국전력', '(?<![가-힣])한전(?![가-힣])', '전력\\s?(공급|판매|난|요금|인프라)'], en: ['nuclear', 'utilit(y|ies)', 'power grid', 'electricity'] },
  { id: 'energy', name: '에너지·화학', strong: ['정유', '석유화학', '화학', 'S-?Oil', '에쓰오일', 'SK이노베이션', 'GS칼텍스', '롯데케미칼', 'LG화학', '태양광', '풍력', '수소', '신재생'], en: ['Exxon', 'Chevron', 'refiner\\w*', 'chemicals?', 'solar'] },
  { id: 'steel', name: '철강·소재', strong: ['철강', '포스코(?!퓨처엠)', 'POSCO', '현대제철', '고려아연', '비철', '알루미늄', '희토류', '영풍'], en: ['steel', 'alumin(um|ium)', 'rare earths?'] },
  { id: 'construct', name: '건설', strong: ['건설(?!적)', '건설사', '현대건설', '삼성물산', 'GS건설', '대우건설', 'DL이앤씨', '해외\\s?수주', '시공'], en: ['construction', 'homebuilders?'] },
  { id: 'consumer', name: '유통·소비재', strong: ['유통(업|주|사|가|기업|업계|채널|대기업|망)', '대형마트', '화장품', 'K-?뷰티', '식품', 'K-?푸드', '면세점', '백화점', '이마트', '쿠팡', '아모레', '라면', '편의점', '홈쇼핑', '음식료'], en: ['retail\\w*', 'consumers?', 'Walmart', 'Costco', 'Nike'] },
  { id: 'media', name: '엔터·게임', strong: ['엔터(?!프라이즈)', '하이브', '\\bJYP\\b', '\\bSM\\b', '와이지', '\\bYG\\b', '게임(?!\\s?체인저)', '넥슨', '엔씨소프트', '크래프톤', '넷마블', '콘텐츠', 'K-?팝', '웹툰'], en: ['Netflix', 'Disney', 'gaming', 'streaming'] },
  { id: 'transport', name: '항공·해운', strong: ['항공(?!우주)', '대한항공', '아시아나', '저비용항공', '\\bLCC\\b', '해운', '\\bHMM\\b', '운임', '물류', '택배'], en: ['airlines?', 'shipping', 'freight', 'Boeing', 'Airbus'] },
  { id: 'robot', name: '로봇', strong: ['로봇', '휴머노이드', '로보틱스', '피지컬\\s?AI', '두산로보틱스', '레인보우로보틱스'], en: ['robot\\w*', 'humanoids?'] },
  { id: 'telecom', name: '통신', strong: ['통신사', '이통사', '\\bSKT\\b', 'SK텔레콤', '\\bKT\\b(?!&)', 'LG유플러스', '\\b6G\\b', '\\b5G\\b'], en: ['telecom\\w*', 'Verizon', 'AT&T'] },
];

// ── 컴파일 ─────────────────────────────────────────

const compile = (list, flags = 'g') => (list && list.length ? new RegExp(list.map((p) => `(?:${p})`).join('|'), flags) : null);
// 영문 키워드는 단어 경계로 감싼다 (oil ↛ turmoil, Intel ↛ intelligence)
const compileEn = (list) => (list && list.length ? new RegExp(`(?<![A-Za-z0-9])(?:${list.join('|')})(?![A-Za-z0-9])`, 'gi') : null);

const CAT_RULES = CATEGORIES.map((c) => ({ ...c, rs: compile(c.strong), rw: compile(c.weak), ren: compileEn(c.en) }));
const THEME_RULES = THEMES.map((t) => ({ ...t, rs: compile(t.strong), ren: compileEn(t.en) }));

function hits(re, text) {
  if (!re || !text) return 0;
  re.lastIndex = 0;
  const set = new Set();
  for (const m of text.matchAll(re)) set.add(m[0].replace(/\s/g, '').toLowerCase());
  return set.size;
}

function score(rule, title, desc, lang) {
  if (lang === 'en') return hits(rule.ren, title) * 3 + hits(rule.ren, desc) * 1;
  // 제목의 강한 키워드에 3.05 를 줘서, 점수가 같으면 강한 키워드로 걸린 분야가 앞서게 한다
  return hits(rule.rs, title) * 3.05 + hits(rule.rw, title) * 1.5 + hits(rule.rs, desc) * 1 + hits(rule.rw, desc) * 0.5;
}

// 일반 경제·검색 피드에서 이 분야'만' 걸린 기사는 더 확실할 때만 자본시장 기사로 인정
const SOFT = new Set(['realestate', 'macro', 'finance']);
const SOFT_MIN = 4;

/**
 * 기사 하나를 분류한다.
 * @param {{title: string, desc?: string, lang?: string}} a
 * @param {{market?: boolean, searched?: boolean}} opt
 *   market   : 증권 전용 피드 기사 → 분류가 안 돼도 관련 기사로 보고, 약한 신호만 있어도 분야를 붙임
 *   searched : 자본시장 검색어로 찾은 기사(구글 뉴스) → 약한 신호 하나만 있어도 관련 기사로 인정
 * @returns {{cats: string[], themes: string[], relevant: boolean, scores: Record<string, number>}}
 */
export function classify({ title, desc = '', lang = 'ko' }, { market = false, searched = false } = {}) {
  const d = desc.slice(0, 200);
  const all = CAT_RULES.map((r, i) => ({ id: r.id, s: score(r, title, d, lang), i })).sort((a, b) => b.s - a.s || a.i - b.i);
  let cats = all.filter((x) => x.s >= 3).slice(0, 3).map((x) => x.id);
  if (!cats.length && (market || searched) && all[0].s >= 1.5) cats = [all[0].id];
  const relevant = market || (searched ? cats.length > 0 : all.some((x) => x.s >= (SOFT.has(x.id) ? SOFT_MIN : 3)));

  const themes = THEME_RULES.map((r, i) => ({
    id: r.id,
    s: lang === 'en' ? hits(r.ren, title) * 3 + hits(r.ren, d) : hits(r.rs, title) * 3 + hits(r.rs, d),
    i,
  }))
    .filter((x) => x.s >= 2)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, 3)
    .map((x) => x.id);

  return { cats, themes, relevant, scores: Object.fromEntries(all.filter((x) => x.s > 0).map((x) => [x.id, x.s])) };
}
