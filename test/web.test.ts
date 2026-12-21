import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/index.js';
import { calculateSaju } from '../src/saju.js';
import { drawTarot } from '../src/tarot.js';
import { buildSajuPrompt, buildTarotPrompt } from '../src/prompt.js';
import type { AddressInfo } from 'node:net';

test('사주 프롬프트에 팔자·일간·개인화 지시가 들어간다', () => {
  const r = calculateSaju({ birthDate: '1992-10-24', birthTime: '05:30', gender: 'female' });
  const prompt = buildSajuPrompt(r, '이직이 궁금해요');
  assert.ok(prompt.includes('임신'));
  assert.ok(prompt.includes('일간: 계'));
  assert.ok(prompt.includes('대운'));
  assert.ok(prompt.includes('이직이 궁금해요'));
  assert.ok(prompt.includes('나를 이미 알고 있는 내 AI'));
});

test('타로 프롬프트에 질문과 카드가 들어간다', () => {
  const drawn = drawTarot({ spread: 'three', seed: '웹테스트' });
  const prompt = buildTarotPrompt('이직해도 될까?', drawn);
  assert.ok(prompt.includes('이직해도 될까?'));
  for (const d of drawn.drawn) assert.ok(prompt.includes(d.card.nameKo));
});

test('웹 UI와 JSON API가 동작하고 /mcp는 유지된다', async () => {
  const server = createApp().listen(0);
  try {
    const { port } = server.address() as AddressInfo;
    const base = `http://127.0.0.1:${port}`;

    const home = await fetch(`${base}/`);
    assert.equal(home.status, 200);
    const html = await home.text();
    assert.ok(html.includes('사주'));
    assert.ok(html.includes('타로 뽑기'));
    assert.ok(html.includes('내 AI'));

    const info = await (await fetch(`${base}/api/info`)).json() as any;
    assert.equal(info.mcpEndpoint, '/mcp');

    const sajuRes = await fetch(`${base}/api/saju`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ birthDate: '1992-10-24', birthTime: '05:30', gender: 'female', concern: '재물운' }),
    });
    assert.equal(sajuRes.status, 200);
    const saju = await sajuRes.json() as any;
    assert.equal(saju.result.pillars.day.korean, '계유');
    assert.ok(saju.prompt.includes('재물운'));

    const badSaju = await fetch(`${base}/api/saju`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ birthDate: '잘못된날짜' }),
    });
    assert.equal(badSaju.status, 400);

    const tarotRes = await fetch(`${base}/api/tarot`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: '이직해도 될까?', spread: 'three' }),
    });
    assert.equal(tarotRes.status, 200);
    const tarot = await tarotRes.json() as any;
    assert.equal(tarot.result.cards.length, 3);
    assert.ok(tarot.prompt.includes('이직해도 될까?'));

    const badTarot = await fetch(`${base}/api/tarot`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: '' }),
    });
    assert.equal(badTarot.status, 400);

    // MCP 엔드포인트 유지 확인 (stateless라 GET은 405)
    const mcpGet = await fetch(`${base}/mcp`);
    assert.equal(mcpGet.status, 405);
  } finally {
    server.close();
  }
});
