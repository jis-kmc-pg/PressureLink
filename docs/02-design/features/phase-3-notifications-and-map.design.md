# Design: Phase 3 Notifications and Map - 알림 시스템 완성 및 지도 기능

> **Feature**: phase-3-notifications-and-map
> **PDCA Phase**: Design
> **Created**: 2026-02-25
> **Based on Plan**: [phase-3-notifications-and-map.plan.md](../../01-plan/features/phase-3-notifications-and-map.plan.md)

---

## 1. 설계 개요

본 문서는 Phase 3 Notifications and Map의 상세 설계를 다룹니다.
Phase 2에서 구조만 만들어진 FCM/SMS Provider를 실제 연동하고, 지도 기반 이벤트 조회 및 압력 트렌드 기능을 추가합니다.

### 1.1 설계 목표
- Firebase Admin SDK를 통한 실시간 FCM 푸시 알림 전송
- 외부 SMS API 연동 (Naver Cloud SMS)
- 좌표 기반 주변 이벤트 조회 (Haversine 거리 계산)
- SCADA DB 시계열 데이터 조회 (압력 트렌드)
- Unit/E2E Test 80% 커버리지 달성

### 1.2 설계 원칙
- **외부 의존성 최소화**: Firebase, SMS API는 Provider 패턴으로 격리
- **테스트 용이성**: Provider는 인터페이스로 정의하여 모킹 가능
- **성능 최적화**: 지도 조회는 거리 계산 최적화, 트렌드 조회는 캐싱 적용
- **보안 강화**: API 키는 환경 변수로 관리, 민감 정보 로깅 금지

---

## 2. 시스템 아키텍처

### 2.1 전체 아키텍처 (Phase 3 확장)

```
┌─────────────────────────────────────────────────────────────────┐
│                     Presentation Layer                           │
│  ┌──────────┐  ┌──────────┐  ┌──────────────┐                   │
│  │Events    │  │SCADA     │  │Notifications │                   │
│  │Controller│  │Controller│  │Controller    │                   │
│  │  +nearby()│  │ +getTrend()│ +send()      │                   │
│  └──────────┘  └──────────┘  └──────────────┘                   │
├─────────────────────────────────────────────────────────────────┤
│                     Business Logic Layer                         │
│  ┌──────────┐  ┌──────────┐  ┌──────────────┐                   │
│  │Events    │  │SCADA     │  │Notifications │                   │
│  │Service   │  │Service   │  │Service       │                   │
│  │+findNearby│ │+getTrend()│ │+sendAuto()   │                   │
│  └──────────┘  └──────────┘  └──────┬───────┘                   │
│                                      │                            │
│                              ┌───────┴──────┐                    │
│                              │   Providers  │                    │
│                       ┌──────┴──────┐ ┌─────┴──────┐            │
│                       │FcmProvider  │ │SmsProvider │            │
│                       │ (Firebase)  │ │ (NaverSMS) │            │
│                       └─────────────┘ └────────────┘            │
├─────────────────────────────────────────────────────────────────┤
│                     Data Access Layer                            │
│  ┌────────────────────────────────────────────────────────────┐ │
│  │         PRESS_LINK DB              SCADA DB (ReadOnly)     │ │
│  │  ┌──────────┐  ┌──────────┐    ┌─────────────────────┐   │ │
│  │  │Event     │  │Notification│   │pressure_trend_data  │   │ │
│  │  │Entity    │  │Entity      │   │(시계열 테이블)        │   │ │
│  │  └──────────┘  └──────────┘    └─────────────────────┘   │ │
│  └────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
        │                                   │
        ▼                                   ▼
┌───────────────────┐           ┌────────────────────┐
│ Firebase Admin    │           │ Naver Cloud SMS API│
│ (FCM Push)        │           │ (SMS Fallback)     │
└───────────────────┘           └────────────────────┘
```

### 2.2 모듈 확장

```
AppModule
 ├─ EventsModule (Phase 2 - 확장)
 │   ├─ EventsController
 │   │   └─ + findNearby() ← NEW
 │   ├─ EventsService
 │   │   └─ + findNearby() ← NEW
 │   └─ EventsGateway
 │
 ├─ ScadaModule (Phase 2 - 확장)
 │   ├─ ScadaController (Phase 2에서 추가됨)
 │   │   └─ + getTrend() ← NEW
 │   ├─ ScadaService
 │   │   └─ + getTrend() ← NEW
 │   └─ ScadaScheduler
 │
 └─ NotificationsModule (Phase 2 - 확장)
     ├─ NotificationsController
     ├─ NotificationsService
     │   └─ sendAutoNotification() (Phase 2 Act에서 추가됨)
     ├─ FcmProvider ← 실제 구현 (Phase 3)
     ├─ SmsProvider ← 실제 구현 (Phase 3)
     └─ Import: EventsModule, UsersModule
```

---

## 3. 상세 컴포넌트 설계

### 3.1 FCM Provider (Firebase Cloud Messaging)

#### 3.1.1 클래스 다이어그램

```
┌──────────────────────────┐
│  <<interface>>            │
│  IFcmProvider            │
├──────────────────────────┤
│ + send()                 │
│ + sendBulk()             │
└──────────┬───────────────┘
           │ implements
           ▼
┌──────────────────────────┐
│  FcmProvider             │
├──────────────────────────┤
│ - firebaseApp: App       │
├──────────────────────────┤
│ + onModuleInit()         │
│ + send()                 │
│ + sendBulk()             │
│ - buildMessage()         │
│ - handleError()          │
└──────────────────────────┘
```

#### 3.1.2 Firebase Admin SDK 초기화

**파일**: `src/modules/notifications/providers/fcm.provider.ts`

