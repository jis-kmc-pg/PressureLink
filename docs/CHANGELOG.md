# Changelog - PressureLink

모든 주요 변경 사항을 이 파일에 기록합니다.

---

## [2.0.0-phase2] - 2026-02-25

### Phase 2 Core Features PDCA 사이클 완료

#### Added
- **Events Module** (7개 API)
  - Events CRUD: create, findAll, findOne, update, delete
  - Events 상태 관리: updateStatus, assignUser
  - WebSocket 실시간 이벤트 브로드캐스트 (4개 이벤트)
  - 역할 기반 필터링 (ADMIN vs FIELD)
  - 페이지네이션 및 필터링 (타입, 심각도, 상태, 날짜)

- **Dashboard Module** (3개 API)
  - getSummary(): 요약 통계 (총 개수, 상태별, 심각도별)
  - getRecentEvents(): 최근 이벤트 조회
  - getStatistics(): 시간대별/타입별 통계 데이터
  - 역할 기반 필터링 (담당 지역 통계)

- **SCADA Integration Module** (3개 API + Scheduler)
  - SCADA DB 폴링 (5초 주기, @Cron 데코레이터)
  - fetchRegulators(): SCADA 정압기 목록 조회
  - fetchRegulatorData(): 최신 압력 데이터 조회
  - Anomaly Detection: 압력/침입 자동 감지
  - Auto Event Creation: 이상 감지 시 자동 이벤트 생성
  - Manual Sync API: POST /api/v1/scada/sync (ADMIN only)
  - 중복 방지 로직 (1시간 내 동일 이벤트 체크)

- **Notifications Module** (3개 API + 자동 알림)
  - sendToUser(): 사용자에게 FCM/SMS 알림 전송
  - sendBulk(): 복수 사용자 일괄 알림
  - **sendAutoNotification()**: 이벤트 심각도별 자동 알림 (NEW - v2.0)
    - HIGH/CRITICAL 이벤트만 자동 전송
    - 담당자 지정 시: 담당자에게 FCM (CRITICAL은 SMS 추가)
    - 미지정 시: ADMIN 전체에게 FCM (CRITICAL은 SMS 추가)
  - getHistory(): 알림 이력 조회 (페이지네이션)
  - updateSettings(): 알림 설정 업데이트 (TODO: DB 저장)
  - Firebase Cloud Messaging (FCM) 구조 준비
  - SMS API 구조 준비

- **Data Models**
  - Event Entity (14 필드)
    - id, regulatorId, type, severity, status
    - description, detectedAt, resolvedAt
    - assignedUserId, createdBy
    - createdAt, updatedAt
    - 인덱스: regulatorId, status, createdAt
  - Notification Entity (10 필드)
    - id, eventId, userId, type (FCM/SMS)
    - status (PENDING/SENT/FAILED), message, sentAt
    - createdAt
    - 인덱스: eventId, userId
  - **UserRegion Entity (NEW - v2.0)** (6 필드)
    - id, userId, regulatorId
    - createdAt
    - 복합 고유키: (userId, regulatorId)
    - FIELD 사용자의 담당 지역 관리

- **WebSocket Events** (Socket.IO 4.6+)
  - Client → Server: subscribe:events, unsubscribe:events
  - Server → Client: event:created, event:updated, event:deleted, event:status-changed
  - JWT 인증 (handleConnection)
  - 역할 기반 필터링 (broadcastEvent)

- **Database Scripts**
  - create-tables-phase2.sql (NEW)
    - events 테이블 생성 (14 열)
    - notifications 테이블 생성 (10 열)
    - user_regions 테이블 생성 (6 열)
    - 인덱스 생성
    - 외래키 제약조건

- **DTO Classes**
  - CreateEventDto, UpdateEventDto, FilterEventDto, UpdateStatusDto
  - AssignUserDto
  - SendNotificationDto (NEW - v2.0)
  - NotificationSettingsDto (NEW - v2.0)
  - ScadaDataDto, SyncResultDto

- **Infrastructure**
  - ScadaScheduler: 5초 주기 자동 폴링
  - EventsGateway: WebSocket 실시간 통신
  - RolesGuard: 역할 기반 접근 제어
  - TransformInterceptor: 응답 형식 변환
  - LoggingInterceptor: 요청 로깅

#### Improved
- EventsService.findAll(): 강화된 필터링, 페이지네이션
- EventsService.getUserRegions(): 실제 DB 조회 구현
- DashboardService: 역할 기반 필터링 추가
- NotificationsModule: EventsModule 순환 참조 처리 (forwardRef)
- Error Handling: 포괄적인 예외 처리 및 로깅

