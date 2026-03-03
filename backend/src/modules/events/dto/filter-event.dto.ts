import { ApiProperty } from '@nestjs/swagger';
import {
  IsOptional,
  IsEnum,
  IsString,
  IsDateString,
  IsInt,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { EventType, EventSeverity, EventStatus } from '../entities/event.entity';

export class FilterEventDto {
  @ApiProperty({
    description: '이벤트 타입 필터',
    enum: ['INTRUSION', 'PRESSURE_HIGH', 'PRESSURE_LOW', 'MAINTENANCE'],
    required: false,
  })
  @IsOptional()
  @IsEnum(['INTRUSION', 'PRESSURE_HIGH', 'PRESSURE_LOW', 'MAINTENANCE'])
  type?: EventType;

  @ApiProperty({
    description: '심각도 필터',
    enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
    required: false,
  })
  @IsOptional()
  @IsEnum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'])
  severity?: EventSeverity;

  @ApiProperty({
    description: '상태 필터',
    enum: ['PENDING', 'IN_PROGRESS', 'RESOLVED'],
    required: false,
  })
  @IsOptional()
  @IsEnum(['PENDING', 'IN_PROGRESS', 'RESOLVED'])
  status?: EventStatus;

  @ApiProperty({
    description: '정압기 ID 필터',
    example: 'REG-001',
    required: false,
  })
  @IsOptional()
  @IsString()
  regulatorId?: string;

  @ApiProperty({
    description: '시작 날짜 (ISO 8601)',
    example: '2026-02-24T00:00:00Z',
    required: false,
  })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiProperty({
    description: '종료 날짜 (ISO 8601)',
    example: '2026-02-24T23:59:59Z',
    required: false,
  })
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiProperty({
    description: '정렬 기준 컬럼',
    example: 'detectedAt',
    default: 'detectedAt',
    required: false,
  })
  @IsOptional()
  @IsString()
  sortBy?: string = 'detectedAt';

  @ApiProperty({
    description: '정렬 순서',
    enum: ['ASC', 'DESC'],
    default: 'DESC',
    required: false,
  })
  @IsOptional()
  @IsEnum(['ASC', 'DESC'])
  sortOrder?: 'ASC' | 'DESC' = 'DESC';

  @ApiProperty({
    description: '페이지 번호',
    example: 1,
    default: 1,
    minimum: 1,
    required: false,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiProperty({
    description: '페이지 크기',
    example: 20,
    default: 20,
    minimum: 1,
    maximum: 100,
    required: false,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}
