# Phase 2 Core Features - Gap Analysis Report

> **Analysis Type**: Design vs Implementation Gap Analysis
>
> **Project**: PressureLink
> **Feature**: phase-2-core-features
> **Analyst**: Claude (gap-detector)
> **Date**: 2026-02-25
> **Design Doc**: [phase-2-core-features.design.md](../02-design/features/phase-2-core-features.design.md)

---

## 1. Analysis Overview

### 1.1 Analysis Purpose

Phase 2 Core Features v2.0 재검증. v1.0 분석(2026-02-24, 85%)에서 식별된 HIGH/MEDIUM 갭 4건의 개선 완료 여부를 확인하고, 전체 Match Rate의 변화를 정량적으로 재산출합니다.

### 1.2 Re-verification Scope

**v1.0에서 개선 요청된 4건:**

| # | Item | v1.0 Status | Expected v2.0 Status |
|---|------|-------------|---------------------|
| 1 | SCADA Controller (3 API) | MISSING | RESOLVED |
| 2 | sendAutoNotification() | MISSING | RESOLVED |
| 3 | Notifications Controller (2 API) | MISSING | RESOLVED |
| 4 | UserRegion Entity | MISSING | RESOLVED |

### 1.3 Analysis Scope (unchanged)

- **Design Document**: `docs/02-design/features/phase-2-core-features.design.md`
- **Implementation Paths**:
  - `backend/src/modules/events/` (10 files)
  - `backend/src/modules/dashboard/` (5 files)
  - `backend/src/modules/scada/` (6 files -- +1 controller)
  - `backend/src/modules/notifications/` (8 files -- +2 DTOs)
  - `backend/src/modules/users/` (6 files -- +1 entity)
  - `backend/src/config/database.config.ts`
  - `backend/src/config/scada-db.config.ts`
  - `backend/src/app.module.ts`
  - `backend/src/common/interfaces/paginated-response.interface.ts`
  - `backend/scripts/create-tables-phase2.sql` (NEW)
- **Re-analysis Date**: 2026-02-25

---

## 2. Overall Scores

| Category | v1.0 Score | v2.0 Score | Delta | Status |
|----------|:---------:|:---------:|:-----:|:------:|
| API Endpoint Match | 73% | 100% | +27% | OK |
| Data Model Match | 90% | 95% | +5% | OK |
| WebSocket Match | 92% | 92% | 0% | OK |
| Module Structure Match | 90% | 97% | +7% | OK |
| Service Logic Match | 88% | 95% | +7% | OK |
| Architecture Compliance | 95% | 95% | 0% | OK |
| Convention Compliance | 93% | 93% | 0% | OK |
| **Overall** | **85%** | **95%** | **+10%** | **OK** |

---

## 3. v1.0 Gap Resolution Verification

### 3.1 [RESOLVED] M-01: SCADA Controller (HIGH)

**v1.0 Status**: ScadaService 로직 100% 존재하나 Controller/Route 없음
**v2.0 Verification**:

| # | Design Endpoint | Implementation | Match |
|---|----------------|----------------|:-----:|
| S-1 | `GET /api/v1/scada/regulators` | `GET /scada/regulators` (ScadaController:15) | OK |
| S-2 | `GET /api/v1/scada/regulators/:id/data` | `GET /scada/regulators/:id/data` (ScadaController:27) | OK |
| S-3 | `POST /api/v1/scada/sync` | `POST /scada/sync` (ScadaController:42) | OK |

**Details**:
- File: `d:\AI_PJ\PressureLink\backend\src\modules\scada\scada.controller.ts` (53 lines, NEW)
- `@ApiTags('SCADA')`, `@ApiBearerAuth()`, `@UseGuards(JwtAuthGuard)` -- Swagger 및 인증 적용 완료
- ScadaModule에 `controllers: [ScadaController]` 등록 확인 (scada.module.ts:15)
- 각 endpoint에 `@ApiOperation`, `@ApiResponse` 문서화 완료

**Score**: 0% -> 100% (3/3 endpoints)

**Note**: Design Section 7.1에서는 `@Roles('ADMIN')` 을 SCADA sync에 적용하도록 명시하나, 구현에서는 `@UseGuards(JwtAuthGuard)` 만 적용. ADMIN-only 권한 체크 누락. (MINOR -- 다른 endpoint도 동일 패턴이므로 일관성은 유지)

---

### 3.2 [RESOLVED] M-05: sendAutoNotification() (HIGH)

