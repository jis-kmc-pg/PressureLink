# Design: Phase 1 Backend - 기반 구축

> **Feature**: phase-1-backend
> **PDCA Phase**: Design
> **Created**: 2026-02-24
> **Based on Plan**: [phase-1-backend.plan.md](../../01-plan/features/phase-1-backend.plan.md)

---

## 1. 설계 개요

본 문서는 Phase 1 Backend의 상세 설계를 다룹니다.
Plan 문서에서 정의한 요구사항을 바탕으로 구체적인 구현 방법과 컴포넌트 간 상호작용을 정의합니다.

### 1.1 설계 목표
- NestJS 모듈 간 명확한 책임 분리
- 재사용 가능한 공통 컴포넌트 설계
- 확장 가능한 인증/인가 구조
- 일관된 에러 처리 및 응답 형식

---

## 2. 시스템 아키텍처

### 2.1 레이어 구조

```
┌─────────────────────────────────────────────────┐
│              Presentation Layer                  │
│  ┌───────────────┐      ┌───────────────────┐  │
│  │ Auth          │      │ Users             │  │
│  │ Controller    │      │ Controller        │  │
│  └───────────────┘      └───────────────────┘  │
├─────────────────────────────────────────────────┤
│              Business Logic Layer                │
│  ┌───────────────┐      ┌───────────────────┐  │
│  │ Auth          │      │ Users             │  │
│  │ Service       │      │ Service           │  │
│  └───────────────┘      └───────────────────┘  │
├─────────────────────────────────────────────────┤
│              Data Access Layer                   │
│  ┌───────────────────────────────────────────┐  │
│  │          TypeORM Repository               │  │
│  │  ┌─────────────┐                          │  │
│  │  │ User Entity │                          │  │
│  │  └─────────────┘                          │  │
│  └───────────────────────────────────────────┘  │
├─────────────────────────────────────────────────┤
│              Common Layer (Cross-Cutting)        │
│  ┌─────────┐  ┌──────────┐  ┌──────────────┐  │
│  │ Filters │  │ Guards   │  │ Interceptors │  │
│  └─────────┘  └──────────┘  └──────────────┘  │
└─────────────────────────────────────────────────┘
                      ↓
             MS-SQL Database (PRESS_LINK)
```

### 2.2 모듈 의존성 그래프

```
AppModule
 ├─ ConfigModule (Global)
 ├─ TypeOrmModule (Global)
 ├─ AuthModule
 │   └─ UsersModule (Import)
 ├─ UsersModule
 └─ CommonModule (Global)
```

---

## 3. 상세 컴포넌트 설계

### 3.1 Auth Module

#### 3.1.1 클래스 다이어그램

```
┌──────────────────────┐
│  AuthController      │
├──────────────────────┤
│ + login()            │
│ + logout()           │
│ + refresh()          │
└──────────┬───────────┘
           │ uses
           ▼
┌──────────────────────┐
│  AuthService         │
├──────────────────────┤
│ - jwtService         │
│ - usersService       │
├──────────────────────┤
│ + validateUser()     │
│ + login()            │
│ + generateTokens()   │
│ + refreshToken()     │
└──────────┬───────────┘
           │ uses
           ▼
┌──────────────────────┐
│  JwtStrategy         │
├──────────────────────┤
│ + validate(payload)  │
└──────────────────────┘
```

#### 3.1.2 AuthService 상세 설계

