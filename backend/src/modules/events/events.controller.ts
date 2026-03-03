import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
} from '@nestjs/swagger';
import { EventsService } from './events.service';
import { CreateEventDto } from './dto/create-event.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { FilterEventDto } from './dto/filter-event.dto';
import { UpdateStatusDto } from './dto/update-status.dto';
import { AssignUserDto } from './dto/assign-user.dto';
import { NearbyEventsDto } from './dto/nearby-events.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../users/entities/user.entity';

@ApiTags('Events')
@Controller('events')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Post()
  @ApiOperation({ summary: '이벤트 생성' })
  @ApiResponse({
    status: 201,
    description: '이벤트 생성 성공',
  })
  @ApiResponse({
    status: 401,
    description: '인증 실패',
  })
  async create(
    @Body() createEventDto: CreateEventDto,
    @CurrentUser() user: User,
  ) {
    return this.eventsService.create(createEventDto, user.id);
  }

  @Get()
  @ApiOperation({ summary: '이벤트 목록 조회 (필터링, 페이지네이션)' })
  @ApiResponse({
    status: 200,
    description: '이벤트 목록 조회 성공',
  })
  async findAll(
    @Query() filterDto: FilterEventDto,
    @CurrentUser() user: User,
  ) {
    return this.eventsService.findAll(filterDto, user);
  }

  @Get('nearby')
  @ApiOperation({ summary: '주변 이벤트 조회 (지도 기반)' })
  @ApiResponse({
    status: 200,
    description: '주변 이벤트 조회 성공',
    schema: {
      type: 'object',
      properties: {
        total: { type: 'number', example: 5 },
        events: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'number' },
              type: { type: 'string' },
              severity: { type: 'string' },
              regulatorId: { type: 'string' },
              description: { type: 'string' },
              status: { type: 'string' },
              distance: { type: 'number', description: '거리 (km)' },
              latitude: { type: 'number' },
              longitude: { type: 'number' },
            },
          },
        },
      },
    },
  })
  async findNearby(
    @Query() nearbyDto: NearbyEventsDto,
    @CurrentUser() user: User,
  ) {
    return this.eventsService.findNearby(nearbyDto, user);
  }

  @Get(':id')
  @ApiOperation({ summary: '이벤트 상세 조회' })
  @ApiParam({ name: 'id', description: '이벤트 ID' })
  @ApiResponse({
    status: 200,
    description: '이벤트 조회 성공',
  })
  @ApiResponse({
    status: 404,
    description: '이벤트를 찾을 수 없음',
  })
  async findOne(@Param('id') id: string, @CurrentUser() user: User) {
    return this.eventsService.findOne(+id, user);
  }

  @Put(':id')
  @ApiOperation({ summary: '이벤트 업데이트' })
  @ApiParam({ name: 'id', description: '이벤트 ID' })
  @ApiResponse({
    status: 200,
    description: '이벤트 업데이트 성공',
  })
  @ApiResponse({
    status: 404,
    description: '이벤트를 찾을 수 없음',
  })
  async update(
    @Param('id') id: string,
    @Body() updateEventDto: UpdateEventDto,
    @CurrentUser() user: User,
  ) {
    return this.eventsService.update(+id, updateEventDto, user);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '이벤트 삭제 (ADMIN only)' })
  @ApiParam({ name: 'id', description: '이벤트 ID' })
  @ApiResponse({
    status: 200,
    description: '이벤트 삭제 성공',
  })
  @ApiResponse({
    status: 403,
    description: 'ADMIN 권한 필요',
  })
  @ApiResponse({
    status: 404,
    description: '이벤트를 찾을 수 없음',
  })
  async remove(@Param('id') id: string, @CurrentUser() user: User) {
    await this.eventsService.remove(+id, user);
    return { message: '이벤트 삭제 완료' };
  }

  @Put(':id/status')
  @ApiOperation({ summary: '이벤트 상태 변경' })
  @ApiParam({ name: 'id', description: '이벤트 ID' })
  @ApiResponse({
    status: 200,
    description: '상태 변경 성공',
  })
  async updateStatus(
    @Param('id') id: string,
    @Body() updateStatusDto: UpdateStatusDto,
    @CurrentUser() user: User,
  ) {
    return this.eventsService.updateStatus(+id, updateStatusDto.status, user);
  }

  @Put(':id/assign')
  @ApiOperation({ summary: '담당자 할당' })
  @ApiParam({ name: 'id', description: '이벤트 ID' })
  @ApiResponse({
    status: 200,
    description: '담당자 할당 성공',
  })
  @ApiResponse({
    status: 404,
    description: '사용자를 찾을 수 없음',
  })
  async assignUser(
    @Param('id') id: string,
    @Body() assignUserDto: AssignUserDto,
    @CurrentUser() user: User,
  ) {
    return this.eventsService.assignUser(+id, assignUserDto.userId, user);
  }
}