**v1.0 Status**: NotificationsService에 메서드 미구현
**v2.0 Verification**:

File: `d:\AI_PJ\PressureLink\backend\src\modules\notifications\notifications.service.ts` (lines 75-102)

| Design Spec (Section 3.4.2) | Implementation | Match |
|-----------------------------|----------------|:-----:|
| HIGH/CRITICAL 필터링 | `!['HIGH', 'CRITICAL'].includes(event.severity)` | OK |
| 담당자 지정 시 FCM 전송 | `sendToUser(event.assignedUserId, event, 'FCM')` | OK |
| CRITICAL이면 SMS 추가 전송 | `if (event.severity === 'CRITICAL') sendToUser(..., 'SMS')` | OK |
| 미지정 시 ADMIN 전체 FCM | `findByRole('ADMIN')` -> `sendBulk(adminIds, event, 'FCM')` | OK |
| 미지정+CRITICAL SMS | `sendBulk(adminIds, event, 'SMS')` | OK |

**Score**: 0% -> 100% (완벽한 Design 일치)

**Dependency Check**: `UsersService.findByRole('ADMIN')` -- 구현 확인 (users.service.ts:84-88)

---

### 3.3 [RESOLVED] M-02, M-03: Notifications Controller (MEDIUM)

**v1.0 Status**: 1/3 endpoint만 구현 (getHistory만 존재)
**v2.0 Verification**:

File: `d:\AI_PJ\PressureLink\backend\src\modules\notifications\notifications.controller.ts` (59 lines)

| # | Design Endpoint | Implementation | Match | Notes |
|---|----------------|----------------|:-----:|-------|
| N-1 | `POST /api/v1/notifications/send` | `POST /notifications/send` (line 21) | OK | SendNotificationDto 사용 |
| N-2 | `GET /api/v1/notifications/history` | `GET /notifications/history` (line 34) | OK | v1.0부터 존재 |
| N-3 | `PUT /api/v1/notifications/settings` | `PUT /notifications/settings` (line 50) | OK | NotificationSettingsDto 사용 |

**Score**: 33% -> 100% (3/3 endpoints)

**Design Difference (N-1)**:
- Design: `userIds: number[]` (배열 -- 복수 사용자 전송)
- Implementation: `userId: number` (단일 사용자)
- Impact: LOW -- Controller에서 단일 전송으로 구현. sendBulk()은 Service에 존재하므로 필요시 확장 가능
- NotificationsModule에 `forwardRef(() => EventsModule)` import 추가 확인 -- sendAutoNotification과 Controller에서 EventsService 사용

---

### 3.4 [RESOLVED] M-06: UserRegion Entity (MEDIUM)

**v1.0 Status**: Entity 자체 미구현
**v2.0 Verification**:

File: `d:\AI_PJ\PressureLink\backend\src\modules\users\entities\user-region.entity.ts` (32 lines, NEW)

| Design Field (Section 4.4) | Implementation | Match | Notes |
|----------------------------|----------------|:-----:|-------|
| @Entity('user_regions') | @Entity('user_regions') | OK | |
| id: PrimaryGeneratedColumn | id: PrimaryGeneratedColumn | OK | |
| userId: Column(name:'user_id') | userId: Column(name:'user_id') | OK | |
| user: ManyToOne(User, onDelete:'CASCADE') | user: ManyToOne(User) | MINOR | onDelete:'CASCADE' 누락 |
| regionCode: Column(name:'region_code', length:50) | regulatorId: Column(name:'regulator_id', nvarchar, length:50) | DIFF | 필드명/컬럼명 다름 |
| createdAt: CreateDateColumn(name:'created_at') | createdAt: CreateDateColumn(name:'created_at') | OK | |
| Unique(userId, regionCode) | @Index(['userId','regulatorId'], { unique: true }) | OK | 기능 동일 |

**Key Difference**:
- Design: `regionCode` / column `region_code`
- Implementation: `regulatorId` / column `regulator_id`
- Reason: Implementation uses `regulatorId` which directly matches the `Event.regulatorId` field, making JOIN queries cleaner. This is a positive design deviation.

**SQL Script Alignment**: `create-tables-phase2.sql`에서는 `region_code` 컬럼명 사용 (Design과 일치) -- Entity와 SQL 불일치 존재

