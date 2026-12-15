import { expect, type Page, type Request, type Route } from "@playwright/test";

type DbRow = Record<string, string | boolean | null>;

const user = {
  id: "e2e-user",
  aud: "authenticated",
  role: "authenticated",
  email: "planner@example.com",
  user_metadata: { full_name: "測試使用者" },
};

export function supabaseCorsHeaders(request: Request): Record<string, string> {
  const headers = request.headers();
  return {
    "Access-Control-Allow-Origin": headers.origin ?? "http://127.0.0.1:3100",
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": headers["access-control-request-headers"]
      ?? "apikey,authorization,content-type,prefer,x-client-info,x-supabase-api-version",
    "Access-Control-Expose-Headers": "content-range,x-total-count,x-supabase-api-version",
    "X-Supabase-Api-Version": "2024-01-01",
  };
}

async function fulfillJson(route: Route, status: number, data: unknown): Promise<void> {
  await route.fulfill({
    status,
    headers: {
      ...supabaseCorsHeaders(route.request()),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(data),
  });
}

async function fulfillEmpty(route: Route, status: number): Promise<void> {
  await route.fulfill({
    status,
    headers: supabaseCorsHeaders(route.request()),
  });
}

async function fulfillRows(route: Route, status: number, rows: DbRow[]): Promise<void> {
  const expectsObject = route.request().headers().accept?.includes("application/vnd.pgrst.object+json");
  if (expectsObject && rows.length !== 1) {
    await fulfillJson(route, 406, {
      code: "PGRST116",
      details: `The result contains ${rows.length} rows`,
      message: "JSON object requested, multiple (or no) rows returned",
    });
    return;
  }
  await fulfillJson(route, status, expectsObject ? rows[0] : rows);
}

function toDbRow(value: unknown): DbRow | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const row: DbRow = {};
  for (const [key, field] of Object.entries(value)) {
    if (typeof field === "string" || typeof field === "boolean" || field === null) {
      row[key] = field;
    }
  }
  return row;
}

function toDbRows(value: unknown): DbRow[] {
  const values = Array.isArray(value) ? value : [value];
  return values.map(toDbRow).filter((row): row is DbRow => row !== null);
}

function currentWeekDate(weekday: number): Date {
  const date = new Date();
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7) + weekday);
  date.setHours(6, 0, 0, 0);
  return date;
}

