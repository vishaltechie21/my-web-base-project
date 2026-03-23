/**
 * Error Response Utility
 * Provides standardized error response formatting for all routes
 * 
 * Usage:
 * res.status(400).json(ErrorResponse.validation('Invalid email format'));
 * res.status(401).json(ErrorResponse.unauthorized('User not authenticated'));
 * res.status(500).json(ErrorResponse.internal('Database connection failed'));
 */

export interface StandardErrorResponse {
  status: 'error' | 'success';
  code: string;
  message: string;
  data: null;
  timestamp: string;
}

export interface StandardSuccessResponse<T = unknown> {
  status: 'success';
  code: string;
  message: string;
  data: T;
  timestamp: string;
}

export class ErrorResponse {
  /**
   * Validation error (400)
   * Used when request data is invalid
   */
  static validation(message: string, _details?: unknown): StandardErrorResponse {
    return {
      status: 'error',
      code: 'VALIDATION_ERROR',
      message: message || 'Request validation failed',
      data: null,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Unauthorized error (401)
   * Used when authentication is missing or invalid
   */
  static unauthorized(message: string = 'Authentication required'): StandardErrorResponse {
    return {
      status: 'error',
      code: 'UNAUTHORIZED',
      message,
      data: null,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Forbidden error (403)
   * Used when user doesn't have permission
   */
  static forbidden(message: string = 'Access denied'): StandardErrorResponse {
    return {
      status: 'error',
      code: 'FORBIDDEN',
      message,
      data: null,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Not found error (404)
   * Used when resource doesn't exist
   */
  static notFound(resource: string = 'Resource'): StandardErrorResponse {
    return {
      status: 'error',
      code: 'RESOURCE_NOT_FOUND',
      message: `${resource} not found`,
      data: null,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Conflict error (409)
   * Used for duplicate resources or business logic violations
   */
  static conflict(message: string = 'Resource conflict'): StandardErrorResponse {
    return {
      status: 'error',
      code: 'CONFLICT',
      message,
      data: null,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Rate limit error (429)
   * Used when request rate is exceeded
   */
  static rateLimited(message: string = 'Too many requests'): StandardErrorResponse {
    return {
      status: 'error',
      code: 'RATE_LIMITED',
      message,
      data: null,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Integration error (502)
   * Used when third-party integration fails
   */
  static integration(service: string, message?: string): StandardErrorResponse {
    return {
      status: 'error',
      code: 'INTEGRATION_ERROR',
      message: message || `${service} integration failed`,
      data: null,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Internal server error (500)
   * Used for unexpected server errors
   */
  static internal(message: string = 'Internal server error'): StandardErrorResponse {
    return {
      status: 'error',
      code: 'INTERNAL_SERVER_ERROR',
      message,
      data: null,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Bad request error (400)
   * Generic bad request error
   */
  static badRequest(message: string = 'Bad request'): StandardErrorResponse {
    return {
      status: 'error',
      code: 'BAD_REQUEST',
      message,
      data: null,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Create custom error response
   */
  static custom(code: string, message: string, _httpStatus: number = 500): StandardErrorResponse {
    return {
      status: 'error',
      code,
      message,
      data: null,
      timestamp: new Date().toISOString(),
    };
  }
}

export class SuccessResponse {
  /**
   * Created successfully (201)
   */
  static created<T>(data: T, message: string = 'Created successfully'): StandardSuccessResponse<T> {
    return {
      status: 'success',
      code: 'CREATED',
      message,
      data,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * OK response (200)
   */
  static ok<T>(data: T, message: string = 'Success'): StandardSuccessResponse<T> {
    return {
      status: 'success',
      code: 'OK',
      message,
      data,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * List response (200)
   */
  static list<T>(data: T[], count?: number): StandardSuccessResponse<T[]> {
    const message = count !== undefined ? `Found ${count} items` : 'Retrieved successfully';
    return {
      status: 'success',
      code: 'OK',
      message,
      data,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Updated successfully (200)
   */
  static updated<T>(data: T, message: string = 'Updated successfully'): StandardSuccessResponse<T> {
    return {
      status: 'success',
      code: 'OK',
      message,
      data,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Deleted successfully (200)
   */
  static deleted(message: string = 'Deleted successfully'): StandardSuccessResponse<null> {
    return {
      status: 'success',
      code: 'OK',
      message,
      data: null,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * No content response (204)
   */
  static noContent(): StandardSuccessResponse<null> {
    return {
      status: 'success',
      code: 'NO_CONTENT',
      message: 'No content',
      data: null,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Custom success response
   */
  static custom<T>(code: string, data: T, message: string = 'Success'): StandardSuccessResponse<T> {
    return {
      status: 'success',
      code,
      message,
      data,
      timestamp: new Date().toISOString(),
    };
  }
}

// HTTP Status Code Mapping
export const ErrorStatusCodes = {
  VALIDATION_ERROR: 400,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  RESOURCE_NOT_FOUND: 404,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  INTEGRATION_ERROR: 502,
  INTERNAL_SERVER_ERROR: 500,
};

export default { ErrorResponse, SuccessResponse, ErrorStatusCodes };