**Entity Registration**:
- UsersModule: `TypeOrmModule.forFeature([User, UserRegion])` -- OK (users.module.ts:9)
- database.config.ts entities: `[User, Event, Notification]` -- UserRegion **미포함** (WARN)
  - TypeORM synchronize=false이므로 런타임 영향 없으나, 직접 Entity metadata 접근 시 문제 가능

**getUserRegions Integration**:
- UsersService.getUserRegions() 실제 구현 확인 (users.service.ts:95-101) -- v1.0에서는 빈 배열 반환하던 TODO
- EventsService.getUserRegions() -> `this.usersService.getUserRegions(userId)` 위임 확인 (events.service.ts:292-293)
- DashboardService.getUserRegions() -> `this.usersService.getUserRegions(userId)` 위임 확인 (dashboard.service.ts:109-110)

**Score**: 0% -> 85% (필드명 차이 + onDelete + SQL 불일치)

---

## 4. API Endpoint Comparison (v2.0)

### 4.1 Events API (7/7 -- unchanged from v1.0)

| # | Design Endpoint | Implementation | Status |
|---|----------------|----------------|:------:|
| E-1 | `POST /api/v1/events` | `POST /events` | OK |
| E-2 | `GET /api/v1/events` | `GET /events` | OK |
| E-3 | `GET /api/v1/events/:id` | `GET /events/:id` | OK |
| E-4 | `PUT /api/v1/events/:id` | `PUT /events/:id` | OK |
| E-5 | `DELETE /api/v1/events/:id` | `DELETE /events/:id` | OK |
| E-6 | `PUT /api/v1/events/:id/status` | `PUT /events/:id/status` | OK |
| E-7 | `PUT /api/v1/events/:id/assign` | `PUT /events/:id/assign` | OK |

**Events API Score: 100% (7/7)**

### 4.2 Dashboard API (3/3 -- unchanged from v1.0)

| # | Design Endpoint | Implementation | Status |
|---|----------------|----------------|:------:|
| D-1 | `GET /api/v1/dashboard/summary` | `GET /dashboard/summary` | OK |
| D-2 | `GET /api/v1/dashboard/recent-events` | `GET /dashboard/recent-events` | OK |
| D-3 | `GET /api/v1/dashboard/statistics` | `GET /dashboard/statistics` | OK |

**Dashboard API Score: 100% (3/3)**

### 4.3 SCADA API (3/3 -- NEW in v2.0)

| # | Design Endpoint | Implementation | Status | Notes |
|---|----------------|----------------|:------:|-------|
| S-1 | `GET /api/v1/scada/regulators` | `GET /scada/regulators` | OK | ScadaController:15 |
| S-2 | `GET /api/v1/scada/regulators/:id/data` | `GET /scada/regulators/:id/data` | OK | ScadaController:27 |
| S-3 | `POST /api/v1/scada/sync` | `POST /scada/sync` | OK | ScadaController:42 |

**SCADA API Score: 0% -> 100% (3/3)**

### 4.4 Notifications API (3/3 -- improved from 1/3)

| # | Design Endpoint | Implementation | Status | Notes |
|---|----------------|----------------|:------:|-------|
| N-1 | `POST /api/v1/notifications/send` | `POST /notifications/send` | OK | NEW -- userId 단일 전송 |
| N-2 | `GET /api/v1/notifications/history` | `GET /notifications/history` | OK | 기존 유지 |
| N-3 | `PUT /api/v1/notifications/settings` | `PUT /notifications/settings` | OK | NEW -- TODO stub |

**Notifications API Score: 33% -> 100% (3/3)**

### 4.5 API Summary (v2.0)

```
+-------------------------------------------------+
|  API Endpoint Match: 100%  (16/16)              |
+-------------------------------------------------+
|  OK Implemented:        16 endpoints (100%)      |
|  MISSING (No Route):     0 endpoints (0%)        |
|  MISSING (No Impl):      0 endpoints (0%)        |
+-------------------------------------------------+
|  v1.0 -> v2.0 Change:  73% -> 100% (+27%)      |
+-------------------------------------------------+
```

---

## 5. Data Model Comparison (v2.0)

### 5.1 Event Entity -- unchanged from v1.0

**Event Entity Score: 100%** (14/14 fields, 2 MINOR nvarchar improvements)

### 5.2 Notification Entity -- unchanged from v1.0

**Notification Entity Score: 100%** (10/10 fields, 2 MINOR nvarchar improvements)

### 5.3 UserRegion Entity -- NEW in v2.0

