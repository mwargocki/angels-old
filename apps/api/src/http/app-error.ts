import type { ApiErrorCode } from '@angels/shared';

/** Błąd, który kończy się odpowiedzią `{ "error": "<kod>" }` z danym statusem. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorCode,
    readonly headers: Record<string, string> = {},
  ) {
    super(code);
    this.name = 'AppError';
  }
}
