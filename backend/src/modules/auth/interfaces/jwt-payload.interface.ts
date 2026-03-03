/**
 * JWT Payload 인터페이스
 */
export interface JwtPayload {
  sub: number;      // 사용자 ID
  loginId: string;  // 로그인 ID
  role: string;     // 역할
  iat?: number;     // Issued At (자동 생성)
  exp?: number;     // Expiration (자동 생성)
}

/**
 * 로그인 응답 인터페이스
 */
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
