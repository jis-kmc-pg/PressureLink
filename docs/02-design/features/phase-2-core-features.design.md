# Design: Phase 2 Core Features - 핵심 기능 구현

> **Feature**: phase-2-core-features
> **PDCA Phase**: Design
> **Created**: 2026-02-24
> **Based on Plan**: [phase-2-core-features.plan.md](../../01-plan/features/phase-2-core-features.plan.md)

---

## 1. 설계 개요

본 문서는 Phase 2 Core Features의 상세 설계를 다룹니다.
Plan 문서에서 정의한 5개 핵심 모듈(Dashboard, Events, SCADA, Notifications, WebSocket)의 구체적인 구현 방법과 컴포넌트 간 상호작용을 정의합니다.

### 1.1 설계 목표
- 실시간 모니터링 Dashboard 구현
- SCADA 시스템 연동 및 자동 이벤트 생성
- WebSocket 기반 실시간 통신
- FCM 푸시 및 SMS 알림 시스템
- 역할 기반 데이터 필터링 (ADMIN vs FIELD)

### 1.2 설계 원칙
- **단일 책임**: 각 모듈은 명확한 책임 하나만 수행
- **의존성 역전**: 고수준 모듈이 저수준 모듈에 의존하지 않음
- **재사용성**: 공통 로직은 Common Layer로 추출
- **확장성**: 새로운 이벤트 타입, 알림 채널 추가 용이

---

## 2. 시스템 아키텍처

### 2.1 전체 아키텍처

```
┌─────────────────────────────────────────────────────────────────┐
│                     Presentation Layer                           │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────────┐   │
│  │Dashboard │  │Events    │  │SCADA     │  │Notifications │   │
│  │Controller│  │Controller│  │(Internal)│  │Controller    │   │
│  └──────────┘  └──────────┘  └──────────┘  └──────────────┘   │
│                      │                                           │
│                      │ WebSocket Gateway (Socket.IO)            │
│                      │ ┌────────────────────────┐               │
│                      └─│ Events Gateway         │               │
│                        └────────────────────────┘               │
├─────────────────────────────────────────────────────────────────┤
│                     Business Logic Layer                         │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────────┐   │
│  │Dashboard │  │Events    │  │SCADA     │  │Notifications │   │
│  │Service   │  │Service   │  │Service   │  │Service       │   │
│  └──────────┘  └──────────┘  └──────────┘  └──────────────┘   │
│                      │              │              │             │
│                      │              │              │             │
│                      │      ┌───────┴──────┐      │             │
│                      │      │ SCADA        │      │             │
│                      │      │ Scheduler    │      │             │
│                      │      │ (Polling)    │      │             │
│                      │      └──────────────┘      │             │
│                      │                            │             │
│                      │                    ┌───────┴──────┐      │
│                      │                    │ FCM Provider │      │
│                      │                    │ SMS Provider │      │
│                      │                    └──────────────┘      │
├─────────────────────────────────────────────────────────────────┤
│                     Data Access Layer                            │
│  ┌────────────────────────────────────────────────────────────┐ │
│  │               TypeORM Repositories                         │ │
│  │  ┌──────────┐  ┌──────────┐  ┌─────────────────────────┐ │ │
│  │  │Event     │  │Notification│ │UserRegion               │ │ │
│  │  │Entity    │  │Entity      │ │Entity                   │ │ │
│  │  └──────────┘  └──────────┘  └─────────────────────────┘ │ │
│  └────────────────────────────────────────────────────────────┘ │
├─────────────────────────────────────────────────────────────────┤
│              Common Layer (Cross-Cutting Concerns)               │
│  ┌──────────────┐  ┌───────────┐  ┌─────────────────────────┐ │
│  │RolesGuard    │  │HttpException│  │@CurrentUser Decorator   │ │
│  │(ADMIN/FIELD) │  │Filter       │  └─────────────────────────┘ │
│  └──────────────┘  └───────────┘                                │
└─────────────────────────────────────────────────────────────────┘
                      ↓                           ↓
         MS-SQL Database (PRESS_LINK)    SCADA DB (읽기 전용)
```

### 2.2 모듈 의존성 그래프

```
AppModule
 ├─ ConfigModule (Global)
 ├─ TypeOrmModule (Global)
 ├─ ScheduleModule (forRoot) ← 신규
 │
 ├─ AuthModule (Phase 1)
 ├─ UsersModule (Phase 1)
 │
 ├─ EventsModule (Phase 2 - 신규)
 │   ├─ EventsController
 │   ├─ EventsService
 │   ├─ EventsGateway (WebSocket)
 │   └─ Import: UsersModule
 │
 ├─ DashboardModule (Phase 2 - 신규)
 │   ├─ DashboardController
 │   ├─ DashboardService
 │   └─ Import: EventsModule
 │
 ├─ ScadaModule (Phase 2 - 신규)
 │   ├─ ScadaService
 │   ├─ ScadaScheduler
 │   └─ Import: EventsModule
 │
 └─ NotificationsModule (Phase 2 - 신규)
     ├─ NotificationsController
     ├─ NotificationsService
     ├─ FcmProvider
     ├─ SmsProvider
     └─ Import: EventsModule, UsersModule
```

---

## 3. 상세 컴포넌트 설계

### 3.1 Events Module

#### 3.1.1 클래스 다이어그램

```
┌──────────────────────┐
│  EventsController    │
├──────────────────────┤
│ + create()           │
│ + findAll()          │
│ + findOne()          │
│ + update()           │
│ + remove()           │
│ + updateStatus()     │
│ + assignUser()       │
└──────────┬───────────┘
           │ uses
           ▼
┌──────────────────────┐
│  EventsService       │
├──────────────────────┤
│ - eventRepository    │
│ - usersService       │
│ - eventsGateway      │
├──────────────────────┤
│ + create()           │
│ + findAll()          │      ┌──────────────────────┐
│ + findOne()          │──────│  EventsGateway       │
│ + update()           │      ├──────────────────────┤
│ + remove()           │      │ + broadcastEvent()   │
│ + updateStatus()     │      │ + handleConnection() │
│ + assignUser()       │      │ + handleSubscribe()  │
│ + filterByRole()     │      └──────────────────────┘
└──────────┬───────────┘
           │ uses
           ▼
┌──────────────────────┐
│  Event Entity        │
├──────────────────────┤
│ + id                 │
│ + regulatorId        │
│ + type               │
│ + severity           │
│ + status             │
│ + description        │
│ + detectedAt         │
│ + resolvedAt         │
│ + assignedUserId     │
│ + createdBy          │
│ + createdAt          │
│ + updatedAt          │
└──────────────────────┘
```

#### 3.1.2 EventsService 상세 설계

