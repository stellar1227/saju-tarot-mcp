/**
 * 타로 카드 데이터와 뽑기 로직.
 *
 * 의미(meaning)는 전통적인 카드 해석의 키워드를 자체 문장으로 정리한 것이다.
 * 마이너 아르카나는 슈트 주제 × 숫자/코트 주제를 조합해 키워드를 만든다.
 * 해석 문장 자체는 호출하는 AI가 사용자의 질문 맥락에 맞게 생성하는 것을 전제로 한다.
 */
import { createHash, randomInt } from 'node:crypto';

export interface TarotCard {
  id: string;
  nameKo: string;
  nameEn: string;
  arcana: 'major' | 'minor';
  suit?: 'wands' | 'cups' | 'swords' | 'pentacles';
  keywordsUpright: string[];
  keywordsReversed: string[];
  meaningUpright: string;
  meaningReversed: string;
}

const MAJOR: Array<[string, string, string[], string[], string, string]> = [
  ['바보', 'The Fool', ['새 출발', '자유', '모험'], ['무모함', '준비 부족', '망설임'], '새로운 시작과 열린 가능성을 뜻한다. 가볍게 첫발을 내딛기 좋은 때.', '준비 없이 뛰어들거나, 반대로 시작을 미루고 있는 상태를 뜻한다.'],
  ['마법사', 'The Magician', ['실행력', '재능', '의지'], ['잔꾀', '집중력 분산', '미숙함'], '가진 자원과 재능을 모아 원하는 것을 만들어낼 힘이 있다.', '능력은 있으나 방향이 흩어졌거나, 겉모습만 그럴듯한 상태를 뜻한다.'],
  ['여사제', 'The High Priestess', ['직관', '내면', '비밀'], ['감정 억압', '정보 부족', '혼란'], '겉으로 드러나지 않은 정보와 직관이 중요하다. 서두르지 말고 지켜볼 것.', '직관을 무시하거나 필요한 정보가 아직 모이지 않은 상태다.'],
  ['여황제', 'The Empress', ['풍요', '돌봄', '창조'], ['과보호', '정체', '의존'], '풍요와 성장, 돌봄의 에너지. 창작과 관계가 무르익는다.', '돌봄이 과해지거나 성장이 정체된 상태를 뜻한다.'],
  ['황제', 'The Emperor', ['구조', '권위', '안정'], ['경직', '통제욕', '융통성 부족'], '질서와 체계를 세워 안정적으로 이끄는 힘이 있다.', '지나친 통제나 경직된 태도가 문제를 만들 수 있다.'],
  ['교황', 'The Hierophant', ['전통', '조언', '배움'], ['관습 탈피', '반항', '형식주의'], '전통적인 방식, 스승이나 제도의 조언이 도움이 된다.', '기존 규칙에서 벗어나 자기만의 방식을 찾을 때다.'],
  ['연인', 'The Lovers', ['사랑', '선택', '조화'], ['갈등', '우유부단', '불일치'], '마음이 끌리는 선택과 관계의 조화를 뜻한다.', '가치관의 충돌이나 선택 앞에서의 망설임을 뜻한다.'],
  ['전차', 'The Chariot', ['추진력', '승리', '의지'], ['방향 상실', '조급함', '통제 실패'], '의지를 모아 밀어붙이면 원하는 방향으로 나아갈 수 있다.', '힘은 있으나 방향이 흔들리거나 조급함이 발목을 잡는다.'],
  ['힘', 'Strength', ['인내', '부드러운 힘', '용기'], ['자신감 부족', '감정 폭발', '무력감'], '강압이 아닌 인내와 부드러움으로 상황을 다스리는 힘.', '자신감이 떨어졌거나 감정을 억누르다 터질 수 있는 상태.'],
  ['은둔자', 'The Hermit', ['성찰', '탐구', '고독'], ['고립', '회피', '방향 상실'], '혼자만의 시간 속에서 답을 찾는 성찰의 시기.', '고립이 길어지거나 현실을 피하고 있는 상태를 뜻한다.'],
  ['운명의 수레바퀴', 'Wheel of Fortune', ['전환점', '행운', '순환'], ['불운', '저항', '정체'], '흐름이 바뀌는 전환점. 기회를 잡으면 탄력을 받는다.', '흐름이 뜻대로 되지 않으니 무리한 추진은 피하는 게 좋다.'],
  ['정의', 'Justice', ['공정', '균형', '책임'], ['불공정', '편향', '책임 회피'], '공정한 판단과 책임 있는 결정이 필요한 때.', '균형이 깨졌거나 책임을 피하고 있는 상태를 뜻한다.'],
  ['매달린 사람', 'The Hanged Man', ['관점 전환', '기다림', '희생'], ['정체', '헛된 희생', '집착'], '멈춰서 다른 각도로 보면 새로운 답이 보인다.', '기다림이 길어져 정체되거나, 의미 없는 희생을 하고 있다.'],
  ['죽음', 'Death', ['종료', '변화', '재탄생'], ['변화 거부', '집착', '미련'], '한 단계가 끝나고 새 단계가 시작되는 큰 변화.', '끝내야 할 것을 붙잡고 있어 변화가 늦어진다.'],
  ['절제', 'Temperance', ['조화', '균형', '인내'], ['과잉', '불균형', '조급함'], '서로 다른 요소를 섞어 균형을 맞추는 시기.', '한쪽으로 치우친 과잉이 균형을 깨뜨리고 있다.'],
  ['악마', 'The Devil', ['집착', '유혹', '속박'], ['해방', '자각', '끊어냄'], '집착이나 나쁜 습관, 벗어나기 힘든 관계에 묶인 상태.', '속박을 자각하고 벗어나기 시작하는 상태를 뜻한다.'],
  ['탑', 'The Tower', ['급변', '붕괴', '각성'], ['변화 지연', '불안', '위기 회피'], '갑작스러운 변화로 기존 구조가 무너지지만, 그만큼 진실이 드러난다.', '무너질 것을 알면서도 미루고 있어 불안이 커진다.'],
  ['별', 'The Star', ['희망', '회복', '영감'], ['실망', '희망 상실', '방향 상실'], '회복과 희망, 앞으로 나아갈 영감이 차오르는 때.', '희망이 흐려졌으나 회복의 실마리는 여전히 있다.'],
  ['달', 'The Moon', ['불안', '무의식', '환상'], ['혼란 해소', '진실 드러남', '불안 감소'], '불확실성과 불안이 크다. 보이는 것을 그대로 믿지 말 것.', '혼란이 걷히고 숨은 진실이 드러나기 시작한다.'],
  ['태양', 'The Sun', ['성공', '활력', '명확함'], ['일시적 침체', '과신', '지연'], '명확함과 활력, 좋은 결과가 기대되는 카드.', '좋은 흐름이 잠시 가려졌을 뿐, 근본은 나쁘지 않다.'],
  ['심판', 'Judgement', ['각성', '결단', '부활'], ['자기 의심', '결정 회피', '후회'], '지난 일을 정리하고 새롭게 결단할 때.', '과거에 대한 후회나 자기 의심이 결정을 막고 있다.'],
  ['세계', 'The World', ['완성', '성취', '통합'], ['미완성', '지연', '마무리 부족'], '한 사이클의 완성과 성취를 뜻한다.', '거의 다 왔으나 마무리가 부족해 완성이 늦어진다.'],
];

