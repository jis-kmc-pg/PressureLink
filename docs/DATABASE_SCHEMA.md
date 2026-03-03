# Database Schema

PressureLink 앱 전용 데이터베이스 스키마 (MS-SQL)

## 개요

- **데이터베이스명**: `PressureLink`
- **DBMS**: MS-SQL Server
- **문자셋**: UTF-8
- **Collation**: Korean_Wansung_CI_AS

---

## 테이블 목록

### 1. users
사용자 정보

```sql
CREATE TABLE users (
    id              INT IDENTITY(1,1) PRIMARY KEY,
    login_id        VARCHAR(50) UNIQUE NOT NULL,
    password_hash   VARCHAR(255) NOT NULL,
    name            VARCHAR(50) NOT NULL,
    phone           VARCHAR(20) NOT NULL,        -- SMS 발송용
    role            VARCHAR(20) DEFAULT 'FIELD',  -- FIELD(현장), ADMIN(관리자)
    fcm_token       VARCHAR(500),                 -- 푸시 알림 토큰
    is_active       BIT DEFAULT 1,
    created_at      DATETIME2 DEFAULT GETDATE(),
    updated_at      DATETIME2 DEFAULT GETDATE()
);

CREATE INDEX idx_users_login_id ON users(login_id);
CREATE INDEX idx_users_role ON users(role);
```

### 2. events
이벤트 정보 (SCADA DB 캐시)

```sql
CREATE TABLE events (
    id                  INT IDENTITY(1,1) PRIMARY KEY,
    scada_event_id      VARCHAR(50) UNIQUE NOT NULL,  -- SCADA 원본 이벤트 ID
    regulator_id        VARCHAR(50) NOT NULL,          -- 정압기 ID
    regulator_name      VARCHAR(100) NOT NULL,         -- 정압기명
    event_type          VARCHAR(50) NOT NULL,          -- 이벤트 유형
    event_content       TEXT,                          -- 이벤트 상세 내용
    latitude            DECIMAL(10,7),                 -- 위도
    longitude           DECIMAL(10,7),                 -- 경도
    address             VARCHAR(300),                  -- 주소
    region_code         VARCHAR(20),                   -- 관할 구역 코드
    status              VARCHAR(20) DEFAULT 'PENDING', -- PENDING, PROCESSING, COMPLETED
    occurred_at         DATETIME2 NOT NULL,            -- 이벤트 발생 시간
    processed_at        DATETIME2,                     -- 처리 완료 시간
    processor_id        INT REFERENCES users(id),      -- 처리자
    action_content      TEXT,                          -- 조치 내용
    synced_to_scada     BIT DEFAULT 0,                 -- SCADA 연동 여부
    created_at          DATETIME2 DEFAULT GETDATE()
);

CREATE INDEX idx_events_status ON events(status);
CREATE INDEX idx_events_region ON events(region_code);
CREATE INDEX idx_events_occurred ON events(occurred_at);
CREATE INDEX idx_events_regulator ON events(regulator_id);
```

**이벤트 유형 (event_type)**:
- `HIGH_PRESSURE` - 고압 경보
- `LOW_PRESSURE` - 저압 경보
- `DOOR_OPEN` - 정압기 도어 열림
- `RUT_OPEN` - RUT 도어 열림
- `PRESSURE_ABNORMAL` - 압력 이상
- 기타 SCADA 정의 이벤트

**처리 상태 (status)**:
- `PENDING` - 미처리
- `PROCESSING` - 처리 중
- `COMPLETED` - 처리 완료

### 3. notifications
알림 발송 이력

```sql
CREATE TABLE notifications (
    id              INT IDENTITY(1,1) PRIMARY KEY,
    event_id        INT NOT NULL REFERENCES events(id),
    user_id         INT REFERENCES users(id),
    type            VARCHAR(10) NOT NULL,       -- PUSH, SMS
    status          VARCHAR(20) NOT NULL,       -- SENT, FAILED, DELIVERED
    sent_at         DATETIME2 DEFAULT GETDATE(),
    delivered_at    DATETIME2,
    failure_reason  TEXT
);

CREATE INDEX idx_notifications_event ON notifications(event_id);
CREATE INDEX idx_notifications_user ON notifications(user_id);
CREATE INDEX idx_notifications_sent_at ON notifications(sent_at);
```

### 4. user_regions
사용자 관할 구역 매핑

```sql
CREATE TABLE user_regions (
    id          INT IDENTITY(1,1) PRIMARY KEY,
    user_id     INT REFERENCES users(id) ON DELETE CASCADE,
    region_code VARCHAR(20) NOT NULL,           -- 관할 구역 코드
    created_at  DATETIME2 DEFAULT GETDATE(),
    UNIQUE(user_id, region_code)
);

CREATE INDEX idx_user_regions_user ON user_regions(user_id);
CREATE INDEX idx_user_regions_region ON user_regions(region_code);
```

