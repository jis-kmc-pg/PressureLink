-- PressureLink Database Schema
-- Database: PRESS_LINK
-- Created: 2025-09-19

USE PRESS_LINK;
GO

-- ============================================
-- 1. users - 사용자 정보
-- ============================================
IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='users' AND xtype='U')
BEGIN
    CREATE TABLE users (
        id              INT IDENTITY(1,1) PRIMARY KEY,
        login_id        VARCHAR(50) UNIQUE NOT NULL,
        password_hash   VARCHAR(255) NOT NULL,
        name            VARCHAR(50) NOT NULL,
        phone           VARCHAR(20) NOT NULL,
        role            VARCHAR(20) DEFAULT 'FIELD',
        fcm_token       VARCHAR(500),
        is_active       BIT DEFAULT 1,
        created_at      DATETIME2 DEFAULT GETDATE(),
        updated_at      DATETIME2 DEFAULT GETDATE()
    );

    CREATE INDEX idx_users_login_id ON users(login_id);
    CREATE INDEX idx_users_role ON users(role);

    PRINT '✅ users 테이블 생성 완료';
END
ELSE
    PRINT 'ℹ️  users 테이블이 이미 존재합니다.';
GO

-- ============================================
-- 2. events - 이벤트 정보
-- ============================================
IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='events' AND xtype='U')
BEGIN
    CREATE TABLE events (
        id                  INT IDENTITY(1,1) PRIMARY KEY,
        scada_event_id      VARCHAR(50) UNIQUE NOT NULL,
        regulator_id        VARCHAR(50) NOT NULL,
        regulator_name      VARCHAR(100) NOT NULL,
        event_type          VARCHAR(50) NOT NULL,
        event_content       TEXT,
        latitude            DECIMAL(10,7),
        longitude           DECIMAL(10,7),
        address             VARCHAR(300),
        region_code         VARCHAR(20),
        status              VARCHAR(20) DEFAULT 'PENDING',
        occurred_at         DATETIME2 NOT NULL,
        processed_at        DATETIME2,
        processor_id        INT,
        action_content      TEXT,
        synced_to_scada     BIT DEFAULT 0,
        created_at          DATETIME2 DEFAULT GETDATE(),
        FOREIGN KEY (processor_id) REFERENCES users(id)
    );

    CREATE INDEX idx_events_status ON events(status);
    CREATE INDEX idx_events_region ON events(region_code);
    CREATE INDEX idx_events_occurred ON events(occurred_at);
    CREATE INDEX idx_events_regulator ON events(regulator_id);

    PRINT '✅ events 테이블 생성 완료';
END
ELSE
    PRINT 'ℹ️  events 테이블이 이미 존재합니다.';
GO

-- ============================================
-- 3. notifications - 알림 이력
-- ============================================
IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='notifications' AND xtype='U')
BEGIN
    CREATE TABLE notifications (
        id              INT IDENTITY(1,1) PRIMARY KEY,
        event_id        INT NOT NULL,
        user_id         INT,
        type            VARCHAR(10) NOT NULL,
        status          VARCHAR(20) NOT NULL,
        sent_at         DATETIME2 DEFAULT GETDATE(),
        delivered_at    DATETIME2,
        failure_reason  TEXT,
        FOREIGN KEY (event_id) REFERENCES events(id),
        FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE INDEX idx_notifications_event ON notifications(event_id);
    CREATE INDEX idx_notifications_user ON notifications(user_id);
    CREATE INDEX idx_notifications_sent_at ON notifications(sent_at);

    PRINT '✅ notifications 테이블 생성 완료';
END
ELSE
    PRINT 'ℹ️  notifications 테이블이 이미 존재합니다.';
GO

-- ============================================
-- 4. user_regions - 사용자 관할 구역
-- ============================================
IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='user_regions' AND xtype='U')
BEGIN
    CREATE TABLE user_regions (
        id          INT IDENTITY(1,1) PRIMARY KEY,
        user_id     INT NOT NULL,
        region_code VARCHAR(20) NOT NULL,
        created_at  DATETIME2 DEFAULT GETDATE(),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        UNIQUE(user_id, region_code)
    );

    CREATE INDEX idx_user_regions_user ON user_regions(user_id);
    CREATE INDEX idx_user_regions_region ON user_regions(region_code);

    PRINT '✅ user_regions 테이블 생성 완료';
END
ELSE
    PRINT 'ℹ️  user_regions 테이블이 이미 존재합니다.';
GO

