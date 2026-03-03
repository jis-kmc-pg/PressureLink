import { IsNotEmpty, IsNumber, IsOptional, Min, Max } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class NearbyEventsDto {
  @ApiProperty({
    description: '기준 위도',
    example: 37.5665,
    type: Number,
  })
  @IsNotEmpty()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude: number;

  @ApiProperty({
    description: '기준 경도',
    example: 126.978,
    type: Number,
  })
  @IsNotEmpty()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude: number;

  @ApiProperty({
    description: '검색 반경 (km)',
    example: 5,
    type: Number,
    default: 10,
  })
  @IsOptional()
  @IsNumber()
  @Min(0.1)
  @Max(100)
  radius?: number = 10;

  @ApiProperty({
    description: '최대 결과 수',
    example: 50,
    type: Number,
    default: 100,
  })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 100;
}
