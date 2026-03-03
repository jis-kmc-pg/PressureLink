const sql = require('mssql');

const config = {
  server: '192.168.123.75',
  port: 2133,
  user: 'sa',
  password: 'ver30',
  database: 'PRESS_LINK',
  options: {
    encrypt: false,
    trustServerCertificate: true,
    enableArithAbort: true,
  },
};

async function createTables() {
  try {
    console.log('🔗 데이터베이스 연결 중...');
    const pool = await sql.connect(config);
    console.log('✅ 연결 성공!');

    // events 테이블
    console.log('\n📋 events 테이블 생성 중...');
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[events]') AND type in (N'U'))
      BEGIN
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
          CREATE INDEX IX_events_created_at ON events(detected_at);

          PRINT 'events 테이블 생성 완료';
      END
      ELSE
      BEGIN
          PRINT 'events 테이블 이미 존재';
      END
    `);
    console.log('✅ events 테이블 준비 완료');

    // notifications 테이블
    console.log('\n📋 notifications 테이블 생성 중...');
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[notifications]') AND type in (N'U'))
      BEGIN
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

          PRINT 'notifications 테이블 생성 완료';
      END
      ELSE
      BEGIN
          PRINT 'notifications 테이블 이미 존재';
      END
    `);
    console.log('✅ notifications 테이블 준비 완료');

    // user_regions 테이블
    console.log('\n📋 user_regions 테이블 생성 중...');
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[user_regions]') AND type in (N'U'))
      BEGIN
          CREATE TABLE user_regions (
              id INT IDENTITY(1,1) PRIMARY KEY,
              user_id INT NOT NULL,
              region_code NVARCHAR(50) NOT NULL,
              created_at DATETIME2 NOT NULL DEFAULT GETDATE(),

              FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
              CONSTRAINT UQ_user_regions_user_region UNIQUE (user_id, region_code)
          );

          PRINT 'user_regions 테이블 생성 완료';
      END
      ELSE
      BEGIN
          PRINT 'user_regions 테이블 이미 존재';
      END
    `);
    console.log('✅ user_regions 테이블 준비 완료');

    console.log('\n========================================');
    console.log('✅ Phase 2 테이블 생성 완료!');
    console.log('========================================');
    console.log('생성된 테이블:');
    console.log('  - events');
    console.log('  - notifications');
    console.log('  - user_regions');

    await pool.close();
    process.exit(0);
  } catch (error) {
    console.error('❌ 오류 발생:', error);
    process.exit(1);
  }
}

createTables();
