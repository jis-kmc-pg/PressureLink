/**
 * 성공 응답 형식
 */
export interface SuccessResponse<T = any> {
  success: true;
  data: T;
  timestamp?: string;
}

/**
 * 에러 응답 형식
 */
export interface ErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: any;
  };
  timestamp?: string;
}

/**
 * 페이지네이션 메타 정보
 */
export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages?: number;
}

/**
 * 페이지네이션 응답
 */
export interface PaginatedResponse<T = any> extends SuccessResponse<T[]> {
  meta: PaginationMeta;
}