```typescript
import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as admin from 'firebase-admin';

export interface FcmMessage {
  title: string;
  body: string;
  data?: Record<string, string>;
}

@Injectable()
export class FcmProvider implements OnModuleInit {
  private readonly logger = new Logger(FcmProvider.name);
  private firebaseApp: admin.app.App;

  constructor(private readonly configService: ConfigService) {}

  onModuleInit() {
    const projectId = this.configService.get<string>('FIREBASE_PROJECT_ID');
    const clientEmail = this.configService.get<string>('FIREBASE_CLIENT_EMAIL');
    const privateKey = this.configService
      .get<string>('FIREBASE_PRIVATE_KEY')
      ?.replace(/\\n/g, '\n'); // 환경 변수의 개행 문자 복원

    if (!projectId || !clientEmail || !privateKey) {
      this.logger.error('Firebase credentials are missing');
      throw new Error('FIREBASE_CONFIG_MISSING');
    }

    this.firebaseApp = admin.initializeApp({
      credential: admin.credential.cert({
        projectId,
        clientEmail,
        privateKey,
      }),
    });

    this.logger.log('Firebase Admin SDK initialized');
  }

  async send(token: string, message: FcmMessage): Promise<void> {
    try {
      const fcmMessage = this.buildMessage(token, message);
      const response = await admin.messaging().send(fcmMessage);
      this.logger.log(`FCM message sent: ${response}`);
    } catch (error) {
      this.handleError(error, token);
      throw error;
    }
  }

  async sendBulk(tokens: string[], message: FcmMessage): Promise<void> {
    if (tokens.length === 0) {
      this.logger.warn('No FCM tokens to send');
      return;
    }

    try {
      const fcmMessages = tokens.map((token) => this.buildMessage(token, message));
      const response = await admin.messaging().sendAll(fcmMessages);

      this.logger.log(
        `FCM bulk sent: ${response.successCount}/${tokens.length} succeeded`
      );

      // 실패한 토큰 로깅
      response.responses.forEach((resp, idx) => {
        if (!resp.success) {
          this.logger.warn(`FCM failed for token ${idx}: ${resp.error}`);
        }
      });
    } catch (error) {
      this.logger.error(`FCM bulk send failed: ${error.message}`);
      throw error;
    }
  }

  private buildMessage(token: string, message: FcmMessage): admin.messaging.Message {
    return {
      token,
      notification: {
        title: message.title,
        body: message.body,
      },
      data: message.data || {},
      android: {
        priority: 'high',
        notification: {
          sound: 'default',
        },
      },
      apns: {
        payload: {
          aps: {
            sound: 'default',
          },
        },
      },
    };
  }

  private handleError(error: any, token: string): void {
    if (error.code === 'messaging/invalid-registration-token' ||
        error.code === 'messaging/registration-token-not-registered') {
      this.logger.warn(`Invalid FCM token: ${token.substring(0, 10)}...`);
      // TODO: users.fcmToken을 null로 업데이트하는 로직 추가 필요
    } else {
      this.logger.error(`FCM send error: ${error.code} - ${error.message}`);
    }
  }
}
```

#### 3.1.3 환경 변수

```env
# .env
FIREBASE_PROJECT_ID=pressurelink-xxxxx
FIREBASE_CLIENT_EMAIL=firebase-adminsdk-xxxxx@pressurelink-xxxxx.iam.gserviceaccount.com
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBg..."
```

---

### 3.2 SMS Provider (Naver Cloud SMS)

#### 3.2.1 클래스 다이어그램

```
┌──────────────────────────┐
│  <<interface>>            │
│  ISmsProvider            │
├──────────────────────────┤
│ + send()                 │
│ + sendBulk()             │
└──────────┬───────────────┘
           │ implements
           ▼
┌──────────────────────────┐
│  SmsProvider             │
├──────────────────────────┤
│ - serviceId: string      │
│ - accessKey: string      │
│ - secretKey: string      │
│ - fromNumber: string     │
├──────────────────────────┤
│ + send()                 │
│ + sendBulk()             │
│ - makeSignature()        │
│ - callApi()              │
└──────────────────────────┘
```

#### 3.2.2 Naver Cloud SMS API 연동

**파일**: `src/modules/notifications/providers/sms.provider.ts`

```typescript
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import axios from 'axios';

@Injectable()
export class SmsProvider {
  private readonly logger = new Logger(SmsProvider.name);
  private readonly serviceId: string;
  private readonly accessKey: string;
  private readonly secretKey: string;
  private readonly fromNumber: string;
  private readonly apiUrl: string;

  constructor(private readonly configService: ConfigService) {
    this.serviceId = this.configService.get<string>('NCP_SERVICE_ID');
    this.accessKey = this.configService.get<string>('NCP_ACCESS_KEY');
    this.secretKey = this.configService.get<string>('NCP_SECRET_KEY');
    this.fromNumber = this.configService.get<string>('SMS_FROM_NUMBER');

    if (!this.serviceId || !this.accessKey || !this.secretKey || !this.fromNumber) {
      this.logger.error('Naver Cloud SMS credentials are missing');
      throw new Error('NCP_SMS_CONFIG_MISSING');
    }

    this.apiUrl = `https://sens.apigw.ntruss.com/sms/v2/services/${this.serviceId}/messages`;
  }

  async send(phoneNumber: string, message: string): Promise<void> {
    try {
      const timestamp = Date.now().toString();
      const signature = this.makeSignature(timestamp);

      const response = await axios.post(
        this.apiUrl,
        {
          type: 'SMS',
          contentType: 'COMM',
          countryCode: '82',
          from: this.fromNumber,
          content: message,
          messages: [{ to: phoneNumber }],
        },
        {
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'x-ncp-apigw-timestamp': timestamp,
            'x-ncp-iam-access-key': this.accessKey,
            'x-ncp-apigw-signature-v2': signature,
          },
        }
      );

      this.logger.log(`SMS sent to ${phoneNumber}: ${response.data.requestId}`);
    } catch (error) {
      this.logger.error(`SMS send failed: ${error.message}`);
      throw error;
    }
  }

  async sendBulk(phoneNumbers: string[], message: string): Promise<void> {
    if (phoneNumbers.length === 0) {
      this.logger.warn('No phone numbers to send SMS');
      return;
    }

    try {
      const timestamp = Date.now().toString();
      const signature = this.makeSignature(timestamp);

      const response = await axios.post(
        this.apiUrl,
        {
          type: 'SMS',
          contentType: 'COMM',
          countryCode: '82',
          from: this.fromNumber,
          content: message,
          messages: phoneNumbers.map((to) => ({ to })),
        },
        {
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'x-ncp-apigw-timestamp': timestamp,
            'x-ncp-iam-access-key': this.accessKey,
            'x-ncp-apigw-signature-v2': signature,
          },
        }
      );

      this.logger.log(
        `SMS bulk sent to ${phoneNumbers.length} recipients: ${response.data.requestId}`
      );
    } catch (error) {
      this.logger.error(`SMS bulk send failed: ${error.message}`);
      throw error;
    }
  }

  private makeSignature(timestamp: string): string {
    const method = 'POST';
    const space = ' ';
    const newLine = '\n';
    const url = `/sms/v2/services/${this.serviceId}/messages`;

    const hmac = crypto.createHmac('sha256', this.secretKey);
    const message = method + space + url + newLine + timestamp + newLine + this.accessKey;
    const signature = hmac.update(message).digest('base64');

    return signature;
  }
}
```

#### 3.2.3 환경 변수

```env
# .env
NCP_SERVICE_ID=ncp:sms:kr:123456789:pressurelink
NCP_ACCESS_KEY=xxxxxxxxxxxxxxxxxx
NCP_SECRET_KEY=xxxxxxxxxxxxxxxxxx
SMS_FROM_NUMBER=01012345678
```

---

### 3.3 지도 기반 이벤트 조회

#### 3.3.1 API 설계

**Endpoint**: `GET /api/v1/events/nearby`

**Query Parameters**:
| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `lat` | number | Yes | - | 위도 (latitude) |
| `lon` | number | Yes | - | 경도 (longitude) |
| `radius` | number | No | 5 | 반경 (km) |

**Request Example**:
```http
GET /api/v1/events/nearby?lat=37.5665&lon=126.9780&radius=10
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