```typescript
@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
  ) {}

  /**
   * 사용자 인증
   * @param loginId - 로그인 ID
   * @param password - 평문 비밀번호
   * @returns User 객체 (인증 성공 시)
   * @throws UnauthorizedException (인증 실패 시)
   */
  async validateUser(loginId: string, password: string): Promise<User> {
    const user = await this.usersService.findByLoginId(loginId);

    if (!user) {
      throw new UnauthorizedException('INVALID_CREDENTIALS');
    }

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);

    if (!isPasswordValid) {
      throw new UnauthorizedException('INVALID_CREDENTIALS');
    }

    if (!user.isActive) {
      throw new UnauthorizedException('ACCOUNT_DISABLED');
    }

    return user;
  }

  /**
   * 로그인 (토큰 발급)
   * @param loginDto - 로그인 정보
   * @returns AccessToken, RefreshToken, User 정보
   */
  async login(loginDto: LoginDto): Promise<LoginResponse> {
    const user = await this.validateUser(loginDto.loginId, loginDto.password);

    const { accessToken, refreshToken } = this.generateTokens(user);

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        loginId: user.loginId,
        name: user.name,
        role: user.role,
      },
    };
  }

  /**
   * JWT 토큰 쌍 생성
   * @param user - 사용자 객체
   * @returns Access Token (1시간), Refresh Token (14일)
   */
  private generateTokens(user: User): { accessToken: string; refreshToken: string } {
    const payload: JwtPayload = {
      sub: user.id,
      loginId: user.loginId,
      role: user.role,
    };

    const accessToken = this.jwtService.sign(payload, {
      expiresIn: '1h',
    });

    const refreshToken = this.jwtService.sign(payload, {
      expiresIn: '14d',
    });

    return { accessToken, refreshToken };
  }

  /**
   * Refresh Token으로 Access Token 재발급
   * @param refreshToken - Refresh Token
   * @returns 새 Access Token
   * @throws UnauthorizedException (토큰 검증 실패 시)
   */
  async refreshToken(refreshToken: string): Promise<{ accessToken: string }> {
    try {
      const payload = this.jwtService.verify(refreshToken);

      const user = await this.usersService.findById(payload.sub);

      if (!user || !user.isActive) {
        throw new UnauthorizedException('TOKEN_INVALID');
      }

      const newPayload: JwtPayload = {
        sub: user.id,
        loginId: user.loginId,
        role: user.role,
      };

      const accessToken = this.jwtService.sign(newPayload, {
        expiresIn: '1h',
      });

      return { accessToken };
    } catch (error) {
      throw new UnauthorizedException('TOKEN_EXPIRED');
    }
  }
}
```

#### 3.1.3 JwtStrategy 설계

```typescript
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private readonly usersService: UsersService,
    private readonly configService: ConfigService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('JWT_SECRET'),
    });
  }

  /**
   * JWT Payload 검증 및 사용자 정보 조회
   * @param payload - JWT 페이로드 { sub: userId, loginId, role }
   * @returns User 객체 (req.user에 주입됨)
   * @throws UnauthorizedException (사용자 없음 또는 비활성)
   */
  async validate(payload: JwtPayload): Promise<User> {
    const user = await this.usersService.findById(payload.sub);

    if (!user || !user.isActive) {
      throw new UnauthorizedException('USER_NOT_FOUND');
    }

    return user; // req.user로 주입됨
  }
}
```

#### 3.1.4 DTO 설계

**LoginDto:**
```typescript
export class LoginDto {
  @IsString()
  @IsNotEmpty()
  loginId: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(6)
  password: string;
}
```

**RefreshTokenDto:**
```typescript
export class RefreshTokenDto {
  @IsString()
  @IsNotEmpty()
  refreshToken: string;
}
```

**LoginResponse Interface:**
```typescript
export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  user: {
    id: number;
    loginId: string;
    name: string;
    role: string;
  };
}
```

---

### 3.2 Users Module

#### 3.2.1 클래스 다이어그램

```
┌──────────────────────┐
│  UsersController     │
├──────────────────────┤
│ + getMe()            │
│ + changePassword()   │
└──────────┬───────────┘
           │ uses
           ▼
┌──────────────────────┐
│  UsersService        │
├──────────────────────┤
│ - userRepository     │
├──────────────────────┤
│ + findById()         │
│ + findByLoginId()    │
│ + changePassword()   │
└──────────┬───────────┘
           │ uses
           ▼
┌──────────────────────┐
│  User (Entity)       │
├──────────────────────┤
│ - id                 │
│ - loginId            │
│ - passwordHash       │
│ - name               │
│ - phone              │
│ - role               │
│ - fcmToken           │
│ - isActive           │
│ - createdAt          │
│ - updatedAt          │
└──────────────────────┘
```