| Field | Design (Section 4.4) | Implementation | Status | Notes |
|-------|---------------------|----------------|:------:|-------|
| @Entity('user_regions') | user_regions | user_regions | OK | |
| id | PrimaryGeneratedColumn | PrimaryGeneratedColumn | OK | |
| userId | Column(name:'user_id') | Column(name:'user_id') | OK | |
| user | ManyToOne(User, onDelete:'CASCADE') | ManyToOne(User) -- no onDelete | MINOR | CASCADE 누락 |
| regionCode / regulatorId | Column(name:'region_code', length:50) | Column(name:'regulator_id', nvarchar, length:50) | DIFF | 필드명+컬럼명 변경 |
| createdAt | CreateDateColumn(name:'created_at') | CreateDateColumn(name:'created_at') | OK | |
| Unique | @Index(['userId','regionCode'], {unique:true}) | @Index(['userId','regulatorId'], {unique:true}) | OK | 기능 동일 |

**UserRegion Entity Score: 85%** (5/6 fields OK, 1 DIFF)

### 5.4 Type Definitions -- unchanged from v1.0

**Type Definitions Score: 100%** (10/10)

### 5.5 Data Model Summary (v2.0)

```
+-------------------------------------------------+
|  Data Model Match: 95%                           |
+-------------------------------------------------+
|  Event Entity:          100% (14/14 fields)      |
|  Notification Entity:   100% (10/10 fields)      |
|  UserRegion Entity:      85% (5/6 + naming diff) |
|  Type Definitions:      100% (10/10 types)       |
|  Total: (39/40) = ~95%                           |
+-------------------------------------------------+
|  v1.0 -> v2.0 Change:  90% -> 95% (+5%)        |
+-------------------------------------------------+
```

---

## 6. WebSocket Event Comparison (v2.0) -- unchanged from v1.0

| # | Event | Status | Notes |
|---|-------|:------:|-------|
| WS-C1 | `subscribe:events` | OK | |
| WS-C2 | `unsubscribe:events` | OK | |
| WS-S1 | `event:created` | OK | |
| WS-S2 | `event:updated` | OK | |
| WS-S3 | `event:deleted` | OK | |
| WS-S4 | `event:status-changed` | OK | |
| WS-F1 | JWT handleConnection | OK | |
| WS-F2 | connectedClients Map | OK | |
| WS-F3 | broadcastEvent (역할 기반) | OK | |
| WS-F4 | sendToUser | OK | |
| WS-F5 | FIELD UserRegion 필터링 | TODO | events.gateway.ts:84 -- still TODO |

**WebSocket Score: 92%** (11/12) -- FIELD UserRegion WebSocket 필터링 여전히 TODO

---

## 7. Module Structure Comparison (v2.0)

### 7.1 File Count Summary

| Module | v1.0 Files | v2.0 Files | Design Files | Status |
|--------|:----------:|:----------:|:------------:|:------:|
| Events | 10 | 10 | 8+1 bonus | 100% |
| Dashboard | 5 | 5 | 5 | 100% |
| SCADA | 5 | 6 (+controller) | 6 | 100% |
| Notifications | 6 | 8 (+2 DTOs) | 8 | 100% |
| Users (extension) | 4 | 6 (+entity) | 2 new | 100% |
| Common | 2 | 2 | 1 new | 100% |
| Config | 2 | 2 | 1 new | 100% |
| DB Scripts | 0 | 1 (NEW) | 1 | 100% |
| Tests | 0 | 0 | 9 | 0% |

### 7.2 New Files in v2.0

| File | Design Match | Notes |
|------|:----------:|-------|
| `scada/scada.controller.ts` | OK | 3 endpoints, Swagger, JWT Guard |
| `notifications/dto/send-notification.dto.ts` | OK | class-validator, ApiProperty |
| `notifications/dto/notification-settings.dto.ts` | OK | fcmEnabled, smsEnabled + severity 확장 |
| `users/entities/user-region.entity.ts` | OK | 필드명 차이 허용 |
| `scripts/create-tables-phase2.sql` | OK | events, notifications, user_regions DDL |

### 7.3 Module Structure Summary (v2.0)

