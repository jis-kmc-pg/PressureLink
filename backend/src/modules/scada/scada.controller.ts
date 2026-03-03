import { Controller, Get, Post, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { ScadaService } from './scada.service';
import { ScadaDataDto } from './dto/scada-data.dto';
import { SyncResultDto } from './dto/sync-result.dto';
import { GetTrendDto } from './dto/get-trend.dto';
import { TrendResponseDto } from './dto/trend-response.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@ApiTags('SCADA')
@Controller('scada')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class ScadaController {
  constructor(private readonly scadaService: ScadaService) {}

  @Get('regulators')
  @ApiOperation({ summary: '정압기 목록 조회' })
  @ApiResponse({
    status: 200,
    description: '정압기 ID 목록 반환',
    type: [String],
  })
  @ApiResponse({ status: 500, description: 'SCADA 연결 실패' })
  async getRegulators(): Promise<string[]> {
    return this.scadaService.fetchRegulators();
  }

  @Get('regulators/:id/data')
  @ApiOperation({ summary: '특정 정압기 데이터 조회' })
  @ApiResponse({
    status: 200,
    description: '정압기 최신 데이터 반환',
    type: ScadaDataDto,
  })
  @ApiResponse({ status: 404, description: '정압기를 찾을 수 없음' })
  @ApiResponse({ status: 500, description: 'SCADA 연결 실패' })
  async getRegulatorData(
    @Param('id') regulatorId: string,
  ): Promise<ScadaDataDto> {
    return this.scadaService.fetchRegulatorData(regulatorId);
  }

  @Get('trend')
  @ApiOperation({ summary: '압력 트렌드 데이터 조회' })
  @ApiResponse({
    status: 200,
    description: '트렌드 데이터 반환',
    type: TrendResponseDto,
  })
  @ApiResponse({ status: 404, description: '정압기를 찾을 수 없음' })
  @ApiResponse({ status: 500, description: 'SCADA 연결 실패' })
  async getTrend(@Query() getTrendDto: GetTrendDto): Promise<TrendResponseDto> {
    return this.scadaService.getTrend(getTrendDto);
  }

  @Post('sync')
  @ApiOperation({ summary: '수동 SCADA 동기화 트리거' })
  @ApiResponse({
    status: 200,
    description: '동기화 결과 반환',
    type: SyncResultDto,
  })
  @ApiResponse({ status: 500, description: 'SCADA 동기화 실패' })
  async syncData(): Promise<SyncResultDto> {
    return this.scadaService.syncData();
  }
}