#### 3.2.2 UsersService 상세 설계

```typescript
@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  /**
   * ID로 사용자 조회
   * @param id - 사용자 ID
   * @returns User 객체 또는 null
   */
  async findById(id: number): Promise<User | null> {
    return this.userRepository.findOne({
      where: { id, isActive: true },
    });
  }

  /**
   * 로그인 ID로 사용자 조회
   * @param loginId - 로그인 ID
   * @returns User 객체 또는 null
   */
  async findByLoginId(loginId: string): Promise<User | null> {
    return this.userRepository.findOne({
      where: { loginId, isActive: true },
    });
  }

  /**
   * 비밀번호 변경
   * @param userId - 사용자 ID
   * @param currentPassword - 현재 비밀번호
   * @param newPassword - 새 비밀번호
   * @throws UnauthorizedException (현재 비밀번호 불일치)
   * @throws NotFoundException (사용자 없음)
   */
  async changePassword(
    userId: number,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const user = await this.userRepository.findOne({ where: { id: userId } });

    if (!user) {
      throw new NotFoundException('USER_NOT_FOUND');
    }

    const isPasswordValid = await bcrypt.compare(currentPassword, user.passwordHash);

    if (!isPasswordValid) {
      throw new UnauthorizedException('INVALID_CURRENT_PASSWORD');
    }

    const newPasswordHash = await bcrypt.hash(newPassword, 12);

    await this.userRepository.update(userId, {
      passwordHash: newPasswordHash,
      updatedAt: new Date(),
    });
  }
}
```

#### 3.2.3 User Entity 설계

```typescript
@Entity('users')
export class User {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ unique: true, length: 50 })
  loginId: string;

  @Column({ length: 255 })
  passwordHash: string;

  @Column({ length: 50 })
  name: string;

  @Column({ length: 20 })
  phone: string;

  @Column({ length: 20, default: 'FIELD' })
  role: 'ADMIN' | 'FIELD';

  @Column({ length: 500, nullable: true })
  fcmToken?: string;

  @Column({ default: true })
  isActive: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  // 비밀번호는 응답에서 제외
  toJSON() {
    const { passwordHash, ...result } = this;
    return result;
  }
}
```

---

### 3.3 Common Module (공통 컴포넌트)

#### 3.3.1 HttpExceptionFilter

```typescript
@Catch(HttpException)
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: HttpException, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const status = exception.getStatus();
    const exceptionResponse = exception.getResponse();

    const errorResponse = {
      success: false,
      error: {
        code: this.getErrorCode(exceptionResponse),
        message: this.getErrorMessage(exceptionResponse),
        details: this.getErrorDetails(exceptionResponse),
      },
      timestamp: new Date().toISOString(),
    };

    response.status(status).json(errorResponse);
  }

  private getErrorCode(exceptionResponse: any): string {
    if (typeof exceptionResponse === 'string') {
      return 'UNKNOWN_ERROR';
    }
    return exceptionResponse.error || exceptionResponse.message || 'UNKNOWN_ERROR';
  }

  private getErrorMessage(exceptionResponse: any): string {
    if (typeof exceptionResponse === 'string') {
      return exceptionResponse;
    }
    return exceptionResponse.message || '알 수 없는 오류가 발생했습니다.';
  }

  private getErrorDetails(exceptionResponse: any): any {
    return exceptionResponse.details || null;
  }
}
```

#### 3.3.2 TransformInterceptor

```typescript
@Injectable()
export class TransformInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    return next.handle().pipe(
      map(data => ({
        success: true,
        data,
        timestamp: new Date().toISOString(),
      })),
    );
  }
}
```

#### 3.3.3 LoggingInterceptor

```typescript
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const ctx = context.switchToHttp();
    const request = ctx.getRequest<Request>();
    const { method, url, body } = request;
    const now = Date.now();

    this.logger.log(`[Request] ${method} ${url} ${JSON.stringify(body)}`);

    return next.handle().pipe(
      tap(() => {
        const responseTime = Date.now() - now;
        this.logger.log(`[Response] ${method} ${url} +${responseTime}ms`);
      }),
      catchError(err => {
        const responseTime = Date.now() - now;
        this.logger.error(
          `[Error] ${method} ${url} +${responseTime}ms - ${err.message}`,
        );
        throw err;
      }),
    );
  }
}
```

