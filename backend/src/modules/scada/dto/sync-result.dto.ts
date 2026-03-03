import { ApiProperty } from '@nestjs/swagger';

export class SyncResultDto {
  @ApiProperty({
    description: '동기화 성공 여부',
    example: true,
  })
  success: boolean;

  @ApiProperty({
    description: '전체 정압기 수',
    example: 100,
  })
  total: number;

  @ApiProperty({
    description: '성공한 동기화 수',
    example: 98,
  })
  successCount: number;

  @ApiProperty({
    description: '실패한 동기화 수',
    example: 2,
  })
  errorCount: number;

  @ApiProperty({
    description: '동기화 소요 시간 (ms)',
    example: 1250,
  })
  duration: number;
}
