import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { ScadaService } from './scada.service';
import { ScadaScheduler } from './scada.scheduler';
import { ScadaController } from './scada.controller';
import { EventsModule } from '../events/events.module';
import scadaDbConfig from '../../config/scada-db.config';

@Module({
  imports: [
    ConfigModule.forFeature(scadaDbConfig),
    EventsModule, // EventsService 사용
  ],
  controllers: [ScadaController],
  providers: [
    {
      provide: 'SCADA_DATA_SOURCE',
      useFactory: async (configService: ConfigService) => {
        const config = configService.get('scada-database');
        const dataSource = new DataSource(config);
        await dataSource.initialize();
        return dataSource;
      },
      inject: [ConfigService],
    },
    ScadaService,
    ScadaScheduler,
  ],
  exports: [ScadaService],
})
export class ScadaModule {}
