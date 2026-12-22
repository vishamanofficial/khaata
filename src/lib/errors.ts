import { NextResponse } from 'next/server';
import { ZodError } from 'zod';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(message: string, statusCode = 400, code = 'BAD_REQUEST', details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required') {
    super(message, 401, 'UNAUTHORIZED');
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'You do not have permission to access this resource') {
    super(message, 403, 'FORBIDDEN');
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super(message, 404, 'NOT_FOUND');
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Resource conflict') {
    super(message, 409, 'CONFLICT');
  }
}

export class RateLimitError extends AppError {
  constructor(retryAfterSeconds: number) {
    super('Too many requests. Please wait and try again.', 429, 'RATE_LIMITED', { retryAfterSeconds });
  }
}

export function handleApiError(err: unknown): NextResponse {
  if (err instanceof AppError) {
    const res = NextResponse.json(
      {
        success: false,
        error: {
          code: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
        },
      },
      { status: err.statusCode }
    );
    if (err instanceof RateLimitError && typeof err.details === 'object' && err.details && 'retryAfterSeconds' in err.details) {
      res.headers.set('Retry-After', String((err.details as { retryAfterSeconds: number }).retryAfterSeconds));
    }
    return res;
  }

  if (err instanceof ZodError) {
    const fieldErrors = err.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: fieldErrors[0]?.message || 'Invalid input data',
          details: fieldErrors,
        },
      },
      { status: 400 }
    );
  }

  // Mongoose duplicate key error
  if (err && typeof err === 'object' && 'code' in err && (err as { code: number }).code === 11000) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'DUPLICATE_KEY',
          message: 'A record with these unique values already exists.',
        },
      },
      { status: 409 }
    );
  }

  // Mongoose CastError (invalid ObjectId)
  if (err && typeof err === 'object' && 'name' in err && (err as { name: string }).name === 'CastError') {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'INVALID_ID',
          message: 'Invalid identifier format.',
        },
      },
      { status: 400 }
    );
  }

  console.error('[API Error]', err);
  return NextResponse.json(
    {
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected server error occurred. Please try again.',
      },
    },
    { status: 500 }
  );
}
