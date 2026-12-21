/**
 * 사주팔자 계산 래퍼.
 *
 * 계산 자체는 한국천문연구원(KASI) 정본 데이터 기반 `manseryeok` 라이브러리에 맡긴다.
 * - 연주: 입춘 절입 순간 기준, 월주: 절기(節) 경계 기준
 * - 음양력 변환: KASI 정본 (윤달 포함)
 * - 진태양시 보정 옵션 지원
 * 이 모듈은 MCP 도구 입력을 검증하고, 해석하는 AI가 쓰기 좋은 JSON으로 정리만 한다.
 */
import { calculateFourPillars } from 'manseryeok';

export interface SajuInput {
  /** YYYY-MM-DD */
  birthDate: string;
  /** HH:MM (24시간제). 모르면 생략 — 시주는 제외하고 계산한다 */
  birthTime?: string;
  calendar?: 'solar' | 'lunar';
  isLeapMonth?: boolean;
  gender?: 'male' | 'female';
  /** 진태양시 보정 적용 여부 (기본 false). true면 longitude 기본 127.5 */
  trueSolarTime?: boolean;
  longitude?: number;
}

const ELEMENTS = ['목', '화', '토', '금', '수'] as const;

export function calculateSaju(input: SajuInput) {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.birthDate);
  if (!dateMatch) throw new Error('birthDate는 YYYY-MM-DD 형식이어야 합니다.');
  const [, y, m, d] = dateMatch.map(Number) as unknown as [string, number, number, number];

  const hourUnknown = !input.birthTime;
  let hour = 12;
  let minute = 0;
  if (input.birthTime) {
    const timeMatch = /^(\d{1,2}):(\d{2})$/.exec(input.birthTime);
    if (!timeMatch) throw new Error('birthTime은 HH:MM 형식이어야 합니다.');
    hour = Number(timeMatch[1]);
    minute = Number(timeMatch[2]);
    if (hour > 23 || minute > 59) throw new Error('birthTime 범위를 벗어났습니다.');
  }

  const r = calculateFourPillars({
    year: y,
    month: m,
    day: d,
    hour,
    minute,
    isLunar: input.calendar === 'lunar',
    isLeapMonth: input.isLeapMonth ?? false,
    gender: input.gender,
    trueSolarTime: input.trueSolarTime
      ? { longitude: input.longitude ?? 127.5 }
      : undefined,
  });

  const pillar = (
    name: 'year' | 'month' | 'day' | 'hour',
    label: string,
  ) => ({
    label,
    korean: r[`${name}String`],
    hanja: r[`${name}Hanja`],
    stem: r[name].heavenlyStem,
    branch: r[name].earthlyBranch,
    stemElement: r[`${name}Element`].stem,
    branchElement: r[`${name}Element`].branch,
    stemYinYang: r[`${name}YinYang`].stem,
    branchYinYang: r[`${name}YinYang`].branch,
    tenGodStem: r.tenGods[name].stem,
    tenGodBranch: r.tenGods[name].branch,
  });

  const pillars: Record<string, ReturnType<typeof pillar>> = {
    year: pillar('year', '연주'),
    month: pillar('month', '월주'),
    day: pillar('day', '일주'),
  };
  if (!hourUnknown) pillars.hour = pillar('hour', '시주');

  // 오행 분포 (천간+지지, 시주 제외 시 6자 기준)
  const fiveElements: Record<string, number> = Object.fromEntries(
    ELEMENTS.map((e) => [e, 0]),
  );
  for (const p of Object.values(pillars)) {
    fiveElements[p.stemElement]++;
    fiveElements[p.branchElement]++;
  }

  return {
    input: {
      birthDate: input.birthDate,
      birthTime: input.birthTime ?? null,
      calendar: input.calendar ?? 'solar',
      isLeapMonth: input.isLeapMonth ?? false,
      gender: input.gender ?? null,
      trueSolarTimeApplied: input.trueSolarTime ?? false,
    },
    summary: hourUnknown
      ? `${r.yearString}연주, ${r.monthString}월주, ${r.dayString}일주 (출생시각 미상 — 시주 제외)`
      : r.toString(),
    pillars,
    dayMaster: {
      stem: r.day.heavenlyStem,
      element: r.dayElement.stem,
      yinYang: r.dayYinYang.stem,
      note: '일간(日干) — 사주 해석의 중심이 되는 글자',
    },
    fiveElements,
    fiveElementsBasis: hourUnknown ? '연·월·일주 6자 기준' : '사주팔자 8자 기준',
    voidBranches: r.voidBranches,
    luckPillars: r.luckPillars
      ? {
          direction: r.luckPillars.forward ? '순행' : '역행',
          startAge: r.luckPillars.startAge,
          pillars: r.luckPillars.pillars.map((p) => ({ age: p.age, korean: p.korean })),
        }
      : null,
    luckPillarsNote: r.luckPillars
      ? undefined
      : '성별(gender)을 주면 대운이 함께 계산됩니다.',
    calculationBasis:
      '한국천문연구원(KASI) 정본 만세력 기반. 연주는 입춘 절입 순간, 월주는 절기 경계 기준.',
  };
}

/** 특정 날짜의 일진(日辰) — daily_fortune용 */
export function dayPillarOf(dateStr: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) throw new Error('date는 YYYY-MM-DD 형식이어야 합니다.');
  const r = calculateFourPillars({
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
    hour: 12,
    minute: 0,
  });
  return {
    korean: r.dayString,
    hanja: r.dayHanja,
    stem: r.day.heavenlyStem,
    branch: r.day.earthlyBranch,
    stemElement: r.dayElement.stem,
    branchElement: r.dayElement.branch,
  };
}
