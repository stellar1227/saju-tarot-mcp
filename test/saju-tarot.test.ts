import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DECK, drawTarot, findCard } from '../src/tarot.js';
import { calculateSaju, dayPillarOf } from '../src/saju.js';
import { dailyFortune } from '../src/fortune.js';
import { createApp } from '../src/index.js';
import type { AddressInfo } from 'node:net';

// ---------- 타로 ----------
test('덱은 78장이고 id가 중복되지 않는다', () => {
  assert.equal(DECK.length, 78);
  assert.equal(new Set(DECK.map((c) => c.id)).size, 78);
  assert.equal(DECK.filter((c) => c.arcana === 'major').length, 22);
  assert.equal(DECK.filter((c) => c.arcana === 'minor').length, 56);
});

test('스프레드별 장수와 위치가 맞다', () => {
  assert.equal(drawTarot({ spread: 'one' }).drawn.length, 1);
  assert.equal(drawTarot({ spread: 'three' }).drawn.length, 3);
  assert.equal(drawTarot({ spread: 'five' }).drawn.length, 5);
  assert.equal(drawTarot({ spread: 'celtic_cross' }).drawn.length, 10);
  const three = drawTarot({ spread: 'three' });
  assert.deepEqual(three.drawn.map((d) => d.position), ['과거·원인', '현재·상황', '미래·조언']);
});

test('한 번 뽑은 카드가 중복되지 않는다', () => {
  for (let i = 0; i < 50; i++) {
    const ids = drawTarot({ spread: 'celtic_cross' }).drawn.map((d) => d.card.id);
    assert.equal(new Set(ids).size, ids.length);
  }
});

test('seed가 같으면 같은 결과가 나온다', () => {
  const a = drawTarot({ spread: 'three', seed: '테스트' });
  const b = drawTarot({ spread: 'three', seed: '테스트' });
  assert.deepEqual(
    a.drawn.map((d) => [d.card.id, d.reversed]),
    b.drawn.map((d) => [d.card.id, d.reversed]),
  );
});

test('allowReversed=false면 역방향이 없다', () => {
  for (let i = 0; i < 20; i++) {
    assert.ok(drawTarot({ spread: 'celtic_cross', allowReversed: false }).drawn.every((d) => !d.reversed));
  }
});

test('카드 이름으로 조회된다 (한글/영어)', () => {
  assert.equal(findCard('탑')?.nameEn, 'The Tower');
  assert.equal(findCard('The Tower')?.nameKo, '탑');
  assert.equal(findCard('완드 에이스')?.nameEn, 'Ace of Wands');
  assert.equal(findCard('없는카드'), undefined);
});

// ---------- 사주 (KASI 정본 만세력 기준 알려진 값) ----------
test('양력 1992-10-24 05:30 → 임신·경술·계유·을묘', () => {
  const r = calculateSaju({ birthDate: '1992-10-24', birthTime: '05:30' });
  assert.equal(r.pillars.year.korean, '임신');
  assert.equal(r.pillars.month.korean, '경술');
  assert.equal(r.pillars.day.korean, '계유');
  assert.equal(r.pillars.hour.korean, '을묘');
  assert.equal(r.dayMaster.stem, '계');
  assert.equal(r.dayMaster.element, '수');
});

test('음력 입력이 양력과 같은 결과를 낸다 (음력 1992-09-29 = 양력 1992-10-24)', () => {
  const solar = calculateSaju({ birthDate: '1992-10-24', birthTime: '05:30' });
  const lunar = calculateSaju({ birthDate: '1992-09-29', birthTime: '05:30', calendar: 'lunar' });
  assert.deepEqual(
    [lunar.pillars.year.korean, lunar.pillars.month.korean, lunar.pillars.day.korean, lunar.pillars.hour.korean],
    [solar.pillars.year.korean, solar.pillars.month.korean, solar.pillars.day.korean, solar.pillars.hour.korean],
  );
});

test('연주는 입춘 기준으로 바뀐다 (2024 입춘 2/4)', () => {
  // 입춘 전: 계묘년, 입춘 후: 갑진년
  assert.equal(calculateSaju({ birthDate: '2024-02-03', birthTime: '12:00' }).pillars.year.korean, '계묘');
  assert.equal(calculateSaju({ birthDate: '2024-02-05', birthTime: '12:00' }).pillars.year.korean, '갑진');
});

