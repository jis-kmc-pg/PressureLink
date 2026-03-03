# Plan: Phase 3 Notifications and Map - 알림 시스템 완성 및 지도 기능

> **Feature**: phase-3-notifications-and-map
> **PDCA Phase**: Plan
> **Created**: 2026-02-25
> **Duration**: 2주
> **Dependencies**: Phase 2 Core Features (완료)

---

## 1. 개요

PressureLink의 실시간 알림 시스템을 완성하고 지도 기반 이벤트 조회 기능을 구현하는 Phase 3 작업입니다.
Phase 2에서 구조만 만들어진 FCM/SMS Provider를 실제 연동하고, 지도 뷰 및 압력 트렌드 기능을 추가합니다.

### 목표
- ✅ FCM Firebase 실제 연동 (푸시 알림)
- ✅ SMS API 실제 연동 (푸시 실패 시 Fallback)
- ✅ 지도 기반 이벤트 조회 (위치 기반 필터링)
- ✅ 압력 트렌드 차트 데이터 (7일, 1분 단위)
- ✅ Unit/E2E Test 작성 (Phase 2 이관 항목)

### 범위
**포함:**
- FCM Provider 실제 구현 (Firebase Admin SDK 연동)
- SMS Provider 실제 구현 (외부 SMS API 연동)
- 지도 API (좌표 기반 이벤트 조회, 거리 계산)
- 압력 트렌드 API (SCADA DB 시계열 데이터)
- Unit Test (Services, Controllers)
- E2E Test (API Endpoints)

**미포함:**
- 모바일 앱 개발 (React Native - 별도 프로젝트)
- HMI API 개발 (Phase 5)
- 프로덕션 배포 (Phase 6)

---

## 2. 요구사항

### 2.1 기능 요구사항

#### FR-3.1: FCM 푸시 알림 실제 연동
**설명:** Firebase Cloud Messaging을 통한 실시간 푸시 알림 전송

**상세:**
- Firebase Admin SDK 초기화 (서비스 계정 키)
- FCM Token 관리 (users 테이블 fcmToken 컬럼)
- 단일 전송: 특정 사용자에게 푸시 알림
- 일괄 전송: 여러 사용자에게 동시 푸시 알림
- 알림 페이로드: 제목, 본문, 데이터 (이벤트 ID, 타입)
- 전송 결과 추적: 성공/실패 로깅
- 토큰 만료 처리: 실패 시 fcmToken null 처리

**Firebase 설정:**
```typescript
{
  projectId: 'pressurelink-xxxxx',
  clientEmail: 'firebase-adminsdk-xxxxx@pressurelink-xxxxx.iam.gserviceaccount.com',
  privateKey: process.env.FIREBASE_PRIVATE_KEY, // 환경 변수
}
```

**알림 포맷:**
```typescript
{
  notification: {
    title: '[긴급] 압력 임계값 초과',
    body: '정압기 REG-001: 압력 120 (정상: ≤100)',
  },
  data: {
    eventId: '123',
    type: 'PRESSURE_HIGH',
    severity: 'CRITICAL',
  },
  token: user.fcmToken,
}
```

**API:** 내부 메서드 (Public API 없음)
```typescript
fcmProvider.send(token: string, message: FcmMessage): Promise<void>
fcmProvider.sendBulk(tokens: string[], message: FcmMessage): Promise<void>
```

**우선순위:** 🔴 필수

---

#### FR-3.2: SMS 알림 실제 연동
**설명:** 푸시 알림 실패 시 SMS Fallback 전송

**상세:**
- 외부 SMS API 연동 (예: Naver Cloud SMS, KT SMS API)
- SMS 전송: 수신자 전화번호, 메시지 내용
- 전송 결과 추적: 성공/실패 로깅
- 비용 고려: CRITICAL 이벤트만 SMS 전송
- 메시지 길이 제한: 90자 (LMS 사용 시 2000자)
- 발신번호 등록 (사전 인증 필요)

**SMS 메시지 포맷:**
```
[PressureLink 긴급]
정압기: REG-001
유형: 압력 임계값 초과
압력: 120 (정상: ≤100)
시간: 2026-02-25 14:30
```

**외부 API 예시 (Naver Cloud SMS):**
```http
POST https://sens.apigw.ntruss.com/sms/v2/services/{serviceId}/messages
Headers:
  x-ncp-apigw-timestamp: {timestamp}
  x-ncp-iam-access-key: {accessKey}
  x-ncp-apigw-signature-v2: {signature}
Body:
  {
    "type": "SMS",
    "from": "01012345678",
    "content": "메시지 내용",
    "messages": [{ "to": "01098765432" }]
  }
```

