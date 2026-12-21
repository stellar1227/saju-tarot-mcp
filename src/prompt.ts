/**
 * 웹 UI용 해석 프롬프트 생성.
 *
 * 웹 UI는 해석을 직접 제공하지 않는다. 서버가 정확히 계산한 결과를
 * 사용자가 자기 AI(ChatGPT/Claude 등)에 붙여넣을 수 있는 프롬프트로 포장한다.
 * 사용자의 AI는 사용자의 맥락을 이미 알고 있으므로, 그 맥락을 반영해
 * 개인화된 해석을 하도록 지시하는 것이 핵심 차별점이다.
 */
import type { calculateSaju } from './saju.js';
import type { drawTarot } from './tarot.js';

type SajuResult = ReturnType<typeof calculateSaju>;
type TarotResult = ReturnType<typeof drawTarot>;

const PERSONALIZE =
  '너는 나를 이미 알고 있는 내 AI야. 우리 대화에서 알고 있는 내 성격, 직업, 요즘 고민과 상황을 맥락으로 반영해서, ' +
  '일반론이 아니라 나에게 맞춘 해석으로 풀어줘. 모르는 부분은 단정하지 말고 물어봐도 좋아.';

export function buildSajuPrompt(result: SajuResult, concern?: string): string {
  const { input, pillars, dayMaster, fiveElements, voidBranches, luckPillars } = result;
  const pillarLine = (key: string) => {
    const p = pillars[key];
    if (!p) return null;
    return `- ${p.label}: ${p.korean}(${p.hanja}) — 천간 ${p.stem}(${p.stemElement}, 십신 ${p.tenGodStem}) / 지지 ${p.branch}(${p.branchElement}, 십신 ${p.tenGodBranch})`;
  };
  const lines = [
    '내 사주를 해석해줘. 아래 사주팔자는 한국천문연구원 정본 만세력으로 정확히 계산한 값이야. 다시 계산하지 말고 이 값을 그대로 써줘.',
    '',
    PERSONALIZE,
    '',
    '[출생 정보]',
    `- ${input.calendar === 'lunar' ? '음력' : '양력'} ${input.birthDate}${input.isLeapMonth ? ' (윤달)' : ''}${input.birthTime ? ` ${input.birthTime}` : ' (출생시각 모름 — 시주 제외)'}`,
    ...(input.gender ? [`- 성별: ${input.gender === 'female' ? '여성' : '남성'}`] : []),
    '',
    '[사주팔자]',
    ...['year', 'month', 'day', 'hour'].map(pillarLine).filter(Boolean),
    `- 일간: ${dayMaster.stem}(${dayMaster.element}, ${dayMaster.yinYang})`,
    `- 오행 분포(${result.fiveElementsBasis}): ${Object.entries(fiveElements).map(([e, n]) => `${e} ${n}`).join(', ')}`,
    `- 공망: ${voidBranches.join(', ')}`,
  ];
  if (luckPillars) {
    lines.push(
      `- 대운(${luckPillars.direction}, ${luckPillars.startAge}세부터): ${luckPillars.pillars.map((p) => `${p.age}세 ${p.korean}`).join(' → ')}`,
    );
  }
  if (concern?.trim()) {
    lines.push('', `[특히 궁금한 점]`, concern.trim());
  }
  lines.push(
    '',
    '[해석해줘]',
    '1. 일간과 오행 균형으로 본 내 기본 성향과 강점',
    '2. 십신으로 본 직업·돈·관계의 흐름',
    ...(luckPillars ? ['3. 지금 대운의 흐름과 앞으로의 전환점'] : []),
    `${luckPillars ? '4' : '3'}. 올해 조심하면 좋을 점과 활용하면 좋을 점`,
    '',
    '단정적인 예언처럼 말하지 말고, 참고용으로 따뜻하게 풀어줘. 전문 용어는 쉽게 설명해줘.',
  );
  return lines.join('\n');
}

export function buildTarotPrompt(question: string, result: TarotResult): string {
  const lines = [
    '내 타로 리딩을 해석해줘. 아래 카드는 방금 직접 뽑은 결과야.',
    '',
    PERSONALIZE,
    '',
    `[질문] ${question.trim()}`,
    `[스프레드] ${result.spreadNameKo}`,
    '',
    '[뽑은 카드]',
    ...result.drawn.map(({ position, card, reversed }, i) => {
      const keywords = reversed ? card.keywordsReversed : card.keywordsUpright;
      const meaning = reversed ? card.meaningReversed : card.meaningUpright;
      return `${i + 1}. ${position} — ${card.nameKo}(${card.nameEn}) ${reversed ? '역방향' : '정방향'}\n   키워드: ${keywords.join(', ')}\n   기본 의미: ${meaning}`;
    }),
    '',
    '[해석해줘]',
    '카드들을 따로따로가 아니라 하나의 이야기로 엮어서, 내 질문에 대한 답과 지금 하면 좋을 행동을 구체적으로 제안해줘. ' +
      '단정적인 예언보다는 참고용으로, 따뜻하게 풀어줘.',
  ];
  return lines.join('\n');
}
