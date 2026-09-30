import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import { Request, Response } from 'express';

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const request = host.switchToHttp().getRequest<Request>();
    const statusCode = exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const raw = exception instanceof HttpException ? exception.getResponse() : null;
    const details = typeof raw === 'object' && raw !== null ? raw as Record<string, unknown> : {};
    const message = Array.isArray(details.message)
      ? details.message.join('; ')
      : typeof details.message === 'string' ? details.message : typeof raw === 'string' ? raw : 'An unexpected error occurred';
    if (statusCode >= 500) console.error({ requestId: request.headers['x-request-id'], exception });
    response.status(statusCode).json({
      statusCode,
      error: typeof details.error === 'string' ? details.error : statusCode >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_FAILED',
      message,
      requestId: request.headers['x-request-id'],
      timestamp: new Date().toISOString(),
    });
  }
}