#### 3.3.4 CurrentUser Decorator

```typescript
export const CurrentUser = createParamDecorator(
  (data: unknown, ctx: ExecutionContext): User => {
    const request = ctx.switchToHttp().getRequest();
    return request.user; // JwtStrategy에서 주입된 User 객체
  },
);
```

---

## 4. 시퀀스 다이어그램

### 4.1 로그인 플로우

```
Client          Controller      AuthService     UsersService    Database
  │                 │                │                │             │
  │── POST /login ──→               │                │             │
  │                 │                │                │             │
  │                 │── validateUser →                │             │
  │                 │                │── findByLoginId →            │
  │                 │                │                │── SELECT ──→
  │                 │                │                │←── User ────│
  │                 │                │←── User ────────│             │
  │                 │                │                │             │
  │                 │                │ bcrypt.compare()             │
  │                 │                │                │             │
  │                 │                │ generateTokens()             │
  │                 │                │ (accessToken + refreshToken) │
  │                 │                │                │             │
  │                 │←── LoginResponse ──             │             │
  │←── 200 OK ──────│                │                │             │
  │  {accessToken,  │                │                │             │
  │   refreshToken, │                │                │             │
  │   user}         │                │                │             │
```

### 4.2 인증된 요청 플로우 (GET /users/me)

```
Client          Controller   JwtGuard    JwtStrategy   UsersService   Database
  │                │              │            │              │            │
  │── GET /me ─────→              │            │              │            │
  │ (Bearer Token)  │              │            │              │            │
  │                 │              │            │              │            │
  │                 │──────────────→            │              │            │
  │                 │              │── validate →              │            │
  │                 │              │            │── findById ──→            │
  │                 │              │            │              │── SELECT ─→
  │                 │              │            │              │←── User ───│
  │                 │              │            │←── User ──────│            │
  │                 │              │←── User ───│              │            │
  │                 │←── req.user ─│            │              │            │
  │                 │              │            │              │            │
  │                 │ getMe(@CurrentUser user)  │              │            │
  │                 │ return user               │              │            │
  │                 │              │            │              │            │
  │←── 200 OK ──────│              │            │              │            │
  │  {user data}    │              │            │              │            │
```

### 4.3 비밀번호 변경 플로우

```
Client          Controller      UsersService    Database
  │                 │                 │              │
  │── PUT /password →                 │              │
  │ {currentPw,     │                 │              │
  │  newPw}         │                 │              │
  │                 │── changePassword →              │
  │                 │                 │── SELECT ────→
  │                 │                 │←── User ──────│
  │                 │                 │               │
  │                 │                 │ bcrypt.compare(currentPw)
  │                 │                 │               │
  │                 │                 │ bcrypt.hash(newPw)
  │                 │                 │               │
  │                 │                 │── UPDATE ─────→
  │                 │                 │←── OK ────────│
  │                 │                 │               │
  │                 │←── success ─────│               │
  │←── 200 OK ──────│                 │               │
```

---

## 5. 데이터 플로우

### 5.1 Request/Response 변환 파이프라인

```
Incoming Request
      │
      ▼
┌─────────────────┐
│ ValidationPipe  │  DTO 검증 (class-validator)
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ LoggingInterceptor │  요청 로깅
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ JwtAuthGuard    │  JWT 토큰 검증 (인증 필요한 경로)
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Controller      │  비즈니스 로직 실행
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ TransformInterceptor │  응답 형식 통일 { success, data, timestamp }
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ HttpExceptionFilter │  에러 발생 시 처리 { success: false, error }
└────────┬────────┘
         │
         ▼
  Outgoing Response
```

---

## 6. 파일별 구현 가이드

### 6.1 구현 순서 (의존성 기반)

**Phase A: 기반 설정**
1. `src/config/database.config.ts` - DB 연결 설정
2. `src/config/jwt.config.ts` - JWT 설정
3. `src/main.ts` - 애플리케이션 부트스트랩