**API:** 내부 메서드
```typescript
smsProvider.send(phoneNumber: string, message: string): Promise<void>
smsProvider.sendBulk(phoneNumbers: string[], message: string): Promise<void>
```

**우선순위:** 🔴 필수

---

#### FR-3.3: 지도 기반 이벤트 조회
**설명:** 사용자 위치 기반 주변 이벤트 조회 (반경 검색)

**상세:**
- 좌표 입력: 위도(latitude), 경도(longitude)
- 반경 설정: 기본 5km (조정 가능)
- 거리 계산: Haversine Formula 사용
- 정렬: 거리 순 (가까운 순)
- 필터링: 역할별 권한 적용 (FIELD는 담당 지역만)
- 응답: 이벤트 목록 + 거리 정보

**Haversine Formula (거리 계산):**
```typescript
function getDistance(lat1, lon1, lat2, lon2): number {
  const R = 6371; // 지구 반지름 (km)
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}
```

**API:**
```
GET /api/v1/events/nearby?lat={lat}&lon={lon}&radius={km}
```

**Query Parameters:**
- `lat`: 위도 (필수)
- `lon`: 경도 (필수)
- `radius`: 반경 (km, 기본값: 5)

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": 123,
      "regulatorId": "REG-001",
      "type": "PRESSURE_HIGH",
      "severity": "CRITICAL",
      "status": "PENDING",
      "detectedAt": "2026-02-25T14:30:00Z",
      "distance": 1.2,
      "location": {
        "latitude": 37.5665,
        "longitude": 126.9780
      }
    }
  ],
  "meta": {
    "total": 5,
    "userLocation": { "lat": 37.5700, "lon": 126.9800 },
    "radius": 5
  }
}
```

**우선순위:** 🟡 중요

---

#### FR-3.4: 압력 트렌드 데이터 조회
**설명:** 특정 정압기의 7일간 압력 데이터 조회 (1분 단위)

**상세:**
- SCADA DB 연동 (ReadOnly)
- 기간: 최근 7일 (조정 가능)
- 간격: 1분 단위 (약 10,080개 데이터 포인트)
- 데이터: 시간, 압력값, 상태
- 필터링: 역할별 권한 적용
- 응답: 시계열 데이터 배열

**SCADA DB 쿼리 예시:**
```sql
SELECT
  timestamp,
  pressure_value,
  status
FROM scada_pressure_data
WHERE regulator_id = @regulatorId
  AND timestamp >= DATEADD(day, -7, GETDATE())
