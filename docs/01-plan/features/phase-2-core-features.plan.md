# Plan: Phase 2 Core Features - 핵심 기능 구현

> **Feature**: phase-2-core-features
> **PDCA Phase**: Plan
> **Created**: 2026-02-24
> **Duration**: 3주
> **Dependencies**: Phase 1 Backend (완료)

---

## 1. 개요

PressureLink의 핵심 비즈니스 기능을 구현하는 Phase 2 작업입니다.
실시간 모니터링 Dashboard, 정압기 이벤트 관리, SCADA 시스템 연동을 구현합니다.

### 목표
- ✅ Dashboard: 실시간 정압기 상태 모니터링 화면
- ✅ Events: 정압기 이벤트 CRUD 및 히스토리 관리
- ✅ SCADA Integration: 실시간 데이터 수집 및 동기화
- ✅ Notifications: FCM 기반 실시간 알림 시스템
- ✅ 실시간 통신: WebSocket 기반 양방향 통신

### 범위
**포함:**
- Dashboard Module (실시간 모니터링, 통계)
- Events Module (이벤트 CRUD, 필터링, 페이지네이션)
- SCADA Module (데이터 수집, 폴링, 동기화)
- Notifications Module (FCM 푸시, SMS 알림)
- WebSocket Gateway (실시간 이벤트 브로드캐스트)
- 권한 관리 (ADMIN vs FIELD 역할 기반 접근 제어)

**미포함:**
- 모바일 앱 개발 (별도 프로젝트)
- 고급 분석 기능 (Phase 3)
- 배포 및 운영 (Phase 9)

---

## 2. 요구사항

### 2.1 기능 요구사항

#### FR-2.1: Dashboard (대시보드)
**설명:** 실시간 정압기 상태 모니터링 화면

**상세:**
- 전체 정압기 현황 (총 개수, 정상/경고/오류 개수)
- 최근 이벤트 목록 (최신 10개)
- 지역별/그룹별 통계
- 실시간 업데이트 (WebSocket)
- 역할별 데이터 필터링 (ADMIN: 전체, FIELD: 담당 지역만)

**API:**
```
GET /api/v1/dashboard/summary         # 전체 요약 통계
GET /api/v1/dashboard/recent-events   # 최근 이벤트
GET /api/v1/dashboard/statistics      # 통계 데이터
```

**우선순위:** 🔴 필수

---

#### FR-2.2: Events Management (이벤트 관리)
**설명:** 정압기 이벤트 생성, 조회, 수정, 삭제 (CRUD)

**상세:**
- 이벤트 생성: 정압기 ID, 타입, 심각도, 설명
- 이벤트 목록: 필터링 (지역, 그룹, 타입, 상태), 정렬, 페이지네이션
- 이벤트 상세: 단일 이벤트 조회
- 이벤트 상태 업데이트: PENDING → IN_PROGRESS → RESOLVED
- 이벤트 삭제: ADMIN only

**Event Entity 필드:**
```typescript
{
  id: number;
  regulatorId: number;           // 정압기 ID
  type: EventType;               // 'INTRUSION' | 'PRESSURE_HIGH' | 'PRESSURE_LOW' | 'MAINTENANCE'
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  status: 'PENDING' | 'IN_PROGRESS' | 'RESOLVED';
  description: string;
  detectedAt: Date;
  resolvedAt?: Date;
  assignedUserId?: number;
  createdBy: number;
  createdAt: Date;
  updatedAt: Date;
}
```

**API:**
```
POST   /api/v1/events              # 이벤트 생성
GET    /api/v1/events              # 이벤트 목록 (필터링, 페이지네이션)
GET    /api/v1/events/:id          # 이벤트 상세
PUT    /api/v1/events/:id          # 이벤트 업데이트
DELETE /api/v1/events/:id          # 이벤트 삭제 (ADMIN)
PUT    /api/v1/events/:id/status   # 상태 변경
PUT    /api/v1/events/:id/assign   # 담당자 할당
```

**우선순위:** 🔴 필수

