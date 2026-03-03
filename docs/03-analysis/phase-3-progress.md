# Phase 3: Notifications & Map 진행 상황

> **작성일**: 2026-02-25
> **Phase**: Do Phase (구현 단계)
> **전체 진행률**: 75% (3/4 완료)

---

## 📊 전체 현황

| Week | 작업 | 상태 | 테스트 | 완료일 |
|------|------|------|--------|--------|
| Week 1 | FCM/SMS Provider 구현 | ✅ 완료 | 16/16 passed | 2026-02-25 |
| Week 2 Day 1-2 | 지도 기반 이벤트 조회 | ✅ 완료 | - | 2026-02-25 |
| Week 2 Day 3-4 | Pressure Trend API | ✅ 완료 | 11/11 passed | 2026-02-25 |
| Week 2 Day 4-5 | E2E 테스트 | ⏳ 대기 | 0/7 | - |

---

## ✅ Week 1: FCM/SMS Provider 구현

### 구현 내용

#### 1. FCM Provider (Firebase Cloud Messaging)
**파일**: `backend/src/modules/notifications/providers/fcm.provider.ts`

```typescript
- Firebase Admin SDK 통합
- FcmMessage 인터페이스 정의
- send() 메서드: 단일 디바이스 푸시
- sendBulk() 메서드: 다중 디바이스 푸시
- onModuleInit(): Firebase 앱 초기화
```

**환경 변수**:
- `FIREBASE_PROJECT_ID`
- `FIREBASE_CLIENT_EMAIL`
- `FIREBASE_PRIVATE_KEY`

#### 2. SMS Provider (Naver Cloud Platform)
**파일**: `backend/src/modules/notifications/providers/sms.provider.ts`

```typescript
- NCP SMS API 통합
- HMAC-SHA256 서명 생성
- send() 메서드: 단일 SMS 발송
- sendBulk() 메서드: 대량 SMS 발송
- makeSignature(): API 인증 서명
```

**환경 변수**:
- `NCP_SERVICE_ID`
- `NCP_ACCESS_KEY`
- `NCP_SECRET_KEY`
- `SMS_FROM_NUMBER`

#### 3. Notifications Service 업데이트
**파일**: `backend/src/modules/notifications/notifications.service.ts`

- `FcmMessage` 인터페이스 사용
- `buildFcmMessage()`: FCM 메시지 생성
- `buildMessageText()`: SMS 문자 메시지 생성
- `event.description || '이벤트 발생'` fallback 처리

### 단위 테스트

**FCM Provider**: `fcm.provider.spec.ts` (8 tests)
```
✅ Firebase Admin SDK 초기화
✅ FCM 메시지 전송 성공
✅ 대량 메시지 전송 성공
✅ 빈 토큰 배열 처리
✅ 실패 토큰 로깅
✅ 오류 처리 (invalid token)
✅ 설정 누락 오류
✅ 전송 실패 오류
```

**SMS Provider**: `sms.provider.spec.ts` (8 tests)
```
✅ SMS 전송 성공
✅ 대량 SMS 전송 성공
✅ HMAC 서명 생성
✅ 빈 전화번호 배열 처리
✅ 설정 누락 오류
✅ 전송 실패 오류
✅ 대량 전송 실패 오류
✅ 초기화 성공
```

**테스트 결과**: 16/16 passed ✅

### 주요 이슈 해결

#### Issue 1: TypeScript 타입 오류
**문제**: `event.description`이 `string | undefined`
```typescript
// Before
body: event.description

// After
body: event.description || '이벤트 발생'
```

#### Issue 2: ConfigService undefined 처리
**문제**: `configService.get()`이 `undefined` 반환 가능
```typescript
// Before
this.serviceId = this.configService.get<string>('NCP_SERVICE_ID');

// After
this.serviceId = this.configService.get<string>('NCP_SERVICE_ID')!;
```

#### Issue 3: Jest 테스트 타입 오류
**문제**: Index signature 누락
```typescript
// Before
const config = { FIREBASE_PROJECT_ID: 'test' };

// After
const config: { [key: string]: string } = { FIREBASE_PROJECT_ID: 'test' };
```