**Response Schema**:
```typescript
{
  success: boolean;
  data: {
    id: number;
    regulatorId: string;
    type: EventType;
    severity: EventSeverity;
    status: EventStatus;
    description: string;
    detectedAt: string; // ISO 8601
    distance: number; // km
    location: {
      latitude: number;
      longitude: number;
      address?: string;
    };
  }[];
  meta: {
    total: number;
    userLocation: { lat: number; lon: number };
    radius: number;
  };
}
```

**Response Example**:
```json
{
  "success": true,
  "data": [
    {
      "id": 123,
      "regulatorId": "REG-001",
      "type": "PRESSURE_HIGH",
      "severity": "CRITICAL",
      "status": "PENDING",
      "description": "압력 임계값 초과: 120 (정상: ≤100)",
      "detectedAt": "2026-02-25T14:30:00Z",
      "distance": 1.2,
      "location": {
        "latitude": 37.5665,
        "longitude": 126.9780,
        "address": "서울시 중구 세종대로 110"
      }
    }
  ],
  "meta": {
    "total": 5,
    "userLocation": { "lat": 37.5700, "lon": 126.9800 },
    "radius": 10
  }
}
```

#### 3.3.2 Haversine Formula 구현

**파일**: `src/modules/events/utils/distance.util.ts`

```typescript
/**
 * Haversine Formula를 사용한 두 좌표 간 거리 계산 (km 단위)
 * @param lat1 시작 위도
 * @param lon1 시작 경도
 * @param lat2 종료 위도
 * @param lon2 종료 경도
 * @returns 거리 (km)
 */
export function calculateDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371; // 지구 반지름 (km)

  const toRad = (deg: number) => (deg * Math.PI) / 180;

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  const distance = R * c;

  return Math.round(distance * 100) / 100; // 소수점 2자리
}
```

#### 3.3.3 Controller 구현

**파일**: `src/modules/events/events.controller.ts`

```typescript
import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { EventsService } from './events.service';
import { NearbyEventsDto } from './dto/nearby-events.dto';

@ApiTags('Events')
@Controller('events')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Get('nearby')
  @ApiOperation({ summary: '주변 이벤트 조회' })
  @ApiQuery({ name: 'lat', type: Number, description: '위도' })
  @ApiQuery({ name: 'lon', type: Number, description: '경도' })
  @ApiQuery({ name: 'radius', type: Number, required: false, description: '반경 (km, 기본: 5)' })
  async findNearby(@Query() query: NearbyEventsDto) {
    return this.eventsService.findNearby(query);
  }
}
```

#### 3.3.4 DTO 정의

**파일**: `src/modules/events/dto/nearby-events.dto.ts`

```typescript
import { IsNumber, IsOptional, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

export class NearbyEventsDto {
  @ApiProperty({ description: '위도', example: 37.5665 })
  @IsNumber()
  @Min(-90)
  @Max(90)
  @Type(() => Number)
  lat: number;

  @ApiProperty({ description: '경도', example: 126.9780 })
  @IsNumber()
  @Min(-180)
  @Max(180)
  @Type(() => Number)
  lon: number;

  @ApiProperty({ description: '반경 (km)', example: 5, required: false })
  @IsOptional()
  @IsNumber()
  @Min(0.1)
  @Max(100)
  @Type(() => Number)
  radius?: number = 5;
}
```

#### 3.3.5 Service 구현

**파일**: `src/modules/events/events.service.ts`

```typescript
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Event } from './entities/event.entity';
import { NearbyEventsDto } from './dto/nearby-events.dto';
import { calculateDistance } from './utils/distance.util';

@Injectable()
export class EventsService {
  constructor(
    @InjectRepository(Event)
    private readonly eventRepository: Repository<Event>,
  ) {}

  async findNearby(dto: NearbyEventsDto) {
    const { lat, lon, radius } = dto;

    // 모든 이벤트 조회 (추후 역할별 필터링 추가 필요)
    const allEvents = await this.eventRepository.find({
      where: { status: 'PENDING' }, // PENDING만 조회
      order: { detectedAt: 'DESC' },
    });

    // 위치 정보가 있는 이벤트만 필터링
    // TODO: Event Entity에 latitude, longitude 컬럼 추가하거나
    // regulators_location 테이블 조인 필요
    const eventsWithLocation = allEvents.filter((event) => {
      // 임시: SCADA DB 또는 별도 테이블에서 정압기 위치 정보 조회
      const location = this.getRegulatorLocation(event.regulatorId);
      if (!location) return false;

      event['location'] = location; // 임시로 위치 정보 추가
      return true;
    });

    // 거리 계산 및 반경 내 필터링
    const nearbyEvents = eventsWithLocation
      .map((event) => {
        const location = event['location'];
        const distance = calculateDistance(
          lat,
          lon,
          location.latitude,
          location.longitude
        );

        return { ...event, distance };
      })
      .filter((event) => event.distance <= radius)
      .sort((a, b) => a.distance - b.distance) // 거리순 정렬
      .slice(0, 100); // 최대 100개

    return {
      success: true,
      data: nearbyEvents,
      meta: {
        total: nearbyEvents.length,
        userLocation: { lat, lon },
        radius,
      },
    };
  }

  // TODO: SCADA DB 또는 regulators_location 테이블에서 위치 정보 조회
  private getRegulatorLocation(regulatorId: string): {
    latitude: number;
    longitude: number;
    address?: string;
  } | null {
    // 임시 더미 데이터 (실제 구현 시 DB 조회로 대체)
    const dummyLocations = {
      'REG-001': { latitude: 37.5665, longitude: 126.9780, address: '서울시 중구 세종대로 110' },
      'REG-002': { latitude: 37.5700, longitude: 126.9850, address: '서울시 종로구 종로 1' },
    };

    return dummyLocations[regulatorId] || null;
  }
}
```

