import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Event, EventStatus } from './entities/event.entity';
import { CreateEventDto } from './dto/create-event.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { FilterEventDto } from './dto/filter-event.dto';
import { NearbyEventsDto } from './dto/nearby-events.dto';
import { calculateDistance } from './utils/distance.util';
import { PaginatedResponse } from '../../common/interfaces/paginated-response.interface';
import { User } from '../users/entities/user.entity';
import { UsersService } from '../users/users.service';
import { EventsGateway } from './events.gateway';
import { ScadaService } from '../scada/scada.service';

@Injectable()
export class EventsService {
  constructor(
    @InjectRepository(Event)
    private readonly eventRepository: Repository<Event>,
    private readonly usersService: UsersService,
    private readonly eventsGateway: EventsGateway,
    private readonly scadaService: ScadaService,
  ) {}

  /**
   * 이벤트 생성
   * @param createEventDto - 이벤트 생성 정보
   * @param userId - 생성자 ID
   * @returns 생성된 Event 객체
   */
  async create(
    createEventDto: CreateEventDto,
    userId: number,
  ): Promise<Event> {
    const event = this.eventRepository.create({
      ...createEventDto,
      detectedAt: new Date(),
      createdBy: userId,
      status: 'PENDING',
    });

    const savedEvent = await this.eventRepository.save(event);

    // WebSocket으로 실시간 브로드캐스트
    this.eventsGateway.broadcastEvent('event:created', savedEvent);

    return savedEvent;
  }

