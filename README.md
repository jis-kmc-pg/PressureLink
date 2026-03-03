# PressureLink

> 정압기 이벤트 관리 모바일 시스템

현장 근무자가 정압기 이벤트를 실시간으로 수신하고 처리할 수 있는 모바일 앱 시스템입니다.

## 📋 프로젝트 개요

**발주처**: 해양에너지 안전관리본부 종합상황실

**목적**: 기존 상황실 중심의 하향식 이벤트 전파를 개선하여, 현장 근무자가 모바일 앱으로 정압기 이벤트를 실시간 수신하고 능동적으로 처리

## 🏗️ 아키텍처

```
Mobile App (React Native) ─HTTPS─→ Backend API (NestJS) ─┬─→ App DB (MS-SQL)
                                                          └─→ SCADA DB (MS-SQL)
```

## 🛠️ 기술 스택

### Mobile
- **Framework**: React Native
- **Language**: TypeScript
- **State**: Zustand
- **Navigation**: React Navigation
- **Map**: React Native Maps (Naver Map)
- **Chart**: React Native Chart Kit
- **Push**: Firebase Cloud Messaging

### Backend
- **Framework**: NestJS
- **Language**: TypeScript
- **Database**: MS-SQL (TypeORM)
- **Auth**: JWT (Passport)
- **Push**: Firebase Admin SDK
- **SMS**: 외부 SMS API

### Deployment
- **Server**: Windows Server
- **Process Manager**: PM2 (Windows Service)
- **Reverse Proxy**: IIS
- **SSL/TLS**: IIS Certificate

## 🚀 Quick Start

### Prerequisites
- Node.js v20+
- MS-SQL Server
- PM2 (`npm install -g pm2`)
- IIS (Windows Server)

### Backend Setup

```bash
cd backend

# 환경 변수 설정
cp .env.example .env
# .env 파일 수정

# 의존성 설치
npm install

# 개발 모드 실행
npm run start:dev

# 프로덕션 빌드
npm run build

# PM2로 실행
pm2 start dist/main.js --name pressurelink-api
pm2 save
```

### Mobile Setup

```bash
cd mobile

# 환경 변수 설정
cp .env.example .env
# .env 파일 수정

# 의존성 설치
npm install

# iOS 실행 (macOS only)
npm run ios

# Android 실행
npm run android
```

## 📱 주요 기능

### FR01: 사용자 인증
- JWT 기반 토큰 인증
- 역할: FIELD (현장), ADMIN (관리자)

### FR02: 메인 대시보드
- 미처리 이벤트 현황
- 전체 이벤트 조회
- 내 주변 이벤트 (지도)
- 마이페이지

### FR03: 실시간 알림
- FCM 푸시 알림
- 푸시 실패 시 SMS Fallback
- 관할 구역별 필터링
- 10초 이내 알림 도달

### FR04: 이벤트 조회
- 목록/상세/지도 뷰
- 기간/지역 필터링
- 무한 스크롤

### FR05: 이벤트 처리
- 처리자 자동 등록
- SCADA DB 즉시 연동
- 조치 내용 선택

### FR06: 마이페이지
- 관할 구역 설정
- 알림 시간 설정

### FR07: 압력 트렌드
- 도어 열림 시 자동 팝업
- 7일 압력 데이터 (1분 단위)
- 인터랙티브 차트

### FR08: HMI API
- 사용자 관리 API
- 이벤트 모니터링 API
- 통계/로그 조회 API

## 📊 데이터베이스

### 앱 전용 DB 테이블
- `users` - 사용자
- `events` - 이벤트 (SCADA 캐시)
- `notifications` - 알림 이력
- `user_regions` - 사용자 관할 구역
- `user_notification_settings` - 알림 설정
- `intrusion_timers` - 무단침입 타이머

자세한 스키마는 [DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) 참조

## 🔐 보안

- SSL/TLS 통신 암호화
- bcrypt 비밀번호 해싱
- SQL Injection 방어
- XSS, CSRF 방어
- Rate Limiting
- Input Validation

## 📖 문서

- [CLAUDE.md](CLAUDE.md) - Claude Code 작업 가이드
- [API_SPECIFICATION.md](docs/API_SPECIFICATION.md) - API 명세서
- [DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) - DB 스키마
- [DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md) - 배포 가이드
- [SCADA_INTEGRATION.md](docs/SCADA_INTEGRATION.md) - SCADA 연동 명세

## 📅 개발 단계

- [x] Phase 1: 기반 구축 (2주) - **진행 중**
- [ ] Phase 2: 핵심 기능 (3주)
- [ ] Phase 3: 알림/지도 (2주)
- [ ] Phase 4: 트렌드/관리 (2주)
- [ ] Phase 5: HMI API (2주)
- [ ] Phase 6: QA/배포 (1주)

## 📝 License

UNLICENSED - 해양에너지 안전관리본부 전용