---

### 3.4 압력 트렌드 데이터 조회

#### 3.4.1 API 설계

**Endpoint**: `GET /api/v1/scada/regulators/:id/trend`

**Path Parameters**:
| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `id` | string | Yes | 정압기 ID |

**Query Parameters**:
| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `days` | number | No | 7 | 조회 일수 (최대 30일) |

**Request Example**:
```http
GET /api/v1/scada/regulators/REG-001/trend?days=7
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

**Response Schema**:
```typescript
{
  success: boolean;
  data: {
    regulatorId: string;
    period: {
      from: string; // ISO 8601
      to: string;   // ISO 8601
    };
    trend: {
      timestamp: string; // ISO 8601
      pressure: number;
      status: 'NORMAL' | 'HIGH' | 'LOW';
    }[];
    summary: {
      min: number;
      max: number;
      avg: number;
      anomalyCount: number;
    };
  };
}
```

**Response Example**:
```json
{
  "success": true,
  "data": {
    "regulatorId": "REG-001",
    "period": {
      "from": "2026-02-18T00:00:00Z",
      "to": "2026-02-25T14:30:00Z"
    },
    "trend": [
      { "timestamp": "2026-02-18T00:00:00Z", "pressure": 85.2, "status": "NORMAL" },
      { "timestamp": "2026-02-18T00:01:00Z", "pressure": 85.5, "status": "NORMAL" },
      // ... 10,078 more data points
    ],
    "summary": {
      "min": 82.0,
      "max": 102.5,
      "avg": 87.3,
      "anomalyCount": 3
    }
  }
}
```

#### 3.4.2 Controller 구현

**파일**: `src/modules/scada/scada.controller.ts`

```typescript
import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiParam, ApiQuery, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ScadaService } from './scada.service';
import { GetTrendDto } from './dto/get-trend.dto';

