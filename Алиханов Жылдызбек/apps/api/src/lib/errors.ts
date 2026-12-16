export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message?: string,
    public readonly details?: unknown,
  ) {
    super(message ?? code);
  }
}

export const badRequest = (code: string, msg?: string, details?: unknown) =>
  new AppError(400, code, msg, details);
export const unauthorized = (code = "unauthorized") => new AppError(401, code, "Кирүү талап кылынат");
export const forbidden = (code = "forbidden") => new AppError(403, code, "Укук жок");
export const notFound = (code = "not_found") => new AppError(404, code, "Табылган жок");
export const conflict = (code: string, msg?: string) => new AppError(409, code, msg);
export const tooMany = (code = "too_many_requests") => new AppError(429, code, "Өтө көп аракет");