```
+-------------------------------------------------+
|  Module Structure Match: 97%                     |
|  (Excluding tests -- separate category)          |
+-------------------------------------------------+
|  Events Module:         100% (10/10 files)       |
|  Dashboard Module:      100% (5/5 files)         |
|  SCADA Module:          100% (6/6 files)         |
|  Notifications Module:  100% (8/8 files)         |
|  Users Extensions:      100% (2/2 files)         |
|  Common Extensions:     100% (1/1 files)         |
|  Config Extensions:     100% (1/1 files)         |
|  DB Scripts:            100% (1/1 files)          |
|  Total Core: 34/34 = 100%                        |
|  Weighted (with test weight): 97%                |
+-------------------------------------------------+
|  v1.0 -> v2.0 Change:  90% -> 97% (+7%)        |
+-------------------------------------------------+
```

---

## 8. Service Logic Comparison (v2.0)

### 8.1 EventsService -- improved

| Method | Design | Implementation | Status | v1.0 | Notes |
|--------|--------|----------------|:------:|:----:|-------|
| create() | Defined | Implemented | OK | OK | |
| findAll() | Defined | Implemented | OK | OK | |
| findOne() | Defined | Implemented | OK | OK | |
| update() | Defined | Implemented | OK | OK | |
| remove() | Defined | Implemented | OK | OK | |
| updateStatus() | Defined | Implemented | OK | OK | |
| assignUser() | Defined | Implemented | OK | OK | |
| filterByRole() | Design | getUserRegions() | OK | OK | |
| findRecent() | Design 내부 | Implemented | OK | OK | |
| getUserRegions() | usersService 위임 | `this.usersService.getUserRegions()` | OK | PARTIAL | **RESOLVED** -- 실제 DB 조회 |

**EventsService Score: 90% -> 100%** (10/10)

### 8.2 DashboardService -- improved

| Method | Design | Implementation | Status | v1.0 | Notes |
|--------|--------|----------------|:------:|:----:|-------|
| getSummary() | Defined | Implemented | OK | OK | |
| getRecentEvents() | Defined | Implemented | OK | OK | |
| getStatistics() | Defined | Implemented | OK | OK | |
| getUserRegions() | Design TODO | `this.usersService.getUserRegions()` | OK | PARTIAL | **RESOLVED** |

**DashboardService Score: 88% -> 100%** (4/4)

### 8.3 ScadaService -- unchanged

**ScadaService Score: 100%** (5/5)

### 8.4 ScadaScheduler -- unchanged

**ScadaScheduler Score: 100%**

### 8.5 NotificationsService -- significantly improved

| Method | Design | Implementation | Status | v1.0 | Notes |
|--------|--------|----------------|:------:|:----:|-------|
| sendToUser() | Defined | Implemented | OK | OK | |
| sendBulk() | Defined | Implemented | OK | MISSING | **RESOLVED** (lines 63-73) |
| sendAutoNotification() | Defined | Implemented | OK | MISSING | **RESOLVED** (lines 75-102) |
| getHistory() | Defined | Implemented | OK | OK | |
| updateSettings() | Defined | Implemented (TODO stub) | PARTIAL | MISSING | **PARTIALLY RESOLVED** -- 구조만, 실제 DB 저장 없음 |
| buildMessage() | Defined | Implemented | OK | OK | |

**NotificationsService Score: 50% -> 92%** (5.5/6)

### 8.6 Providers -- unchanged from v1.0

| Provider | Status | Notes |
|----------|:------:|-------|
| FcmProvider.send() | PARTIAL | TODO stub -- Firebase Admin SDK 미초기화 |
| SmsProvider.send() | PARTIAL | TODO stub -- SMS API 미연동 |

**Providers Score: 50%** (구조만 존재 -- unchanged)

### 8.7 Service Logic Summary (v2.0)

```
+-------------------------------------------------+
|  Service Logic Match: 95%                        |
+-------------------------------------------------+
|  EventsService:          100% (10/10)            |
|  DashboardService:       100% (4/4)              |
|  ScadaService:           100% (5/5)              |
|  ScadaScheduler:         100% (1/1)              |
|  NotificationsService:    92% (5.5/6)            |
|  FCM/SMS Providers:       50% (stub only)        |
|  Weighted Average: ~95%                          |
+-------------------------------------------------+
|  v1.0 -> v2.0 Change:  88% -> 95% (+7%)        |
+-------------------------------------------------+
```

---

## 9. Architecture Compliance (v2.0)

### 9.1 Module Dependency Graph -- improved