@ApiTags('SCADA')
@Controller('scada')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class ScadaController {
  constructor(private readonly scadaService: ScadaService) {}

  @Get('regulators/:id/trend')
  @ApiOperation({ summary: '정압기 압력 트렌드 조회' })
  @ApiParam({ name: 'id', type: String, description: '정압기 ID' })
  @ApiQuery({ name: 'days', type: Number, required: false, description: '조회 일수 (기본: 7, 최대: 30)' })
  async getTrend(@Param('id') id: string, @Query() query: GetTrendDto) {
    return this.scadaService.getTrend(id, query.days);
  }
}
```

#### 3.4.3 DTO 정의

**파일**: `src/modules/scada/dto/get-trend.dto.ts`

```typescript
import { IsNumber, IsOptional, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

export class GetTrendDto {
  @ApiProperty({ description: '조회 일수', example: 7, required: false })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(30)
  @Type(() => Number)
  days?: number = 7;
}
```

#### 3.4.4 Service 구현

**파일**: `src/modules/scada/scada.service.ts`

```typescript
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

@Injectable()
export class ScadaService {
  constructor(
    @InjectDataSource('scada') // SCADA DB 연결
    private readonly scadaDataSource: DataSource,
  ) {}

  async getTrend(regulatorId: string, days: number = 7) {
    const from = new Date();
    from.setDate(from.getDate() - days);
    const to = new Date();

    // SCADA DB에서 시계열 데이터 조회
    const query = `
      SELECT
        timestamp,
        pressure_value AS pressure,
        CASE
          WHEN pressure_value > 100 THEN 'HIGH'
          WHEN pressure_value < 20 THEN 'LOW'
          ELSE 'NORMAL'
        END AS status
      FROM scada_pressure_data
      WHERE regulator_id = @regulatorId
        AND timestamp >= @from
        AND timestamp < @to
      ORDER BY timestamp ASC
    `;

    const trendData = await this.scadaDataSource.query(query, {
      regulatorId,
      from: from.toISOString(),
      to: to.toISOString(),
    });

    if (trendData.length === 0) {
      throw new NotFoundException(`REGULATOR_NOT_FOUND: ${regulatorId}`);
    }

    // 통계 계산
    const pressures = trendData.map((d) => d.pressure);
    const min = Math.min(...pressures);
    const max = Math.max(...pressures);
    const avg = pressures.reduce((sum, p) => sum + p, 0) / pressures.length;
    const anomalyCount = trendData.filter((d) => d.status !== 'NORMAL').length;

    return {
      success: true,
      data: {
        regulatorId,
        period: {
          from: from.toISOString(),
          to: to.toISOString(),
        },
        trend: trendData,
        summary: {
          min: Math.round(min * 10) / 10,
          max: Math.round(max * 10) / 10,
          avg: Math.round(avg * 10) / 10,
          anomalyCount,
        },
      },
    };
  }
}
```

---

## 4. 데이터 모델

### 4.1 Entity 확장 (옵션)

#### 4.1.1 regulators_location 테이블 (옵션)

위치 정보가 SCADA DB에 없는 경우 별도 테이블 생성:

**SQL DDL**:
```sql
CREATE TABLE regulators_location (
  regulator_id NVARCHAR(50) PRIMARY KEY,
  latitude DECIMAL(10, 8) NOT NULL,
  longitude DECIMAL(11, 8) NOT NULL,
  address NVARCHAR(200),
  created_at DATETIME2 DEFAULT GETDATE(),
  updated_at DATETIME2 DEFAULT GETDATE()
);

CREATE INDEX IX_regulators_location_coords ON regulators_location (latitude, longitude);
```

**TypeORM Entity** (옵션):
```typescript
// src/modules/scada/entities/regulator-location.entity.ts
import { Entity, Column, PrimaryColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity('regulators_location')
export class RegulatorLocation {
  @PrimaryColumn({ name: 'regulator_id', length: 50 })
  regulatorId: string;

  @Column({ type: 'decimal', precision: 10, scale: 8 })
  latitude: number;

  @Column({ type: 'decimal', precision: 11, scale: 8 })
  longitude: number;

  @Column({ type: 'nvarchar', length: 200, nullable: true })
  address?: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
```

---

## 5. 시퀀스 다이어그램

### 5.1 FCM 푸시 알림 전송

```
EventsService      NotificationsService      FcmProvider      Firebase Admin SDK
     │                      │                      │                     │
     │  sendAutoNotification()                    │                     │
     │ ──────────────────────>│                    │                     │
     │                        │                    │                     │
     │                        │ severity >= HIGH?  │                     │
     │                        │ ─────────┐         │                     │
     │                        │          │ Yes     │                     │
     │                        │<─────────┘         │                     │
     │                        │                    │                     │
     │                        │  send(token, msg)  │                     │
     │                        │ ──────────────────>│                     │
     │                        │                    │  buildMessage()     │
     │                        │                    │ ─────────┐          │
     │                        │                    │<─────────┘          │
     │                        │                    │                     │
     │                        │                    │  admin.messaging()  │
     │                        │                    │  .send(message)     │
     │                        │                    │ ──────────────────> │
     │                        │                    │                     │
     │                        │                    │  <response>         │
     │                        │                    │ <──────────────────│
     │                        │                    │                     │
     │                        │  <void>            │                     │
     │                        │ <──────────────────│                     │
     │                        │                    │                     │
     │   (save Notification)  │                    │                     │
     │ <──────────────────────│                    │                     │
```

### 5.2 SMS Fallback 전송

```
NotificationsService      FcmProvider      SmsProvider      Naver Cloud API
     │                         │                │                  │
     │  send(token, msg)       │                │                  │
     │ ───────────────────────>│                │                  │
     │                         │                │                  │
     │                         │  admin.messaging().send()         │
     │                         │ ─────────┐                        │
     │                         │          │ Error (Invalid Token) │
     │                         │<─────────┘                        │
     │                         │                │                  │
     │  <throw Error>          │                │                  │
     │ <───────────────────────│                │                  │
     │                         │                │                  │
     │  severity === CRITICAL? │                │                  │
     │ ─────────┐              │                │                  │
     │          │ Yes          │                │                  │
     │<─────────┘              │                │                  │
     │                         │                │                  │
     │  send(phoneNumber, msg) │                │                  │
     │ ───────────────────────────────────────>│                  │
     │                         │                │                  │
     │                         │                │  makeSignature() │
     │                         │                │ ─────────┐       │
     │                         │                │<─────────┘       │
     │                         │                │                  │
     │                         │                │  axios.post()    │
     │                         │                │ ────────────────>│
     │                         │                │                  │
     │                         │                │  <response>      │
     │                         │                │ <────────────────│
     │                         │                │                  │
     │  <void>                 │                │                  │
     │ <───────────────────────────────────────│                  │
```

### 5.3 주변 이벤트 조회

```
Client      EventsController      EventsService      calculateDistance()
  │                │                     │                     │
  │  GET /nearby?lat&lon&radius         │                     │
  │ ──────────────>│                     │                     │
  │                │                     │                     │
  │                │  findNearby(dto)    │                     │
  │                │ ───────────────────>│                     │
  │                │                     │                     │
  │                │                     │  find all events    │
  │                │                     │ ─────────┐          │
  │                │                     │<─────────┘          │
  │                │                     │                     │
  │                │                     │  for each event:    │
  │                │                     │  getLocation()      │
  │                │                     │ ─────────┐          │
  │                │                     │<─────────┘          │
  │                │                     │                     │
  │                │                     │  calculateDistance()│
  │                │                     │ ──────────────────> │
  │                │                     │                     │
  │                │                     │  <distance>         │
  │                │                     │ <────────────────── │
  │                │                     │                     │
  │                │                     │  filter by radius   │
  │                │                     │ ─────────┐          │
  │                │                     │<─────────┘          │
  │                │                     │                     │
  │                │                     │  sort by distance   │
  │                │                     │ ─────────┐          │
  │                │                     │<─────────┘          │
  │                │                     │                     │
  │                │  <nearby events>    │                     │
  │                │ <───────────────────│                     │
  │                │                     │                     │
  │  <200 OK>      │                     │                     │
  │ <──────────────│                     │                     │
```

---

## 6. 구현 파일 목록

### 6.1 신규 파일 (17개)

**FCM Provider (2개)**:
1. `src/modules/notifications/providers/fcm.provider.ts` - Firebase Admin SDK 연동
2. `src/modules/notifications/providers/fcm.provider.spec.ts` - Unit Test

**SMS Provider (2개)**:
3. `src/modules/notifications/providers/sms.provider.ts` - Naver Cloud SMS 연동
4. `src/modules/notifications/providers/sms.provider.spec.ts` - Unit Test

**지도 API (4개)**:
5. `src/modules/events/dto/nearby-events.dto.ts` - 주변 이벤트 조회 DTO
6. `src/modules/events/utils/distance.util.ts` - Haversine Formula
7. `src/modules/events/utils/distance.util.spec.ts` - Unit Test
8. `src/modules/scada/entities/regulator-location.entity.ts` - 정압기 위치 Entity (옵션)

**압력 트렌드 API (2개)**:
9. `src/modules/scada/dto/get-trend.dto.ts` - 트렌드 조회 DTO
10. `src/modules/scada/dto/trend-response.dto.ts` - 트렌드 응답 DTO

**E2E Tests (7개)**:
11. `test/e2e/auth.e2e-spec.ts` - 인증 E2E 테스트
12. `test/e2e/events.e2e-spec.ts` - 이벤트 E2E 테스트
13. `test/e2e/scada.e2e-spec.ts` - SCADA E2E 테스트
14. `test/e2e/dashboard.e2e-spec.ts` - 대시보드 E2E 테스트
15. `test/e2e/notifications.e2e-spec.ts` - 알림 E2E 테스트
16. `test/e2e/websocket.e2e-spec.ts` - WebSocket E2E 테스트
17. `test/e2e/permissions.e2e-spec.ts` - 권한 E2E 테스트

### 6.2 수정 파일 (9개)

**EventsModule (3개)**:
1. `src/modules/events/events.controller.ts` - `findNearby()` 메서드 추가
2. `src/modules/events/events.service.ts` - `findNearby()` 메서드 추가
3. `src/modules/events/events.service.spec.ts` - Unit Test 추가

**ScadaModule (3개)**:
4. `src/modules/scada/scada.controller.ts` - `getTrend()` 메서드 추가
5. `src/modules/scada/scada.service.ts` - `getTrend()` 메서드 추가
6. `src/modules/scada/scada.service.spec.ts` - Unit Test 추가

**NotificationsModule (2개)**:
7. `src/modules/notifications/notifications.service.ts` - Provider 실제 연동
8. `src/modules/notifications/notifications.service.spec.ts` - Unit Test 추가

**Config (1개)**:
9. `.env` - Firebase, NCP SMS 환경 변수 추가

---

## 7. 테스트 설계

### 7.1 Unit Test 범위

#### 7.1.1 FcmProvider

**파일**: `src/modules/notifications/providers/fcm.provider.spec.ts`

**테스트 케이스**:
1. `onModuleInit()` - Firebase Admin SDK 초기화 성공
2. `onModuleInit()` - 환경 변수 누락 시 에러
3. `send()` - FCM 메시지 전송 성공
4. `send()` - 잘못된 토큰 시 에러 처리
5. `sendBulk()` - 일괄 전송 성공
6. `sendBulk()` - 빈 토큰 배열 처리

```typescript
describe('FcmProvider', () => {
  let provider: FcmProvider;
  let configService: ConfigService;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        FcmProvider,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              const config = {
                FIREBASE_PROJECT_ID: 'test-project',
                FIREBASE_CLIENT_EMAIL: 'test@test.iam.gserviceaccount.com',
                FIREBASE_PRIVATE_KEY: 'test-key',
              };
              return config[key];
            }),
          },
        },
      ],
    }).compile();

    provider = module.get<FcmProvider>(FcmProvider);
    configService = module.get<ConfigService>(ConfigService);
  });

  it('should initialize Firebase Admin SDK', () => {
    // Mock admin.initializeApp
    jest.spyOn(admin, 'initializeApp').mockReturnValue({} as any);

    provider.onModuleInit();

    expect(admin.initializeApp).toHaveBeenCalled();
  });

  // ... 나머지 테스트
});
```

#### 7.1.2 SmsProvider

**파일**: `src/modules/notifications/providers/sms.provider.spec.ts`

**테스트 케이스**:
1. `constructor` - NCP 설정 초기화 성공
2. `constructor` - 환경 변수 누락 시 에러
3. `send()` - SMS 전송 성공
4. `send()` - API 오류 처리
5. `sendBulk()` - 일괄 전송 성공
6. `makeSignature()` - HMAC 서명 생성

```typescript
describe('SmsProvider', () => {
  let provider: SmsProvider;

  beforeEach(() => {
    const configService = {
      get: jest.fn((key: string) => {
        const config = {
          NCP_SERVICE_ID: 'test-service',
          NCP_ACCESS_KEY: 'test-access',
          NCP_SECRET_KEY: 'test-secret',
          SMS_FROM_NUMBER: '01012345678',
        };
        return config[key];
      }),
    };

    provider = new SmsProvider(configService as any);
  });

  it('should send SMS successfully', async () => {
    jest.spyOn(axios, 'post').mockResolvedValue({ data: { requestId: 'req-123' } });

    await provider.send('01098765432', 'Test message');

    expect(axios.post).toHaveBeenCalled();
  });

  // ... 나머지 테스트
});
```

#### 7.1.3 Haversine Formula

**파일**: `src/modules/events/utils/distance.util.spec.ts`

**테스트 케이스**:
1. 서울 → 부산 거리 (약 325km)
2. 서울 → 서울 거리 (0km)
3. 위도/경도 음수 값 처리
4. 소수점 2자리 반올림 검증

```typescript
describe('calculateDistance', () => {
  it('should calculate distance from Seoul to Busan', () => {
    const distance = calculateDistance(37.5665, 126.9780, 35.1796, 129.0756);
    expect(distance).toBeCloseTo(325, 0); // 오차 ±1km
  });

  it('should return 0 for same location', () => {
    const distance = calculateDistance(37.5665, 126.9780, 37.5665, 126.9780);
    expect(distance).toBe(0);
  });
});
```

### 7.2 E2E Test 범위

#### 7.2.1 Events API

**파일**: `test/e2e/events.e2e-spec.ts`

**테스트 케이스**:
1. `POST /events` - 이벤트 생성 (ADMIN)
2. `GET /events` - 이벤트 목록 조회
3. `GET /events/:id` - 이벤트 상세 조회
4. `PUT /events/:id/status` - 상태 변경
5. `GET /events/nearby` - 주변 이벤트 조회
6. FIELD 역할 권한 테스트

```typescript
describe('Events API (E2E)', () => {
  let app: INestApplication;
  let accessToken: string;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    // 로그인
    const loginResponse = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'admin', password: 'password' });

    accessToken = loginResponse.body.accessToken;
  });

  it('POST /events - 이벤트 생성', () => {
    return request(app.getHttpServer())
      .post('/events')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        regulatorId: 'REG-001',
        type: 'PRESSURE_HIGH',
        severity: 'CRITICAL',
        description: 'Test event',
      })
      .expect(201);
  });

  it('GET /events/nearby - 주변 이벤트 조회', () => {
    return request(app.getHttpServer())
      .get('/events/nearby?lat=37.5665&lon=126.9780&radius=10')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200)
      .expect((res) => {
        expect(res.body.success).toBe(true);
        expect(res.body.data).toBeInstanceOf(Array);
      });
  });
});
```

#### 7.2.2 SCADA API

**파일**: `test/e2e/scada.e2e-spec.ts`

**테스트 케이스**:
1. `GET /scada/regulators` - 정압기 목록
2. `GET /scada/regulators/:id/data` - 정압기 데이터
3. `GET /scada/regulators/:id/trend` - 압력 트렌드 (7일)
4. `GET /scada/regulators/:id/trend?days=30` - 압력 트렌드 (30일)
5. 존재하지 않는 정압기 404 에러

```typescript
describe('SCADA API (E2E)', () => {
  it('GET /scada/regulators/:id/trend - 압력 트렌드 조회', () => {
    return request(app.getHttpServer())
      .get('/scada/regulators/REG-001/trend?days=7')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200)
      .expect((res) => {
        expect(res.body.success).toBe(true);
        expect(res.body.data.trend).toBeInstanceOf(Array);
        expect(res.body.data.summary).toHaveProperty('min');
        expect(res.body.data.summary).toHaveProperty('max');
        expect(res.body.data.summary).toHaveProperty('avg');
      });
  });
});
```

### 7.3 테스트 커버리지 목표

**전체 커버리지**:
- **Line Coverage**: >= 80%
- **Branch Coverage**: >= 75%
- **Function Coverage**: >= 85%

**모듈별 우선순위**:
| 모듈 | 목표 커버리지 | 우선순위 |
|------|:-------------:|:--------:|
| FcmProvider | >= 90% | HIGH |
| SmsProvider | >= 90% | HIGH |
| EventsService | >= 85% | HIGH |
| ScadaService | >= 85% | HIGH |
| NotificationsService | >= 85% | HIGH |
| Controllers | >= 80% | MEDIUM |
| Utils (distance) | 100% | HIGH |

---

## 8. 기술적 결정 사항

### 8.1 Firebase vs 자체 푸시 서버

**결정**: Firebase Cloud Messaging 사용

**이유**:
- 모바일 앱에서 FCM이 표준
- 높은 도달률 (99%+)
- 무료 (월 10억 메시지까지)
- 안정적인 인프라

**대안**:
- OneSignal (서드파티)
- 자체 APNS/FCM 통합 (복잡도 높음)

### 8.2 SMS API 선택

**결정**: Naver Cloud SMS API

**이유**:
- 국내 최저 가격 (건당 8원)
- 높은 발송 성공률
- HMAC 서명 인증 (보안)
- API 안정성

**대안**:
- KT SMS API
- Twilio (해외 서비스, 비용 높음)

### 8.3 거리 계산 방식

**결정**: Haversine Formula 직접 구현

**이유**:
- 외부 라이브러리 불필요
- 단순하고 정확 (오차 < 0.3%)
- 성능 우수 (O(1))

**대안**:
- Vincenty Formula (정확도 높음, 복잡)
- Geolib 라이브러리 (의존성 추가)

### 8.4 압력 트렌드 데이터 압축

**결정**: 1분 단위 그대로 반환 (압축 없음)

**이유**:
- 모바일 앱에서 차트 렌더링 가능
- 캐싱 적용 시 성능 문제 없음
- 필요 시 클라이언트에서 간헐적 샘플링

**대안**:
- 서버에서 5분 단위로 압축
- 클라이언트 요청 시 간격 조정

### 8.5 테스트 전략

**결정**: Unit Test (Jest) + E2E Test (Supertest)

**이유**:
- NestJS 기본 스택
- 모킹 용이 (Firebase, SMS API)
- 빠른 피드백

**대안**:
- Postman Collection (수동 테스트)
- Playwright (E2E, 브라우저)

---

## 9. 성능 고려사항

### 9.1 FCM 푸시 알림

**목표**: 10초 이내 도달

**최적화**:
- Firebase Admin SDK 연결 풀 재사용
- 일괄 전송 시 `sendAll()` 사용 (병렬 처리)
- 실패 시 재시도 로직 (최대 3회)

### 9.2 SMS 전송

**목표**: 30초 이내 도달

**최적화**:
- API 요청 타임아웃 10초
- 실패 시 로깅만 (알림 히스토리 저장)

### 9.3 지도 조회

**목표**: 500ms 이내 응답

**최적화**:
- 반경 검색 전 PENDING 이벤트만 조회 (인덱스 활용)
- 거리 계산은 메모리 연산 (빠름)
- 최대 100개 제한

**개선 방안**:
- Spatial Index 사용 (PostGIS, MS-SQL Spatial)
- 정압기 위치 정보 캐싱 (Redis)

### 9.4 압력 트렌드 조회

**목표**: 1초 이내 응답

**최적화**:
- SCADA DB에 timestamp 인덱스
- 결과 캐싱 (Redis, TTL 5분)
- 필요 시 간격 조정 (1분 → 5분)

**캐싱 전략**:
```typescript
// Redis 캐시 키: `trend:${regulatorId}:${days}`
// TTL: 5분
const cacheKey = `trend:${regulatorId}:${days}`;
const cached = await redis.get(cacheKey);