---

## ✅ Week 2 Day 1-2: 지도 기반 이벤트 조회

### 구현 내용

#### 1. Distance Util (Haversine Formula)
**파일**: `backend/src/modules/events/utils/distance.util.ts`

```typescript
export function calculateDistance(
  lat1: number, lon1: number,
  lat2: number, lon2: number
): number {
  const R = 6371; // 지구 반지름 (km)
  // Haversine Formula 구현
  return Math.round(distance * 100) / 100; // 소수점 2자리
}
```

**테스트**: `distance.util.spec.ts` (5 tests)
```
✅ 서울-부산 거리 (~325km)
✅ 같은 위치 (0km)
✅ 짧은 거리 정확도 (0.64km)
✅ 음수 좌표 처리 (시드니-멜버른 ~714km)
✅ 소수점 2자리 반올림
```

#### 2. NearbyEventsDto
**파일**: `backend/src/modules/events/dto/nearby-events.dto.ts`

```typescript
class NearbyEventsDto {
  latitude: number;   // -90 ~ 90
  longitude: number;  // -180 ~ 180
  radius?: number = 10;    // 0.1 ~ 100 km
  limit?: number = 100;    // 1 ~ 100
}
```

#### 3. Events API 엔드포인트
**파일**: `backend/src/modules/events/events.controller.ts:68-102`

```typescript
@Get('nearby')
async findNearby(
  @Query() nearbyDto: NearbyEventsDto,
  @CurrentUser() user: User
) {
  return this.eventsService.findNearby(nearbyDto, user);
}
```

**API 경로**: `GET /events/nearby?latitude=37.5665&longitude=126.978&radius=5`

#### 4. Events Service 비즈니스 로직
**파일**: `backend/src/modules/events/events.service.ts:295-369`

```typescript
async findNearby(nearbyDto: NearbyEventsDto, user: User) {
  // 1. PENDING 이벤트 조회
  // 2. SCADA DB에서 regulator 위치 조회
  // 3. 거리 계산 및 반경 필터링
  // 4. 거리순 정렬 (가까운 순)
  // 5. 최대 결과 수 제한
}
```

#### 5. ScadaService 위치 조회
**파일**: `backend/src/modules/scada/scada.service.ts:149-177`

```typescript
async getRegulatorLocation(regulatorId: string): Promise<{
  latitude: number;
  longitude: number;
} | null> {
  // SCADA DB Regulators 테이블 조회
}
```

### 주요 이슈 해결

#### Issue 1: Event-Regulator 관계 없음
**문제**: Event 엔티티에 `regulator` 관계 정의 안 됨
**해결**: ScadaService를 통해 SCADA DB에서 직접 조회

```typescript
// 관계 사용 시도 (실패)
event.regulator?.latitude

// ScadaService 사용 (성공)
await this.scadaService.getRegulatorLocation(event.regulatorId)
```

#### Issue 2: 순환 종속성 가능성
**상황**: EventsService ↔ ScadaService 양방향 참조
**해결**: 현재 빌드 성공 (문제 없음)

---

## ✅ Week 2 Day 3-4: Pressure Trend API

### 구현 내용

#### 1. GetTrendDto
**파일**: `backend/src/modules/scada/dto/get-trend.dto.ts`

```typescript
class GetTrendDto {
  regulatorId: string;
  range?: string = '24h';  // '1h', '6h', '24h', '7d', '30d'
  interval?: number = 10;  // 분 단위
}
```

#### 2. TrendResponseDto
**파일**: `backend/src/modules/scada/dto/trend-response.dto.ts`

```typescript
class TrendResponseDto {
  regulatorId: string;
  range: string;
  dataPoints: number;
  avgPressure: number;
  minPressure: number;
  maxPressure: number;
  data: TrendDataPoint[];
}

class TrendDataPoint {
  timestamp: Date;
  pressure: number;
}
```

#### 3. SCADA API 엔드포인트
**파일**: `backend/src/modules/scada/scada.controller.ts:42-53`