const SUITS = {
  wands: { ko: '완드', theme: '열정·행동·일', up: '추진력과 열정', rev: '의욕 저하와 방향 상실' },
  cups: { ko: '컵', theme: '감정·관계·사랑', up: '감정의 교류와 만족', rev: '감정 기복과 관계의 어긋남' },
  swords: { ko: '소드', theme: '생각·갈등·결단', up: '명확한 판단과 결단', rev: '혼란과 갈등의 심화' },
  pentacles: { ko: '펜타클', theme: '돈·현실·몸', up: '현실적인 성과와 안정', rev: '재정·건강 관리의 빈틈' },
} as const;

const RANKS: Array<[string, string, string, string]> = [
  // [표기, 영어, 정방향 주제, 역방향 주제]
  ['에이스', 'Ace', '새로운 씨앗과 시작의 기회', '기회를 놓치거나 시작이 늦어짐'],
  ['2', 'Two', '선택과 균형 맞추기', '우유부단과 균형 붕괴'],
  ['3', 'Three', '확장과 협력을 통한 성장', '협력의 삐걱거림과 지연'],
  ['4', 'Four', '안정과 기반 다지기', '정체와 안주'],
  ['5', 'Five', '갈등과 변화 속의 시험', '갈등의 해소 또는 회피'],
  ['6', 'Six', '회복과 주고받음의 조화', '불균형한 주고받음'],
  ['7', 'Seven', '평가와 전략적 판단', '판단 착오와 과부하'],
  ['8', 'Eight', '빠른 전개와 숙련', '지연과 산만함'],
  ['9', 'Nine', '거의 다 온 성취와 자립', '불안과 과로'],
  ['10', 'Ten', '완성과 그에 따르는 무게', '부담 과다와 정리 필요'],
  ['페이지', 'Page', '배움과 소식, 서툰 시작', '미숙함과 나쁜 소식'],
  ['나이트', 'Knight', '행동으로 옮기는 추진', '성급함과 방향 없는 질주'],
  ['퀸', 'Queen', '성숙하게 돌보고 다스리는 힘', '감정 과잉과 간섭'],
  ['킹', 'King', '책임지고 이끄는 완성된 힘', '권위주의와 통제욕'],
];