**Phase B: Entity 및 공통 모듈**
4. `src/modules/users/entities/user.entity.ts` - User Entity
5. `src/common/interfaces/response.interface.ts` - 공통 응답 인터페이스
6. `src/common/filters/http-exception.filter.ts` - 전역 에러 필터
7. `src/common/interceptors/transform.interceptor.ts` - 응답 변환
8. `src/common/interceptors/logging.interceptor.ts` - 로깅
9. `src/common/decorators/current-user.decorator.ts` - @CurrentUser() 데코레이터

**Phase C: Users Module**
10. `src/modules/users/users.service.ts` - Users Service
11. `src/modules/users/dto/change-password.dto.ts` - DTO
12. `src/modules/users/users.controller.ts` - Users Controller
13. `src/modules/users/users.module.ts` - Users Module

**Phase D: Auth Module**
14. `src/modules/auth/dto/login.dto.ts` - Login DTO
15. `src/modules/auth/dto/refresh-token.dto.ts` - Refresh Token DTO
16. `src/modules/auth/interfaces/jwt-payload.interface.ts` - JWT Payload
17. `src/modules/auth/strategies/jwt.strategy.ts` - JWT Strategy
18. `src/modules/auth/guards/jwt-auth.guard.ts` - JWT Guard
19. `src/modules/auth/auth.service.ts` - Auth Service
20. `src/modules/auth/auth.controller.ts` - Auth Controller
21. `src/modules/auth/auth.module.ts` - Auth Module

**Phase E: 통합**
22. `src/app.module.ts` - Root Module
23. `src/main.ts` - 최종 설정 (Swagger, CORS, Pipes, Filters)

---

## 7. 환경 설정

### 7.1 TypeORM 설정

```typescript
// src/config/database.config.ts
export default registerAs('database', () => ({
  type: 'mssql',
  host: process.env.APP_DB_HOST || '192.168.123.75',
  port: parseInt(process.env.APP_DB_PORT, 10) || 2133,
  username: process.env.APP_DB_USER || 'sa',
  password: process.env.APP_DB_PASSWORD,
  database: process.env.APP_DB_NAME || 'PRESS_LINK',
  entities: [__dirname + '/../**/*.entity{.ts,.js}'],
  synchronize: process.env.NODE_ENV === 'development',
  logging: process.env.NODE_ENV === 'development',
  options: {
    encrypt: false,
    trustServerCertificate: true,
  },
}));
```

### 7.2 JWT 설정

```typescript
// src/config/jwt.config.ts
export default registerAs('jwt', () => ({
  secret: process.env.JWT_SECRET || 'your-secret-key',
  accessTokenExpiry: process.env.JWT_ACCESS_EXPIRY || '1h',
  refreshTokenExpiry: process.env.JWT_REFRESH_EXPIRY || '14d',
}));
```

### 7.3 main.ts 설정