ORDER BY timestamp ASC
```

**API:**
```
GET /api/v1/scada/regulators/:id/trend?days={days}
```

**Path Parameters:**
- `id`: 정압기 ID (필수)

**Query Parameters:**
- `days`: 조회 일수 (기본값: 7, 최대: 30)

**Response:**
```json
{
  "success": true,
  "data": {
    "regulatorId": "REG-001",
    "period": {
      "from": "2026-02-18T00:00:00Z",
      "to": "2026-02-25T14:30:00Z"
    },
    "trend": [
      { "timestamp": "2026-02-18T00:00:00Z", "pressure": 85.2, "status": "NORMAL" },
      { "timestamp": "2026-02-18T00:01:00Z", "pressure": 85.5, "status": "NORMAL" },
      // ... 10,078 more data points
    ],
    "summary": {
      "min": 82.0,
      "max": 102.5,
      "avg": 87.3,
      "anomalyCount": 3
    }
  }
}
```

**우선순위:** 🟡 중요

---

#### FR-3.5: Unit/E2E Test 작성
**설명:** Phase 2 + Phase 3 기능에 대한 자동화 테스트 작성

**상세:**
- **Unit Test (Services):**
  - EventsService: CRUD, 필터링, 권한 체크
  - ScadaService: 폴링, 이상 감지, 이벤트 생성
  - DashboardService: 통계 계산
  - NotificationsService: FCM/SMS 전송, 자동 알림
  - FcmProvider: Firebase 연동 (모킹)
  - SmsProvider: 외부 API 연동 (모킹)

- **Unit Test (Controllers):**
  - EventsController: API 엔드포인트 검증
  - ScadaController: API 엔드포인트 검증
  - DashboardController: API 엔드포인트 검증
  - NotificationsController: API 엔드포인트 검증

- **E2E Test (API Endpoints):**
  - 인증: 로그인, 토큰 검증
  - 이벤트: CRUD, 필터링, 권한
  - SCADA: 정압기 목록, 데이터 조회, 동기화
  - 대시보드: 요약, 최근 이벤트, 통계
  - 알림: 수동 전송, 설정 변경
  - 지도: 주변 이벤트 조회
  - 트렌드: 압력 데이터 조회

**테스트 프레임워크:**
- Jest (Unit Test)
- Supertest (E2E Test)
- @nestjs/testing (NestJS 테스트 유틸)

**커버리지 목표:**
- Unit Test: >= 80%
- E2E Test: 모든 Public API 엔드포인트

**우선순위:** 🔴 필수

---

### 2.2 비기능 요구사항

#### NFR-3.1: 알림 도달 시간
- FCM 푸시 알림: 10초 이내 도달
- SMS 전송: 30초 이내 도달

#### NFR-3.2: 지도 조회 성능
- 반경 검색: 500ms 이내 응답
- 최대 결과 개수: 100개

#### NFR-3.3: 압력 트렌드 성능
- 7일 데이터 조회: 1초 이내 응답
- 데이터 압축: 필요 시 간격 조정 (1분 → 5분)

#### NFR-3.4: 테스트 성능
- Unit Test 전체 실행: 30초 이내
- E2E Test 전체 실행: 2분 이내

---

## 3. 기술 스택

### 3.1 알림 시스템
- **Firebase Admin SDK** (v12+)
  - FCM 푸시 알림 전송
  - 서비스 계정 키 관리

- **Naver Cloud SMS API** (또는 KT SMS API)
  - REST API 연동
  - HMAC 서명 인증

### 3.2 지도/위치
- **Haversine Formula**
  - 거리 계산 (라이브러리 없이 직접 구현)

- **TypeORM Raw Query**
  - 좌표 기반 SQL 쿼리 (필요 시 Spatial Index)

### 3.3 테스트
- **Jest** (v29+)
  - Unit Test 프레임워크
  - Mocking, Spying

- **Supertest** (v6+)
  - E2E Test (HTTP 요청 테스트)

- **@nestjs/testing**
  - TestingModule
  - MockProvider

---

## 4. 아키텍처

### 4.1 알림 플로우

```
Event 발생 → sendAutoNotification()
                  ↓
          severity >= HIGH?
                  ↓ Yes
          assignedUserId 있음?
          ↓ Yes               ↓ No
    단일 전송              일괄 전송 (ADMIN)
          ↓                     ↓
    FCM 전송 시도         FCM 일괄 전송
          ↓ 실패               ↓ 일부 실패
    CRITICAL?            CRITICAL?
          ↓ Yes               ↓ Yes
    SMS Fallback         SMS Fallback (실패한 사용자)
          ↓                     ↓
    notifications 테이블 저장 (SENT/FAILED)
```

### 4.2 지도 조회 플로우

```
GET /events/nearby?lat=37.5&lon=126.9&radius=5
              ↓
    EventsService.findNearby()
              ↓
    모든 이벤트 조회 (역할별 필터링)
              ↓
    각 이벤트의 거리 계산 (Haversine)
              ↓
    반경 내 이벤트 필터링 (distance <= radius)
              ↓
    거리순 정렬 (가까운 순)
              ↓
    최대 100개 반환
```

### 4.3 압력 트렌드 플로우

```
GET /scada/regulators/:id/trend?days=7
              ↓
    ScadaService.getTrend()
              ↓
    SCADA DB 연결 (ReadOnly)
              ↓
    시계열 데이터 조회 (7일, 1분 간격)
              ↓
    통계 계산 (min, max, avg, anomalyCount)
              ↓
    응답 반환
```

---

## 5. 데이터 모델

### 5.1 기존 테이블 확장

**users 테이블 (확장):**
```typescript
{
  id: number;
  fcmToken?: string;           // FCM 토큰 (Phase 1에서 이미 존재)
  phoneNumber?: string;         // 전화번호 (Phase 1에서 이미 존재)
  // ... 기타 필드
}
```

**events 테이블 (확장 불필요 - 이미 완성):**
```typescript
{
  id: number;
  regulatorId: string;
  // ... 기타 필드 (Phase 2에서 이미 정의됨)
}
```

**notifications 테이블 (확장 불필요):**
```typescript
{
  id: number;
  eventId: number;
  userId: number;
  type: 'FCM' | 'SMS';
  status: 'PENDING' | 'SENT' | 'FAILED';
  // ... 기타 필드 (Phase 2에서 이미 정의됨)
}
```

### 5.2 정압기 위치 정보 (SCADA DB 또는 별도 테이블)

**regulators_location 테이블 (옵션):**
```sql
CREATE TABLE regulators_location (
  regulator_id NVARCHAR(50) PRIMARY KEY,
  latitude DECIMAL(10, 8) NOT NULL,
  longitude DECIMAL(11, 8) NOT NULL,
  address NVARCHAR(200),
  created_at DATETIME2 DEFAULT GETDATE(),
  updated_at DATETIME2 DEFAULT GETDATE()
);

