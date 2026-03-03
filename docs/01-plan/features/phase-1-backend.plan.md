# Plan: Phase 1 Backend - 기반 구축

> **Feature**: phase-1-backend
> **PDCA Phase**: Plan
> **Created**: 2026-02-24
> **Duration**: 2주

---

## 1. 개요

PressureLink 백엔드 시스템의 기반을 구축하는 Phase 1 작업입니다.
NestJS 기반의 RESTful API 서버 초기 구조를 설정하고, JWT 인증 시스템을 구현합니다.

### 목표
- ✅ NestJS 프로젝트 초기화 및 모듈 구조 설정
- ✅ 데이터베이스 연결 (MS-SQL + TypeORM)
- ✅ JWT 기반 사용자 인증 시스템 구현
- ✅ 공통 모듈 (에러 핸들링, 로깅, Validation)
- ✅ API 문서화 (Swagger)

### 범위
**포함:**
- Auth Module (로그인, 로그아웃, 토큰 갱신)
- User Module (사용자 정보 조회, 비밀번호 변경)
- 공통 Guards, Interceptors, Filters
- Database 연결 설정 (App DB)
- 기본 에러 처리 및 로깅

**미포함:**
- 이벤트 관리 기능 (Phase 2)
- 알림 시스템 (Phase 3)
- SCADA 연동 (Phase 2)

---

## 2. 요구사항

### 2.1 기능 요구사항

#### FR-1.1: 사용자 인증 (Auth)
**설명:** JWT 기반 토큰 인증 시스템

**상세:**
- 로그인: ID/PW → Access Token (1시간) + Refresh Token (14일)
- 로그아웃: 토큰 무효화
- 토큰 갱신: Refresh Token → 새 Access Token
- 비밀번호 암호화: bcrypt (salt rounds: 12)

**우선순위:** 🔴 필수

#### FR-1.2: 사용자 관리 (User)
**설명:** 사용자 정보 조회 및 관리

**상세:**
- 내 정보 조회 (GET /users/me)
- 비밀번호 변경 (PUT /auth/password)
- 역할 확인 (ADMIN, FIELD)

**우선순위:** 🔴 필수

#### FR-1.3: 공통 모듈
**설명:** 에러 처리, 로깅, Validation

**상세:**
- Global Exception Filter: 모든 에러를 통일된 형식으로 반환
- Logging Interceptor: 요청/응답 로깅
- Validation Pipe: DTO 자동 검증
- Transform Interceptor: 응답 데이터 통일

**우선순위:** 🔴 필수

### 2.2 비기능 요구사항

**성능:**
- API 응답 시간: 평균 200ms 이하
- 동시 요청 처리: 50+ req/s

**보안:**
- JWT Secret 환경 변수 관리
- 비밀번호 bcrypt 해싱
- SQL Injection 방어 (TypeORM Parameterized Query)
- CORS 설정

**개발 환경:**
- TypeScript strict mode
- ESLint + Prettier
- Hot reload (개발 모드)

---

## 3. 기술 스택

### Backend Framework
- **NestJS 10.3+**: TypeScript 기반 프레임워크
- **TypeORM 0.3+**: ORM (MS-SQL 지원)
- **Passport + JWT**: 인증

### Database
- **MS-SQL 2019+**: 192.168.123.75:2133
- **Database**: PRESS_LINK

### Libraries
```json
{
  "@nestjs/common": "^10.3.0",
  "@nestjs/core": "^10.3.0",
  "@nestjs/jwt": "^10.2.0",
  "@nestjs/passport": "^10.0.3",
  "@nestjs/typeorm": "^10.0.1",
  "@nestjs/swagger": "^7.1.17",
  "typeorm": "^0.3.19",
  "mssql": "^10.0.2",
  "bcrypt": "^5.1.1",
  "passport-jwt": "^4.0.1",
  "class-validator": "^0.14.0",
  "class-transformer": "^0.5.1"
}
```

---

## 4. 아키텍처 설계

### 4.1 모듈 구조