```typescript
// src/main.ts
async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Global prefix
  app.setGlobalPrefix('api/v1');

  // CORS
  app.enableCors({
    origin: process.env.CORS_ORIGINS?.split(',') || ['http://localhost:3000'],
    credentials: true,
  });

  // Global Pipes
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Global Filters
  app.useGlobalFilters(new HttpExceptionFilter());

  // Global Interceptors
  app.useGlobalInterceptors(
    new LoggingInterceptor(),
    new TransformInterceptor(),
  );

  // Swagger
  const config = new DocumentBuilder()
    .setTitle('PressureLink API')
    .setDescription('정압기 이벤트 관리 시스템 API')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  await app.listen(process.env.PORT || 3000);
  console.log(`🚀 Server running on http://localhost:${process.env.PORT || 3000}`);
  console.log(`📚 Swagger: http://localhost:${process.env.PORT || 3000}/api/docs`);
}
bootstrap();
```

---

## 8. 테스트 설계

### 8.1 Unit Test (AuthService)

```typescript
describe('AuthService', () => {
  let service: AuthService;
  let usersService: UsersService;
  let jwtService: JwtService;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: UsersService,
          useValue: {
            findByLoginId: jest.fn(),
            findById: jest.fn(),
          },
        },
        {
          provide: JwtService,
          useValue: {
            sign: jest.fn(),
            verify: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    usersService = module.get<UsersService>(UsersService);
    jwtService = module.get<JwtService>(JwtService);
  });

  describe('login', () => {
    it('유효한 자격 증명으로 토큰 발급', async () => {
      const mockUser = {
        id: 1,
        loginId: 'admin',
        passwordHash: await bcrypt.hash('admin123', 12),
        name: '관리자',
        role: 'ADMIN',
        isActive: true,
      };

      jest.spyOn(usersService, 'findByLoginId').mockResolvedValue(mockUser);
      jest.spyOn(jwtService, 'sign').mockReturnValue('mock-token');

      const result = await service.login({
        loginId: 'admin',
        password: 'admin123',
      });

      expect(result.accessToken).toBe('mock-token');
      expect(result.user.loginId).toBe('admin');
    });

    it('잘못된 비밀번호로 에러 발생', async () => {
      const mockUser = {
        id: 1,
        loginId: 'admin',
        passwordHash: await bcrypt.hash('admin123', 12),
        isActive: true,
      };

      jest.spyOn(usersService, 'findByLoginId').mockResolvedValue(mockUser);

      await expect(
        service.login({
          loginId: 'admin',
          password: 'wrong-password',
        }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });
});
```

### 8.2 E2E Test (Auth Flow)

```typescript
describe('Auth E2E', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('POST /auth/login - 성공', () => {
    return request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        loginId: 'admin',
        password: 'admin123',
      })
      .expect(200)
      .expect(res => {
        expect(res.body.success).toBe(true);
        expect(res.body.data.accessToken).toBeDefined();
        expect(res.body.data.user.loginId).toBe('admin');
      });
  });

  it('GET /users/me - 인증 없이 401', () => {
    return request(app.getHttpServer())
      .get('/api/v1/users/me')
      .expect(401);
  });

  it('GET /users/me - 인증 성공', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        loginId: 'admin',
        password: 'admin123',
      });

    const { accessToken } = loginRes.body.data;

    return request(app.getHttpServer())
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200)
      .expect(res => {
        expect(res.body.data.loginId).toBe('admin');
      });
  });
});
```

---

## 9. 성능 고려사항

### 9.1 데이터베이스 연결 풀

```typescript
TypeOrmModule.forRoot({
  // ...
  extra: {
    max: 20,          // 최대 연결 수
    min: 5,           // 최소 연결 수
    idleTimeoutMillis: 30000,
  },
});
```

### 9.2 bcrypt 라운드 최적화

- 12 rounds: 보안과 성능 균형
- 로그인 시간: ~200-300ms (허용 범위)

### 9.3 JWT 토큰 크기 최소화

```typescript
// Payload 최소화
const payload: JwtPayload = {
  sub: user.id,        // 필수
  loginId: user.loginId, // 필수
  role: user.role,     // 필수
  // 불필요한 데이터 제외 (name, phone 등)
};
```

---

## 10. 보안 체크리스트

- [x] JWT Secret 환경 변수 관리
- [x] bcrypt 비밀번호 해싱 (12 rounds)
- [x] SQL Injection 방어 (TypeORM Parameterized Query)
- [x] CORS 설정
- [x] ValidationPipe DTO 검증
- [x] 비밀번호 평문 노출 방지 (toJSON override)
- [x] 비활성 계정 로그인 차단
- [x] 토큰 만료 시간 설정

---

## 11. 다음 단계

Design 완료 후:
1. **Do 단계**: 실제 코드 구현 시작
   - Phase A → B → C → D → E 순서로 구현
2. **Check 단계**: Gap Analysis (`/pdca analyze phase-1-backend`)
3. **Act 단계**: 개선 사항 반영 (필요시)

---

## 변경 이력

| 날짜 | 내용 | 작성자 |
|------|------|--------|
| 2026-02-24 | 초안 작성 | Claude |

---

**Design 작성 완료!** 다음 단계: `/pdca do phase-1-backend`
