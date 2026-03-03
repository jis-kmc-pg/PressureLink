/**
 * 데이터베이스 스키마 생성 스크립트 실행
 *
 * 실행 방법:
 * node scripts/run-schema.js
 */

const sql = require('mssql');
const fs = require('fs');
const path = require('path');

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

async function runSchema() {
  console.log('🚀 데이터베이스 스키마 생성 시작...\n');

  try {
    // SQL 파일 읽기
    const sqlFilePath = path.join(__dirname, 'create-schema.sql');
    const sqlScript = fs.readFileSync(sqlFilePath, 'utf8');

    // 데이터베이스 연결
    console.log('⏳ 데이터베이스 연결 중...');
    const pool = await sql.connect(config);
    console.log('✅ 연결 성공!\n');

    // 스크립트 실행
    console.log('📝 스키마 생성 중...\n');

    // GO로 분리된 배치 실행
    const batches = sqlScript.split(/^\s*GO\s*$/gim);

    for (let i = 0; i < batches.length; i++) {
      const batch = batches[i].trim();
      if (batch) {
        try {
          const result = await pool.request().query(batch);
          if (result.recordset && result.recordset.length > 0) {
            result.recordset.forEach(row => {
              if (row['']) {
                console.log(row['']);
              }
            });
          }
        } catch (err) {
          // PRINT 문은 recordset이 아닌 info로 전달됨
          // 에러가 아닌 경우 무시
          if (!err.message.includes('PRINT')) {
            console.error('⚠️  배치 실행 중 경고:', err.message);
          }
        }
      }
    }

    console.log('\n✅ 스키마 생성 완료!');

    // 테이블 목록 확인
    console.log('\n📋 생성된 테이블 확인...');
    const tables = await pool.request().query(`
      SELECT TABLE_NAME
      FROM INFORMATION_SCHEMA.TABLES
      WHERE TABLE_TYPE = 'BASE TABLE'
      ORDER BY TABLE_NAME
    `);

    console.log(`\n✅ 총 ${tables.recordset.length}개 테이블:`);
    tables.recordset.forEach((table, index) => {
      console.log(`   ${index + 1}. ${table.TABLE_NAME}`);
    });

    // 사용자 확인
    console.log('\n👤 생성된 사용자 확인...');
    const users = await pool.request().query(`
      SELECT login_id, name, role
      FROM users
      ORDER BY id
    `);

    if (users.recordset.length > 0) {
      console.log(`\n✅ 총 ${users.recordset.length}명의 사용자:`);
      users.recordset.forEach((user, index) => {
        console.log(`   ${index + 1}. ${user.login_id} (${user.name}) - ${user.role}`);
      });
    }

    await pool.close();
    console.log('\n🎉 모든 작업 완료!\n');
    process.exit(0);
  } catch (err) {
    console.error('\n❌ 오류 발생:');
    console.error('   메시지:', err.message);
    console.error('   상세:', err);
    process.exit(1);
  }
}

runSchema();