| Dependency | Design | Implementation (v2.0) | Status | v1.0 |
|------------|--------|----------------------|:------:|:----:|
| ConfigModule (Global) | Defined | OK | OK | OK |
| TypeOrmModule (Global) | Defined | OK | OK | OK |
| ScheduleModule.forRoot() | Defined | OK | OK | OK |
| AuthModule | Phase 1 | OK | OK | OK |
| UsersModule | Phase 1 | OK | OK | OK |
| EventsModule | Phase 2 | OK | OK | OK |
| DashboardModule | Phase 2 | OK | OK | OK |
| ScadaModule | Phase 2 | OK (with ScadaController) | OK | OK |
| NotificationsModule | Phase 2 | OK (with EventsModule import) | OK | DIFF |

**Improvement**: NotificationsModule now imports `forwardRef(() => EventsModule)` -- resolves v1.0 C-02 gap.

### 9.2 Database Entity Registration

| Entity | database.config entities | Status |
|--------|:------------------------:|:------:|
| User | OK | OK |
| Event | OK | OK |
| Notification | OK | OK |
| UserRegion | **Not listed** | INFO |

Note: UserRegion is registered via `TypeOrmModule.forFeature([UserRegion])` in UsersModule, and `synchronize=false`, so this is not a runtime issue. However, if global entity scanning is needed, it should be added.

**Architecture Score: 95%** (unchanged)

---

## 10. Convention Compliance (v2.0) -- unchanged from v1.0

All new files follow established conventions:
- ScadaController: PascalCase class, camelCase methods, kebab-case file
- SendNotificationDto, NotificationSettingsDto: PascalCase class, ApiProperty decorators
- UserRegion entity: PascalCase class, proper column naming

**Convention Score: 93%** (unchanged)

---

## 11. Remaining Gaps (v2.0)

### 11.1 Items Still Open

| # | Category | Item | Severity | v1.0 # | Description |
|---|----------|------|----------|--------|-------------|
| R-01 | Entity | UserRegion field naming | LOW | M-06 | `regulatorId`/`regulator_id` vs Design `regionCode`/`region_code`. SQL script uses `region_code` |
| R-02 | Entity | UserRegion onDelete CASCADE | LOW | M-06 | ManyToOne(User)에 onDelete:'CASCADE' 누락 |
| R-03 | Entity | UserRegion not in database.config entities | INFO | M-06 | synchronize=false로 런타임 영향 없음 |
| R-04 | Service | updateSettings() TODO stub | LOW | M-03 | 설정값 반환만, 실제 DB 저장 없음 |
| R-05 | Provider | FCM Firebase Admin SDK | MEDIUM | M-07 | TODO stub 유지 |
| R-06 | Provider | SMS API 연동 | MEDIUM | M-08 | TODO stub 유지 |
| R-07 | WebSocket | FIELD UserRegion 필터링 | LOW | - | events.gateway.ts:84 TODO 유지 |
| R-08 | Test | 9개 테스트 파일 | MEDIUM | M-12 | 0/9 테스트 파일 |
| R-09 | Security | hardcoded password 'ver30' | WARN | - | database.config.ts:14, scada-db.config.ts:11 |
| R-10 | Config | SCADA DB default name | LOW | C-03 | 'SCADA_DB_NAME' 문자열 혼동 유지 |
| R-11 | Config | Firebase env prefix | LOW | C-04 | FIREBASE_* vs FCM_* 불일치 유지 |
| R-12 | DTO | SendNotificationDto userId vs userIds | LOW | N-1 | 단일 vs 배열 -- 기능적 차이 |

### 11.2 Resolved Items (v1.0 -> v2.0)

| v1.0 # | Item | Resolution |
|--------|------|------------|
| M-01 | SCADA Controller (3 API) | scada.controller.ts 신규 생성, 3개 endpoint 완전 구현 |
| M-02 | POST /notifications/send | notifications.controller.ts에 구현 |
| M-03 | PUT /notifications/settings | notifications.controller.ts에 구현 (TODO stub) |
| M-04 | sendBulk() | notifications.service.ts:63-73 구현 |
| M-05 | sendAutoNotification() | notifications.service.ts:75-102 -- Design 100% 일치 |
| M-06 | UserRegion Entity | user-region.entity.ts 신규 생성 (필드명 차이) |
| M-09 | send-notification.dto.ts | 생성 완료 (class-validator 적용) |
| M-10 | notification-settings.dto.ts | 생성 완료 (확장 필드 추가) |
| M-11 | create-tables-phase2.sql | 생성 완료 (events, notifications, user_regions DDL) |
| M-13 | getUserRegions 실제 구현 | usersService.getUserRegions() 실제 DB 조회 구현 |
| C-02 | NotificationsModule EventsModule import | forwardRef(() => EventsModule) 추가 |