```typescript
@Injectable()
export class EventsService {
  constructor(
    @InjectRepository(Event)
    private readonly eventRepository: Repository<Event>,
    private readonly usersService: UsersService,
    private readonly eventsGateway: EventsGateway,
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
      createdBy: userId,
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
      qb.andWhere('event.regulatorId IN (:...regions)', {
        regions: userRegions,
      });
    }

    // 필터 적용
    if (filterDto.type) {
      qb.andWhere('event.type = :type', { type: filterDto.type });
    }
    if (filterDto.severity) {
      qb.andWhere('event.severity = :severity', { severity: filterDto.severity });
    }
    if (filterDto.status) {
      qb.andWhere('event.status = :status', { status: filterDto.status });
    }
    if (filterDto.regulatorId) {
      qb.andWhere('event.regulatorId = :regulatorId', {
        regulatorId: filterDto.regulatorId,
      });
    }
    if (filterDto.startDate) {
      qb.andWhere('event.detectedAt >= :startDate', {
        startDate: filterDto.startDate,
      });
    }
    if (filterDto.endDate) {
      qb.andWhere('event.detectedAt <= :endDate', {
        endDate: filterDto.endDate,
      });
    }

    // 정렬
    const sortBy = filterDto.sortBy || 'detectedAt';
    const sortOrder = filterDto.sortOrder || 'DESC';
    qb.orderBy(`event.${sortBy}`, sortOrder);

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
   * 이벤트 상태 업데이트
   * @param id - 이벤트 ID
   * @param status - 새로운 상태
   * @returns 업데이트된 Event 객체
   */
  async updateStatus(id: number, status: EventStatus): Promise<Event> {
    const event = await this.findOne(id);

    event.status = status;
    if (status === 'RESOLVED') {
      event.resolvedAt = new Date();
    }

    const updatedEvent = await this.eventRepository.save(event);

    // WebSocket으로 상태 변경 알림
    this.eventsGateway.broadcastEvent('event:status-changed', updatedEvent);

    return updatedEvent;
  }

  /**
   * 담당자 할당
   * @param id - 이벤트 ID
   * @param userId - 할당할 사용자 ID
   * @returns 업데이트된 Event 객체
   */
  async assignUser(id: number, userId: number): Promise<Event> {
    const event = await this.findOne(id);
    const user = await this.usersService.findOne(userId);

    if (!user) {
      throw new NotFoundException('USER_NOT_FOUND');
    }

    event.assignedUserId = userId;
    const updatedEvent = await this.eventRepository.save(event);

    this.eventsGateway.broadcastEvent('event:updated', updatedEvent);

    return updatedEvent;
  }

  /**
   * 사용자의 담당 지역 조회 (FIELD 역할용)
   */
  private async getUserRegions(userId: number): Promise<string[]> {
    // UserRegion 테이블에서 조회
    // 구현은 UsersService에 위임
    return this.usersService.getUserRegions(userId);
  }
}
```

#### 3.1.3 EventsGateway 상세 설계 (WebSocket)

```typescript
@WebSocketGateway({
  namespace: 'events',
  cors: {
    origin: process.env.CORS_ORIGIN?.split(',') || '*',
    credentials: true,
  },
})
export class EventsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(EventsGateway.name);
  private connectedClients = new Map<string, { userId: number; role: string }>();

  constructor(private readonly jwtService: JwtService) {}

  /**
   * 클라이언트 연결 처리
   */
  async handleConnection(client: Socket) {
    try {
      // JWT 토큰 검증
      const token = client.handshake.auth.token;
      const payload = this.jwtService.verify(token);

      this.connectedClients.set(client.id, {
        userId: payload.sub,
        role: payload.role,
      });

      this.logger.log(`Client connected: ${client.id} (User: ${payload.sub})`);
    } catch (error) {
      this.logger.error('WebSocket authentication failed', error);
      client.disconnect();
    }
  }

  /**
   * 클라이언트 연결 해제 처리
   */
  handleDisconnect(client: Socket) {
    this.connectedClients.delete(client.id);
    this.logger.log(`Client disconnected: ${client.id}`);
  }

  /**
   * 이벤트 브로드캐스트
   * @param eventName - 이벤트 이름
   * @param data - 전송할 데이터
   */
  broadcastEvent(eventName: string, data: any) {
    // 역할 기반 필터링
    this.connectedClients.forEach((client, socketId) => {
      if (client.role === 'ADMIN') {
        // ADMIN은 모든 이벤트 수신
        this.server.to(socketId).emit(eventName, data);
      } else if (client.role === 'FIELD') {
        // FIELD는 담당 지역 이벤트만 수신
        // TODO: UserRegion 체크 로직 추가
        this.server.to(socketId).emit(eventName, data);
      }
    });
  }

  /**
   * 특정 사용자에게만 이벤트 전송
   * @param userId - 사용자 ID
   * @param eventName - 이벤트 이름
   * @param data - 전송할 데이터
   */
  sendToUser(userId: number, eventName: string, data: any) {
    this.connectedClients.forEach((client, socketId) => {
      if (client.userId === userId) {
        this.server.to(socketId).emit(eventName, data);
      }
    });
  }

  /**
   * 클라이언트 → 서버: 이벤트 구독
   */
  @SubscribeMessage('subscribe:events')
  handleSubscribe(client: Socket, payload: { filters?: any }) {
    this.logger.log(`Client ${client.id} subscribed to events`);
    return { success: true };
  }

  /**
   * 클라이언트 → 서버: 이벤트 구독 해제
   */
  @SubscribeMessage('unsubscribe:events')
  handleUnsubscribe(client: Socket) {
    this.logger.log(`Client ${client.id} unsubscribed from events`);
    return { success: true };
  }
}
```

---

### 3.2 Dashboard Module

#### 3.2.1 클래스 다이어그램

```
┌──────────────────────┐
│ DashboardController  │
├──────────────────────┤
│ + getSummary()       │
│ + getRecentEvents()  │
│ + getStatistics()    │
└──────────┬───────────┘
           │ uses
           ▼
┌──────────────────────┐
│ DashboardService     │
├──────────────────────┤
│ - eventsService      │
├──────────────────────┤
│ + getSummary()       │
│ + getRecentEvents()  │
│ + getStatistics()    │
└──────────────────────┘
```

#### 3.2.2 DashboardService 상세 설계

