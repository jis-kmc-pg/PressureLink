# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**PressureLink** - 정압기 이벤트 관리 모바일 시스템

현장 근무자가 정압기 이벤트를 실시간으로 수신하고 처리할 수 있는 모바일 앱 시스템입니다.
기존 상황실 중심의 하향식 이벤트 전파를 개선하여, 현장에서 즉시 대응할 수 있도록 설계되었습니다.

### Tech Stack
- **Mobile**: React Native (Android/iOS)
- **Backend**: Node.js + NestJS
- **Database**: MS-SQL (앱 전용 DB + SCADA DB 연동)
- **Deployment**: Windows Server + IIS + PM2
- **Push**: Firebase Cloud Messaging (FCM)
- **SMS**: 외부 SMS API (Fallback)

---

## Architecture

```
┌─────────────────────────────────┐
│   Mobile App (React Native)     │
│   - Event List/Detail           │
│   - Map View                    │
│   - Pressure Trend Chart        │
│   - My Page Settings            │
└────────────┬────────────────────┘
             │ HTTPS/SSL
             ▼
┌═══════════════════════════════════════════════┐
║       Windows Server (현장 설치)              ║
║  ┌─────────────────────────────────┐          ║
║  │  IIS (Reverse Proxy + SSL)      │          ║
║  └──────────────┬──────────────────┘          ║
║                 ▼                              ║
║  ┌─────────────────────────────────┐          ║
║  │  NestJS Backend (PM2 Service)   │          ║
║  │  - Auth, Event, Notification    │          ║
║  │  - SCADA Integration            │          ║
║  └──────┬──────────────┬───────────┘          ║
║         │              │                       ║
║         ▼              ▼                       ║
║  ┌──────────┐   ┌──────────┐                  ║
║  │  App DB  │   │ SCADA DB │                  ║
║  │ (MS-SQL) │   │ (MS-SQL) │                  ║
║  └──────────┘   └──────────┘                  ║
╚═══════════════════════════════════════════════╝
```

---

## Development Commands

### Backend (NestJS)
```bash
cd backend

# Install dependencies
npm install

# Development
npm run start:dev

# Build
npm run build

# Production (PM2)
pm2 start dist/main.js --name pressurelink-api
pm2 save

# Database migrations (if using TypeORM/Prisma)
npm run migration:run
npm run migration:revert
```

### Mobile (React Native)
```bash
cd mobile

# Install dependencies
npm install

# iOS
npm run ios
# or
npx react-native run-ios

# Android
npm run android
# or
npx react-native run-android

# Metro bundler
npm start
```

### Testing
```bash
# Backend unit tests
cd backend
npm run test

# Backend e2e tests
npm run test:e2e

# Mobile tests
cd mobile
npm run test
```

---

## Project Structure

```
PressureLink/
├── mobile/                    # React Native 모바일 앱
│   ├── src/
│   │   ├── screens/          # 화면 컴포넌트
│   │   ├── components/       # 재사용 UI
│   │   ├── services/         # API 호출
│   │   ├── store/            # 상태 관리
│   │   ├── navigation/       # 내비게이션
│   │   └── config/           # 설정
│   ├── android/
│   ├── ios/
│   └── package.json
│
├── backend/                   # NestJS 백엔드
│   ├── src/
│   │   ├── modules/
│   │   │   ├── auth/         # 인증 (JWT)
│   │   │   ├── events/       # 이벤트 관리
│   │   │   ├── notifications/ # 푸시/SMS
│   │   │   ├── users/        # 사용자 관리
│   │   │   ├── trends/       # 압력 트렌드
│   │   │   ├── scada/        # SCADA 연동
│   │   │   ├── admin/        # HMI API
│   │   │   └── intrusion/    # 무단침입 감지
│   │   ├── common/           # 공통 모듈
│   │   ├── config/           # 설정
│   │   └── main.ts
│   ├── deploy.ps1            # PowerShell 배포 스크립트
│   ├── ecosystem.config.js   # PM2 설정
│   ├── web.config            # IIS 설정
│   └── package.json
│
└── docs/                      # 문서
    ├── API_SPECIFICATION.md
    ├── DATABASE_SCHEMA.md
    ├── DEPLOYMENT_GUIDE.md
    └── SCADA_INTEGRATION.md
```

---

## Core Features

### 1. 사용자 인증 (FR01)
- JWT 기반 토큰 인증 (Access: 1h, Refresh: 14d)
- bcrypt 비밀번호 암호화 (salt rounds: 12)
- 역할: FIELD (현장), ADMIN (관리자)

### 2. 이벤트 실시간 알림 (FR03)
- SCADA DB Polling (5초 주기)
- FCM 푸시 알림 → 실패 시 SMS Fallback
- 관할 구역별 알림 필터링
- 10초 이내 알림 도달 목표

### 3. 이벤트 조회/처리 (FR04, FR05)
- 목록/상세/지도 뷰 제공
- 처리자 자동 등록 (로그인 사용자)
- SCADA DB 즉시 연동

### 4. 압력 트렌드 (FR07)
- 도어 열림 시 자동 팝업
- 7일 압력 데이터 (1분 단위)
- 인터랙티브 차트 (핀치 줌, 터치 상세)

### 5. 무단침입 감지
- 도어 열림 후 5분 내 미처리 시 경보
- 타이머 기반 자동 감지

### 6. SCADA HMI API (FR08)
- 사용자 관리 API
- 이벤트 모니터링 API
- 통계/로그 조회 API

---

## Database