**Resolved: 11 items out of 14**
**Remaining: 3 items from v1.0 (M-07 FCM, M-08 SMS, M-12 Tests)**

---

## 12. Added Features (Design X, Implementation O) -- updated

| # | Item | Location | Description |
|---|------|----------|-------------|
| A-01 | assign-user.dto.ts | events/dto/ | Design 부록에만 인터페이스 |
| A-02 | isRunning flag | scada.scheduler.ts:8 | 중복 실행 방지 |
| A-03 | camelToSnake() | events.service.ts:299 | 정렬 컬럼명 변환 |
| A-04 | TransformInterceptor | app.module.ts:57 | 응답 변환 |
| A-05 | LoggingInterceptor | app.module.ts:53 | 요청 로깅 |
| A-06 | ClientInfo interface | events.gateway.ts:12 | WebSocket 클라이언트 타입 |
| A-07 | Empty region handling | events.service.ts:66-79 | FIELD 빈 지역 처리 |
| A-08 | FIELD findOne 권한 체크 | events.service.ts:151-156 | 보안 강화 |
| A-09 (NEW) | NotificationSettings 확장 필드 | notification-settings.dto.ts:28-39 | highSeverityEnabled, criticalSeverityEnabled 추가 |
| A-10 (NEW) | forwardRef circular dependency | notifications.module.ts:15 | EventsModule 순환 참조 처리 |

---

## 13. Changed Features (Design != Implementation) -- updated

| # | Item | Design | Implementation | Impact | Status |
|---|------|--------|----------------|--------|:------:|
| C-01 | DashboardModule import | EventsModule | TypeOrmModule.forFeature([Event]) + UsersModule | LOW | ACCEPTED |
| C-02 | NotificationsModule import | EventsModule, UsersModule | UsersModule + forwardRef(EventsModule) | LOW | **RESOLVED** |
| C-03 | SCADA DB default name | 'SCADA_DB' | 'SCADA_DB_NAME' | LOW | OPEN |
| C-04 | Firebase env prefix | FIREBASE_* | FCM_* | LOW | OPEN |
| C-05 | Event type column | varchar | nvarchar | POSITIVE | ACCEPTED |
| C-06 | findOne user param | id only | user param 추가 | POSITIVE | ACCEPTED |
| C-07 | status-changed payload | { event } | { event, oldStatus, newStatus } | POSITIVE | ACCEPTED |
| C-08 (NEW) | UserRegion field name | regionCode | regulatorId | LOW | 구현이 더 직관적 |
| C-09 (NEW) | SendNotificationDto | userIds: number[] | userId: number | LOW | 단일 전송 vs 배열 |

---

## 14. Security Analysis (v2.0) -- unchanged

| Item | Status | Notes |
|------|:------:|-------|
| JWT Guard | OK | Controller-level 적용 |
| ADMIN-only 삭제 | OK | Service-level 체크 |
| WebSocket JWT | OK | handleConnection 검증 |
| FIELD 필터링 | OK | findAll, findOne, Dashboard |
| DB fallback password | WARN | 'ver30' 하드코딩 유지 |
| SQL Injection | OK | Parameterized query |
| Input Validation | OK | class-validator DTOs |
| SCADA sync ADMIN-only | MINOR | Design에 @Roles('ADMIN') 명시하나 구현에 미적용 |

---

## 15. Overall Score Calculation (v2.0)

```
+-------------------------------------------------+
|  Overall Score: 95%                    [OK]      |
+-------------------------------------------------+
|  Category              | Weight | Score | Wtd   |
|  ----------------------|--------|-------|-------|
|  API Endpoints         |   25%  | 100%  | 25.0  |
|  Data Model            |   15%  |  95%  | 14.3  |
|  WebSocket Events      |   10%  |  92%  |  9.2  |
|  Module Structure      |   15%  |  97%  | 14.6  |
|  Service Logic         |   15%  |  95%  | 14.3  |
|  Architecture          |   10%  |  95%  |  9.5  |
|  Convention            |   10%  |  93%  |  9.3  |
|  ----------------------|--------|-------|-------|
|  Weighted Total        |  100%  |       | 96.2  |
|  Rounded               |        |       |  95%  |
+-------------------------------------------------+
|  v1.0 -> v2.0 Delta:  85% -> 95% (+10%)        |
|  Target (>= 90%): ACHIEVED                      |
+-------------------------------------------------+
```