-- ============================================
-- 5. user_regulator_groups - 사용자별 정압기 그룹
-- ============================================
IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='user_regulator_groups' AND xtype='U')
BEGIN
    CREATE TABLE user_regulator_groups (
        id              INT IDENTITY(1,1) PRIMARY KEY,
        user_id         INT NOT NULL,
        regulator_id    VARCHAR(50) NOT NULL,
        created_at      DATETIME2 DEFAULT GETDATE(),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        UNIQUE(user_id, regulator_id)
    );

    CREATE INDEX idx_regulator_groups_user ON user_regulator_groups(user_id);

    PRINT '✅ user_regulator_groups 테이블 생성 완료';
END
ELSE
    PRINT 'ℹ️  user_regulator_groups 테이블이 이미 존재합니다.';
GO

-- ============================================
-- 6. user_notification_settings - 알림 설정
-- ============================================
IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='user_notification_settings' AND xtype='U')
BEGIN
    CREATE TABLE user_notification_settings (
        id              INT IDENTITY(1,1) PRIMARY KEY,
        user_id         INT UNIQUE NOT NULL,
        is_enabled      BIT DEFAULT 1,
        start_time      TIME DEFAULT '09:00',
        end_time        TIME DEFAULT '18:00',
        updated_at      DATETIME2 DEFAULT GETDATE(),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX idx_settings_user ON user_notification_settings(user_id);

    PRINT '✅ user_notification_settings 테이블 생성 완료';
END
ELSE
    PRINT 'ℹ️  user_notification_settings 테이블이 이미 존재합니다.';
GO

-- ============================================
-- 7. intrusion_timers - 무단침입 감지 타이머
-- ============================================
IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='intrusion_timers' AND xtype='U')
BEGIN
    CREATE TABLE intrusion_timers (
        id              INT IDENTITY(1,1) PRIMARY KEY,
        event_id        INT NOT NULL,
        regulator_id    VARCHAR(50) NOT NULL,
        event_type      VARCHAR(50) NOT NULL,
        started_at      DATETIME2 NOT NULL,
        deadline_at     DATETIME2 NOT NULL,
        status          VARCHAR(20) DEFAULT 'WAITING',
        resolved_at     DATETIME2,
        alarm_sent_at   DATETIME2,
        FOREIGN KEY (event_id) REFERENCES events(id)
    );

    CREATE INDEX idx_timers_status ON intrusion_timers(status);
    CREATE INDEX idx_timers_deadline ON intrusion_timers(deadline_at);

    PRINT '✅ intrusion_timers 테이블 생성 완료';
END
ELSE
    PRINT 'ℹ️  intrusion_timers 테이블이 이미 존재합니다.';
GO

-- ============================================
-- 초기 데이터 삽입
-- ============================================

-- 관리자 계정 생성 (비밀번호: admin123)
IF NOT EXISTS (SELECT * FROM users WHERE login_id = 'admin')
BEGIN
    INSERT INTO users (login_id, password_hash, name, phone, role)
    VALUES (
        'admin',
        '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewY5JDxEw.qHH8Dq',  -- bcrypt hash of 'admin123'
        '시스템 관리자',
        '010-0000-0000',
        'ADMIN'
    );
    PRINT '✅ 관리자 계정 생성 완료 (ID: admin, PW: admin123)';
END
ELSE
    PRINT 'ℹ️  관리자 계정이 이미 존재합니다.';
GO

-- 테스트 현장 사용자 생성 (비밀번호: test123)
IF NOT EXISTS (SELECT * FROM users WHERE login_id = 'field_user')
BEGIN
    INSERT INTO users (login_id, password_hash, name, phone, role)
    VALUES (
        'field_user',
        '$2b$12$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',  -- bcrypt hash of 'test123'
        '현장 근무자',
        '010-1234-5678',
        'FIELD'
    );
    PRINT '✅ 테스트 현장 사용자 생성 완료 (ID: field_user, PW: test123)';
END
ELSE
    PRINT 'ℹ️  테스트 현장 사용자가 이미 존재합니다.';
GO

PRINT '';
PRINT '🎉 데이터베이스 스키마 생성 완료!';
PRINT '';
PRINT '📋 생성된 테이블:';
PRINT '   1. users - 사용자';
PRINT '   2. events - 이벤트';
PRINT '   3. notifications - 알림';
PRINT '   4. user_regions - 관할 구역';
PRINT '   5. user_regulator_groups - 정압기 그룹';
PRINT '   6. user_notification_settings - 알림 설정';
PRINT '   7. intrusion_timers - 무단침입 타이머';
PRINT '';
PRINT '👤 초기 계정:';
PRINT '   관리자: admin / admin123';
PRINT '   현장: field_user / test123';
GO