  /**
   * 이벤트 목록 조회 (필터링, 페이지네이션)
   * @param filterDto - 필터 조건
   * @param user - 현재 사용자
   * @returns 페이지네이션된 이벤트 목록
   */
  async findAll(
    filterDto: FilterEventDto,
    user: User,
  ): Promise<PaginatedResponse<Event>> {
    const qb = this.eventRepository.createQueryBuilder('event');

    // 역할 기반 필터링
    if (user.role === 'FIELD') {
      const userRegions = await this.getUserRegions(user.id);
      if (userRegions.length > 0) {
        qb.andWhere('event.regulator_id IN (:...regions)', {
          regions: userRegions,
        });
      } else {
        // 담당 지역이 없으면 빈 결과 반환
        return {
          items: [],
          total: 0,
          page: filterDto.page || 1,
          limit: filterDto.limit || 20,
          totalPages: 0,
        };
      }
    }

    // 필터 적용
    if (filterDto.type) {
      qb.andWhere('event.type = :type', { type: filterDto.type });
    }
    if (filterDto.severity) {
      qb.andWhere('event.severity = :severity', {
        severity: filterDto.severity,
      });
    }
    if (filterDto.status) {
      qb.andWhere('event.status = :status', { status: filterDto.status });
    }
    if (filterDto.regulatorId) {
      qb.andWhere('event.regulator_id = :regulatorId', {
        regulatorId: filterDto.regulatorId,
      });
    }
    if (filterDto.startDate) {
      qb.andWhere('event.detected_at >= :startDate', {
        startDate: new Date(filterDto.startDate),
      });
    }
    if (filterDto.endDate) {
      qb.andWhere('event.detected_at <= :endDate', {
        endDate: new Date(filterDto.endDate),
      });
    }

    // 정렬
    const sortBy = filterDto.sortBy || 'detectedAt';
    const sortOrder = filterDto.sortOrder || 'DESC';

    // Snake case로 변환 (DB 컬럼명)
    const dbColumn = this.camelToSnake(sortBy);
    qb.orderBy(`event.${dbColumn}`, sortOrder);

    // 페이지네이션
    const page = filterDto.page || 1;
    const limit = filterDto.limit || 20;
    qb.skip((page - 1) * limit).take(limit);

    const [items, total] = await qb.getManyAndCount();

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * 이벤트 상세 조회
   * @param id - 이벤트 ID
   * @param user - 현재 사용자 (권한 체크용)
   * @returns Event 객체
   */
  async findOne(id: number, user?: User): Promise<Event> {
    const event = await this.eventRepository.findOne({
      where: { id },
      relations: ['assignedUser', 'creator'],
    });

    if (!event) {
      throw new NotFoundException('EVENT_NOT_FOUND');
    }

    // FIELD 사용자는 담당 지역만 조회 가능
    if (user && user.role === 'FIELD') {
      const userRegions = await this.getUserRegions(user.id);
      if (!userRegions.includes(event.regulatorId)) {
        throw new ForbiddenException('ACCESS_DENIED');
      }
    }

    return event;
  }

  /**
   * 이벤트 업데이트
   * @param id - 이벤트 ID
   * @param updateEventDto - 업데이트 정보
   * @param user - 현재 사용자
   * @returns 업데이트된 Event 객체
   */
  async update(
    id: number,
    updateEventDto: UpdateEventDto,
    user: User,
  ): Promise<Event> {
    const event = await this.findOne(id, user);

    Object.assign(event, updateEventDto);
    const updatedEvent = await this.eventRepository.save(event);

    // WebSocket으로 업데이트 알림
    this.eventsGateway.broadcastEvent('event:updated', updatedEvent);

    return updatedEvent;
  }

  /**
   * 이벤트 삭제 (ADMIN only)
   * @param id - 이벤트 ID
   * @param user - 현재 사용자
   */
  async remove(id: number, user: User): Promise<void> {
    if (user.role !== 'ADMIN') {
      throw new ForbiddenException('ADMIN_ONLY');
    }

    const event = await this.findOne(id);
    await this.eventRepository.remove(event);

    // WebSocket으로 삭제 알림
    this.eventsGateway.broadcastEvent('event:deleted', { eventId: id });
  }

  /**
   * 이벤트 상태 업데이트
   * @param id - 이벤트 ID
   * @param status - 새로운 상태
   * @param user - 현재 사용자
   * @returns 업데이트된 Event 객체
   */
  async updateStatus(
    id: number,
    status: EventStatus,
    user: User,
  ): Promise<Event> {
    const event = await this.findOne(id, user);

    const oldStatus = event.status;
    event.status = status;

    if (status === 'RESOLVED') {
      event.resolvedAt = new Date();
    }

    const updatedEvent = await this.eventRepository.save(event);

    // WebSocket으로 상태 변경 알림
    this.eventsGateway.broadcastEvent('event:status-changed', {
      event: updatedEvent,
      oldStatus,
      newStatus: status,
    });

    return updatedEvent;
  }

  /**
   * 담당자 할당
   * @param id - 이벤트 ID
   * @param userId - 할당할 사용자 ID
   * @param currentUser - 현재 사용자
   * @returns 업데이트된 Event 객체
   */
  async assignUser(
    id: number,
    userId: number,
    currentUser: User,
  ): Promise<Event> {
    const event = await this.findOne(id, currentUser);
    const user = await this.usersService.findById(userId);

    if (!user) {
      throw new NotFoundException('USER_NOT_FOUND');
    }

    event.assignedUserId = userId;
    const updatedEvent = await this.eventRepository.save(event);

    // WebSocket으로 업데이트 알림
    this.eventsGateway.broadcastEvent('event:updated', updatedEvent);

    return updatedEvent;
  }

  /**
   * 최근 이벤트 조회 (중복 방지용)
   * @param criteria - 검색 조건
   * @returns Event 또는 null
   */
  async findRecent(criteria: {
    regulatorId: string;
    type: string;
    status: string[];
    withinHours: number;
  }): Promise<Event | null> {
    const sinceDate = new Date();
    sinceDate.setHours(sinceDate.getHours() - criteria.withinHours);

    const event = await this.eventRepository
      .createQueryBuilder('event')
      .where('event.regulator_id = :regulatorId', {
        regulatorId: criteria.regulatorId,
      })
      .andWhere('event.type = :type', { type: criteria.type })
      .andWhere('event.status IN (:...status)', { status: criteria.status })
      .andWhere('event.detected_at >= :sinceDate', { sinceDate })
      .getOne();

    return event || null;
  }

  /**
   * 주변 이벤트 조회 (지도 기반)
   * @param nearbyDto - 검색 조건 (위도, 경도, 반경)
   * @param user - 현재 사용자
   * @returns 거리순 정렬된 주변 이벤트 목록
   */
  async findNearby(nearbyDto: NearbyEventsDto, user: User) {
    const { latitude, longitude, radius = 10, limit = 100 } = nearbyDto;

    // 1. PENDING 상태의 모든 이벤트 조회
    const qb = this.eventRepository
      .createQueryBuilder('event')
      .where('event.status = :status', { status: 'PENDING' });

    // 역할 기반 필터링
    if (user.role === 'FIELD') {
      const userRegions = await this.getUserRegions(user.id);
      if (userRegions.length > 0) {
        qb.andWhere('event.regulator_id IN (:...regions)', {
          regions: userRegions,
        });
      } else {
        return { total: 0, events: [] };
      }
    }

    const events = await qb.getMany();

    // 2. 거리 계산 및 반경 필터링
    const eventsWithDistancePromises = events.map(async (event) => {
      // SCADA DB에서 정압기 위치 조회
      const location = await this.scadaService.getRegulatorLocation(
        event.regulatorId,
      );

      if (!location) {
        return null;
      }

      const distance = calculateDistance(
        latitude,
        longitude,
        location.latitude,
        location.longitude,
      );

      if (distance > radius) {
        return null;
      }

      return {
        id: event.id,
        type: event.type,
        severity: event.severity,
        regulatorId: event.regulatorId,
        description: event.description,
        status: event.status,
        detectedAt: event.detectedAt,
        distance,
        latitude: location.latitude,
        longitude: location.longitude,
      };
    });

    const eventsWithDistance = (
      await Promise.all(eventsWithDistancePromises)
    ).filter((item) => item !== null);

    // 3. 거리순 정렬 (가까운 순)
    eventsWithDistance.sort((a, b) => a.distance - b.distance);

    // 4. 최대 결과 수 제한
    const limitedEvents = eventsWithDistance.slice(0, limit);

    return {
      total: limitedEvents.length,
      events: limitedEvents,
    };
  }

  /**
   * 사용자의 담당 지역 조회 (FIELD 역할용)
   */
  private async getUserRegions(userId: number): Promise<string[]> {
    return this.usersService.getUserRegions(userId);
  }

  /**
   * camelCase를 snake_case로 변환
   */
  private camelToSnake(str: string): string {
    return str.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
  }
}