CREATE INDEX IX_regulators_location_coords ON regulators_location (latitude, longitude);
```

> **Note:** 위치 정보가 SCADA DB에 이미 존재하면 별도 테이블 생성 불필요

---

## 6. API 명세

### 6.1 알림 API (내부 메서드)

**FCM Provider:**
```typescript
class FcmProvider {
  async send(token: string, message: FcmMessage): Promise<void>;
  async sendBulk(tokens: string[], message: FcmMessage): Promise<void>;
}

interface FcmMessage {
  title: string;
  body: string;
  data?: Record<string, string>;
}
```

**SMS Provider:**
```typescript
class SmsProvider {
  async send(phoneNumber: string, message: string): Promise<void>;
  async sendBulk(phoneNumbers: string[], message: string): Promise<void>;
}
```

### 6.2 지도 API

**주변 이벤트 조회:**
```
GET /api/v1/events/nearby
Query: lat, lon, radius (optional)
Auth: JWT
Response: EventDto[] with distance
```

### 6.3 압력 트렌드 API

**압력 트렌드 조회:**
```
GET /api/v1/scada/regulators/:id/trend
Query: days (optional)
Auth: JWT
Response: TrendDataDto
```

---

## 7. 구현 순서

### Week 1: 알림 시스템 완성 (5일)

**Day 1-2: FCM Provider 실제 구현**
- Firebase Admin SDK 초기화
- 서비스 계정 키 환경 변수 설정
- `fcm.provider.ts` 실제 구현
- 단일/일괄 전송 메서드 완성
- 전송 결과 로깅

**Day 3-4: SMS Provider 실제 구현**
- 외부 SMS API 연동 (Naver Cloud SMS)
- API 인증 (HMAC 서명)
- `sms.provider.ts` 실제 구현
- 단일/일괄 전송 메서드 완성
- 전송 결과 로깅

**Day 5: 알림 통합 테스트**
- `sendAutoNotification()` 전체 플로우 검증
- FCM 전송 실패 → SMS Fallback 검증
- Unit Test 작성

### Week 2: 지도/트렌드 + 테스트 (5일)

**Day 1-2: 지도 기반 이벤트 조회**
- 정압기 위치 정보 확인/추가
- Haversine Formula 구현
- `EventsController.findNearby()` 구현
- `EventsService.findNearby()` 구현
- Unit Test 작성

**Day 3: 압력 트렌드 조회**
- SCADA DB 시계열 데이터 조회
- `ScadaController.getTrend()` 구현
- `ScadaService.getTrend()` 구현
- 통계 계산 로직
- Unit Test 작성

**Day 4-5: E2E Test 작성**
- 전체 API 엔드포인트 E2E Test
- 인증, 권한 검증
- 알림 전송 통합 테스트
- 지도/트렌드 API 테스트
- 커버리지 측정 (목표: 80%+)

---

## 8. 환경 변수

### 8.1 Firebase 설정

```env
# Firebase Admin SDK
FIREBASE_PROJECT_ID=pressurelink-xxxxx
FIREBASE_CLIENT_EMAIL=firebase-adminsdk-xxxxx@pressurelink-xxxxx.iam.gserviceaccount.com
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nMIIEvQIBA..."
```

### 8.2 SMS API 설정 (Naver Cloud SMS)

```env
# Naver Cloud SMS
NCP_SERVICE_ID=ncp:sms:kr:xxxxx:pressurelink
NCP_ACCESS_KEY=xxxxxxxxxxxxxxxxxx
NCP_SECRET_KEY=xxxxxxxxxxxxxxxxxx
SMS_FROM_NUMBER=01012345678
```

---

## 9. 테스트 계획

### 9.1 Unit Test 범위

**Services (12개 파일):**
- `fcm.provider.spec.ts` - FCM 전송 모킹
- `sms.provider.spec.ts` - SMS 전송 모킹
- `notifications.service.spec.ts` - 자동 알림 로직
- `events.service.spec.ts` - 지도 조회, CRUD
- `scada.service.spec.ts` - 트렌드 조회
- `dashboard.service.spec.ts` - 통계 계산
- `users.service.spec.ts` - 사용자 조회
- `auth.service.spec.ts` - 인증 로직

**Controllers (5개 파일):**
- `events.controller.spec.ts` - API 엔드포인트
- `scada.controller.spec.ts` - API 엔드포인트
- `dashboard.controller.spec.ts` - API 엔드포인트
- `notifications.controller.spec.ts` - API 엔드포인트
- `auth.controller.spec.ts` - API 엔드포인트

### 9.2 E2E Test 범위

**test/e2e/ (7개 파일):**
- `auth.e2e-spec.ts` - 로그인, 토큰 검증
- `events.e2e-spec.ts` - 이벤트 CRUD, 필터링, 지도 조회
- `scada.e2e-spec.ts` - 정압기 조회, 트렌드
- `dashboard.e2e-spec.ts` - 통계, 최근 이벤트
- `notifications.e2e-spec.ts` - 알림 전송
- `websocket.e2e-spec.ts` - WebSocket 이벤트
- `permissions.e2e-spec.ts` - 역할별 권한 검증

### 9.3 테스트 실행 명령

```bash
# Unit Test
npm run test

