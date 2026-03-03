# API Specification

PressureLink Backend API 명세서

## Base URL

```
https://your-domain.com/api/v1
```

## Authentication

JWT Bearer Token 방식

```
Authorization: Bearer {access_token}
```

---

## 공통 응답 형식

### 성공 응답
```json
{
  "success": true,
  "data": { ... },
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 150
  }
}
```

### 에러 응답
```json
{
  "success": false,
  "error": {
    "code": "EVENT_NOT_FOUND",
    "message": "해당 이벤트를 찾을 수 없습니다.",
    "details": null
  }
}
```

---

## 1. 인증 (Auth)

### 1.1 로그인
```
POST /auth/login
```

**Request Body**:
```json
{
  "loginId": "user123",
  "password": "password123"
}
```

**Response**:
```json
{
  "success": true,
  "data": {
    "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "user": {
      "id": 1,
      "loginId": "user123",
      "name": "홍길동",
      "role": "FIELD"
    }
  }
}
```

### 1.2 토큰 갱신
```
POST /auth/refresh
```

**Request Body**:
```json
{
  "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

### 1.3 로그아웃
```
POST /auth/logout
```

### 1.4 비밀번호 변경
```
PUT /auth/password
```

**Request Body**:
```json
{
  "currentPassword": "old_password",
  "newPassword": "new_password"
}
```

---

## 2. 이벤트 (Events)

### 2.1 이벤트 목록 조회
```
GET /events?status=PENDING&region=SEOUL-GN&page=1&limit=20&startDate=2025-01-01&endDate=2025-01-31
```

**Query Parameters**:
- `status`: PENDING | PROCESSING | COMPLETED
- `region`: 관할 구역 코드
- `page`: 페이지 번호 (기본: 1)
- `limit`: 페이지당 개수 (기본: 20)
- `startDate`: 시작일 (YYYY-MM-DD)
- `endDate`: 종료일 (YYYY-MM-DD)

**Response**:
```json
{
  "success": true,
  "data": [
    {
      "id": 123,
      "regulatorName": "정압기A",
      "eventType": "HIGH_PRESSURE",
      "eventContent": "고압 경보 발생",
      "status": "PENDING",
      "occurredAt": "2025-01-15T10:30:00Z",
      "address": "서울시 강남구 ...",
      "latitude": 37.5665,
      "longitude": 126.9780
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 150
  }
}
```

### 2.2 이벤트 상세 조회
```
GET /events/:id
```

### 2.3 이벤트 처리 완료
```
PUT /events/:id/process
```

**Request Body**:
```json
{
  "actionContent": "밸브 교체 완료"
}
```

### 2.4 내 주변 이벤트 조회
```
GET /events/nearby?lat=37.5665&lng=126.9780&radius=5000
```

**Query Parameters**:
- `lat`: 위도
- `lng`: 경도
- `radius`: 반경 (미터, 기본: 5000)

### 2.5 미처리 이벤트 목록
```
GET /events/unprocessed
```

### 2.6 특정 정압기 이벤트 이력
```
GET /events/regulator/:regulatorId
```

---

## 3. 대시보드 (Dashboard)

### 3.1 대시보드 요약
```
GET /dashboard/summary
```

**Response**:
```json
{
  "success": true,
  "data": {
    "unprocessedCount": 12,
    "todayEventCount": 45,
    "recentEvents": [
      {
        "id": 123,
        "regulatorName": "정압기A",
        "eventType": "HIGH_PRESSURE",
        "occurredAt": "2025-01-15T10:30:00Z"
      }
    ]
  }
}
```

---

## 4. 알림 (Notifications)

### 4.1 알림 이력 조회
```
GET /notifications?page=1&limit=20
```

### 4.2 알림 읽음 처리
```
PUT /notifications/:id/read
```

---

## 5. 사용자 설정 (Users)

### 5.1 내 정보 조회
```
GET /users/me
```

### 5.2 관할 구역 설정
```
PUT /users/me/regions
```

**Request Body**:
```json
{
  "regionCodes": ["SEOUL-GN", "SEOUL-SP"]
}
```

### 5.3 관할 구역 조회
```
GET /users/me/regions
```

### 5.4 알림 설정 변경
```
PUT /users/me/notification-settings
```

**Request Body**:
```json
{
  "isEnabled": true,
  "startTime": "09:00",
  "endTime": "18:00"
}
```

### 5.5 알림 설정 조회
```
GET /users/me/notification-settings
```

---

## 6. 압력 트렌드 (Trends)

### 6.1 압력 트렌드 조회
```
GET /regulators/:id/pressure-trend?startDate=2025-01-01&endDate=2025-01-07&interval=1m
```

**Query Parameters**:
- `startDate`: 시작일 (YYYY-MM-DD)
- `endDate`: 종료일 (YYYY-MM-DD)
- `interval`: 1m | 10m | 1h (기본: 1m)

**Response**:
```json
{
  "success": true,
  "data": {
    "regulatorId": "REG-001",
    "regulatorName": "정압기A",
    "data": [
      {
        "timestamp": "2025-01-01T00:00:00Z",
        "pressure1": 5.2,
        "pressure2": 0.25
      }
    ]
  }
}
```

---

## 7. 관리 API (Admin)

### 7.1 사용자 생성
```
POST /admin/users
```

### 7.2 사용자 목록
```
GET /admin/users
```

### 7.3 사용자 수정
```
PUT /admin/users/:id
```

### 7.4 사용자 삭제
```
DELETE /admin/users/:id
```

### 7.5 이벤트 통계
```
GET /admin/statistics/events?startDate=2025-01-01&endDate=2025-01-31&groupBy=day
```

---

## HTTP 상태 코드

| 코드 | 설명 |
|---|---|
| 200 | 성공 |
| 201 | 생성 성공 |
| 400 | 잘못된 요청 |
| 401 | 인증 실패 |
| 403 | 권한 없음 |
| 404 | 리소스 없음 |
| 500 | 서버 오류 |

---

## 에러 코드

| 코드 | 설명 |
|---|---|
| `INVALID_CREDENTIALS` | 로그인 정보 오류 |
| `TOKEN_EXPIRED` | 토큰 만료 |
| `EVENT_NOT_FOUND` | 이벤트 없음 |
| `UNAUTHORIZED` | 권한 없음 |
| `VALIDATION_ERROR` | 입력 검증 오류 |
| `SCADA_CONNECTION_ERROR` | SCADA 연동 오류 |