```typescript
@Get('trend')
async getTrend(@Query() getTrendDto: GetTrendDto): Promise<TrendResponseDto> {
  return this.scadaService.getTrend(getTrendDto);
}
```

**API 경로**: `GET /scada/trend?regulatorId=REG-001&range=24h&interval=10`

#### 4. ScadaService Trend 로직
**파일**: `backend/src/modules/scada/scada.service.ts:149-214`

```typescript
async getTrend(getTrendDto: GetTrendDto): Promise<TrendResponseDto> {
  // 1. 시간 범위 계산
  const hoursBack = rangeMap[range];

  // 2. SCADA DB PressureData 조회
  const result = await this.scadaDataSource.query(...);

  // 3. Interval 샘플링
  const sampledData = this.sampleData(result, interval);

  // 4. 통계 계산
  const avgPressure = ...;
  const minPressure = Math.min(...pressureValues);
  const maxPressure = Math.max(...pressureValues);

  return { ... };
}
```

#### 5. 데이터 샘플링
**파일**: `backend/src/modules/scada/scada.service.ts:216-239`

```typescript
private sampleData(data: any[], intervalMinutes: number): any[] {
  // interval 분 간격으로 데이터 샘플링
  // 첫 데이터 포함 후, interval 이상 차이나면 추가
}
```

### 단위 테스트

**ScadaService**: `scada.service.spec.ts` (11 tests)

**getTrend 메서드** (8 tests):
```
✅ 24h 범위 트렌드 데이터
✅ 1h 범위 트렌드 데이터
✅ 7d 범위 트렌드 데이터
✅ 데이터 없을 때 NotFoundException
✅ Interval 샘플링 정확도
✅ 통계 계산 정확도
✅ 소수점 2자리 반올림
✅ 기본값 사용
```

**getRegulatorLocation 메서드** (3 tests):
```
✅ 위치 데이터 반환
✅ 위치 없을 때 null
✅ 쿼리 실패 시 null
```

**테스트 결과**: 11/11 passed ✅

### 주요 이슈 해결

#### Issue 1: 통계 계산 테스트 실패
**문제**: avgPressure가 75 예상인데 100 반환
**원인**: 모든 데이터가 같은 timestamp → 첫 번째만 샘플링
**해결**: 테스트 데이터에 10분 간격 timestamp 추가

```typescript
// Before
const mockData = [
  { timestamp: new Date(), pressure: 100.0 },
  { timestamp: new Date(), pressure: 50.0 },
  { timestamp: new Date(), pressure: 75.0 },
];

// After
const now = Date.now();
const mockData = [
  { timestamp: new Date(now), pressure: 100.0 },
  { timestamp: new Date(now + 600000), pressure: 50.0 }, // +10분
  { timestamp: new Date(now + 1200000), pressure: 75.0 }, // +20분
];
```

---

## ⏳ Week 2 Day 4-5: E2E 테스트 (대기)

### 계획된 테스트 파일

| 파일 | 테스트 대상 | 우선순위 |
|------|------------|----------|
| auth.e2e-spec.ts | 로그인, 회원가입, JWT | High |
| events.e2e-spec.ts | 이벤트 CRUD, 주변 조회 | High |
| scada.e2e-spec.ts | SCADA 데이터, 트렌드 | High |
| dashboard.e2e-spec.ts | 대시보드 통계 | Medium |
| notifications.e2e-spec.ts | FCM/SMS 전송 | Medium |
| websocket.e2e-spec.ts | WebSocket 이벤트 | Medium |
| permissions.e2e-spec.ts | 역할 기반 권한 | Low |

### E2E 테스트 요구사항
- 목표 커버리지: >= 80%
- 실제 DB 연동 (TestContainer 또는 별도 DB)
- JWT 인증 플로우 검증
- SCADA DB 연동 테스트
- WebSocket 연결 테스트

---

## 📁 생성된 파일 목록