```typescript
@Injectable()
export class DashboardService {
  constructor(
    @InjectRepository(Event)
    private readonly eventRepository: Repository<Event>,
  ) {}

  /**
   * 대시보드 요약 통계
   * @param user - 현재 사용자
   * @returns 전체 통계 (총 이벤트, 상태별 개수)
   */
  async getSummary(user: User): Promise<DashboardSummary> {
    const qb = this.eventRepository.createQueryBuilder('event');

    // 역할 기반 필터링
    if (user.role === 'FIELD') {
      const userRegions = await this.getUserRegions(user.id);
      qb.andWhere('event.regulatorId IN (:...regions)', {
        regions: userRegions,
      });
    }

    // 전체 개수
    const total = await qb.getCount();

    // 상태별 개수
    const byStatus = await qb
      .select('event.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('event.status')
      .getRawMany();

    // 심각도별 개수
    const bySeverity = await qb
      .select('event.severity', 'severity')
      .addSelect('COUNT(*)', 'count')
      .groupBy('event.severity')
      .getRawMany();

    return {
      total,
      byStatus: {
        PENDING: byStatus.find((s) => s.status === 'PENDING')?.count || 0,
        IN_PROGRESS: byStatus.find((s) => s.status === 'IN_PROGRESS')?.count || 0,
        RESOLVED: byStatus.find((s) => s.status === 'RESOLVED')?.count || 0,
      },
      bySeverity: {
        LOW: bySeverity.find((s) => s.severity === 'LOW')?.count || 0,
        MEDIUM: bySeverity.find((s) => s.severity === 'MEDIUM')?.count || 0,
        HIGH: bySeverity.find((s) => s.severity === 'HIGH')?.count || 0,
        CRITICAL: bySeverity.find((s) => s.severity === 'CRITICAL')?.count || 0,
      },
    };
  }

  /**
   * 최근 이벤트 목록
   * @param user - 현재 사용자
   * @param limit - 조회 개수 (기본: 10)
   * @returns 최근 이벤트 목록
   */
  async getRecentEvents(user: User, limit: number = 10): Promise<Event[]> {
    const qb = this.eventRepository.createQueryBuilder('event');

    // 역할 기반 필터링
    if (user.role === 'FIELD') {
      const userRegions = await this.getUserRegions(user.id);
      qb.andWhere('event.regulatorId IN (:...regions)', {
        regions: userRegions,
      });
    }

    return qb
      .orderBy('event.detectedAt', 'DESC')
      .take(limit)
      .getMany();
  }

  /**
   * 통계 데이터 (시간별, 타입별)
   * @param user - 현재 사용자
   * @returns 통계 데이터
   */
  async getStatistics(user: User): Promise<DashboardStatistics> {
    const qb = this.eventRepository.createQueryBuilder('event');

    // 역할 기반 필터링
    if (user.role === 'FIELD') {
      const userRegions = await this.getUserRegions(user.id);
      qb.andWhere('event.regulatorId IN (:...regions)', {
        regions: userRegions,
      });
    }

    // 최근 7일 데이터
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    qb.andWhere('event.detectedAt >= :sevenDaysAgo', { sevenDaysAgo });

    // 타입별 통계
    const byType = await qb
      .select('event.type', 'type')
      .addSelect('COUNT(*)', 'count')
      .groupBy('event.type')
      .getRawMany();

    // 일별 통계
    const byDate = await qb
      .select('CAST(event.detectedAt AS DATE)', 'date')
      .addSelect('COUNT(*)', 'count')
      .groupBy('CAST(event.detectedAt AS DATE)')
      .orderBy('date', 'ASC')
      .getRawMany();

    return {
      byType,
      byDate,
    };
  }

  private async getUserRegions(userId: number): Promise<string[]> {
    // TODO: UserRegion 테이블에서 조회
    return [];
  }
}
```

---

### 3.3 SCADA Module

#### 3.3.1 클래스 다이어그램

```
┌──────────────────────┐
│ ScadaScheduler       │
├──────────────────────┤
│ + handleCron()       │ (매 5초마다 실행)
└──────────┬───────────┘
           │ uses
           ▼
┌──────────────────────┐
│ ScadaService         │
├──────────────────────┤
│ - scadaDataSource    │
│ - eventsService      │
├──────────────────────┤
│ + fetchRegulators()  │
│ + fetchRegulatorData()│
│ + detectAnomalies()  │
│ + syncData()         │
└──────────────────────┘
```

#### 3.3.2 ScadaService 상세 설계

```typescript
@Injectable()
export class ScadaService {
  private readonly logger = new Logger(ScadaService.name);
  private scadaDataSource: DataSource;

  constructor(
    private readonly eventsService: EventsService,
    @Inject('SCADA_DATA_SOURCE')
    scadaDataSource: DataSource,
  ) {
    this.scadaDataSource = scadaDataSource;
  }

  /**
   * SCADA DB에서 정압기 목록 조회
   * @returns 정압기 ID 목록
   */
  async fetchRegulators(): Promise<string[]> {
    try {
      const result = await this.scadaDataSource.query(`
        SELECT DISTINCT regulator_id
        FROM dbo.PressureData
        WHERE timestamp >= DATEADD(day, -1, GETDATE())
        ORDER BY regulator_id
      `);

      return result.map((r) => r.regulator_id);
    } catch (error) {
      this.logger.error('Failed to fetch regulators from SCADA', error);
      throw new InternalServerErrorException('SCADA_CONNECTION_FAILED');
    }
  }

  /**
   * 특정 정압기의 최신 데이터 조회
   * @param regulatorId - 정압기 ID
   * @returns 최신 압력 데이터
   */
  async fetchRegulatorData(regulatorId: string): Promise<ScadaData> {
    try {
      const result = await this.scadaDataSource.query(
        `
        SELECT TOP 1
          regulator_id AS regulatorId,
          pressure,
          timestamp,
          intrusion_timer AS intrusionTimer
        FROM dbo.PressureData
        WHERE regulator_id = @0
        ORDER BY timestamp DESC
        `,
        [regulatorId],
      );

      if (result.length === 0) {
        throw new NotFoundException('REGULATOR_NOT_FOUND');
      }

      return result[0];
    } catch (error) {
      this.logger.error(
        `Failed to fetch data for regulator ${regulatorId}`,
        error,
      );
      throw error;
    }
  }

  /**
   * 이상 감지 및 이벤트 자동 생성
   * @param data - SCADA 데이터
   */
  async detectAnomalies(data: ScadaData): Promise<void> {
    const { regulatorId, pressure, intrusionTimer } = data;

    // 압력 이상 감지
    if (pressure > 100) {
      await this.createAutoEvent({
        regulatorId,
        type: 'PRESSURE_HIGH',
        severity: 'HIGH',
        description: `압력 임계값 초과: ${pressure} (정상: ≤100)`,
      });
    } else if (pressure < 20) {
      await this.createAutoEvent({
        regulatorId,
        type: 'PRESSURE_LOW',
        severity: 'MEDIUM',
        description: `압력 임계값 미달: ${pressure} (정상: ≥20)`,
      });
    }

    // 침입 감지 (5분 = 300초)
    if (intrusionTimer > 300) {
      await this.createAutoEvent({
        regulatorId,
        type: 'INTRUSION',
        severity: 'CRITICAL',
        description: `침입 타이머 초과: ${intrusionTimer}초 (임계값: 300초)`,
      });
    }
  }

  /**
   * 자동 이벤트 생성 (중복 방지)
   */
  private async createAutoEvent(
    eventData: Partial<CreateEventDto>,
  ): Promise<void> {
    // 최근 1시간 이내 동일 이벤트 존재 여부 확인
    const existingEvent = await this.eventsService.findRecent({
      regulatorId: eventData.regulatorId,
      type: eventData.type,
      status: ['PENDING', 'IN_PROGRESS'],
      withinHours: 1,
    });

    if (existingEvent) {
      this.logger.debug(
        `이벤트 중복 방지: ${eventData.regulatorId} - ${eventData.type}`,
      );
      return;
    }

    // 시스템 사용자 ID (자동 생성용)
    const SYSTEM_USER_ID = 1; // admin 계정 ID

    await this.eventsService.create(
      {
        regulatorId: eventData.regulatorId,
        type: eventData.type as EventType,
        severity: eventData.severity as EventSeverity,
        description: eventData.description,
        status: 'PENDING',
      },
      SYSTEM_USER_ID,
    );

    this.logger.log(
      `자동 이벤트 생성: ${eventData.regulatorId} - ${eventData.type}`,
    );
  }

  /**
   * 전체 정압기 데이터 동기화
   */
  async syncData(): Promise<SyncResult> {
    const startTime = Date.now();
    let successCount = 0;
    let errorCount = 0;

    try {
      const regulators = await this.fetchRegulators();
      this.logger.log(`SCADA 동기화 시작: ${regulators.length}개 정압기`);

      for (const regulatorId of regulators) {
        try {
          const data = await this.fetchRegulatorData(regulatorId);
          await this.detectAnomalies(data);
          successCount++;
        } catch (error) {
          errorCount++;
          this.logger.error(`정압기 ${regulatorId} 동기화 실패`, error);
        }
      }

      const duration = Date.now() - startTime;
      this.logger.log(
        `SCADA 동기화 완료: ${successCount}개 성공, ${errorCount}개 실패 (${duration}ms)`,
      );

      return {
        success: true,
        total: regulators.length,
        successCount,
        errorCount,
        duration,
      };
    } catch (error) {
      this.logger.error('SCADA 동기화 전체 실패', error);
      throw error;
    }
  }
}
```