---

#### FR-2.3: SCADA Integration (SCADA 연동)
**설명:** SCADA 시스템에서 실시간 정압기 데이터 수집 및 동기화

**상세:**
- SCADA DB 폴링: 5초 간격으로 데이터 읽기
- 이상 감지: 압력 임계값 초과 시 자동 이벤트 생성
- 침입 감지: 침입 타이머 초과 시 알림
- 데이터 히스토리: 시간별 압력 데이터 저장

**SCADA DB 스키마 (읽기 전용):**
```
# SCADA DB: dbo.PressureData 테이블
regulatorId: string
pressure: float
timestamp: datetime
intrusionTimer: int
```

**비즈니스 로직:**
- Pressure > 100 or Pressure < 20 → Event 생성 (type: PRESSURE_HIGH/LOW)
- IntrusionTimer > 300 (5분) → Event 생성 (type: INTRUSION)
- 정상 복구 시 → Event 상태 자동 RESOLVED

**API:**
```
GET /api/v1/scada/regulators           # SCADA에서 정압기 목록 조회
GET /api/v1/scada/regulators/:id/data  # 특정 정압기 실시간 데이터
POST /api/v1/scada/sync                # 수동 동기화 (ADMIN)
```

**우선순위:** 🟡 중요

---

#### FR-2.4: Notifications (알림)
**설명:** FCM 푸시 알림 및 SMS 알림

**상세:**
- FCM 푸시: Critical 이벤트 발생 시 모바일 앱으로 푸시
- SMS 알림: High/Critical 이벤트 발생 시 담당자 SMS 전송
- 알림 설정: 사용자별 알림 ON/OFF 설정
- 알림 히스토리: 발송 기록 관리

**API:**
```
POST /api/v1/notifications/send         # 수동 알림 전송
GET  /api/v1/notifications/history      # 알림 히스토리
PUT  /api/v1/notifications/settings     # 알림 설정 업데이트
```

**우선순위:** 🟡 중요

---

#### FR-2.5: WebSocket Real-time Updates
**설명:** WebSocket 기반 실시간 이벤트 브로드캐스트

**상세:**
- 새 이벤트 발생 시 연결된 클라이언트에게 자동 브로드캐스트
- 이벤트 상태 변경 시 실시간 알림
- 역할 기반 필터링: FIELD 사용자는 담당 지역 이벤트만 수신

**WebSocket Events:**
```typescript
// Client -> Server
'subscribe:events'      // 이벤트 구독
'unsubscribe:events'    // 이벤트 구독 해제

// Server -> Client
'event:created'         // 새 이벤트 생성
'event:updated'         // 이벤트 업데이트
'event:deleted'         // 이벤트 삭제
'event:status-changed'  // 상태 변경
```

**우선순위:** 🟡 중요

---

### 2.2 비기능 요구사항

**성능:**
- API 응답 시간: 평균 300ms 이하
- SCADA 폴링 주기: 5초
- WebSocket 지연: 100ms 이하
- Dashboard 로딩: 1초 이하

**보안:**
- 역할 기반 접근 제어 (RBAC)
  - ADMIN: 모든 데이터 접근 가능
  - FIELD: 담당 지역/그룹 데이터만 접근
- SCADA DB 읽기 전용 접근
- WebSocket JWT 인증
- SQL Injection 방어 (TypeORM parameterized queries)

**확장성:**
- 정압기 수: 최대 1,000개
- 동시 WebSocket 연결: 100+
- 이벤트 처리: 1,000 events/day

**가용성:**
- SCADA 연결 실패 시 재시도 (exponential backoff)
- DB 연결 풀 관리 (min: 5, max: 20)

---

## 3. 데이터 모델

### 3.1 Entity 관계도

