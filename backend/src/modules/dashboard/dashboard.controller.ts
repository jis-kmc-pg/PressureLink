import {
  Controller,
  Get,
  Query,
  UseGuards,
  ParseIntPipe,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiQuery,
} from '@nestjs/swagger';
import { DashboardService } from './dashboard.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../users/entities/user.entity';

@ApiTags('Dashboard')
@Controller('dashboard')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('summary')
  @ApiOperation({ summary: '대시보드 요약 통계' })
  @ApiResponse({ status: 200, description: '요약 통계 조회 성공' })
  async getSummary(@CurrentUser() user: User) {
    return this.dashboardService.getSummary(user);
  }

  @Get('recent-events')
  @ApiOperation({ summary: '최근 이벤트 목록' })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200, description: '최근 이벤트 조회 성공' })
  async getRecentEvents(
    @CurrentUser() user: User,
    @Query('limit', new ParseIntPipe({ optional: true })) limit?: number,
  ) {
    return this.dashboardService.getRecentEvents(user, limit || 10);
  }

  @Get('statistics')
  @ApiOperation({ summary: '통계 데이터 (시간별, 타입별)' })
  @ApiResponse({ status: 200, description: '통계 데이터 조회 성공' })
  async getStatistics(@CurrentUser() user: User) {
    return this.dashboardService.getStatistics(user);
  }
}
