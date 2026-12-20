import { cookies } from "next/headers";
import { z } from "zod";
import { apiError } from "./response";
import { createSupabaseServerClient } from "../supabase/server";

export type JsonBodyResult<T> =
  | { success: true; data: T }
  | { success: false; response: Response };

export async function requireUser(): Promise<boolean> {
  const cookieStore = await cookies();
  const hasE2ETestSession =
    process.env.NODE_ENV === "development" &&
    process.env.E2E_TEST_MODE === "true" &&
    cookieStore.get("riri-e2e-session")?.value === "playwright";

  if (hasE2ETestSession) return true;

  const supabase = await createSupabaseServerClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  if (!claimsError && typeof claimsData?.claims?.sub === "string") return true;

  const { data: userData, error: userError } = await supabase.auth.getUser();
  return !userError && Boolean(userData.user);
}

export async function parseJsonBody<Schema extends z.ZodType>(
  request: Request,
  schema: Schema,
): Promise<JsonBodyResult<z.output<Schema>>> {
  let body: unknown;

  try {
    body = await request.json();
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;

    return {
      success: false,
      response: apiError("VALIDATION_ERROR", "請求內容不是有效的 JSON。", 400),
    };
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const message = parsed.error.issues.map((issue) => issue.message).join("; ");
    const response: Response = apiError("VALIDATION_ERROR", message, 400);
    return { success: false, response };
  }

  return { success: true, data: parsed.data };
}