### Week 1: FCM/SMS Provider
```
backend/src/modules/notifications/providers/
├── fcm.provider.ts                    (Firebase Admin SDK)
├── fcm.provider.spec.ts               (8 tests)
├── sms.provider.ts                    (Naver Cloud SMS)
└── sms.provider.spec.ts               (8 tests)

backend/src/modules/notifications/
└── notifications.service.ts           (수정: FcmMessage 사용)
```

### Week 2: Map & Trend
```
backend/src/modules/events/
├── dto/nearby-events.dto.ts           (지도 기반 조회 DTO)
├── utils/distance.util.ts             (Haversine Formula)
├── utils/distance.util.spec.ts        (5 tests)
├── events.controller.ts               (수정: GET /nearby)
└── events.service.ts                  (수정: findNearby())

backend/src/modules/scada/
├── dto/get-trend.dto.ts               (트렌드 조회 DTO)
├── dto/trend-response.dto.ts          (트렌드 응답 DTO)
├── scada.controller.ts                (수정: GET /trend)
├── scada.service.ts                   (수정: getTrend(), getRegulatorLocation())
└── scada.service.spec.ts              (11 tests)
```

---

## 🔍 코드 품질 지표

### TypeScript 컴파일
```bash
✅ webpack 5.97.1 compiled successfully
✅ 0 errors, 0 warnings
```

### 단위 테스트 현황
```
총 테스트: 32개
통과: 32개 (100%)
실패: 0개

- fcm.provider.spec.ts: 8 passed
- sms.provider.spec.ts: 8 passed
- distance.util.spec.ts: 5 passed
- scada.service.spec.ts: 11 passed
```

### 커버리지 (예상)
- Providers: ~90%
- Services: ~75%
- Controllers: ~60%
- Utils: 100%

---

## 🚀 다음 단계

### 1. E2E 테스트 구현 (Week 2 Day 4-5)
- [ ] auth.e2e-spec.ts (로그인/회원가입)
- [ ] events.e2e-spec.ts (CRUD + nearby)
- [ ] scada.e2e-spec.ts (데이터 + 트렌드)
- [ ] dashboard.e2e-spec.ts
- [ ] notifications.e2e-spec.ts
- [ ] websocket.e2e-spec.ts
- [ ] permissions.e2e-spec.ts

### 2. Gap Analysis (Check Phase)
```bash
/pdca analyze phase-3-notifications-and-map
```
- Design 문서 vs 실제 구현 비교
- Match Rate >= 90% 목표
- 누락 기능 확인

### 3. Firebase/NCP 설정 (배포 시)
- Firebase 프로젝트 생성
- Service Account Key 발급
- Naver Cloud SMS 서비스 활성화
- 환경 변수 설정

---

## 📝 참고 문서

- [Phase 3 Plan](../01-plan/features/phase-3-notifications-and-map.plan.md)
- [Phase 3 Design](../02-design/features/phase-3-notifications-and-map.design.md)
- [Firebase Admin SDK Docs](https://firebase.google.com/docs/admin/setup)
- [Naver Cloud SMS API](https://api.ncloud-docs.com/docs/ai-application-service-sens-smsv2)

---

## ✅ 체크리스트

### Week 1: FCM/SMS Provider
- [x] FCM Provider 구현
- [x] SMS Provider 구현
- [x] Notifications Service 업데이트
- [x] 단위 테스트 작성 (16개)
- [x] TypeScript 컴파일 성공
- [ ] 실제 디바이스 테스트
- [ ] Firebase 프로젝트 설정
- [ ] NCP SMS 서비스 활성화

### Week 2: Map & Trend
- [x] Haversine Formula 구현
- [x] NearbyEventsDto 생성
- [x] Events nearby API 추가
- [x] ScadaService getRegulatorLocation()
- [x] GetTrendDto, TrendResponseDto 생성
- [x] SCADA trend API 추가
- [x] ScadaService getTrend()
- [x] 단위 테스트 작성 (16개)
- [x] TypeScript 컴파일 성공
- [ ] E2E 테스트 작성 (7개)
- [ ] 코드 커버리지 >= 80%

---

**Last Updated**: 2026-02-25 13:15 KST
**Next Action**: E2E 테스트 구현 또는 Gap Analysis 실행
