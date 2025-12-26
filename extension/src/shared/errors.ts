/**
 * Error handling utilities for TrollHunter extension.
 *
 * Provides user-friendly error messages and error categorization.
 */

export type ErrorCategory =
  | 'connection'
  | 'database'
  | 'validation'
  | 'auth'
  | 'rate_limit'
  | 'not_found'
  | 'server'
  | 'unknown';

export interface ErrorInfo {
  category: ErrorCategory;
  message: string;
  suggestion: string;
  technical?: string;
}

/**
 * Map API errors to user-friendly messages.
 */
export function mapApiError(error: Error | string, statusCode?: number): ErrorInfo {
  const errorMessage = typeof error === 'string' ? error : error.message;

  // Connection errors
  if (
    errorMessage.includes('Failed to fetch') ||
    errorMessage.includes('NetworkError') ||
    errorMessage.includes('net::ERR')
  ) {
    return {
      category: 'connection',
      message: 'Cannot connect to backend',
      suggestion: 'Start the backend: cd backend && uvicorn src.main:app',
      technical: errorMessage,
    };
  }

  // HTTP status code based errors
  if (statusCode) {
    switch (statusCode) {
      case 400:
        return {
          category: 'validation',
          message: 'Invalid request data',
          suggestion: 'Check the input values and try again',
          technical: errorMessage,
        };
      case 401:
      case 403:
        return {
          category: 'auth',
          message: 'Authorization failed',
          suggestion: 'Check your API credentials',
          technical: errorMessage,
        };
      case 404:
        return {
          category: 'not_found',
          message: 'Resource not found',
          suggestion: 'The requested item may have been deleted',
          technical: errorMessage,
        };
      case 422:
        return {
          category: 'validation',
          message: 'Validation error',
          suggestion: 'Check the input format',
          technical: errorMessage,
        };
      case 429:
        return {
          category: 'rate_limit',
          message: 'Too many requests',
          suggestion: 'Wait a moment and try again',
          technical: errorMessage,
        };
      case 500:
      case 502:
      case 503:
        return {
          category: 'server',
          message: 'Server error',
          suggestion: 'The backend encountered an error. Check the logs.',
          technical: errorMessage,
        };
    }
  }

  // Neo4j/database errors
  if (
    errorMessage.includes('Neo4j') ||
    errorMessage.includes('database') ||
    errorMessage.includes('connection refused')
  ) {
    return {
      category: 'database',
      message: 'Database connection failed',
      suggestion: 'Check that Neo4j is running: docker-compose up -d neo4j',
      technical: errorMessage,
    };
  }

  // Parse status code from error message
  const statusMatch = errorMessage.match(/API error: (\d+)/);
  if (statusMatch) {
    const status = parseInt(statusMatch[1], 10);
    return mapApiError(error, status);
  }

  // Unknown error
  return {
    category: 'unknown',
    message: 'An unexpected error occurred',
    suggestion: 'Check the console for details',
    technical: errorMessage,
  };
}

/**
 * Get icon for error category.
 */
export function getErrorIcon(category: ErrorCategory): string {
  switch (category) {
    case 'connection':
      return '🔌';
    case 'database':
      return '🗄️';
    case 'validation':
      return '⚠️';
    case 'auth':
      return '🔒';
    case 'rate_limit':
      return '⏱️';
    case 'not_found':
      return '🔍';
    case 'server':
      return '🖥️';
    default:
      return '❌';
  }
}

/**
 * Format error for display.
 */
export function formatErrorForDisplay(error: Error | string): string {
  const info = mapApiError(error);
  return `${info.message}. ${info.suggestion}`;
}