export async function loginAsE2EUser(page: Page, baseURL: string): Promise<void> {
  const groupRows: DbRow[] = [
    { group_id: "weekend", group_name: "週末探險隊", member_id: user.id, member_name: "測試使用者" },
    { group_id: "weekend", group_name: "週末探險隊", member_id: "member-2", member_name: "小組成員" },
    { group_id: "design", group_name: "產品設計小組", member_id: user.id, member_name: "測試使用者" },
    { group_id: "design", group_name: "產品設計小組", member_id: "member-3", member_name: "另一位成員" },
  ];

  const seedStart = currentWeekDate(2);
  const categories: DbRow[] = [
    { id: "category-study", owner_id: user.id, name: "學習", color: "#82a99a", is_default: true },
    { id: "category-work", owner_id: user.id, name: "工作", color: "#beb9a8", is_default: true },
    { id: "category-fun", owner_id: user.id, name: "娛樂", color: "#8ba7b7", is_default: true },
    { id: "category-sport", owner_id: user.id, name: "運動", color: "#a89ac4", is_default: false },
  ];
  const events: DbRow[] = [{
    id: "event-private",
    owner_id: user.id,
    category_id: "category-study",
    title: "私人行程",
    start_at: seedStart.toISOString(),
    end_at: new Date(seedStart.getTime() + 60 * 60 * 1000).toISOString(),
  }];
  const groups: DbRow[] = [
    { id: "weekend", name: "週末探險隊", owner_id: user.id },
    { id: "design", name: "產品設計小組", owner_id: user.id },
  ];
  const groupEvents: DbRow[] = [];
  const groupMembers: DbRow[] = [];
  const memberColors: DbRow[] = [];
  let nextId = 1;

  await page.context().addCookies([{
    name: "riri-e2e-session",
    value: "playwright",
    url: baseURL,
  }]);

  await page.route("**/auth/v1/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "OPTIONS") {
      await fulfillEmpty(route, 204);
    } else if (url.pathname.endsWith("/token") && request.method() === "POST") {
      await fulfillJson(route, 200, {
        access_token: "e2e-access-token",
        token_type: "bearer",
        expires_in: 3600,
        refresh_token: "e2e-refresh-token",
        user,
      });
    } else if (url.pathname.endsWith("/user") && request.method() === "GET") {
      await fulfillJson(route, 200, user);
    } else if (url.pathname.endsWith("/logout")) {
      await fulfillEmpty(route, 204);
    } else {
      await fulfillJson(route, 501, { message: `Unhandled E2E Auth request: ${request.method()} ${url.pathname}` });
    }
  });

  await page.route("**/rest/v1/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const resource = url.pathname.slice("/rest/v1/".length);

    if (request.method() === "OPTIONS") {
      await fulfillEmpty(route, 204);
      return;
    }

    if (resource.startsWith("rpc/")) {
      const rpcName = resource.slice("rpc/".length);
      const params = toDbRow(request.postDataJSON()) ?? {};
      if (rpcName === "get_my_groups") {
        await fulfillJson(route, 200, groupRows);
      } else if (rpcName === "app_group_busy") {
        await fulfillJson(route, 200, []);
      } else if (rpcName === "get_my_group_busy_sharing") {
        await fulfillJson(route, 200, true);
      } else if (rpcName === "set_my_group_busy_sharing") {
        await fulfillJson(route, 200, params.enabled === true);
      } else if (rpcName === "get_group_invite") {
        await fulfillJson(route, 200, "E2E-INVITE");
      } else if (rpcName === "app_remove_group") {
        await fulfillJson(route, 200, true);
      } else if (rpcName === "join_group_by_invite") {
        await fulfillJson(route, 200, "weekend");
      } else {
        await fulfillJson(route, 501, { message: `Unhandled E2E RPC: ${rpcName}` });
      }
      return;
    }

    const tables: Record<string, DbRow[]> = {
      categories,
      events,
      groups,
      group_members: groupMembers,
      app_group_events: groupEvents,
      app_member_colors: memberColors,
    };
    const rows = tables[resource];
    if (!rows) {
      await fulfillJson(route, 501, { message: `Unhandled E2E table: ${resource}` });
      return;
    }

    const matchesFilters = (row: DbRow) => [...url.searchParams.entries()].every(([key, value]) => {
      if (!value.startsWith("eq.")) return true;
      const expected = value.slice(3);
      if (key.endsWith("_at") && typeof row[key] === "string") {
        return Date.parse(row[key] as string) === Date.parse(expected);
      }
      return row[key] === expected;
    });

    if (request.method() === "GET") {
      await fulfillJson(route, 200, rows.filter(matchesFilters));
      return;
    }

    if (request.method() === "POST" || request.method() === "PUT") {
      const inserted: DbRow[] = toDbRows(request.postDataJSON()).map((row) => ({
        ...row,
        id: typeof row.id === "string" ? row.id : `e2e-${resource}-${nextId++}`,
      }));
      rows.push(...inserted);

      if (resource === "groups") {
        for (const group of inserted) {
          groupRows.push({
            group_id: group.id ?? "",
            group_name: group.name ?? "",
            member_id: user.id,
            member_name: "測試使用者",
          });
        }
      }

      if (request.headers().prefer?.includes("return=representation")) {
        await fulfillRows(route, 201, inserted);
      } else {
        await fulfillEmpty(route, 201);
      }
      return;
    }

    if (request.method() === "PATCH") {
      const update = toDbRow(request.postDataJSON()) ?? {};
      const matched = rows.filter(matchesFilters);
      for (const row of matched) Object.assign(row, update);
      if (request.headers().prefer?.includes("return=representation")) {
        await fulfillRows(route, 200, matched);
      } else {
        await fulfillEmpty(route, 204);
      }
      return;
    }

    if (request.method() === "DELETE") {
      const matched = rows.filter(matchesFilters);
      const remaining = rows.filter((row) => !matchesFilters(row));
      rows.splice(0, rows.length, ...remaining);
      if (request.headers().prefer?.includes("return=representation")) {
        await fulfillJson(route, 200, matched);
      } else {
        await fulfillEmpty(route, 204);
      }
      return;
    }

    await fulfillJson(route, 501, { message: `Unhandled E2E method: ${request.method()}` });
  });

  await page.goto("/login");
  await page.getByLabel("電子郵件").fill("planner@example.com");
  await page.locator("#password").fill("password123");
  await page.getByRole("button", { name: "登入", exact: true }).click();
  await expect(page).toHaveURL(new URL("/", baseURL).toString());
  await expect(page.getByRole("button", { name: "新增行程" })).toBeVisible();
  await expect(page.locator(".category-option").filter({ hasText: "學習" })).toBeVisible();
  await expect(page.getByRole("button", { name: /小組模式\s*2/ })).toBeVisible();
}
