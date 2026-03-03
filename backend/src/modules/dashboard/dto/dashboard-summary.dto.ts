import { ApiProperty } from '@nestjs/swagger';

export class DashboardSummaryDto {
  @ApiProperty({ description: '전체 이벤트 수', example: 150 })
  total: number;

  @ApiProperty({
    description: '상태별 이벤트 수',
    example: { PENDING: 10, IN_PROGRESS: 5, RESOLVED: 135 },
  })
  byStatus: {
    PENDING: number;
    IN_PROGRESS: number;
    RESOLVED: number;
  };

  @ApiProperty({
    description: '심각도별 이벤트 수',
    example: { LOW: 50, MEDIUM: 60, HIGH: 30, CRITICAL: 10 },
  })
  bySeverity: {
    LOW: number;
    MEDIUM: number;
    HIGH: number;
    CRITICAL: number;
  };
}
