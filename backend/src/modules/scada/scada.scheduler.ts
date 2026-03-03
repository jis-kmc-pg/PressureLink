import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ScadaService } from './scada.service';

@Injectable()
export class ScadaScheduler {
  private readonly logger = new Logger(ScadaScheduler.name);
  private isRunning = false;

  constructor(private readonly scadaService: ScadaService) {}

  /**
   * 5초마다 SCADA 데이터 폴링
   * 중복 실행 방지를 위한 isRunning 플래그 사용
   */
  @Cron('*/5 * * * * *') // 5초마다 실행
  async handleCron() {
    if (this.isRunning) {
      this.logger.warn('이전 SCADA 폴링이 아직 실행 중입니다. 스킵합니다.');
      return;
    }

    this.isRunning = true;
    this.logger.debug('SCADA 폴링 시작');

    try {
      const result = await this.scadaService.syncData();
      this.logger.debug(
        `SCADA 폴링 완료: ${result.successCount}/${result.total} (${result.duration}ms)`,
      );
    } catch (error) {
      this.logger.error('SCADA 폴링 실패', error);
    } finally {
      this.isRunning = false;
    }
  }
}
