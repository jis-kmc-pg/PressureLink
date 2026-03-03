/**
 * 데이터베이스 연결 테스트 스크립트
 *
 * 실행 방법:
 * node test-db-connection.js
 */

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
  pool: {
    max: 10,
    min: 0,
    idleTimeoutMillis: 30000,
  },
};

async function testConnection() {
  console.log('🔄 데이터베이스 연결 테스트 시작...\n');
  console.log('📋 연결 정보:');
  console.log(`   Server: ${config.server}:${config.port}`);
  console.log(`   Database: ${config.database}`);
  console.log(`   User: ${config.user}`);
  console.log('');

  try {
    // 연결 시도
    console.log('⏳ 연결 중...');
    const pool = await sql.connect(config);
    console.log('✅ 데이터베이스 연결 성공!\n');

    // 테스트 쿼리 실행
    console.log('🔍 테스트 쿼리 실행 중...');
    const result = await pool.request().query('SELECT @@VERSION AS Version');
    console.log('✅ 쿼리 실행 성공!\n');
    console.log('📊 SQL Server 버전:');
    console.log(result.recordset[0].Version);
    console.log('');

    // 기존 테이블 확인
    console.log('📋 기존 테이블 목록 확인...');
    const tables = await pool.request().query(`
      SELECT TABLE_NAME
      FROM INFORMATION_SCHEMA.TABLES
      WHERE TABLE_TYPE = 'BASE TABLE'
      ORDER BY TABLE_NAME
    `);

    if (tables.recordset.length > 0) {
      console.log(`✅ 총 ${tables.recordset.length}개 테이블 발견:`);
      tables.recordset.forEach((table, index) => {
        console.log(`   ${index + 1}. ${table.TABLE_NAME}`);
      });
    } else {
      console.log('ℹ️  테이블이 없습니다. (새로운 데이터베이스)');
    }

    // 연결 종료
    await pool.close();
    console.log('\n✅ 연결 종료 완료');
    console.log('\n🎉 데이터베이스 연결 테스트 완료!');
    process.exit(0);
  } catch (err) {
    console.error('\n❌ 데이터베이스 연결 실패:');
    console.error('   오류 메시지:', err.message);
    console.error('   오류 코드:', err.code);
    console.error('\n💡 해결 방법:');
    console.error('   1. SQL Server가 실행 중인지 확인');
    console.error('   2. 방화벽에서 포트 2133 허용 확인');
    console.error('   3. SQL Server 인증 모드 확인 (Mixed Mode)');
    console.error('   4. sa 계정 활성화 확인');
    console.error('   5. 네트워크 연결 확인 (ping 192.168.123.75)');
    process.exit(1);
  }
}

testConnection();