if (cached) {
  return JSON.parse(cached);
}

const data = await this.scadaDataSource.query(/*...*/);
await redis.set(cacheKey, JSON.stringify(data), 'EX', 300);

return data;
```

---

## 10. 보안 고려사항

### 10.1 환경 변수 관리

**민감 정보**:
- `FIREBASE_PRIVATE_KEY` - Firebase 서비스 계정 키
- `NCP_SECRET_KEY` - Naver Cloud Secret Key

**보안 조치**:
- `.env` 파일을 `.gitignore`에 추가
- 프로덕션 환경에서는 환경 변수 암호화 (AWS Secrets Manager, Azure Key Vault)
- CI/CD에서 환경 변수 주입

### 10.2 API 키 노출 방지

**로깅 금지**:
```typescript
// ❌ BAD
this.logger.log(`Firebase key: ${privateKey}`);

// ✅ GOOD
this.logger.log('Firebase Admin SDK initialized');
```

**에러 메시지**:
```typescript
// ❌ BAD
throw new Error(`Invalid API key: ${apiKey}`);

// ✅ GOOD
throw new Error('FIREBASE_CONFIG_MISSING');
```

### 10.3 FCM Token 보안

**토큰 관리**:
- 만료된 토큰 자동 삭제 (users.fcmToken = null)
- 토큰 갱신 시 덮어쓰기
- 로그아웃 시 토큰 삭제

### 10.4 SMS 스팸 방지

**Rate Limiting**:
- 사용자당 1분에 최대 5건
- IP당 1시간에 최대 100건

**내용 검증**:
- 메시지 길이 제한 (90자 또는 2000자)
- 광고성 문구 필터링

### 10.5 SCADA DB 접근 제어

**읽기 전용 계정**:
- SCADA DB 연결은 읽기 전용
- 쓰기 권한 없음
- SQL Injection 방지 (파라미터 바인딩)

---

## 11. 구현 순서 (2주)

### Week 1: 알림 시스템 완성 (5일)

**Day 1-2: FCM Provider 실제 구현**
- [ ] Firebase Admin SDK 초기화
- [ ] 환경 변수 설정 (.env)
- [ ] `fcm.provider.ts` 실제 구현
- [ ] 단일/일괄 전송 메서드
- [ ] 에러 처리 및 로깅
- [ ] Unit Test 작성
- [ ] NotificationsService와 통합 테스트

**Day 3-4: SMS Provider 실제 구현**
- [ ] Naver Cloud SMS API 연동
- [ ] HMAC 서명 생성
- [ ] `sms.provider.ts` 실제 구현
- [ ] 단일/일괄 전송 메서드
- [ ] 에러 처리 및 로깅
- [ ] Unit Test 작성
- [ ] NotificationsService와 통합 테스트

**Day 5: 알림 통합 테스트**
- [ ] `sendAutoNotification()` 전체 플로우 검증
- [ ] FCM 전송 실패 → SMS Fallback 검증
- [ ] 실제 디바이스로 푸시 알림 테스트
- [ ] 실제 전화번호로 SMS 테스트
- [ ] E2E Test 작성

### Week 2: 지도/트렌드 + 테스트 (5일)

**Day 1-2: 지도 기반 이벤트 조회**
- [ ] 정압기 위치 정보 확인/추가
- [ ] Haversine Formula 구현 (`distance.util.ts`)
- [ ] `NearbyEventsDto` 작성
- [ ] `EventsController.findNearby()` 구현
- [ ] `EventsService.findNearby()` 구현
- [ ] Unit Test 작성
- [ ] E2E Test 작성

**Day 3: 압력 트렌드 조회**
- [ ] SCADA DB 시계열 데이터 조회
- [ ] `GetTrendDto` 작성
- [ ] `ScadaController.getTrend()` 구현
- [ ] `ScadaService.getTrend()` 구현
- [ ] 통계 계산 로직
- [ ] Unit Test 작성
- [ ] E2E Test 작성

**Day 4-5: E2E Test 작성 및 커버리지 측정**
- [ ] `auth.e2e-spec.ts`
- [ ] `events.e2e-spec.ts`
- [ ] `scada.e2e-spec.ts`
- [ ] `dashboard.e2e-spec.ts`
- [ ] `notifications.e2e-spec.ts`
- [ ] `websocket.e2e-spec.ts`
- [ ] `permissions.e2e-spec.ts`
- [ ] 커버리지 측정 (`npm run test:cov`)
- [ ] 목표 80% 달성 확인

---

## 12. 의존성 추가

### 12.1 Firebase Admin SDK

```bash
npm install firebase-admin
npm install -D @types/firebase-admin
```

### 12.2 Axios (SMS API 호출)

```bash
npm install axios
```

### 12.3 Crypto (HMAC 서명)

Node.js 기본 모듈이므로 설치 불필요

### 12.4 Test 라이브러리

```bash
npm install -D @nestjs/testing jest supertest
npm install -D @types/jest @types/supertest
```

---

## 13. 위험 요소 및 완화 전략

### 13.1 Firebase 연동 실패

**위험**:
- 서비스 계정 키 오류
- API 할당량 초과 (무료 플랜: 월 10억 메시지)

**완화**:
- 개발 환경에서 충분한 테스트
- Firebase Console에서 할당량 모니터링
- 실패 시 재시도 로직 (최대 3회)

### 13.2 SMS API 비용

**위험**:
- SMS 전송 비용 과다 발생 (건당 8원)
- 예산 초과

**완화**:
- CRITICAL 이벤트만 SMS 전송
- 일일 전송 한도 설정 (예: 1000건)
- 테스트 환경에서는 모킹 사용
- 월별 비용 모니터링

### 13.3 위치 정보 부족

**위험**:
- 정압기 위치 정보가 SCADA DB에 없음
- 지도 조회 기능 작동 불가

**완화**:
- 별도 `regulators_location` 테이블 생성
- 수동 데이터 입력 또는 CSV Import
- 위치 정보 없는 정압기는 지도 조회에서 제외

### 13.4 압력 트렌드 데이터 과다

**위험**:
- 7일 × 1440분 = 10,080개 데이터 포인트
- 응답 속도 느림 (> 1초)

**완화**:
- 필요 시 간격 조정 (1분 → 5분)
- 데이터 압축 (간헐적 샘플링)
- 캐싱 적용 (Redis, TTL 5분)

### 13.5 테스트 커버리지 미달

**위험**:
- Unit Test 커버리지 < 80%
- 품질 목표 미달성

**완화**:
- 핵심 비즈니스 로직 우선 테스트
- 간단한 DTO, Entity는 제외
- E2E Test로 통합 검증

---

## 14. 성공 기준

### 14.1 기능 완성도
- ✅ FCM 푸시 알림 실제 전송 성공
- ✅ SMS Fallback 실제 전송 성공
- ✅ 지도 기반 이벤트 조회 API 작동
- ✅ 압력 트렌드 데이터 조회 API 작동
- ✅ Unit Test 커버리지 >= 80%
- ✅ E2E Test 모든 Public API 통과

### 14.2 성능 목표
- FCM 알림 도달: 10초 이내
- SMS 전송: 30초 이내
- 지도 조회 응답: 500ms 이내
- 트렌드 조회 응답: 1초 이내

### 14.3 품질 목표
- TypeScript 컴파일 오류 0건
- ESLint 경고 0건
- Design-Implementation Match Rate >= 90%
- E2E Test 통과율 100%

---

## 15. 다음 단계

Phase 3 완료 후:
- **Phase 4: 트렌드/관리** (2주)
  - 상세 압력 분석
  - 이벤트 히스토리 관리
  - 사용자 설정 관리

- **Phase 5: HMI API** (2주)
  - 상황실 연동 API
  - 통계/로그 조회 API

- **Phase 6: QA/배포** (1주)
  - 통합 테스트
  - 프로덕션 배포
  - 운영 매뉴얼 작성

---

## 16. 참고 문서

- [Phase 3 Plan](../../01-plan/features/phase-3-notifications-and-map.plan.md)
- [Phase 2 Report](../../04-report/phase-2-core-features.report.md)
- [Firebase Admin SDK Docs](https://firebase.google.com/docs/admin/setup)
- [Naver Cloud SMS API Docs](https://api.ncloud-docs.com/docs/ai-application-service-sens-smsv2)
- [Haversine Formula](https://en.wikipedia.org/wiki/Haversine_formula)
- [Jest Documentation](https://jestjs.io/docs/getting-started)
- [Supertest Documentation](https://github.com/visionmedia/supertest)
