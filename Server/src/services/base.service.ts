/**
 * Base Service Class
 * Provides common functionality for all services:
 * - HTTP request handling with retry logic
 * - Standardized error handling
 * - Logging utilities
 * - Environment variable management
 */

import axios, { AxiosInstance, AxiosRequestConfig, AxiosError } from 'axios';

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
  timestamp: string;
}

export interface HttpRequestConfig extends AxiosRequestConfig {
  retries?: number;
  retryDelay?: number;
  timeout?: number;
}

interface ServiceHttpError extends Error {
  status?: number;
  response?: unknown;
  code?: string;
}

export class BaseService {
  protected serviceName: string;
  protected httpClient: AxiosInstance;
  protected logger = console;

  constructor(serviceName: string = 'BaseService') {
    this.serviceName = serviceName;
    this.httpClient = axios.create({
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    // Add response interceptor for error handling
    this.httpClient.interceptors.response.use(
      (response) => response,
      (error) => this.handleHttpError(error)
    );
  }

  /**
   * Get environment variable, checking both regular and VITE_ prefixed versions
   */
  protected getEnvVar(name: string, defaultValue: string = ''): string {
    return (process.env[name] || process.env[`VITE_${name}`] || defaultValue).trim();
  }

  /**
   * Log info message with service prefix
   */
  protected logInfo(message: string, data?: unknown): void {
    const prefix = `[${this.serviceName}]`;
    if (data) {
      this.logger.log(`ℹ️ ${prefix} ${message}`, data);
    } else {
      this.logger.log(`ℹ️ ${prefix} ${message}`);
    }
  }

  /**
   * Log success message
   */
  protected logSuccess(message: string, data?: unknown): void {
    const prefix = `[${this.serviceName}]`;
    if (data) {
      this.logger.log(`✅ ${prefix} ${message}`, data);
    } else {
      this.logger.log(`✅ ${prefix} ${message}`);
    }
  }

  /**
   * Log warning message
   */
  protected logWarn(message: string, data?: unknown): void {
    const prefix = `[${this.serviceName}]`;
    if (data) {
      this.logger.warn(`⚠️ ${prefix} ${message}`, data);
    } else {
      this.logger.warn(`⚠️ ${prefix} ${message}`);
    }
  }

  /**
   * Log error message
   */
  protected logError(message: string, error?: unknown): void {
    const prefix = `[${this.serviceName}]`;
    if (error) {
      this.logger.error(`❌ ${prefix} ${message}`, error);
    } else {
      this.logger.error(`❌ ${prefix} ${message}`);
    }
  }

  /**
   * Make HTTP request with automatic retry and error handling
   */
  protected async request<T = unknown>(
    config: HttpRequestConfig,
    retryCount: number = 0,
    maxRetries: number = config.retries ?? 0
  ): Promise<T> {
    try {
      this.logInfo(`${config.method?.toUpperCase()} ${config.url}`);
      const response = await this.httpClient.request<T>(config);
      this.logSuccess(`${config.method?.toUpperCase()} ${config.url}`, { status: response.status });
      return response.data;
    } catch (error) {
      const axiosError = error as AxiosError;

      // Retry logic for specific status codes
      if (retryCount < maxRetries && this.isRetryable(axiosError)) {
        const delay = config.retryDelay ?? Math.pow(2, retryCount) * 1000; // Exponential backoff
        this.logWarn(`Request failed, retrying in ${delay}ms (attempt ${retryCount + 1}/${maxRetries})`);
        await new Promise((resolve) => setTimeout(resolve, delay));
        return this.request<T>(config, retryCount + 1, maxRetries);
      }

      this.logError(`Request failed: ${config.method?.toUpperCase()} ${config.url}`, axiosError.message);
      throw this.normalizeError(axiosError);
    }
  }

  /**
   * GET request
   */
  protected async get<T = unknown>(
    url: string,
    config?: HttpRequestConfig
  ): Promise<T> {
    return this.request<T>({ ...config, method: 'GET', url });
  }

  /**
   * POST request
   */
  protected async post<T = unknown>(
    url: string,
    data?: unknown,
    config?: HttpRequestConfig
  ): Promise<T> {
    return this.request<T>({ ...config, method: 'POST', url, data });
  }

  /**
   * PUT request
   */
  protected async put<T = unknown>(
    url: string,
    data?: unknown,
    config?: HttpRequestConfig
  ): Promise<T> {
    return this.request<T>({ ...config, method: 'PUT', url, data });
  }

  /**
   * PATCH request
   */
  protected async patch<T = unknown>(
    url: string,
    data?: unknown,
    config?: HttpRequestConfig
  ): Promise<T> {
    return this.request<T>({ ...config, method: 'PATCH', url, data });
  }

  /**
   * DELETE request
   */
  protected async delete<T = unknown>(
    url: string,
    config?: HttpRequestConfig
  ): Promise<T> {
    return this.request<T>({ ...config, method: 'DELETE', url });
  }

  /**
   * Determine if error is retryable
   */
  private isRetryable(error: AxiosError): boolean {
    // Retry on network errors
    if (!error.response) return true;

    // Retry on 5xx errors
    if (error.response.status >= 500) return true;

    // Retry on specific 4xx errors (rate limiting, timeouts)
    if (error.response.status === 429 || error.response.status === 408) return true;

    return false;
  }

  /**
   * Handle HTTP errors and convert to standard format
   */
  private handleHttpError(error: AxiosError): Promise<never> {
    if (error.response) {
      // Server responded with error status
      const status = error.response.status;
      let message = `HTTP ${status}`;

      if (status === 401) message = 'Authentication failed';
      if (status === 403) message = 'Access forbidden';
      if (status === 404) message = 'Resource not found';
      if (status === 429) message = 'Rate limited';
      if (status >= 500) message = 'Server error';

      const err: ServiceHttpError = new Error(message);
      err.status = status;
      err.response = error.response.data;
      return Promise.reject(err);
    } else if (error.request) {
      // Request made but no response
      const err: ServiceHttpError = new Error('No response from server');
      err.code = 'NETWORK_ERROR';
      return Promise.reject(err);
    }

    return Promise.reject(error);
  }

  /**
   * Normalize error to standard format
   */
  protected normalizeError(error: unknown): Error {
    if (error instanceof Error) {
      return error;
    }
    if (typeof error === 'object' && error !== null && 'message' in error) {
      return new Error(String((error as Record<string, unknown>).message));
    }
    return new Error(String(error));
  }

  /**
   * Create success response
   */
  protected success<T>(data: T | null = null): ApiResponse<T> {
    return {
      success: true,
      ...(data !== null ? { data } : {}),
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Create error response
   */
  protected error(code: string, message: string, details?: unknown): ApiResponse {
    return {
      success: false,
      error: {
        code,
        message,
        details,
      },
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Check if service is configured (override in subclasses)
   */
  isConfigured(): boolean {
    return true;
  }

  /**
   * Get service status (override in subclasses)
   */
  getStatus(): Record<string, unknown> {
    return {
      name: this.serviceName,
      configured: this.isConfigured(),
      timestamp: new Date().toISOString(),
    };
  }
}

export default BaseService;
