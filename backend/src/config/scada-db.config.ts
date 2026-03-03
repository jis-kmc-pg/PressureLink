import { registerAs } from '@nestjs/config';
import { DataSourceOptions } from 'typeorm';

export default registerAs(
  'scada-database',
  (): DataSourceOptions => ({
    type: 'mssql',
    host: process.env.SCADA_DB_HOST || '192.168.123.75',
    port: parseInt(process.env.SCADA_DB_PORT || '2133', 10),
    username: process.env.SCADA_DB_USER || 'sa',
    password: process.env.SCADA_DB_PASSWORD || 'ver30',
    database: process.env.SCADA_DB_NAME || 'SCADA_DB_NAME',
    entities: [],
    synchronize: false,
    logging: false,
    options: {
      encrypt: false,
      trustServerCertificate: true,
      enableArithAbort: true,
      readOnlyIntent: true,
    },
    extra: {
      max: 10,
      min: 2,
      idleTimeoutMillis: 30000,
    },
  }),
);
