import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { STATUS_CODES } from 'node:http';
import type { ErrorResponseDto } from '../dto/error-response.dto';

interface ResolvedError {
  status: number;
  error: string;
  message: string | string[];
}

const MONGO_DUPLICATE_KEY = 11000;

export function isDuplicateKeyError(exception: unknown): boolean {
  return (
    typeof exception === 'object' &&
    exception !== null &&
    'code' in exception &&
    exception.code === MONGO_DUPLICATE_KEY
  );
}

/**
 * Converts every thrown error into a consistent JSON body and makes sure
 * unexpected errors never leak internals (stack traces, driver messages) to clients.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const { status, error, message } = this.resolve(exception);

    if (status >= 500) {
      this.logger.error(
        { err: exception, method: request.method, path: request.originalUrl },
        'Unhandled exception',
      );
    }

    const body: ErrorResponseDto = {
      statusCode: status,
      error,
      message,
      path: request.originalUrl ?? request.url,
      timestamp: new Date().toISOString(),
    };
    response.status(status).json(body);
  }

  private resolve(exception: unknown): ResolvedError {
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const res = exception.getResponse();
      const reason = STATUS_CODES[status] ?? 'Error';
      if (typeof res === 'string') {
        return { status, error: reason, message: res };
      }
      const { message, error } = res as { message?: string | string[]; error?: string };
      return {
        status,
        error: error ?? reason,
        message: message ?? exception.message,
      };
    }

    if (isDuplicateKeyError(exception)) {
      return { status: HttpStatus.CONFLICT, error: 'Conflict', message: 'Resource already exists' };
    }

    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      error: 'Internal Server Error',
      message: 'Something went wrong. Please try again later.',
    };
  }
}
