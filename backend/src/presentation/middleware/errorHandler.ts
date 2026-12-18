import { NextFunction, Request, Response } from 'express';
import { DomainError } from '../../domain';

interface BodyParserSyntaxError extends SyntaxError {
  status?: number;
  body?: unknown;
}

function isBodyParserJsonError(err: unknown): err is BodyParserSyntaxError {
  return (
    err instanceof SyntaxError &&
    typeof (err as BodyParserSyntaxError).status === 'number' &&
    (err as BodyParserSyntaxError).status === 400 &&
    'body' in err
  );
}

export function createErrorHandler(options: { silent?: boolean } = {}) {
  const silent = options.silent ?? process.env.NODE_ENV === 'test';

  return (
    err: unknown,
    _req: Request,
    res: Response,
    _next: NextFunction
  ): void => {
    if (err instanceof DomainError) {
      res.status(err.httpStatus).json({
        error: {
          code: err.code,
          message: err.message,
          ...(err.details && err.code !== 'ROOM_NOT_AVAILABLE' ? { details: err.details } : {})
        }
      });
      return;
    }

    if (isBodyParserJsonError(err)) {
      res.status(400).json({
        error: {
          code: 'INVALID_JSON',
          message: 'Geçersiz JSON istek gövdesi.'
        }
      });
      return;
    }

    if (!silent) {
      console.error('[UnhandledError]', err);
    }

    res.status(500).json({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Beklenmeyen bir sunucu hatası oluştu.'
      }
    });
  };
}
