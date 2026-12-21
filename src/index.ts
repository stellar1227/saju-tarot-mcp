/**
 * 사주·타로 MCP 서버 — 원격 Streamable HTTP, stateless 모드.
 *
 * 설계 원칙: 계산은 서버가 정확히 하고, 해석은 사용자의 AI가 한다.
 * 모든 도구는 구조화된 JSON을 반환하고, 해석 가이드(note)를 함께 준다.
 *
 * 무료 도구: tarot_draw, tarot_meaning, saju_chart, daily_fortune
 * (프리미엄 도구 + API 키 과금은 추후 확장 지점 — README 참고)
 */
import express, { type Request, type Response } from 'express';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { drawTarot, findCard, SPREADS, type SpreadId } from './tarot.js';
import { calculateSaju } from './saju.js';
import { dailyFortune } from './fortune.js';
import { buildSajuPrompt, buildTarotPrompt } from './prompt.js';

function jsonResult(data: unknown) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }],
    structuredContent: data as Record<string, unknown>,
  };
}

function errorResult(message: string) {
  return {
    content: [{ type: 'text' as const, text: `오류: ${message}` }],
    isError: true,
  };
}

export function createServer(): McpServer {
  const server = new McpServer({
    name: 'saju-tarot-mcp',
    version: '0.2.0',
  });

  server.registerTool(
    'tarot_draw',
    {
      title: '타로 카드 뽑기',
      description:
        '질문에 대해 타로 카드를 뽑습니다. 스프레드: one(원카드), three(과거·현재·미래, 기본), five(파이브카드), celtic_cross(켈틱크로스 10장). ' +
        '반환된 카드와 위치, 정/역방향, 키워드를 바탕으로 사용자의 질문 맥락에 맞게 해석해 주세요.',
      inputSchema: {
        question: z.string().describe('사용자의 질문 (해석 맥락용으로 그대로 반환됨)'),
        spread: z
          .enum(['one', 'three', 'five', 'celtic_cross'])
          .optional()
          .describe('스프레드 종류 (기본 three)'),
        allowReversed: z.boolean().optional().describe('역방향 허용 여부 (기본 true)'),
      },
    },
    async ({ question, spread, allowReversed }) => {
      const result = drawTarot({
        spread: (spread ?? 'three') as SpreadId,
        allowReversed,
      });
      return jsonResult({
        question,
        spread: result.spread,
        spreadNameKo: result.spreadNameKo,
        cards: result.drawn.map(({ position, card, reversed }) => ({
          position,
          nameKo: card.nameKo,
          nameEn: card.nameEn,
          arcana: card.arcana,
          reversed,
          keywords: reversed ? card.keywordsReversed : card.keywordsUpright,
          meaning: reversed ? card.meaningReversed : card.meaningUpright,
        })),
        note: '카드 의미는 키워드 중심의 재료입니다. 질문 맥락에 맞게 자연스럽게 풀어 해석해 주세요. 단정적인 예언보다는 참고용으로 전하세요.',
      });
    },
  );

  server.registerTool(
    'tarot_meaning',
    {
      title: '타로 카드 의미 조회',
      description:
        '카드 이름(한글/영어)으로 정방향·역방향 의미와 키워드를 조회합니다. 예: "탑", "The Tower", "완드 에이스", "Ace of Wands"',
      inputSchema: {
        card: z.string().describe('카드 이름 (한글 또는 영어)'),
      },
    },
    async ({ card }) => {
      const found = findCard(card);
      if (!found) {
        return errorResult(
          `"${card}" 카드를 찾지 못했습니다. 한글 이름(예: 탑, 완드 에이스)이나 영어 이름(예: The Tower)으로 다시 시도해 주세요.`,
        );
      }
      return jsonResult({
        nameKo: found.nameKo,
        nameEn: found.nameEn,
        arcana: found.arcana,
        suit: found.suit ?? null,
        upright: { keywords: found.keywordsUpright, meaning: found.meaningUpright },
        reversed: { keywords: found.keywordsReversed, meaning: found.meaningReversed },
      });
    },
  );

  server.registerTool(
    'saju_chart',
    {
      title: '사주팔자 계산',
      description:
        '생년월일시로 사주팔자(연주·월주·일주·시주), 십신, 오행 분포, 공망, 대운(성별 입력 시)을 계산합니다. ' +
        '한국천문연구원 정본 만세력 기반이며 연주는 입춘, 월주는 절기 경계 기준입니다. ' +
        '계산 결과를 바탕으로 일간과 오행 균형, 십신을 중심으로 해석해 주세요.',
      inputSchema: {
        birthDate: z.string().describe('생년월일 YYYY-MM-DD'),
        birthTime: z
          .string()
          .optional()
          .describe('출생시각 HH:MM (24시간제). 모르면 생략 — 시주 제외하고 계산'),
        calendar: z
          .enum(['solar', 'lunar'])
          .optional()
          .describe('양력(solar, 기본) / 음력(lunar)'),
        isLeapMonth: z.boolean().optional().describe('음력 윤달 여부'),
        gender: z
          .enum(['male', 'female'])
          .optional()
          .describe('성별 — 대운 계산에 필요'),
        trueSolarTime: z
          .boolean()
          .optional()
          .describe('진태양시 보정 적용 여부 (기본 false)'),
        longitude: z
          .number()
          .optional()
          .describe('출생지 경도 (진태양시 보정 시, 기본 127.5)'),
      },
    },
    async (args) => {
      try {
        return jsonResult(calculateSaju(args));
      } catch (e) {
        return errorResult(e instanceof Error ? e.message : String(e));
      }
    },
  );

  server.registerTool(
    'daily_fortune',
    {
      title: '오늘의 운세',
      description:
        '오늘의 일진과 운세 점수, 행운 요소를 반환합니다. 생년월일을 주면 본인 일간과의 관계 재료가 함께 제공됩니다.',
      inputSchema: {
        date: z.string().optional().describe('날짜 YYYY-MM-DD (기본: 오늘, 한국시간)'),
        birthDate: z
          .string()
          .optional()
          .describe('생년월일 YYYY-MM-DD (양력) — 개인화 재료용'),
      },
    },
    async (args) => {
      try {
        return jsonResult(dailyFortune(args));
      } catch (e) {
        return errorResult(e instanceof Error ? e.message : String(e));
      }
    },
  );

  return server;
}

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // 프로토타입용 CORS — 운영 배포 시 허용 오리진을 좁힐 것
  app.use((_req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Accept, Authorization, Mcp-Session-Id, MCP-Protocol-Version');
    res.header('Access-Control-Expose-Headers', 'Mcp-Session-Id');
    next();
  });
  app.options('/mcp', (_req, res) => res.sendStatus(204));

  app.get('/api/info', (_req, res) => {
    res.json({
      name: 'saju-tarot-mcp',
      version: '0.2.0',
      description: '사주·타로 MCP 서버. 계산은 서버가, 해석은 사용자의 AI가.',
      mcpEndpoint: '/mcp',
      tools: ['tarot_draw', 'tarot_meaning', 'saju_chart', 'daily_fortune'],
      spreads: Object.keys(SPREADS),
    });
  });
  app.get('/health', (_req, res) => res.json({ ok: true }));

  // ---------- 웹 UI용 JSON API ----------
  // 해석은 제공하지 않는다. 계산 결과 + 사용자 AI에 붙여넣을 프롬프트를 반환한다.
  const sajuApiSchema = z.object({
    birthDate: z.string(),
    birthTime: z.string().optional(),
    calendar: z.enum(['solar', 'lunar']).optional(),
    isLeapMonth: z.boolean().optional(),
    gender: z.enum(['male', 'female']).optional(),
    concern: z.string().max(500).optional(),
  });
  app.post('/api/saju', (req, res) => {
    const parsed = sajuApiSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: '입력값이 올바르지 않습니다.' });
    }
    try {
      const { concern, ...input } = parsed.data;
      const result = calculateSaju(input);
      res.json({ result, prompt: buildSajuPrompt(result, concern) });
    } catch (e) {
      res.status(400).json({ error: e instanceof Error ? e.message : String(e) });
    }
  });

  const tarotApiSchema = z.object({
    question: z.string().min(1).max(500),
    spread: z.enum(['one', 'three', 'five', 'celtic_cross']).optional(),
    allowReversed: z.boolean().optional(),
  });
  app.post('/api/tarot', (req, res) => {
    const parsed = tarotApiSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: '질문을 입력해 주세요.' });
    }
    const { question, spread, allowReversed } = parsed.data;
    const drawn = drawTarot({ spread: (spread ?? 'three') as SpreadId, allowReversed });
    res.json({
      result: {
        question,
        spread: drawn.spread,
        spreadNameKo: drawn.spreadNameKo,
        cards: drawn.drawn.map(({ position, card, reversed }) => ({
          position,
          id: card.id,
          nameKo: card.nameKo,
          nameEn: card.nameEn,
          arcana: card.arcana,
          suit: card.suit ?? null,
          reversed,
          keywords: reversed ? card.keywordsReversed : card.keywordsUpright,
          meaning: reversed ? card.meaningReversed : card.meaningUpright,
        })),
      },
      prompt: buildTarotPrompt(question, drawn),
    });
  });

  // 웹 UI 정적 파일 (public/index.html) — dist/와 src/ 양쪽에서 ../public
  const publicDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
  app.use(express.static(publicDir));

  // Stateless Streamable HTTP: 요청마다 서버/트랜스포트 생성
  app.post('/mcp', async (req: Request, res: Response) => {
    try {
      const server = createServer();
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      });
      res.on('close', () => {
        transport.close();
        server.close();
      });
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (e) {
      console.error('MCP 요청 처리 오류:', e);
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: '2.0',
          error: { code: -32603, message: 'Internal server error' },
          id: null,
        });
      }
    }
  });

  // stateless 모드에서는 GET(SSE 스트림)/DELETE(세션 종료) 미지원
  const methodNotAllowed = (_req: Request, res: Response) => {
    res.status(405).json({
      jsonrpc: '2.0',
      error: { code: -32000, message: 'Method not allowed (stateless server)' },
      id: null,
    });
  };
  app.get('/mcp', methodNotAllowed);
  app.delete('/mcp', methodNotAllowed);

  return app;
}

// 직접 실행 시에만 리슨 (테스트에서는 createApp만 import)
const isMain = process.argv[1]?.endsWith('index.js') || process.argv[1]?.endsWith('index.ts');
if (isMain) {
  const port = Number(process.env.PORT ?? 3000);
  createApp().listen(port, () => {
    console.log(`사주·타로 MCP 서버 실행 중: http://localhost:${port}/mcp`);
  });
}