# E2E Test
npm run test:e2e

# 커버리지 측정
npm run test:cov

# Watch 모드
npm run test:watch
```

---

## 10. 위험 요소 및 완화 전략

### 10.1 Firebase 연동 실패
**위험:** Firebase 서비스 계정 키 오류, API 할당량 초과
**완화:**
- 개발 환경에서 충분한 테스트
- API 할당량 모니터링
- 실패 시 재시도 로직 (최대 3회)

### 10.2 SMS API 비용
**위험:** SMS 전송 비용 과다 발생
**완화:**
- CRITICAL 이벤트만 SMS 전송
- 일일 전송 한도 설정 (예: 1000건)
- 테스트 환경에서는 모킹 사용

### 10.3 위치 정보 부족
**위험:** 정압기 위치 정보가 SCADA DB에 없음
**완화:**
- 별도 `regulators_location` 테이블 생성
- 수동 데이터 입력 또는 CSV Import
- 위치 정보 없는 정압기는 지도 조회에서 제외

### 10.4 압력 트렌드 데이터 과다
**위험:** 7일 × 1440분 = 10,080개 데이터 포인트로 응답 느림
**완화:**
- 필요 시 간격 조정 (1분 → 5분)
- 데이터 압축 (간헐적 샘플링)
- 캐싱 적용 (5분 TTL)

### 10.5 테스트 커버리지 미달
**위험:** Unit Test 커버리지 < 80%
**완화:**
- 핵심 비즈니스 로직 우선 테스트
- 간단한 DTO, Entity는 제외
- E2E Test로 통합 검증

---

## 11. 성공 기준

### 11.1 기능 완성도
- ✅ FCM 푸시 알림 실제 전송 성공
- ✅ SMS Fallback 실제 전송 성공
- ✅ 지도 기반 이벤트 조회 API 작동
- ✅ 압력 트렌드 데이터 조회 API 작동
- ✅ Unit Test 커버리지 >= 80%
- ✅ E2E Test 모든 Public API 통과

### 11.2 성능 목표
- FCM 알림 도달: 10초 이내
- SMS 전송: 30초 이내
- 지도 조회 응답: 500ms 이내
- 트렌드 조회 응답: 1초 이내

### 11.3 품질 목표
- TypeScript 컴파일 오류 0건
- ESLint 경고 0건
- Design-Implementation Match Rate >= 90%

---

## 12. 다음 단계

Phase 3 완료 후:
- **Phase 4: 트렌드/관리** (2주)
  - 상세 압력 분석
  - 이벤트 히스토리 관리
  - 사용자 설정 관리

- **Phase 5: HMI API** (2주)
  - 상황실 연동 API
  - 통계/로그 조회 API

- **Phase 6: QA/배포** (1주)
  - 통합 테스트
  - 프로덕션 배포
  - 운영 매뉴얼 작성

---

## 13. 참고 문서

- [Phase 2 Core Features Plan](phase-2-core-features.plan.md)
- [Phase 2 Core Features Report](../../04-report/phase-2-core-features.report.md)
- [API_SPECIFICATION.md](../../API_SPECIFICATION.md)
- [DATABASE_SCHEMA.md](../../DATABASE_SCHEMA.md)
- [Firebase Admin SDK Docs](https://firebase.google.com/docs/admin/setup)
- [Naver Cloud SMS API Docs](https://api.ncloud-docs.com/docs/ai-application-service-sens-smsv2)