#### 3.3.3 ScadaScheduler 상세 설계

```typescript
@Injectable()
export class ScadaScheduler {
  private readonly logger = new Logger(ScadaScheduler.name);

  constructor(private readonly scadaService: ScadaService) {}

  /**
   * 5초마다 SCADA 데이터 폴링
   */
  @Cron('*/5 * * * * *') // 5초마다 실행
  async handleCron() {
    this.logger.debug('SCADA 폴링 시작');

    try {
      await this.scadaService.syncData();
    } catch (error) {
      this.logger.error('SCADA 폴링 실패', error);
    }
  }
}
```

---

### 3.4 Notifications Module

#### 3.4.1 클래스 다이어그램

```
┌──────────────────────────┐
│ NotificationsController  │
├──────────────────────────┤
│ + sendNotification()     │
│ + getHistory()           │
│ + updateSettings()       │
└──────────┬───────────────┘
           │ uses
           ▼
┌──────────────────────────┐
│ NotificationsService     │
├──────────────────────────┤
│ - fcmProvider            │
│ - smsProvider            │
│ - notificationRepository │
├──────────────────────────┤
│ + sendToUser()           │
│ + sendBulk()             │
│ + getHistory()           │
│ + updateSettings()       │
└──────────┬───────────────┘
           │ uses
      ┌────┴────┐
      ▼         ▼
┌─────────┐ ┌─────────┐
│   FCM   │ │   SMS   │
│Provider │ │Provider │
└─────────┘ └─────────┘
```

#### 3.4.2 NotificationsService 상세 설계

```typescript
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectRepository(Notification)
    private readonly notificationRepository: Repository<Notification>,
    private readonly fcmProvider: FcmProvider,
    private readonly smsProvider: SmsProvider,
    private readonly usersService: UsersService,
  ) {}

  /**
   * 사용자에게 알림 전송
   * @param userId - 사용자 ID
   * @param event - 이벤트 객체
   * @param type - 알림 타입 ('FCM' | 'SMS')
   */
  async sendToUser(
    userId: number,
    event: Event,
    type: 'FCM' | 'SMS',
  ): Promise<Notification> {
    const user = await this.usersService.findOne(userId);

    if (!user) {
      throw new NotFoundException('USER_NOT_FOUND');
    }

    // 메시지 생성
    const message = this.buildMessage(event);

    // 알림 레코드 생성
    const notification = this.notificationRepository.create({
      eventId: event.id,
      userId,
      type,
      message,
      status: 'PENDING',
    });

    try {
      // 알림 전송
      if (type === 'FCM') {
        await this.fcmProvider.send(user.fcmToken, message);
      } else if (type === 'SMS') {
        await this.smsProvider.send(user.phone, message);
      }

      notification.status = 'SENT';
      notification.sentAt = new Date();
      this.logger.log(`알림 전송 성공: ${type} to User ${userId}`);
    } catch (error) {
      notification.status = 'FAILED';
      this.logger.error(`알림 전송 실패: ${type} to User ${userId}`, error);
    }

    return this.notificationRepository.save(notification);
  }

  /**
   * 여러 사용자에게 일괄 알림 전송
   * @param userIds - 사용자 ID 목록
   * @param event - 이벤트 객체
   * @param type - 알림 타입
   */
  async sendBulk(
    userIds: number[],
    event: Event,
    type: 'FCM' | 'SMS',
  ): Promise<Notification[]> {
    const promises = userIds.map((userId) =>
      this.sendToUser(userId, event, type),
    );

    return Promise.all(promises);
  }

  /**
   * 이벤트 심각도에 따른 자동 알림 전송
   * @param event - 이벤트 객체
   */
  async sendAutoNotification(event: Event): Promise<void> {
    // HIGH/CRITICAL 이벤트만 알림 전송
    if (!['HIGH', 'CRITICAL'].includes(event.severity)) {
      return;
    }

    // 담당자가 지정된 경우 담당자에게만 전송
    if (event.assignedUserId) {
      await this.sendToUser(event.assignedUserId, event, 'FCM');

      // CRITICAL은 SMS도 전송
      if (event.severity === 'CRITICAL') {
        await this.sendToUser(event.assignedUserId, event, 'SMS');
      }

      return;
    }

    // 담당자 미지정 시 ADMIN 전체에게 전송
    const admins = await this.usersService.findByRole('ADMIN');
    const adminIds = admins.map((admin) => admin.id);

    await this.sendBulk(adminIds, event, 'FCM');

    if (event.severity === 'CRITICAL') {
      await this.sendBulk(adminIds, event, 'SMS');
    }
  }

  /**
   * 알림 메시지 생성
   */
  private buildMessage(event: Event): string {
    const severityEmoji = {
      LOW: '🔵',
      MEDIUM: '🟡',
      HIGH: '🟠',
      CRITICAL: '🔴',
    };

    return `${severityEmoji[event.severity]} [${event.type}] ${event.regulatorId}\n${event.description}`;
  }

  /**
   * 알림 히스토리 조회
   * @param userId - 사용자 ID (옵션)
   * @param page - 페이지 번호
   * @param limit - 페이지 크기
   */
  async getHistory(
    userId?: number,
    page: number = 1,
    limit: number = 20,
  ): Promise<PaginatedResponse<Notification>> {
    const qb = this.notificationRepository.createQueryBuilder('notification');

    if (userId) {
      qb.andWhere('notification.userId = :userId', { userId });
    }

    qb.orderBy('notification.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }
}
```

