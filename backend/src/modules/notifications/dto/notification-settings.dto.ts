import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';

export class NotificationSettingsDto {
  @ApiProperty({
    description: 'FCM 푸시 알림 활성화',
    example: true,
    required: false,
  })
  @IsBoolean()
  @IsOptional()
  fcmEnabled?: boolean;

  @ApiProperty({
    description: 'SMS 알림 활성화',
    example: false,
    required: false,
  })
  @IsBoolean()
  @IsOptional()
  smsEnabled?: boolean;

  @ApiProperty({
    description: 'HIGH 심각도 알림 활성화',
    example: true,
    required: false,
  })
  @IsBoolean()
  @IsOptional()
  highSeverityEnabled?: boolean;

  @ApiProperty({
    description: 'CRITICAL 심각도 알림 활성화',
    example: true,
    required: false,
  })
  @IsBoolean()
  @IsOptional()
  criticalSeverityEnabled?: boolean;
}