```
┌─────────────┐       ┌──────────────┐
│   User      │──────<│   Event      │
│ (Phase 1)   │       │              │
└─────────────┘       │ - regulatorId│
                      │ - type       │
                      │ - severity   │
                      │ - status     │
                      │ - assignedTo │
                      └──────────────┘
                             │
                             │ (읽기 전용)
                             ▼
                      ┌──────────────┐
                      │ SCADA DB     │
                      │ PressureData │
                      └──────────────┘

┌─────────────────┐
│ Notification    │
│ - eventId       │
│ - userId        │
│ - type (FCM/SMS)│
│ - status        │
└─────────────────┘
```

### 3.2 주요 테이블 스키마

#### events 테이블
```sql
CREATE TABLE events (
    id INT IDENTITY(1,1) PRIMARY KEY,
    regulator_id NVARCHAR(50) NOT NULL,
    type NVARCHAR(20) NOT NULL CHECK (type IN ('INTRUSION', 'PRESSURE_HIGH', 'PRESSURE_LOW', 'MAINTENANCE')),
    severity NVARCHAR(20) NOT NULL CHECK (severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
    status NVARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'IN_PROGRESS', 'RESOLVED')),
    description NVARCHAR(500),
    detected_at DATETIME2 NOT NULL DEFAULT GETDATE(),
    resolved_at DATETIME2,
    assigned_user_id INT,
    created_by INT NOT NULL,
    created_at DATETIME2 NOT NULL DEFAULT GETDATE(),
    updated_at DATETIME2 NOT NULL DEFAULT GETDATE(),

    FOREIGN KEY (assigned_user_id) REFERENCES users(id),
    FOREIGN KEY (created_by) REFERENCES users(id)
);

CREATE INDEX IX_events_regulator_id ON events(regulator_id);
CREATE INDEX IX_events_status ON events(status);
CREATE INDEX IX_events_created_at ON events(created_at);
```

#### notifications 테이블
```sql
CREATE TABLE notifications (
    id INT IDENTITY(1,1) PRIMARY KEY,
    event_id INT NOT NULL,
    user_id INT NOT NULL,
    type NVARCHAR(10) NOT NULL CHECK (type IN ('FCM', 'SMS')),
    status NVARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'SENT', 'FAILED')),
    message NVARCHAR(500),
    sent_at DATETIME2,
    created_at DATETIME2 NOT NULL DEFAULT GETDATE(),

    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE INDEX IX_notifications_event_id ON notifications(event_id);
CREATE INDEX IX_notifications_user_id ON notifications(user_id);
```

#### user_regions 테이블 (FIELD 사용자용)
```sql
CREATE TABLE user_regions (
    id INT IDENTITY(1,1) PRIMARY KEY,
    user_id INT NOT NULL,
    region_code NVARCHAR(50) NOT NULL,
    created_at DATETIME2 NOT NULL DEFAULT GETDATE(),

    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE (user_id, region_code)
);
```

---

## 4. 기술 스택

### 4.1 Backend (NestJS)
- **Framework**: NestJS 10.3+
- **Language**: TypeScript 5.3+
- **Database**: MS-SQL Server 2019+
- **ORM**: TypeORM 0.3+
- **WebSocket**: Socket.IO 4.6+
- **Scheduler**: @nestjs/schedule (SCADA polling)
- **Notifications**: Firebase Admin SDK (FCM), SMS API

### 4.2 새로 추가되는 의존성
```json
{
  "@nestjs/schedule": "^4.0.0",
  "@nestjs/platform-socket.io": "^10.3.0",
  "@nestjs/websockets": "^10.3.0",
  "socket.io": "^4.6.0",
  "firebase-admin": "^12.0.0",
  "axios": "^1.6.5"  // SMS API 호출용
}
```

---

## 5. 모듈 구조