#### 3.4.3 FcmProvider 상세 설계

```typescript
@Injectable()
export class FcmProvider {
  private readonly logger = new Logger(FcmProvider.name);
  private firebaseAdmin: admin.app.App;

  constructor() {
    // Firebase Admin SDK 초기화
    this.firebaseAdmin = admin.initializeApp({
      credential: admin.credential.cert({
        projectId: process.env.FIREBASE_PROJECT_ID,
        privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      }),
    });
  }

  /**
   * FCM 푸시 알림 전송
   * @param token - FCM 토큰
   * @param message - 메시지 내용
   */
  async send(token: string, message: string): Promise<void> {
    if (!token) {
      throw new BadRequestException('FCM_TOKEN_MISSING');
    }

    try {
      const payload = {
        notification: {
          title: 'PressureLink 알림',
          body: message,
        },
        token,
      };

      const response = await this.firebaseAdmin.messaging().send(payload);
      this.logger.log(`FCM 전송 성공: ${response}`);
    } catch (error) {
      this.logger.error('FCM 전송 실패', error);
      throw new InternalServerErrorException('FCM_SEND_FAILED');
    }
  }
}
```

#### 3.4.4 SmsProvider 상세 설계

```typescript
@Injectable()
export class SmsProvider {
  private readonly logger = new Logger(SmsProvider.name);
  private readonly apiUrl: string;
  private readonly apiKey: string;

  constructor() {
    this.apiUrl = process.env.SMS_API_URL;
    this.apiKey = process.env.SMS_API_KEY;
  }

  /**
   * SMS 알림 전송
   * @param phone - 전화번호
   * @param message - 메시지 내용
   */
  async send(phone: string, message: string): Promise<void> {
    if (!phone) {
      throw new BadRequestException('PHONE_NUMBER_MISSING');
    }

    try {
      const response = await axios.post(
        this.apiUrl,
        {
          recipient: phone,
          message,
        },
        {
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
          },
        },
      );

      this.logger.log(`SMS 전송 성공: ${phone}`);
    } catch (error) {
      this.logger.error('SMS 전송 실패', error);
      throw new InternalServerErrorException('SMS_SEND_FAILED');
    }
  }
}
```

---

## 4. 데이터 모델 상세 설계

### 4.1 Entity 관계도 (ERD)

```
┌─────────────────┐
│     users       │
│   (Phase 1)     │
│─────────────────│
│ PK id           │
│    login_id     │
│    name         │
│    phone        │
│    role         │
│    fcm_token    │
└────────┬────────┘
         │ 1
         │
         │ N
    ┌────┴──────────────────┐
    │                       │
┌───▼───────────┐    ┌──────▼────────────┐
│ user_regions  │    │      events       │
│───────────────│    │───────────────────│
│ PK id         │    │ PK id             │
│ FK user_id    │    │    regulator_id   │
│    region_code│    │    type           │
└───────────────┘    │    severity       │
                     │    status         │
                     │    description    │
                     │    detected_at    │
                     │    resolved_at    │
                     │ FK assigned_user_id│
                     │ FK created_by      │
                     └────────┬──────────┘
                              │ 1
                              │
                              │ N
                     ┌────────▼──────────┐
                     │  notifications    │
                     │───────────────────│
                     │ PK id             │
                     │ FK event_id       │
                     │ FK user_id        │
                     │    type           │
                     │    status         │
                     │    message        │
                     │    sent_at        │
                     └───────────────────┘

        (읽기 전용 외부 DB)
        ┌───────────────┐
        │  SCADA DB     │
        │  PressureData │
        │───────────────│
        │ regulator_id  │
        │ pressure      │
        │ timestamp     │
        │ intrusion_timer│
        └───────────────┘
```

### 4.2 Event Entity

```typescript
@Entity('events')
export class Event {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'regulator_id', length: 50 })
  @Index()
  regulatorId: string;

  @Column({
    type: 'varchar',
    length: 20,
  })
  type: EventType; // 'INTRUSION' | 'PRESSURE_HIGH' | 'PRESSURE_LOW' | 'MAINTENANCE'

  @Column({
    type: 'varchar',
    length: 20,
  })
  severity: EventSeverity; // 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'

  @Column({
    type: 'varchar',
    length: 20,
    default: 'PENDING',
  })
  @Index()
  status: EventStatus; // 'PENDING' | 'IN_PROGRESS' | 'RESOLVED'

  @Column({ type: 'nvarchar', length: 500, nullable: true })
  description?: string;

  @Column({ name: 'detected_at' })
  @Index()
  detectedAt: Date;

  @Column({ name: 'resolved_at', nullable: true })
  resolvedAt?: Date;

  @Column({ name: 'assigned_user_id', nullable: true })
  assignedUserId?: number;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_user_id' })
  assignedUser?: User;

  @Column({ name: 'created_by' })
  createdBy: number;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

// Enums
export type EventType =
  | 'INTRUSION'
  | 'PRESSURE_HIGH'
  | 'PRESSURE_LOW'
  | 'MAINTENANCE';

export type EventSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type EventStatus = 'PENDING' | 'IN_PROGRESS' | 'RESOLVED';
```

### 4.3 Notification Entity

```typescript
@Entity('notifications')
export class Notification {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'event_id' })
  @Index()
  eventId: number;

  @ManyToOne(() => Event, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'event_id' })
  event: Event;

  @Column({ name: 'user_id' })
  @Index()
  userId: number;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'varchar', length: 10 })
  type: NotificationType; // 'FCM' | 'SMS'

  @Column({
    type: 'varchar',
    length: 20,
    default: 'PENDING',
  })
  status: NotificationStatus; // 'PENDING' | 'SENT' | 'FAILED'

  @Column({ type: 'nvarchar', length: 500 })
  message: string;

  @Column({ name: 'sent_at', nullable: true })
  sentAt?: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

export type NotificationType = 'FCM' | 'SMS';
export type NotificationStatus = 'PENDING' | 'SENT' | 'FAILED';
```

### 4.4 UserRegion Entity

```typescript
@Entity('user_regions')
export class UserRegion {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'user_id' })
  userId: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ name: 'region_code', length: 50 })
  regionCode: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  // Unique constraint on (user_id, region_code)
  @Index(['userId', 'regionCode'], { unique: true })
  uniqueUserRegion: any;
}
```

---

## 5. API 상세 설계

### 5.1 Events API

#### POST /api/v1/events
**설명:** 이벤트 생성

