import { ApiProperty } from '@nestjs/swagger';

export class DashboardStatisticsDto {
  @ApiProperty({
    description: '타입별 통계',
    example: [
      { type: 'PRESSURE_HIGH', count: 50 },
      { type: 'INTRUSION', count: 20 },
    ],
  })
  byType: Array<{ type: string; count: number }>;

  @ApiProperty({
    description: '일별 통계 (최근 7일)',
    example: [
      { date: '2026-02-18', count: 15 },
      { date: '2026-02-19', count: 20 },
    ],
  })
  byDate: Array<{ date: string; count: number }>;
}
