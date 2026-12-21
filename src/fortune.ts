/**
 * 오늘의 운세.
 *
 * 그날의 일진(日辰)과 (주어지면) 사용자의 일간 관계를 재료로,
 * 날짜+생년월일 해시로 결정적으로 점수·행운 요소를 뽑는다.
 * 같은 날 같은 사람은 항상 같은 결과가 나온다. 오락용임을 결과에 명시한다.
 */
import { createHash } from 'node:crypto';
import { calculateSaju, dayPillarOf } from './saju.js';

const LUCKY_COLORS = ['빨강', '파랑', '노랑', '초록', '보라', '분홍', '하양', '검정', '주황', '하늘'];
const DIRECTIONS = ['동쪽', '서쪽', '남쪽', '북쪽', '동남쪽', '서북쪽'];
const KEYWORDS = [
  '새로운 만남', '돈의 흐름', '휴식', '집중', '정리', '도전', '소통', '건강 관리',
  '배움', '기다림', '결단', '감사', '여행', '창작', '인내', '행운의 우연',
];
const CAUTIONS = [
  '충동구매 조심', '말실수 조심', '과로 조심', '약속 시간 확인', '문서·숫자 재확인',
  '감정적인 답장은 한 박자 쉬고', '운전·이동 시 여유 있게', '잊고 있던 일 챙기기',
];

function seededPick<T>(seed: string, salt: string, arr: readonly T[]): T {
  const h = createHash('sha256').update(`${seed}:${salt}`).digest();
  return arr[h.readUInt32LE(0) % arr.length];
}

function seededScore(seed: string, salt: string): number {
  const h = createHash('sha256').update(`${seed}:${salt}`).digest();
  return 40 + (h.readUInt32LE(0) % 61); // 40~100
}

export function todayKst(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());
}

export function dailyFortune(opts: { date?: string; birthDate?: string }) {
  const date = opts.date ?? todayKst();
  const day = dayPillarOf(date);
  const seed = `${date}:${opts.birthDate ?? 'anonymous'}`;

  let personal: Record<string, unknown> | null = null;
  if (opts.birthDate) {
    const saju = calculateSaju({ birthDate: opts.birthDate });
    personal = {
      dayMaster: saju.dayMaster,
      note: `오늘 일진 ${day.korean}(${day.stemElement}·${day.branchElement})과 본인 일간 ${saju.dayMaster.stem}(${saju.dayMaster.element})의 관계를 중심으로 해석해 주세요.`,
    };
  }

  return {
    date,
    dayPillar: day,
    scores: {
      overall: seededScore(seed, 'overall'),
      money: seededScore(seed, 'money'),
      love: seededScore(seed, 'love'),
      work: seededScore(seed, 'work'),
      health: seededScore(seed, 'health'),
    },
    keyword: seededPick(seed, 'keyword', KEYWORDS),
    caution: seededPick(seed, 'caution', CAUTIONS),
    lucky: {
      color: seededPick(seed, 'color', LUCKY_COLORS),
      number: 1 + (createHash('sha256').update(`${seed}:number`).digest().readUInt32LE(0) % 45),
      direction: seededPick(seed, 'direction', DIRECTIONS),
    },
    personal,
    disclaimer: '오락용 운세입니다. 중요한 결정의 근거로 쓰지 마세요.',
  };
}