**Request:**
```typescript
{
  regulatorId: string;
  type: 'INTRUSION' | 'PRESSURE_HIGH' | 'PRESSURE_LOW' | 'MAINTENANCE';
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  description?: string;
}
```

**Response (201):**
```typescript
{
  id: number;
  regulatorId: string;
  type: string;
  severity: string;
  status: 'PENDING';
  description: string;
  detectedAt: Date;
  createdBy: number;
  createdAt: Date;
  updatedAt: Date;
}
```

---

#### GET /api/v1/events
**설명:** 이벤트 목록 조회 (필터링, 페이지네이션)

**Query Parameters:**
```typescript
{
  type?: string;
  severity?: string;
  status?: string;
  regulatorId?: string;
  startDate?: Date;
  endDate?: Date;
  sortBy?: string; // 기본: 'detectedAt'
  sortOrder?: 'ASC' | 'DESC'; // 기본: 'DESC'
  page?: number; // 기본: 1
  limit?: number; // 기본: 20
}
```

**Response (200):**
```typescript
{
  items: Event[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
```

---

#### GET /api/v1/events/:id
**설명:** 이벤트 상세 조회

**Response (200):**
```typescript
{
  id: number;
  regulatorId: string;
  type: string;
  severity: string;
  status: string;
  description: string;
  detectedAt: Date;
  resolvedAt?: Date;
  assignedUserId?: number;
  createdBy: number;
  createdAt: Date;
  updatedAt: Date;
}
```

---

#### PUT /api/v1/events/:id
**설명:** 이벤트 업데이트

**Request:**
```typescript
{
  description?: string;
  severity?: string;
}
```

**Response (200):**
```typescript
{
  // Updated Event object
}
```

---

#### DELETE /api/v1/events/:id
**설명:** 이벤트 삭제 (ADMIN only)

**Response (200):**
```typescript
{
  message: '이벤트 삭제 완료';
}
```

---

#### PUT /api/v1/events/:id/status
**설명:** 이벤트 상태 변경

**Request:**
```typescript
{
  status: 'PENDING' | 'IN_PROGRESS' | 'RESOLVED';
}
```

**Response (200):**
```typescript
{
  // Updated Event object with new status
}
```

---

#### PUT /api/v1/events/:id/assign
**설명:** 담당자 할당

**Request:**
```typescript
{
  userId: number;
}
```

**Response (200):**
```typescript
{
  // Updated Event object with assignedUserId
}
```

---

### 5.2 Dashboard API

#### GET /api/v1/dashboard/summary
**설명:** 대시보드 요약 통계

**Response (200):**
```typescript
{
  total: number;
  byStatus: {
    PENDING: number;
    IN_PROGRESS: number;
    RESOLVED: number;
  };
  bySeverity: {
    LOW: number;
    MEDIUM: number;
    HIGH: number;
    CRITICAL: number;
  };
}
```

---

#### GET /api/v1/dashboard/recent-events
**설명:** 최근 이벤트 목록

**Query Parameters:**
```typescript
{
  limit?: number; // 기본: 10
}
```

**Response (200):**
```typescript
{
  items: Event[];
}
```

---

#### GET /api/v1/dashboard/statistics
**설명:** 통계 데이터 (시간별, 타입별)

**Response (200):**
```typescript
{
  byType: Array<{ type: string; count: number }>;
  byDate: Array<{ date: string; count: number }>;
}
```

---

### 5.3 SCADA API

#### GET /api/v1/scada/regulators
**설명:** SCADA에서 정압기 목록 조회

**Response (200):**
```typescript
{
  regulators: string[]; // ['REG-001', 'REG-002', ...]
}
```

---

#### GET /api/v1/scada/regulators/:id/data
**설명:** 특정 정압기 실시간 데이터

**Response (200):**
```typescript
{
  regulatorId: string;
  pressure: number;
  timestamp: Date;
  intrusionTimer: number;
}
```

---

#### POST /api/v1/scada/sync
**설명:** 수동 동기화 (ADMIN only)

**Response (200):**
```typescript
{
  success: boolean;
  total: number;
  successCount: number;
  errorCount: number;
  duration: number; // milliseconds
}
```

---

### 5.4 Notifications API

#### POST /api/v1/notifications/send
**설명:** 수동 알림 전송

**Request:**
```typescript
{
  userIds: number[];
  eventId: number;
  type: 'FCM' | 'SMS';
}
```

**Response (200):**
```typescript
{
  sentCount: number;
  failedCount: number;
}
```

---

#### GET /api/v1/notifications/history
**설명:** 알림 히스토리

**Query Parameters:**
```typescript
{
  userId?: number;
  page?: number; // 기본: 1
  limit?: number; // 기본: 20
}
```

**Response (200):**
```typescript
{
  items: Notification[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
```

---

#### PUT /api/v1/notifications/settings
**설명:** 알림 설정 업데이트

**Request:**
```typescript
{
  fcmEnabled: boolean;
  smsEnabled: boolean;
}
```

**Response (200):**
```typescript
{
  message: '알림 설정 업데이트 완료';
}
```

---

### 5.5 WebSocket Events

#### Client → Server

**subscribe:events**
```typescript
// Payload (optional)
{
  filters?: {
    type?: string;
    severity?: string;
  };
}

// Response
{
  success: boolean;
}
```

**unsubscribe:events**
```typescript
// Payload: none

// Response
{
  success: boolean;
}
```

---

#### Server → Client

**event:created**
```typescript
// Payload
{
  event: Event; // 새로 생성된 이벤트
}
```

**event:updated**
```typescript
// Payload
{
  event: Event; // 업데이트된 이벤트
}
```

**event:deleted**
```typescript
// Payload
{
  eventId: number; // 삭제된 이벤트 ID
}
```

**event:status-changed**
```typescript
// Payload
{
  event: Event; // 상태가 변경된 이벤트
  oldStatus: string;
  newStatus: string;
}
```

---

## 6. 시퀀스 다이어그램

### 6.1 이벤트 생성 플로우

```
Client          Controller      Service         Gateway         Database
  │                  │              │               │               │
  │  POST /events    │              │               │               │
  ├─────────────────>│              │               │               │
  │                  │  create()    │               │               │
  │                  ├─────────────>│               │               │
  │                  │              │  INSERT Event │               │
  │                  │              ├──────────────────────────────>│
  │                  │              │<──────────────────────────────┤
  │                  │              │  Event saved  │               │
  │                  │              │               │               │
  │                  │              │  broadcast()  │               │
  │                  │              ├──────────────>│               │
  │                  │              │               │  emit('event:created')
  │                  │              │               ├───────────────> WebSocket Clients
  │                  │              │               │               │
  │                  │<─────────────┤               │               │
  │<─────────────────┤  Event       │               │               │
  │  201 Created     │              │               │               │
```

---

### 6.2 SCADA 폴링 및 이벤트 자동 생성 플로우