```
src/
├── main.ts                          # 애플리케이션 진입점
├── app.module.ts                    # 루트 모듈
│
├── modules/
│   ├── auth/                        # 인증 모듈
│   │   ├── auth.module.ts
│   │   ├── auth.controller.ts       # POST /auth/login, /logout, /refresh
│   │   ├── auth.service.ts          # 인증 로직
│   │   ├── strategies/
│   │   │   └── jwt.strategy.ts      # JWT 검증 전략
│   │   ├── guards/
│   │   │   └── jwt-auth.guard.ts    # JWT 가드
│   │   └── dto/
│   │       ├── login.dto.ts
│   │       └── refresh-token.dto.ts
│   │
│   └── users/                       # 사용자 모듈
│       ├── users.module.ts
│       ├── users.controller.ts      # GET /users/me, PUT /auth/password
│       ├── users.service.ts
│       ├── entities/
│       │   └── user.entity.ts       # User 엔티티
│       └── dto/
│           └── change-password.dto.ts
│
├── common/                          # 공통 모듈
│   ├── filters/
│   │   └── http-exception.filter.ts # 전역 에러 필터
│   ├── interceptors/
│   │   ├── logging.interceptor.ts   # 로깅
│   │   └── transform.interceptor.ts # 응답 변환
│   ├── pipes/
│   │   └── validation.pipe.ts       # Validation
│   ├── decorators/
│   │   └── current-user.decorator.ts # @CurrentUser()
│   └── interfaces/
│       └── response.interface.ts    # 공통 응답 타입
│
└── config/
    ├── database.config.ts           # DB 설정
    └── jwt.config.ts                # JWT 설정
```

### 4.2 데이터베이스 엔티티

#### User Entity
```typescript
@Entity('users')
export class User {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ unique: true })
  loginId: string;

  @Column()
  passwordHash: string;

  @Column()
  name: string;

  @Column()
  phone: string;

  @Column({ default: 'FIELD' })
  role: 'ADMIN' | 'FIELD';

  @Column({ nullable: true })
  fcmToken?: string;

  @Column({ default: true })
  isActive: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
```

---

## 5. API 명세

### 5.1 인증 API

#### POST /api/v1/auth/login
**설명:** 사용자 로그인

**Request:**
```json
{
  "loginId": "admin",
  "password": "admin123"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "accessToken": "eyJhbGc...",
    "refreshToken": "eyJhbGc...",
    "user": {
      "id": 1,
      "loginId": "admin",
      "name": "시스템 관리자",
      "role": "ADMIN"
    }
  }
}
```

#### POST /api/v1/auth/logout
**설명:** 로그아웃 (토큰 무효화)

**Headers:**
```
Authorization: Bearer {accessToken}
```

**Response:**
```json
{
  "success": true,
  "message": "로그아웃 성공"
}
```

#### POST /api/v1/auth/refresh
**설명:** 액세스 토큰 갱신

**Request:**
```json
{
  "refreshToken": "eyJhbGc..."
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "accessToken": "eyJhbGc..."
  }
}
```

### 5.2 사용자 API

#### GET /api/v1/users/me
**설명:** 내 정보 조회

**Headers:**
```
Authorization: Bearer {accessToken}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "id": 1,
    "loginId": "admin",
    "name": "시스템 관리자",
    "phone": "010-0000-0000",
    "role": "ADMIN",
    "createdAt": "2025-01-15T10:00:00Z"
  }
}
```

#### PUT /api/v1/auth/password
**설명:** 비밀번호 변경

**Headers:**
```
Authorization: Bearer {accessToken}
```

**Request:**
```json
{
  "currentPassword": "admin123",
  "newPassword": "newPassword123"
}
```

**Response:**
```json
{
  "success": true,
  "message": "비밀번호 변경 완료"
}
```

---

## 6. 보안

### 6.1 인증/인가
- JWT 토큰 기반 인증
- Access Token: 1시간 (짧은 만료시간)
- Refresh Token: 14일 (재발급용)
- bcrypt 비밀번호 해싱 (salt rounds: 12)

### 6.2 환경 변수 보안
- JWT_SECRET: 강력한 랜덤 키
- DB 비밀번호: .env에서만 관리 (Git 제외)

### 6.3 CORS
```typescript
app.enableCors({
  origin: process.env.CORS_ORIGINS.split(','),
  credentials: true,
});
```

### 6.4 Rate Limiting
```typescript
// 1분에 100 요청으로 제한
@ThrottlerGuard({
  ttl: 60,
  limit: 100,
})
```