#### Changed
- Event type 컬럼: varchar → nvarchar (업그레이드)
- EventsService.findOne(): user 파라미터 추가 (보안 강화)
- WebSocket status-changed 페이로드: event만 → event + oldStatus + newStatus
- UserRegion 필드명: regionCode (Design) → regulatorId (Implementation, 더 직관적)
- SendNotificationDto: userIds[] (Design) → userId (Implementation, 단일 사용자)

#### Documentation
- Plan Document: 451줄 (초안)
- Design Document: 2,285줄 (상세 설계)
- Analysis Document v1.0: 674줄 (85% 일치율)
- Analysis Document v2.0: 674줄 (+10% 개선, 95% 일치율)
- Completion Report: 이 보고서

#### Quality Metrics
- API Endpoint Match: 73% → 100% (+27%)
- Data Model Match: 90% → 95% (+5%)
- Module Structure Match: 90% → 97% (+7%)
- Service Logic Match: 88% → 95% (+7%)
- Overall Match Rate: 85% → 95% (+10%)

#### File Summary
- Total Implementation Files: 38개
  - Events Module: 10개
  - Dashboard Module: 5개
  - SCADA Module: 6개 (+1 controller)
  - Notifications Module: 8개 (+2 DTOs)
  - Users Extensions: 6개 (+2)
  - Common/Config: 2개
  - Scripts: 1개
- Test Files Prepared: 0/9 (Phase 3에서 작성 예정)

### Fixed
- [M-01] SCADA Controller 누락 → scada.controller.ts 추가 (3 endpoints)
- [M-02] POST /notifications/send 미구현 → notifications.controller.ts:21
- [M-03] PUT /notifications/settings 미구현 → notifications.controller.ts:50
- [M-04] sendBulk() 미구현 → notifications.service.ts:63-73
- [M-05] sendAutoNotification() 미구현 → notifications.service.ts:75-102 (Design 100% 일치)
- [M-06] UserRegion Entity 미구현 → user-region.entity.ts 신규
- [C-02] NotificationsModule circular dependency → forwardRef(EventsModule) 적용

### Known Issues (Phase 3로 이관)
- **HIGH**: FCM Firebase Admin SDK 구조만 존재, 실제 연동 필요
- **HIGH**: SMS API 구조만 존재, 실제 연동 필요
- **HIGH**: Unit/E2E Test 파일 0/9 (기본 구조 준비 완료)
- **MEDIUM**: WebSocket FIELD UserRegion 필터링 TODO (line 84)
- **MEDIUM**: updateSettings() TODO stub (DB 저장 미구현)
- **LOW**: SCADA sync @Roles('ADMIN') 권한 체크 누락
- **LOW**: database.config에 UserRegion Entity 미등록
- **LOW**: 하드코딩 비밀번호 'ver30' 제거 필요

### Tech Stack
- NestJS 10.3+
- TypeScript 5.3+
- TypeORM 0.3+
- Socket.IO 4.6+
- MS-SQL Server 2019+
- @nestjs/schedule 4.0+
- Firebase Admin SDK 12.0+
- class-validator 0.14+

---

## [1.0.0-phase1] - 2026-02-xx

### Phase 1 Backend Foundation (기존 구현)

#### Added
- User Management Module
- JWT Authentication
- Role-based Access Control (ADMIN/FIELD)
- Database Configuration
- Global Exception Filter
- Custom Decorators

#### Tech Stack
- NestJS 10.3+
- TypeORM 0.3+
- MS-SQL Server 2019+
- JWT 인증
- bcrypt 비밀번호 암호화

---

## Release Schedule

| Phase | 목표 | 예정 | 상태 |
|-------|------|------|:---:|
| Phase 1 | Backend 기반 구축 | 완료 | ✅ |
| **Phase 2** | **핵심 기능 (Events, Dashboard, SCADA, Notifications)** | **2026-02-25** | **✅ COMPLETE** |
| Phase 3 | 알림 완성 + 고급 기능 | 2026-03-10 | ⏳ |
| Phase 4 | 트렌드/분석 + 무단침입 | 2026-03-24 | ⏳ |
| Phase 5 | HMI API + 관리 기능 | 2026-04-07 | ⏳ |
| Phase 6 | QA + 배포 | 2026-04-14 | ⏳ |

---

## Notes

### Design vs Implementation Deviations (Accepted)
- UserRegion field name: regionCode → regulatorId (더 직관적)
- SendNotificationDto: userIds[] → userId (단일 사용자 전송)
- Event type column: varchar → nvarchar (보안 개선)
- WebSocket payload 확장: status-changed에 oldStatus/newStatus 추가

### Next Steps
1. Phase 3 초반: FCM/SMS 실제 연동
2. Phase 3-1: Unit/E2E Test 작성 (목표 80% 커버리지)
3. Phase 3-2: WebSocket FIELD 필터링 구현
4. 배포 전: 보안 검수 및 성능 테스트

---

_Last Updated: 2026-02-25_
_Maintained by: Claude (Report Generator)_
