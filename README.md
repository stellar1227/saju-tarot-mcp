# 사주·타로 — 웹 UI + MCP 서버

**계산은 서버가 정확히 하고, 해석은 사용자의 AI가 한다**는 원칙으로 만든
사주·타로 서비스입니다. 두 가지 입구가 있습니다.

- **웹 UI** (`/`): 누구나 브라우저로 사주팔자 계산·타로 뽑기 →
  해석 프롬프트가 생성되어 복사하거나 ChatGPT/Claude로 바로 열 수 있습니다.
  커스텀 MCP를 붙일 수 없는 요금제 사용자도 쓸 수 있는 입구입니다.
- **MCP 커넥터** (`/mcp`): 사용자의 AI에 URL 하나로 붙여 쓰는 원격 MCP 서버.
  AI가 직접 계산 도구를 호출하므로 복사·붙여넣기가 없습니다.

사용자의 AI는 사용자의 맥락을 이미 알고 있어, 처음 보는 운세 사이트보다
개인화된 해석이 나오는 것이 차별점입니다.

- 사주 계산: 한국천문연구원(KASI) 정본 만세력 기반 ([manseryeok](https://github.com/yhj1024/manseryeok), MIT)
  - 연주는 입춘 절입 순간, 월주는 절기 경계 기준 / 음양력 변환·윤달 / 진태양시 보정 옵션
- 타로: 78장 전체, 스프레드 4종, 정·역방향
- 전송 방식: MCP Streamable HTTP (stateless) — 세션 없이 요청 단위로 처리

## 도구 (전부 무료)

| 도구 | 설명 | 주요 입력 |
|---|---|---|
| `tarot_draw` | 타로 카드 뽑기 | `question`, `spread`(one/three/five/celtic_cross), `allowReversed` |
| `tarot_meaning` | 카드 의미 조회 | `card` (한글/영어 이름) |
| `saju_chart` | 사주팔자·십신·오행·공망·대운 계산 | `birthDate`, `birthTime`(선택), `calendar`(solar/lunar), `gender`(대운용) |
| `daily_fortune` | 오늘의 운세 (일진·점수·행운 요소) | `date`(선택), `birthDate`(선택, 개인화) |

모든 도구는 구조화된 JSON + 해석 가이드(`note`)를 반환합니다.
출생시각을 모르면 `birthTime`을 생략하세요 — 시주를 제외한 6자 기준으로 계산합니다.

## 로컬 실행

```bash
npm install
npm run build
npm start          # http://localhost:3000/mcp
# 개발 모드: npm run dev
# 테스트:   npm test
```

포트는 `PORT` 환경변수로 바꿀 수 있습니다.

동작 확인:

```bash
curl -s -X POST http://localhost:3000/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"saju_chart","arguments":{"birthDate":"1992-10-24","birthTime":"05:30","gender":"female"}}}'
```

## AI에 연결하기

먼저 서버를 공개 URL로 배포해야 합니다 (아래 배포 참고). 배포된 주소가
`https://your-domain.example/mcp` 라고 가정합니다.

### 클로드 (claude.ai / 데스크탑 앱)

설정 → 커넥터(Connectors) → **커스텀 커넥터 추가** → URL에 `https://your-domain.example/mcp` 입력.
추가한 뒤 대화에서 "타로 뽑아줘", "내 사주 봐줘"처럼 말하면 됩니다.

### 클로드 코드 (Claude Code)

```bash
claude mcp add --transport http saju-tarot https://your-domain.example/mcp
```

### 지피티 (ChatGPT)

설정 → 커넥터 → **개발자 모드(Developer mode)** 활성화 → 커넥터 만들기 →
MCP 서버 URL에 `https://your-domain.example/mcp` 입력.
(개발자 모드는 유료 플랜에서 제공되며, 정책은 바뀔 수 있습니다.)

### 로컬 서버를 그대로 붙이려면

클로드 데스크탑 등 stdio만 지원하는 클라이언트는 `mcp-remote` 브리지를 씁니다:

```json
{
  "mcpServers": {
    "saju-tarot": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "http://localhost:3000/mcp"]
    }
  }
}
```

## 배포

stateless HTTP 서버라 어디든 올릴 수 있습니다. `PORT` 환경변수만 맞추면 됩니다.

- **Render / Railway / Fly.io**: 빌드 `npm run build`, 시작 `npm start`
- HTTPS는 플랫폼 기본 도메인으로 충분합니다. 커스텀 도메인을 붙이면 공유하기 좋습니다.
- 운영 시 TODO: CORS 허용 오리진 좁히기 (`src/index.ts`), rate limit, 요청 로깅

## 유료화 확장 지점 (아직 미구현)

무료 도구로 인지도를 쌓은 뒤, 고급 기능만 API 키로 여는 구조를 염두에 뒀습니다.

- 프리미엄 후보: 궁합 계산, 대운·세운 상세, 신년운세, 타로 연간 스프레드
- 방식: 결제 후 API 키 발급 → 사용자가 커넥터 설정에 키 입력 →
  서버가 `Authorization: Bearer <key>` 헤더를 검증해 프리미엄 도구만 허용
- 해석은 여전히 사용자 AI가 하므로, 파는 것은 "정확한 계산 데이터와 고급 기능 접근권"입니다

## 주의

- 운세·타로 결과는 오락용입니다. 도구 응답에도 이 문구가 포함됩니다.
- 사주 계산 결과는 만세력 기준값이며, 학파에 따라 자시 처리·대운수 등에서 차이가 날 수 있습니다.
  (자시 기본값: 자정 기준. 진태양시 보정은 옵션)
- 생년월일시는 서버에 저장하지 않습니다 (stateless, 로깅 없음).

## 구조

```
src/
  index.ts    MCP 서버 + Express (Streamable HTTP, stateless) + 웹 UI API
  tarot.ts    78장 카드 데이터, 스프레드, 뽑기 로직
  saju.ts     manseryeok 래퍼 (입력 검증 + JSON 정리)
  fortune.ts   오늘의 운세 (일진 + 결정적 해시)
  prompt.ts   웹 UI용 해석 프롬프트 생성 (사용자 AI에 붙여넣는 글)
public/
  index.html  모바일 우선 웹 UI (사주 입력/타로 뽑기 → 프롬프트 → 내 AI 버튼)
test/
  saju-tarot.test.ts  단위 + MCP HTTP 통합 테스트
  web.test.ts         프롬프트 + 웹 UI/API 테스트
```

웹 UI API: `POST /api/saju`, `POST /api/tarot` — 계산 결과와 해석 프롬프트를 함께 반환합니다.
서버 정보는 `GET /api/info`.

## 라이선스

MIT. 사주 계산 라이브러리 `manseryeok`도 MIT입니다.
