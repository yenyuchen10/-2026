import { NextResponse } from "next/server";

export type ApiErrorCode = "VALIDATION_ERROR" | "UNAUTHENTICATED";
export type ApiErrorStatus = 400 | 401;

export type SuccessEnvelope<T> = {
  success: true;
  data: T;
};

export type ErrorEnvelope = {
  success: false;
  error: {
    code: ApiErrorCode;
    message: string;
  };
};

export function successEnvelope<T>(data: T): SuccessEnvelope<T> {
  return { success: true, data };
}

export function errorEnvelope(code: ApiErrorCode, message: string): ErrorEnvelope {
  return { success: false, error: { code, message } };
}

export function apiError(
  code: "VALIDATION_ERROR",
  message: string,
  status: 400,
): NextResponse<ErrorEnvelope>;
export function apiError(
  code: "UNAUTHENTICATED",
  message: string,
  status: 401,
): NextResponse<ErrorEnvelope>;
export function apiError(
  code: ApiErrorCode,
  message: string,
  status: ApiErrorStatus,
): NextResponse<ErrorEnvelope> {
  return NextResponse.json(errorEnvelope(code, message), { status });
}