```
src/
├── modules/
│   ├── auth/                 (Phase 1 - 기존)
│   ├── users/                (Phase 1 - 기존)
│   │
│   ├── dashboard/            (Phase 2 - 신규)
│   │   ├── dashboard.controller.ts
│   │   ├── dashboard.service.ts
│   │   └── dashboard.module.ts
│   │
│   ├── events/               (Phase 2 - 신규)
│   │   ├── events.controller.ts
│   │   ├── events.service.ts
│   │   ├── events.gateway.ts    # WebSocket
│   │   ├── entities/
│   │   │   └── event.entity.ts
│   │   ├── dto/
│   │   │   ├── create-event.dto.ts
│   │   │   ├── update-event.dto.ts
│   │   │   └── filter-event.dto.ts
│   │   └── events.module.ts
│   │
│   ├── scada/                (Phase 2 - 신규)
│   │   ├── scada.service.ts
│   │   ├── scada.scheduler.ts   # Polling
│   │   ├── scada-db.config.ts
│   │   └── scada.module.ts
│   │
│   └── notifications/        (Phase 2 - 신규)
│       ├── notifications.service.ts
│       ├── notifications.controller.ts
│       ├── providers/
│       │   ├── fcm.provider.ts
│       │   └── sms.provider.ts
│       └── notifications.module.ts
│
├── common/                   (Phase 1 - 기존)
└── config/                   (Phase 1 - 기존)
    └── scada-db.config.ts    (Phase 2 - 추가)
```

---

## 6. 구현 순서

### Week 1: Events Module
1. ✅ Event Entity 및 DB 스키마 생성
2. ✅ Events CRUD API 구현
3. ✅ 필터링, 페이지네이션 구현
4. ✅ 역할 기반 접근 제어 (RBAC)
5. ✅ Unit Tests + E2E Tests

### Week 2: SCADA Integration
1. ✅ SCADA DB 연결 설정
2. ✅ SCADA Polling Scheduler 구현
3. ✅ 이상 감지 로직 (압력, 침입)
4. ✅ Event 자동 생성
5. ✅ SCADA API 엔드포인트

### Week 3: Dashboard & Notifications
1. ✅ Dashboard API 구현
2. ✅ WebSocket Gateway 설정
3. ✅ 실시간 이벤트 브로드캐스트
4. ✅ FCM 푸시 알림 구현
5. ✅ SMS 알림 구현
6. ✅ 통합 테스트

---

## 7. 위험 요소 및 대응

| 위험 | 확률 | 영향도 | 대응 방안 |
|------|------|--------|----------|
| SCADA DB 연결 불안정 | 중 | 고 | Exponential backoff 재시도, 에러 로깅 |
| WebSocket 연결 끊김 | 중 | 중 | Auto-reconnect, Heartbeat |
| FCM 토큰 만료 | 낮 | 중 | 토큰 갱신 로직, 에러 핸들링 |
| 대량 이벤트 발생 | 중 | 고 | 배치 처리, Queue 시스템 고려 (Phase 3) |
| 권한 관리 복잡도 | 중 | 중 | Guard 재사용, 테스트 강화 |

---

## 8. 성공 기준

### 기능
- ✅ 5개 주요 API 그룹 모두 구현 (Dashboard, Events, SCADA, Notifications, WebSocket)
- ✅ Events CRUD 완전 동작
- ✅ SCADA 폴링 안정적 작동 (에러율 < 1%)
- ✅ WebSocket 실시간 업데이트 정상 작동

### 품질
- ✅ Unit Test Coverage: 80% 이상
- ✅ E2E Test: 주요 플로우 10개 이상
- ✅ TypeScript 컴파일 에러: 0개
- ✅ API 응답 시간: 평균 300ms 이하

### 문서
- ✅ Swagger API 문서 완성
- ✅ Design 문서 작성
- ✅ DB 스키마 문서 작성

---

## 9. 다음 단계 (Phase 3)

Phase 2 완료 후 다음 기능으로 이동:
- 고급 분석 기능 (이벤트 통계, 트렌드 분석)
- 모바일 앱 개발 (React Native)
- 고급 알림 설정 (알림 조건, 필터링)
- 이벤트 워크플로우 (승인, 에스컬레이션)

---

## 변경 이력

| 날짜 | 버전 | 변경 내용 | 작성자 |
|------|------|----------|--------|
| 2026-02-24 | 1.0 | Phase 2 Plan 초안 작성 | Claude |
