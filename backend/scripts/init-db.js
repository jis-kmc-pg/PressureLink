// Database initialization script
// Executes SQL schema directly without TypeORM

const sql = require('mssql');
const fs = require('fs');
const path = require('path');

// Load environment variables
require('dotenv').config();

const config = {
  server: process.env.APP_DB_HOST || '192.168.123.75',
  port: parseInt(process.env.APP_DB_PORT || '2133', 10),
  user: process.env.APP_DB_USER || 'sa',
  password: process.env.APP_DB_PASSWORD || 'ver30',
  database: process.env.APP_DB_NAME || 'PRESS_LINK',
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

async function initializeDatabase() {
  try {
    console.log('🔌 Connecting to MS-SQL Server...');
    console.log(`   Server: ${config.server}:${config.port}`);
    console.log(`   Database: ${config.database}`);
    console.log('');

    // Connect to database
    const pool = await sql.connect(config);
    console.log('✅ Connected to MS-SQL Server');
    console.log('');

    // Read SQL script
    const sqlFilePath = path.join(__dirname, 'create-tables.sql');
    const sqlScript = fs.readFileSync(sqlFilePath, 'utf8');

    // Split by GO statement (MS-SQL batch separator)
    const batches = sqlScript
      .split(/\r?\nGO\r?\n/gi)
      .map((batch) => batch.trim())
      .filter((batch) => batch.length > 0);

    console.log(`📄 Executing ${batches.length} SQL batches...`);
    console.log('');

    // Execute each batch
    for (let i = 0; i < batches.length; i++) {
      const batch = batches[i];
      if (!batch || batch.startsWith('--')) continue;

      try {
        await pool.request().query(batch);
        console.log(`   ✓ Batch ${i + 1}/${batches.length} executed`);
      } catch (err) {
        // Ignore "already exists" errors
        if (
          err.message.includes('already exists') ||
          err.message.includes('duplicate key') ||
          err.message.includes('Violation of UNIQUE KEY constraint')
        ) {
          console.log(`   ⚠ Batch ${i + 1}/${batches.length}: Already exists (skipped)`);
        } else {
          throw err;
        }
      }
    }

    console.log('');
    console.log('✅ Database initialized successfully!');
    console.log('');
    console.log('📊 Default Users:');
    console.log('   - admin / admin123 (ADMIN role)');
    console.log('   - field01 / field123 (FIELD role)');
    console.log('');

    // Close connection
    await pool.close();
  } catch (error) {
    console.error('');
    console.error('❌ Database initialization failed:');
    console.error('   Error:', error.message);
    console.error('');
    process.exit(1);
  }
}

// Run initialization
initializeDatabase();