```
Scheduler      ScadaService    EventsService   Gateway         SCADA DB
  │                │               │               │               │
  │  @Cron (5s)    │               │               │               │
  ├───────────────>│               │               │               │
  │                │  syncData()   │               │               │
  │                ├──────────────────────────────────────────────>│
  │                │<──────────────────────────────────────────────┤
  │                │  PressureData │               │               │
  │                │               │               │               │
  │                │  detectAnomalies()            │               │
  │                │  (pressure > 100)             │               │
  │                │               │               │               │
  │                │  createEvent()│               │               │
  │                ├──────────────>│               │               │
  │                │               │  INSERT Event │               │
  │                │               │               │               │
  │                │               │  broadcast()  │               │
  │                │               ├──────────────>│               │
  │                │               │               │  emit('event:created')
  │                │               │               ├───────────────> Clients
  │                │               │               │               │
  │                │<──────────────┤               │               │
  │<───────────────┤  Event created│               │               │
```

---

### 6.3 알림 전송 플로우

```
EventsService  NotificationsService  FcmProvider  SmsProvider  User
  │                    │                  │            │         │
  │  create()          │                  │            │         │
  │  (severity=HIGH)   │                  │            │         │
  │────────────────────>                  │            │         │
  │                    │  sendAutoNotification()      │         │
  │                    │                  │            │         │
  │                    │  sendToUser(FCM) │            │         │
  │                    ├─────────────────>│            │         │
  │                    │                  │  Firebase  │         │
  │                    │                  ├────────────────────────>
  │                    │                  │            │         │ FCM Push
  │                    │  sendToUser(SMS) │            │         │
  │                    ├────────────────────────────────>         │
  │                    │                  │            │  SMS API│
  │                    │                  │            ├─────────────>
  │                    │                  │            │         │ SMS
  │                    │                  │            │         │
  │<───────────────────┤  Notifications sent          │         │
```

---

### 6.4 Dashboard 조회 플로우 (역할 기반 필터링)

```
Client         Controller      DashboardService UsersService  Database
  │                 │                  │              │           │
  │  GET /summary   │                  │              │           │
  │  (FIELD user)   │                  │              │           │
  ├────────────────>│                  │              │           │
  │                 │  getSummary()    │              │           │
  │                 ├─────────────────>│              │           │
  │                 │                  │  getUserRegions()        │
  │                 │                  ├─────────────>│           │
  │                 │                  │              │  SELECT   │
  │                 │                  │              ├──────────>│
  │                 │                  │              │<──────────┤
  │                 │                  │<─────────────┤ regions   │
  │                 │                  │  ['REG-A', 'REG-B']      │
  │                 │                  │              │           │
  │                 │                  │  SELECT COUNT(*) WHERE   │
  │                 │                  │  regulatorId IN (...)    │
  │                 │                  ├─────────────────────────>│
  │                 │                  │<─────────────────────────┤
  │                 │<─────────────────┤  Summary (filtered)      │
  │<────────────────┤  200 OK          │              │           │
```

---

## 7. 보안 및 권한 관리

### 7.1 역할 기반 접근 제어 (RBAC)

```typescript
// RolesGuard 적용 예시

@Controller('events')
@UseGuards(JwtAuthGuard, RolesGuard)
export class EventsController {
  // 모든 사용자 접근 가능
  @Get()
  @Roles('ADMIN', 'FIELD')
  async findAll(@CurrentUser() user: User, @Query() filterDto: FilterEventDto) {
    // Service에서 역할에 따라 필터링
    return this.eventsService.findAll(filterDto, user);
  }

  // ADMIN만 삭제 가능
  @Delete(':id')
  @Roles('ADMIN')
  async remove(@Param('id') id: number) {
    return this.eventsService.remove(id);
  }

  // ADMIN만 SCADA 수동 동기화 가능
  @Post('scada/sync')
  @Roles('ADMIN')
  async syncScada() {
    return this.scadaService.syncData();
  }
}
```

### 7.2 데이터 필터링 규칙

| 역할 | Dashboard | Events 목록 | Event 상세 | SCADA 동기화 | 이벤트 삭제 |
|------|-----------|-------------|-----------|--------------|-------------|
| ADMIN | 전체 데이터 | 전체 데이터 | 전체 접근 | 허용 | 허용 |
| FIELD | 담당 지역만 | 담당 지역만 | 담당 지역만 | 불가 | 불가 |

### 7.3 WebSocket 인증

```typescript
// WebSocket 연결 시 JWT 검증
async handleConnection(client: Socket) {
  try {
    const token = client.handshake.auth.token;
    const payload = this.jwtService.verify(token);

    // 사용자 정보 저장
    this.connectedClients.set(client.id, {
      userId: payload.sub,
      role: payload.role,
    });
  } catch (error) {
    client.disconnect(); // 인증 실패 시 연결 종료
  }
}
```

---

## 8. 구현 파일 목록

### 8.1 Events Module

```
src/modules/events/
├── events.module.ts
├── events.controller.ts
├── events.service.ts
├── events.gateway.ts
├── entities/
│   └── event.entity.ts
└── dto/
    ├── create-event.dto.ts
    ├── update-event.dto.ts
    ├── filter-event.dto.ts
    └── update-status.dto.ts
```

**총 파일 수:** 8개

---

### 8.2 Dashboard Module

```
src/modules/dashboard/
├── dashboard.module.ts
├── dashboard.controller.ts
├── dashboard.service.ts
└── dto/
    ├── dashboard-summary.dto.ts
    └── dashboard-statistics.dto.ts
```

**총 파일 수:** 5개

---

### 8.3 SCADA Module

```
src/modules/scada/
├── scada.module.ts
├── scada.service.ts
├── scada.scheduler.ts
├── scada-db.config.ts
└── dto/
    ├── scada-data.dto.ts
    └── sync-result.dto.ts
```

**총 파일 수:** 6개

---

### 8.4 Notifications Module

```
src/modules/notifications/
├── notifications.module.ts
├── notifications.controller.ts
├── notifications.service.ts
├── entities/
│   └── notification.entity.ts
├── providers/
│   ├── fcm.provider.ts
│   └── sms.provider.ts
└── dto/
    ├── send-notification.dto.ts
    └── notification-settings.dto.ts
```

**총 파일 수:** 8개

---

### 8.5 Users Module (확장)

```
src/modules/users/
├── entities/
│   └── user-region.entity.ts (신규)
└── dto/
    └── user-region.dto.ts (신규)
```

**총 파일 수:** 2개 (신규)

---

### 8.6 Common Module (확장)

```
src/common/
├── guards/
│   └── roles.guard.ts (Phase 1에 이미 존재)
└── interfaces/
    └── paginated-response.interface.ts (신규)
```

**총 파일 수:** 1개 (신규)

---

### 8.7 Config Module (확장)

```
src/config/
└── scada-db.config.ts (신규)
```

**총 파일 수:** 1개 (신규)

---

### 8.8 Database Scripts

