const sql = require('mssql');

const config = {
  user: 'sa',
  password: 'ver30',
  server: '192.168.123.75',
  port: 2133,
  database: 'PRESS_LINK',
  options: {
    encrypt: false,
    trustServerCertificate: true,
  },
};

async function testConnection() {
  try {
    console.log('Connecting to MS-SQL...');
    const pool = await sql.connect(config);
    console.log('✅ Connected successfully!');

    const result = await pool.request().query('SELECT SCHEMA_NAME() AS schema_name');
    console.log('Query result:', result.recordset);

    await pool.close();
    console.log('Connection closed.');
  } catch (err) {
    console.error('❌ Connection failed:');
    console.error(err);
  }
}

testConnection();
