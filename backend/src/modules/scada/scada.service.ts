import {
  Injectable,
  Logger,
  NotFoundException,
  InternalServerErrorException,
  Inject,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { EventsService } from '../events/events.service';
import { ScadaDataDto } from './dto/scada-data.dto';
import { SyncResultDto } from './dto/sync-result.dto';
import { GetTrendDto } from './dto/get-trend.dto';
import { TrendResponseDto } from './dto/trend-response.dto';
import { CreateEventDto } from '../events/dto/create-event.dto';

@Injectable()
export class ScadaService {
  private readonly logger = new Logger(ScadaService.name);
  private scadaDataSource: DataSource;
  private readonly SYSTEM_USER_ID = 1; // admin 계정 ID (자동 이벤트 생성용)

  constructor(
    @Inject('SCADA_DATA_SOURCE')
    scadaDataSource: DataSource,
    private readonly eventsService: EventsService,
  ) {
    this.scadaDataSource = scadaDataSource;
  }

  /**
   * SCADA DB에서 정압기 목록 조회
   * @returns 정압기 ID 목록
   */
  async fetchRegulators(): Promise<string[]> {
    try {
      const result = await this.scadaDataSource.query(`
        SELECT DISTINCT regulator_id
        FROM dbo.PressureData
        WHERE timestamp >= DATEADD(day, -1, GETDATE())
        ORDER BY regulator_id
      `);

      return result.map((r: any) => r.regulator_id);
    } catch (error) {
      this.logger.error('Failed to fetch regulators from SCADA', error);
      throw new InternalServerErrorException('SCADA_CONNECTION_FAILED');
    }
  }

  /**
   * 특정 정압기의 최신 데이터 조회
   * @param regulatorId - 정압기 ID
   * @returns 최신 압력 데이터
   */
  async fetchRegulatorData(regulatorId: string): Promise<ScadaDataDto> {
    try {
      const result = await this.scadaDataSource.query(
        `
        SELECT TOP 1
          regulator_id AS regulatorId,
          pressure,
          timestamp,
          intrusion_timer AS intrusionTimer
        FROM dbo.PressureData
        WHERE regulator_id = @0
        ORDER BY timestamp DESC
        `,
        [regulatorId],
      );

      if (result.length === 0) {
        throw new NotFoundException('REGULATOR_NOT_FOUND');
      }

      return result[0];
    } catch (error) {
      this.logger.error(
        `Failed to fetch data for regulator ${regulatorId}`,
        error,
      );
      throw error;
    }
  }

  /**
   * 이상 감지 및 이벤트 자동 생성
   * @param data - SCADA 데이터
   */
  async detectAnomalies(data: ScadaDataDto): Promise<void> {
    const { regulatorId, pressure, intrusionTimer } = data;

    // 압력 이상 감지
    if (pressure > 100) {
      await this.createAutoEvent({
        regulatorId,
        type: 'PRESSURE_HIGH',
        severity: 'HIGH',
        description: `압력 임계값 초과: ${pressure} (정상: ≤100)`,
      });
    } else if (pressure < 20) {
      await this.createAutoEvent({
        regulatorId,
        type: 'PRESSURE_LOW',
        severity: 'MEDIUM',
        description: `압력 임계값 미달: ${pressure} (정상: ≥20)`,
      });
    }

    // 침입 감지 (5분 = 300초)
    if (intrusionTimer > 300) {
      await this.createAutoEvent({
        regulatorId,
        type: 'INTRUSION',
        severity: 'CRITICAL',
        description: `침입 타이머 초과: ${intrusionTimer}초 (임계값: 300초)`,
      });
    }
  }

  /**
   * 자동 이벤트 생성 (중복 방지)
   */
  private async createAutoEvent(
    eventData: Omit<CreateEventDto, 'status'>,
  ): Promise<void> {
    // 최근 1시간 이내 동일 이벤트 존재 여부 확인
    const existingEvent = await this.eventsService.findRecent({
      regulatorId: eventData.regulatorId,
      type: eventData.type,
      status: ['PENDING', 'IN_PROGRESS'],
      withinHours: 1,
    });

    if (existingEvent) {
      this.logger.debug(
        `이벤트 중복 방지: ${eventData.regulatorId} - ${eventData.type}`,
      );
      return;
    }

    await this.eventsService.create(
      eventData as CreateEventDto,
      this.SYSTEM_USER_ID,
    );

    this.logger.log(
      `자동 이벤트 생성: ${eventData.regulatorId} - ${eventData.type}`,
    );
  }

  /**
   * 정압기 위치 정보 조회
   * @param regulatorId - 정압기 ID
   * @returns 위도, 경도 정보
   */
  async getRegulatorLocation(
    regulatorId: string,
  ): Promise<{ latitude: number; longitude: number } | null> {
    try {
      const result = await this.scadaDataSource.query(
        `
        SELECT latitude, longitude
        FROM dbo.Regulators
        WHERE regulator_id = @0
        `,
        [regulatorId],
      );

      if (result.length === 0) {
        this.logger.warn(`Regulator ${regulatorId} 위치 정보 없음`);
        return null;
      }

      return {
        latitude: parseFloat(result[0].latitude),
        longitude: parseFloat(result[0].longitude),
      };
    } catch (error) {
      this.logger.error(
        `Failed to fetch location for regulator ${regulatorId}`,
        error,
      );
      return null;
    }
  }

  /**
   * 압력 트렌드 데이터 조회
   * @param getTrendDto - 트렌드 조회 조건
   * @returns 트렌드 데이터 및 통계
   */
  async getTrend(getTrendDto: GetTrendDto): Promise<TrendResponseDto> {
    const { regulatorId, range = '24h', interval = 10 } = getTrendDto;

    try {
      // 1. 시간 범위 계산
      const rangeMap: { [key: string]: number } = {
        '1h': 1,
        '6h': 6,
        '24h': 24,
        '7d': 24 * 7,
        '30d': 24 * 30,
      };

      const hoursBack = rangeMap[range];
      const startTime = new Date();
      startTime.setHours(startTime.getHours() - hoursBack);

      // 2. SCADA DB에서 압력 데이터 조회
      const result = await this.scadaDataSource.query(
        `
        SELECT
          timestamp,
          pressure
        FROM dbo.PressureData
        WHERE regulator_id = @0
          AND timestamp >= @1
        ORDER BY timestamp ASC
        `,
        [regulatorId, startTime],
      );

      if (result.length === 0) {
        throw new NotFoundException('TREND_DATA_NOT_FOUND');
      }

      // 3. Interval에 맞춰 데이터 샘플링
      const sampledData = this.sampleData(result, interval);

      // 4. 통계 계산
      const pressureValues = sampledData.map((d: any) => d.pressure);
      const avgPressure =
        pressureValues.reduce((a: number, b: number) => a + b, 0) /
        pressureValues.length;
      const minPressure = Math.min(...pressureValues);
      const maxPressure = Math.max(...pressureValues);

      return {
        regulatorId,
        range,
        dataPoints: sampledData.length,
        avgPressure: Math.round(avgPressure * 100) / 100,
        minPressure: Math.round(minPressure * 100) / 100,
        maxPressure: Math.round(maxPressure * 100) / 100,
        data: sampledData.map((d: any) => ({
          timestamp: d.timestamp,
          pressure: Math.round(d.pressure * 100) / 100,
        })),
      };
    } catch (error) {
      this.logger.error(
        `Failed to fetch trend data for regulator ${regulatorId}`,
        error,
      );
      throw error;
    }
  }

  /**
   * 데이터 샘플링 (interval 분 단위)
   * @param data - 전체 데이터
   * @param intervalMinutes - 샘플링 간격 (분)
   * @returns 샘플링된 데이터
   */
  private sampleData(data: any[], intervalMinutes: number): any[] {
    if (data.length === 0) return [];

    const sampled: any[] = [];
    let lastTimestamp = new Date(data[0].timestamp);
    sampled.push(data[0]);

    for (let i = 1; i < data.length; i++) {
      const currentTimestamp = new Date(data[i].timestamp);
      const diffMinutes =
        (currentTimestamp.getTime() - lastTimestamp.getTime()) / 60000;

      if (diffMinutes >= intervalMinutes) {
        sampled.push(data[i]);
        lastTimestamp = currentTimestamp;
      }
    }

    return sampled;
  }

  /**
   * 전체 정압기 데이터 동기화
   */
  async syncData(): Promise<SyncResultDto> {
    const startTime = Date.now();
    let successCount = 0;
    let errorCount = 0;

    try {
      const regulators = await this.fetchRegulators();
      this.logger.log(`SCADA 동기화 시작: ${regulators.length}개 정압기`);

      for (const regulatorId of regulators) {
        try {
          const data = await this.fetchRegulatorData(regulatorId);
          await this.detectAnomalies(data);
          successCount++;
        } catch (error) {
          errorCount++;
          this.logger.error(`정압기 ${regulatorId} 동기화 실패`, error);
        }
      }

      const duration = Date.now() - startTime;
      this.logger.log(
        `SCADA 동기화 완료: ${successCount}개 성공, ${errorCount}개 실패 (${duration}ms)`,
      );

      return {
        success: true,
        total: regulators.length,
        successCount,
        errorCount,
        duration,
      };
    } catch (error) {
      this.logger.error('SCADA 동기화 전체 실패', error);
      throw error;
    }
  }
}