```
backend/scripts/
└── create-tables-phase2.sql (신규)
```

**총 파일 수:** 1개 (신규)

---

### 8.9 Tests

```
backend/test/
├── events/
│   ├── events.service.spec.ts
│   ├── events.controller.spec.ts
│   └── events.e2e-spec.ts
├── dashboard/
│   ├── dashboard.service.spec.ts
│   └── dashboard.e2e-spec.ts
├── scada/
│   ├── scada.service.spec.ts
│   └── scada.scheduler.spec.ts
└── notifications/
    ├── notifications.service.spec.ts
    └── notifications.e2e-spec.ts
```

**총 파일 수:** 10개

---

## 9. 구현 순서 및 의존성

### Phase 2 구현 순서 (3주)

```
Week 1: Events Module + WebSocket
├─ Day 1-2: Event Entity, DTO 생성
├─ Day 3-4: EventsService CRUD 구현
├─ Day 4-5: EventsController + API 구현
└─ Day 5-7: EventsGateway (WebSocket) 구현 + 테스트

Week 2: SCADA Integration
├─ Day 1-2: SCADA DB 연결 설정
├─ Day 3-4: ScadaService (데이터 조회)
├─ Day 4-5: ScadaScheduler (폴링) + 이상 감지
└─ Day 6-7: 자동 이벤트 생성 + 테스트

Week 3: Dashboard + Notifications
├─ Day 1-2: DashboardService + API
├─ Day 3-4: NotificationsService + FCM Provider
├─ Day 4-5: SMS Provider + 자동 알림
├─ Day 6: UserRegion 기능 추가
└─ Day 7: 통합 테스트 + 문서화
```

### 의존성 그래프

```
Phase 1 Backend (완료)
  ├─ UsersModule ✅
  ├─ AuthModule ✅
  └─ CommonModule ✅
           │
           ▼
      EventsModule (Week 1)
           │
           ├─────────────┬──────────────┐
           ▼             ▼              ▼
    DashboardModule  ScadaModule  NotificationsModule
       (Week 3)      (Week 2)       (Week 3)
```

---

## 10. 성공 기준

### 10.1 기능 완성도

- ✅ Events CRUD 완전 동작 (생성, 조회, 수정, 삭제, 상태 변경, 담당자 할당)
- ✅ 역할 기반 필터링 (ADMIN vs FIELD)
- ✅ WebSocket 실시간 이벤트 브로드캐스트
- ✅ SCADA 폴링 (5초 간격) 안정적 작동
- ✅ 이상 감지 및 자동 이벤트 생성
- ✅ Dashboard API 3개 (summary, recent-events, statistics)
- ✅ FCM 푸시 알림 전송
- ✅ SMS 알림 전송
- ✅ 알림 히스토리 관리

### 10.2 품질 기준

- ✅ **TypeScript 컴파일 에러: 0개**
- ✅ **Unit Test Coverage: 80% 이상**
- ✅ **E2E Test: 주요 플로우 10개 이상 작성**
- ✅ **API 응답 시간: 평균 300ms 이하**
- ✅ **SCADA 폴링 에러율: 1% 미만**
- ✅ **WebSocket 지연: 100ms 이하**

### 10.3 문서화

- ✅ Swagger API 문서 완성 (모든 엔드포인트)
- ✅ DB 스키마 문서 (테이블, 인덱스, 외래키)
- ✅ WebSocket 이벤트 문서
- ✅ 구현 파일 목록 및 위치

---

## 11. 위험 요소 및 대응

| 위험 | 확률 | 영향도 | 대응 방안 |
|------|------|--------|----------|
| SCADA DB 연결 불안정 | 중 | 고 | Exponential backoff 재시도, 에러 로깅, 알림 |
| WebSocket 연결 끊김 | 중 | 중 | Auto-reconnect, Heartbeat, 연결 상태 모니터링 |
| FCM 토큰 만료 | 낮 | 중 | 토큰 갱신 로직, 에러 핸들링, 재시도 |
| 대량 이벤트 발생 | 중 | 고 | 배치 처리, Queue 시스템 고려 (Phase 3) |
| 권한 관리 복잡도 | 중 | 중 | Guard 재사용, 테스트 강화, 문서화 |
| 알림 전송 실패 | 중 | 중 | 재시도 로직, 실패 로그, 상태 관리 |

---

## 12. 변경 이력

| 날짜 | 버전 | 변경 내용 | 작성자 |
|------|------|----------|--------|
| 2026-02-24 | 1.0 | Phase 2 Design 초안 작성 | Claude |

---

## 부록 A: TypeScript 인터페이스 정의

```typescript
// DTO Interfaces
export interface CreateEventDto {
  regulatorId: string;
  type: EventType;
  severity: EventSeverity;
  description?: string;
}

export interface UpdateEventDto {
  description?: string;
  severity?: EventSeverity;
}

export interface FilterEventDto {
  type?: EventType;
  severity?: EventSeverity;
  status?: EventStatus;
  regulatorId?: string;
  startDate?: Date;
  endDate?: Date;
  sortBy?: string;
  sortOrder?: 'ASC' | 'DESC';
  page?: number;
  limit?: number;
}

export interface UpdateStatusDto {
  status: EventStatus;
}

export interface AssignUserDto {
  userId: number;
}

// Response Interfaces
export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface DashboardSummary {
  total: number;
  byStatus: {
    PENDING: number;
    IN_PROGRESS: number;
    RESOLVED: number;
  };
  bySeverity: {
    LOW: number;
    MEDIUM: number;
    HIGH: number;
    CRITICAL: number;
  };
}

export interface DashboardStatistics {
  byType: Array<{ type: string; count: number }>;
  byDate: Array<{ date: string; count: number }>;
}

export interface ScadaData {
  regulatorId: string;
  pressure: number;
  timestamp: Date;
  intrusionTimer: number;
}

export interface SyncResult {
  success: boolean;
  total: number;
  successCount: number;
  errorCount: number;
  duration: number;
}

export interface SendNotificationDto {
  userIds: number[];
  eventId: number;
  type: 'FCM' | 'SMS';
}
```

---

## 부록 B: 환경 변수 설정

```bash
# .env (Phase 2 추가 환경 변수)

# SCADA Database
SCADA_DB_HOST=192.168.123.75
SCADA_DB_PORT=2133
SCADA_DB_NAME=SCADA_DB
SCADA_DB_USER=scada_readonly
SCADA_DB_PASSWORD=your_scada_password

# Firebase Cloud Messaging
FIREBASE_PROJECT_ID=your_project_id
FIREBASE_PRIVATE_KEY=your_private_key
FIREBASE_CLIENT_EMAIL=your_client_email

# SMS Provider
SMS_API_URL=https://api.sms-provider.com/send
SMS_API_KEY=your_sms_api_key

# WebSocket
WS_CORS_ORIGIN=http://localhost:3000,http://192.168.123.75:3000
```

---

**End of Design Document**
