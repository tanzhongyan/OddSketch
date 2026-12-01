import { APP_ERROR_TABLE, type AppErrorCode } from "@repo/shared/contract";
import { TRPCError } from "@trpc/server";

/** Cause of an error that carries a contract app code. The error formatter copies it to `data.appCode`. */
export class AppErrorCause extends Error {
  readonly appCode: AppErrorCode;

  constructor(appCode: AppErrorCode, message: string) {
    super(message);
    this.name = "AppErrorCause";
    this.appCode = appCode;
  }
}

/** A tRPC error with the code `APP_ERROR_TABLE` gives the app code, and the app code in `data.appCode`. */
export function appError(appCode: AppErrorCode, message: string = appCode): TRPCError {
  return new TRPCError({
    code: APP_ERROR_TABLE[appCode].trpc,
    message,
    cause: new AppErrorCause(appCode, message),
  });
}

/** The app code an error carries, or null. */
export function appCodeOf(error: unknown): AppErrorCode | null {
  if (!(error instanceof TRPCError)) return null;
  return error.cause instanceof AppErrorCause ? error.cause.appCode : null;
}