---

## 7. 에러 처리

### 7.1 공통 에러 형식
```json
{
  "success": false,
  "error": {
    "code": "UNAUTHORIZED",
    "message": "인증 토큰이 유효하지 않습니다.",
    "details": null
  }
}
```

### 7.2 에러 코드
| HTTP | Code | Message |
|------|------|---------|
| 400 | VALIDATION_ERROR | 입력 검증 실패 |
| 401 | UNAUTHORIZED | 인증 실패 |
| 401 | INVALID_CREDENTIALS | 로그인 정보 오류 |
| 401 | TOKEN_EXPIRED | 토큰 만료 |
| 403 | FORBIDDEN | 권한 없음 |
| 404 | NOT_FOUND | 리소스 없음 |
| 500 | INTERNAL_ERROR | 서버 오류 |

---

## 8. 개발 일정

### Week 1: 프로젝트 기반 설정
**Day 1-2:**
- [x] 프로젝트 초기화 및 디렉토리 구조 생성
- [x] DB 연결 설정 및 테스트
- [x] User Entity 생성

**Day 3-4:**
- [ ] Auth Module 구조 설정
- [ ] JWT Strategy 구현
- [ ] Auth Service 로직 (로그인, 토큰 발급)

**Day 5:**
- [ ] Auth Controller 구현
- [ ] 로그인 API 테스트

### Week 2: 인증 완성 및 공통 모듈
**Day 1-2:**
- [ ] Refresh Token 로직
- [ ] 비밀번호 변경 API

**Day 3-4:**
- [ ] 공통 모듈 (Exception Filter, Interceptors)
- [ ] Validation Pipe 설정
- [ ] 에러 핸들링 통일

**Day 5:**
- [ ] Swagger API 문서화
- [ ] 통합 테스트
- [ ] Phase 1 완료 검토

---

## 9. 테스트 계획

### 9.1 단위 테스트
- Auth Service: 로그인, 토큰 발급, 검증
- Users Service: 정보 조회, 비밀번호 변경

### 9.2 통합 테스트
- POST /auth/login → 200 OK
- POST /auth/login (잘못된 PW) → 401
- GET /users/me (인증 없음) → 401
- GET /users/me (인증 있음) → 200 OK

### 9.3 테스트 도구
```bash
# 단위 테스트
npm run test

# E2E 테스트
npm run test:e2e

# 커버리지
npm run test:cov
```

---

## 10. 성공 기준

### 10.1 기능 완료
- ✅ 로그인/로그아웃 API 동작
- ✅ JWT 토큰 발급 및 검증
- ✅ 내 정보 조회 API 동작
- ✅ 비밀번호 변경 API 동작

### 10.2 코드 품질
- ✅ TypeScript 오류 없음
- ✅ ESLint 규칙 준수
- ✅ 테스트 커버리지 80% 이상

### 10.3 문서화
- ✅ Swagger API 문서 생성
- ✅ README 작성 (실행 방법)
- ✅ 주요 함수 주석 작성

---

## 11. 위험 요소 및 대응

### 11.1 위험 요소
| 위험 | 확률 | 영향 | 대응 방안 |
|------|------|------|-----------|
| DB 연결 불안정 | 낮음 | 높음 | 재시도 로직, 연결 풀 설정 |
| JWT Secret 노출 | 중간 | 매우높음 | .env 파일 Git 제외, 환경 변수 관리 |
| TypeORM 버전 충돌 | 낮음 | 중간 | package.json 버전 고정 |

### 11.2 의존성
- MS-SQL 서버 가용성 (192.168.123.75:2133)
- Node.js v20+ 환경

---

## 12. 다음 단계

Phase 1 완료 후:
1. **Design 단계**: 상세 설계 문서 작성 (`/pdca design phase-1-backend`)
2. **Do 단계**: 실제 코드 구현
3. **Check 단계**: Gap Analysis 실행 (`/pdca analyze phase-1-backend`)

---

## 변경 이력

| 날짜 | 내용 | 작성자 |
|------|------|--------|
| 2026-02-24 | 초안 작성 | Claude |

---

**Plan 작성 완료!** 다음 단계: `/pdca design phase-1-backend`
