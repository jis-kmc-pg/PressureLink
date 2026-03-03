import { registerAs } from '@nestjs/config';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { User } from '../modules/users/entities/user.entity';
import { Event } from '../modules/events/entities/event.entity';
import { Notification } from '../modules/notifications/entities/notification.entity';

export default registerAs(
  'database',
  (): TypeOrmModuleOptions => ({
    type: 'mssql',
    host: process.env.APP_DB_HOST || '192.168.123.75',
    port: parseInt(process.env.APP_DB_PORT || '2133', 10),
    username: process.env.APP_DB_USER || 'sa',
    password: process.env.APP_DB_PASSWORD || 'ver30',
    database: process.env.APP_DB_NAME || 'PRESS_LINK',
    entities: [User, Event, Notification],
    synchronize: false,
    logging: process.env.NODE_ENV === 'development',
    options: {
      encrypt: false,
      trustServerCertificate: true,
      enableArithAbort: true,
    },
    extra: {
      max: 20,
      min: 5,
      idleTimeoutMillis: 30000,
    },
  }),
);