### 앱 전용 DB (MS-SQL)
```sql
-- 주요 테이블
users                      -- 사용자
events                     -- 이벤트 (SCADA 캐시)
notifications              -- 알림 이력
user_regions               -- 사용자 관할 구역
user_notification_settings -- 알림 설정
intrusion_timers           -- 무단침입 타이머
```

### SCADA DB 연동
- **읽기**: 이벤트 수신, 압력 데이터 조회
- **쓰기**: 처리 결과 등록
- Polling 방식 (5초 주기)
- 실패 시 재시도 큐 (최대 3회)

---

## Configuration

### 환경 변수 (.env)
```env
# Server
PORT=3000
NODE_ENV=production

# App DB (MS-SQL)
APP_DB_HOST=localhost
APP_DB_PORT=1433
APP_DB_NAME=PressureLink
APP_DB_USER=
APP_DB_PASSWORD=

# SCADA DB (MS-SQL)
SCADA_DB_HOST=
SCADA_DB_PORT=1433
SCADA_DB_NAME=
SCADA_DB_USER=
SCADA_DB_PASSWORD=

# JWT
JWT_SECRET=
JWT_ACCESS_EXPIRY=1h
JWT_REFRESH_EXPIRY=14d

# FCM
FCM_PROJECT_ID=
FCM_PRIVATE_KEY=
FCM_CLIENT_EMAIL=

# SMS
SMS_API_KEY=
SMS_API_SECRET=
SMS_SENDER_NUMBER=

# SCADA
SCADA_POLLING_INTERVAL_MS=5000
INTRUSION_TIMEOUT_MINUTES=5
```

---

## Deployment (Windows Server)

### 필수 소프트웨어
1. Node.js LTS (v20+)
2. MS-SQL Server
3. PM2 (`npm install -g pm2`)
4. IIS (Internet Information Services)
5. Git

### PM2 Windows 서비스 등록
```powershell
# PM2 설치
npm install -g pm2

# 앱 시작
cd C:\PressureLink\backend
pm2 start dist/main.js --name pressurelink-api

# Windows 서비스 등록
npm install -g pm2-windows-service
pm2-service-install
pm2 save
```

### IIS 리버스 프록시
```xml
<!-- web.config -->
<rewrite>
  <rules>
    <rule name="ReverseProxy" stopProcessing="true">
      <match url="(.*)" />
      <action type="Rewrite" url="http://localhost:3000/{R:1}" />
    </rule>
  </rules>
</rewrite>
```

### 수동 배포
```powershell
cd C:\PressureLink\backend
git pull origin main
npm install
npm run build
pm2 restart pressurelink-api
```

---

## API Guidelines

### 공통 응답 형식
```typescript
// 성공
{
  "success": true,
  "data": { ... },
  "meta": { "page": 1, "limit": 20, "total": 150 }
}

// 에러
{
  "success": false,
  "error": {
    "code": "EVENT_NOT_FOUND",
    "message": "해당 이벤트를 찾을 수 없습니다.",
    "details": null
  }
}
```

### 주요 엔드포인트
```
POST   /api/v1/auth/login
GET    /api/v1/events
GET    /api/v1/events/:id
PUT    /api/v1/events/:id/process
GET    /api/v1/events/nearby
GET    /api/v1/regulators/:id/pressure-trend
GET    /api/v1/dashboard/summary
PUT    /api/v1/users/me/regions
```

---

## Development Guidelines

### Code Style
- TypeScript strict mode 사용
- ESLint + Prettier 적용
- 함수명: camelCase
- 클래스명: PascalCase
- 상수: UPPER_SNAKE_CASE

### Security
- 모든 통신 SSL/TLS 암호화
- 비밀번호 bcrypt 해싱
- SQL Injection 방어 (Parameterized Query)
- XSS, CSRF 방어
- Rate Limiting 적용
- Input Validation 필수

### Error Handling
- 모든 에러 로깅
- 사용자 친화적 에러 메시지
- SCADA 연동 실패 시 재시도 로직
- 알림 실패 시 SMS Fallback

### Performance
- 이벤트 알림: 10초 이내
- API 응답: 2초 이내
- 압력 트렌드: 다운샘플링 적용 (10분 단위 → 확대 시 1분 단위)
- 최대 동시 접속: 50명

---

## Key Constraints

1. **SCADA 벤더 협업 필수**: DB 스키마 협의 필요
2. **보안 정책 준수**: 발주처 정책 준수
3. **Windows 환경**: PM2 + IIS 운영
4. **MS-SQL**: 앱 DB + SCADA DB 모두 MS-SQL
5. **오프라인 대응**: 푸시 실패 시 SMS Fallback 필수
6. **수동 배포**: CI/CD 없이 Git Pull 방식

---

## Development Phases

### Phase 1: 기반 구축 (2주)
- 프로젝트 초기 설정
- DB 스키마 생성
- 인증 모듈

### Phase 2: 핵심 기능 (3주)
- 대시보드
- 이벤트 조회/처리
- SCADA 연동

### Phase 3: 알림/지도 (2주)
- FCM 푸시
- SMS Fallback
- 지도 기반 조회

### Phase 4: 트렌드/관리 (2주)
- 압력 트렌드 차트
- 마이페이지
- 무단침입 감지

### Phase 5: HMI API (2주)
- 관리 API
- 통합 테스트
- 성능/보안 점검

### Phase 6: QA/배포 (1주)
- UAT
- 앱 스토어 배포
- 운영 가이드

---

## Contact & Resources

- **발주처**: 해양에너지 안전관리본부 종합상황실
- **문서**: `/docs` 디렉토리 참조
- **설계 문서**: 루트의 `PressureLink - 설계 및 개발 가이드.md`