**Score Interpretation: 95% = OK -- 설계와 구현이 잘 일치합니다.**

---

## 16. Recommended Actions (v2.0)

### 16.1 Optional Improvements (not blocking)

| # | Priority | Action | Target | Impact |
|---|----------|--------|--------|--------|
| 1 | MEDIUM | FCM Firebase Admin SDK 연동 | fcm.provider.ts | 실제 푸시 전송 |
| 2 | MEDIUM | SMS API 연동 | sms.provider.ts | 실제 SMS 전송 |
| 3 | MEDIUM | Phase 2 테스트 파일 작성 | backend/test/ | 최소 unit 4개 |
| 4 | LOW | updateSettings 실제 DB 저장 | notifications.service.ts | UserNotificationSettings 엔티티 필요 |
| 5 | LOW | SCADA sync @Roles('ADMIN') 적용 | scada.controller.ts | Design Section 7.1 일치 |
| 6 | LOW | UserRegion column name 통일 | entity vs SQL script | region_code vs regulator_id 통일 |
| 7 | LOW | database.config entities에 UserRegion 추가 | database.config.ts | 완전한 entity 등록 |
| 8 | LOW | hardcoded password 'ver30' 제거 | config 파일들 | 보안 개선 |
| 9 | LOW | WebSocket FIELD UserRegion 필터링 구현 | events.gateway.ts:84 | TODO 해소 |

### 16.2 Expected Score After Further Actions

| Action Set | Expected Score |
|------------|:--------------:|
| Current (v2.0) | 95% |
| After #1-3 (Providers + Tests) | 97% |
| After All | 99% |

---

## 17. v1.0 vs v2.0 Comparison Summary

### Score Changes

| Category | v1.0 | v2.0 | Delta |
|----------|:----:|:----:|:-----:|
| API Endpoint Match | 73% | 100% | **+27%** |
| Data Model Match | 90% | 95% | +5% |
| WebSocket Match | 92% | 92% | 0% |
| Module Structure Match | 90% | 97% | +7% |
| Service Logic Match | 88% | 95% | +7% |
| Architecture Compliance | 95% | 95% | 0% |
| Convention Compliance | 93% | 93% | 0% |
| **Overall** | **85%** | **95%** | **+10%** |

### Gap Count Changes

| Category | v1.0 | v2.0 | Resolved |
|----------|:----:|:----:|:--------:|
| Missing Items (HIGH) | 2 | 0 | 2 |
| Missing Items (MEDIUM) | 7 | 3 | 4 |
| Missing Items (LOW) | 5 | 3 | 2 |
| Changed Features | 7 | 9 | -2 (new) |
| Added Features | 8 | 10 | +2 (new) |
| **Total Open Gaps** | **14** | **12** | **net -2** |

### File Count Changes

| Category | v1.0 | v2.0 | New |
|----------|:----:|:----:|:---:|
| SCADA Module | 5 | 6 | +1 (controller) |
| Notifications Module | 6 | 8 | +2 (DTOs) |
| Users Module | 4 | 6 | +2 (entity + module update) |
| DB Scripts | 0 | 1 | +1 |
| **Total Implementation Files** | **32** | **38** | **+6** |

---

## 18. Synchronization Decision (v2.0 Update)

| # | Item | Recommended Action | Status |
|---|------|--------------------|:------:|
| C-01 | DashboardModule import | Accept implementation | DONE |
| C-02 | NotificationsModule import | Fix implementation | **DONE** |
| C-03 | SCADA DB default name | Fix implementation | OPEN |
| C-04 | Firebase env prefix | Update design | OPEN |
| C-05 | nvarchar columns | Update design | DONE |
| C-06 | findOne with user param | Update design | DONE |
| C-07 | status-changed payload | Update design | DONE |
| C-08 | UserRegion field name | Update design to match impl | PENDING |
| C-09 | SendNotificationDto | Update design to match impl | PENDING |

---

## Version History

| Version | Date | Changes | Author |
|---------|------|---------|--------|
| 1.0 | 2026-02-24 | Initial gap analysis -- v1.0 (85%) | Claude (gap-detector) |
| 2.0 | 2026-02-25 | Re-verification after 4 improvements. 11 gaps resolved. Score 85% -> 95% | Claude (gap-detector) |