test('자시(23:30) 기본 관법: 당일 일주 유지', () => {
  const r = calculateSaju({ birthDate: '2024-03-10', birthTime: '23:30' });
  assert.equal(r.pillars.day.korean, '계유');
  assert.equal(r.pillars.hour.korean, '임자');
});

test('출생시각을 모르면 시주를 제외하고 6자 기준으로 오행을 센다', () => {
  const r = calculateSaju({ birthDate: '1992-10-24' });
  assert.equal(r.pillars.hour, undefined);
  const total = Object.values(r.fiveElements).reduce((a, b) => a + b, 0);
  assert.equal(total, 6);
});

test('성별을 주면 대운이 계산된다', () => {
  const r = calculateSaju({ birthDate: '1992-10-24', birthTime: '05:30', gender: 'female' });
  assert.ok(r.luckPillars);
  assert.equal(r.luckPillars!.direction, '역행'); // 임신년(양년) 여자 → 역행
  assert.ok(r.luckPillars!.pillars.length >= 8);
});

test('잘못된 입력은 오류를 던진다', () => {
  assert.throws(() => calculateSaju({ birthDate: '1992/10/24' }));
  assert.throws(() => calculateSaju({ birthDate: '2023-02-30', birthTime: '12:00' }));
  assert.throws(() => calculateSaju({ birthDate: '1992-10-24', birthTime: '25:00' }));
});

test('일진 조회', () => {
  assert.equal(dayPillarOf('2024-03-10').korean, '계유');
});

// ---------- 오늘의 운세 ----------
test('같은 날 같은 사람은 같은 운세', () => {
  const a = dailyFortune({ date: '2026-12-22', birthDate: '1992-10-24' });
  const b = dailyFortune({ date: '2026-12-22', birthDate: '1992-10-24' });
  assert.deepEqual(a.scores, b.scores);
  assert.equal(a.dayPillar.korean, dayPillarOf('2026-12-22').korean);
  for (const score of Object.values(a.scores)) {
    assert.ok(score >= 40 && score <= 100);
  }
});

// ---------- MCP HTTP 통합 ----------
test('MCP 엔드포인트: initialize → tools/list → tools/call', async () => {
  const server = createApp().listen(0);
  try {
    const { port } = server.address() as AddressInfo;
    const url = `http://127.0.0.1:${port}/mcp`;
    const headers = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    };
    const rpc = async (method: string, params: unknown, id: number) => {
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
      });
      assert.equal(res.status, 200, `${method} status`);
      return res.json() as Promise<any>;
    };

    const init = await rpc('initialize', {
      protocolVersion: '2025-03-26',
      capabilities: {},
      clientInfo: { name: 'test', version: '0.0.1' },
    }, 1);
    assert.equal(init.result.serverInfo.name, 'saju-tarot-mcp');

    const list = await rpc('tools/list', {}, 2);
    assert.deepEqual(
      list.result.tools.map((t: any) => t.name).sort(),
      ['daily_fortune', 'saju_chart', 'tarot_draw', 'tarot_meaning'],
    );

    const draw = await rpc('tools/call', {
      name: 'tarot_draw',
      arguments: { question: '이직해도 될까?', spread: 'three' },
    }, 3);
    const drawData = JSON.parse(draw.result.content[0].text);
    assert.equal(drawData.cards.length, 3);
    assert.equal(drawData.question, '이직해도 될까?');

    const saju = await rpc('tools/call', {
      name: 'saju_chart',
      arguments: { birthDate: '1992-10-24', birthTime: '05:30', gender: 'female' },
    }, 4);
    const sajuData = JSON.parse(saju.result.content[0].text);
    assert.equal(sajuData.pillars.day.korean, '계유');
    assert.ok(sajuData.luckPillars);

    const bad = await rpc('tools/call', {
      name: 'saju_chart',
      arguments: { birthDate: '잘못된날짜' },
    }, 5);
    assert.equal(bad.result.isError, true);
  } finally {
    server.close();
  }
});