function buildDeck(): TarotCard[] {
  const deck: TarotCard[] = MAJOR.map(([ko, en, up, rev, mUp, mRev], i) => ({
    id: `major-${i}`,
    nameKo: ko,
    nameEn: en,
    arcana: 'major',
    keywordsUpright: up,
    keywordsReversed: rev,
    meaningUpright: mUp,
    meaningReversed: mRev,
  }));
  for (const [suit, info] of Object.entries(SUITS) as Array<[keyof typeof SUITS, (typeof SUITS)[keyof typeof SUITS]]>) {
    RANKS.forEach(([rankKo, rankEn, upTheme, revTheme], i) => {
      deck.push({
        id: `${suit}-${i + 1}`,
        nameKo: `${info.ko} ${rankKo}`,
        nameEn: `${rankEn} of ${suit[0].toUpperCase()}${suit.slice(1)}`,
        arcana: 'minor',
        suit,
        keywordsUpright: [info.up, upTheme],
        keywordsReversed: [info.rev, revTheme],
        meaningUpright: `${info.theme} 영역에서 ${upTheme}을(를) 뜻한다.`,
        meaningReversed: `${info.theme} 영역에서 ${revTheme}을(를) 뜻한다.`,
      });
    });
  }
  return deck;
}

export const DECK: TarotCard[] = buildDeck();

export const SPREADS = {
  one: { nameKo: '원카드', positions: ['지금 이 질문에 대한 핵심'] },
  three: { nameKo: '쓰리카드', positions: ['과거·원인', '현재·상황', '미래·조언'] },
  five: {
    nameKo: '파이브카드',
    positions: ['현재 상황', '장애물', '과거의 영향', '가까운 미래', '최종 조언'],
  },
  celtic_cross: {
    nameKo: '켈틱크로스',
    positions: [
      '현재 상황', '교차하는 영향', '무의식·기반', '과거', '의식·목표',
      '가까운 미래', '나의 태도', '주변 환경', '희망과 두려움', '최종 결과',
    ],
  },
} as const;

export type SpreadId = keyof typeof SPREADS;

/** seed가 있으면 결정적 PRNG, 없으면 crypto 난수 */
function makeRandom(seed?: string): () => number {
  if (!seed) return () => randomInt(0, 2 ** 31) / 2 ** 31;
  let state = createHash('sha256').update(seed).digest().readUInt32LE(0) || 1;
  return () => {
    // xorshift32
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 2 ** 32;
  };
}

export interface DrawnCard {
  position: string;
  card: TarotCard;
  reversed: boolean;
}

export function drawTarot(opts: {
  spread?: SpreadId;
  allowReversed?: boolean;
  seed?: string;
}): { spread: SpreadId; spreadNameKo: string; drawn: DrawnCard[] } {
  const spread = opts.spread ?? 'three';
  const positions = SPREADS[spread].positions;
  const rand = makeRandom(opts.seed);
  const pool = [...DECK];
  // Fisher-Yates (필요한 만큼만)
  for (let i = 0; i < positions.length; i++) {
    const j = i + Math.floor(rand() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const drawn = positions.map((position, i) => ({
    position,
    card: pool[i],
    reversed: (opts.allowReversed ?? true) && rand() < 0.3,
  }));
  return { spread, spreadNameKo: SPREADS[spread].nameKo, drawn };
}

export function findCard(query: string): TarotCard | undefined {
  const q = query.trim().toLowerCase();
  return DECK.find(
    (c) =>
      c.id === q ||
      c.nameKo === query.trim() ||
      c.nameEn.toLowerCase() === q ||
      c.nameKo.replace(/\s/g, '') === query.trim().replace(/\s/g, ''),
  );
}