**region_code 예시**:
- `SEOUL-GN` - 서울 강남구
- `BUSAN-HD` - 부산 해운대구
- 지역별 코드는 발주처와 협의 후 정의

### 5. user_regulator_groups
사용자별 개별 정압기 그룹 매핑

```sql
CREATE TABLE user_regulator_groups (
    id              INT IDENTITY(1,1) PRIMARY KEY,
    user_id         INT REFERENCES users(id) ON DELETE CASCADE,
    regulator_id    VARCHAR(50) NOT NULL,       -- 개별 정압기 ID
    created_at      DATETIME2 DEFAULT GETDATE(),
    UNIQUE(user_id, regulator_id)
);

CREATE INDEX idx_regulator_groups_user ON user_regulator_groups(user_id);
```

### 6. user_notification_settings
사용자 알림 설정

```sql
CREATE TABLE user_notification_settings (
    id              INT IDENTITY(1,1) PRIMARY KEY,
    user_id         INT REFERENCES users(id) UNIQUE ON DELETE CASCADE,
    is_enabled      BIT DEFAULT 1,
    start_time      TIME DEFAULT '09:00',       -- 알림 시작 시간
    end_time        TIME DEFAULT '18:00',       -- 알림 종료 시간
    updated_at      DATETIME2 DEFAULT GETDATE()
);

CREATE INDEX idx_settings_user ON user_notification_settings(user_id);
```

### 7. intrusion_timers
무단침입 감지 타이머

```sql
CREATE TABLE intrusion_timers (
    id              INT IDENTITY(1,1) PRIMARY KEY,
    event_id        INT NOT NULL REFERENCES events(id),
    regulator_id    VARCHAR(50) NOT NULL,
    event_type      VARCHAR(50) NOT NULL,       -- DOOR_OPEN, RUT_OPEN
    started_at      DATETIME2 NOT NULL,
    deadline_at     DATETIME2 NOT NULL,          -- started_at + 설정시간(예: 5분)
    status          VARCHAR(20) DEFAULT 'WAITING', -- WAITING, RESOLVED, ALARMED
    resolved_at     DATETIME2,
    alarm_sent_at   DATETIME2
);

CREATE INDEX idx_timers_status ON intrusion_timers(status);
CREATE INDEX idx_timers_deadline ON intrusion_timers(deadline_at);
```

---

## SCADA DB 연동

### 읽기 테이블 (SCADA DB)

```sql
-- 예시: SCADA 이벤트 테이블 (발주처 제공 스키마에 따라 변경)
-- 실제 테이블명/컬럼명은 SCADA 벤더와 협의 필요
SELECT
    event_id,
    regulator_id,
    event_type,
    event_content,
    occurred_at,
    ...
FROM SCADA_DB.dbo.Events
WHERE occurred_at > @last_poll_time
```

### 쓰기 테이블 (SCADA DB)

```sql
-- 예시: 처리 결과 저장 테이블
INSERT INTO SCADA_DB.dbo.EventActions (
    event_id,
    processor_name,
    action_content,
    processed_at
) VALUES (
    @event_id,
    @processor_name,
    @action_content,
    @processed_at
)
```

---

## 초기 데이터

### 관리자 계정

```sql
INSERT INTO users (login_id, password_hash, name, phone, role)
VALUES (
    'admin',
    '$2b$12$hashed_password_here',  -- bcrypt hash of 'admin123'
    '시스템 관리자',
    '010-0000-0000',
    'ADMIN'
);
```

---

## 마이그레이션

TypeORM 또는 수동 SQL 스크립트 사용

```bash
# TypeORM 마이그레이션 생성
npm run migration:generate -- -n InitialSchema

# 마이그레이션 실행
npm run migration:run
```

---

## 백업 전략

- **일일 백업**: 매일 00:00 전체 백업
- **트랜잭션 로그 백업**: 1시간마다
- **보관 기간**: 30일

---

## 성능 최적화

- 인덱스: 주요 조회 컬럼에 인덱스 생성
- 파티셔닝: `events` 테이블 월별 파티셔닝 (선택)
- 통계 갱신: 주기적 통계 갱신

---

## 보안

- 최소 권한 원칙 (Least Privilege)
- 앱 전용 DB 유저: SELECT, INSERT, UPDATE만 허용
- 관리자 DB 유저: 전체 권한
- 암호화: 민감 정보 AES-256 암호화 (선택)
