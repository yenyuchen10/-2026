import { NextResponse } from "next/server";
import { z } from "zod";
import { McpServer } from "@/lib/mcp/server";
import type { JsonRpcId, JsonRpcRequest } from "@/lib/mcp/types";

const mcpBodySchema = z.object({
  jsonrpc: z.unknown().optional(),
  id: z.unknown().optional(),
  method: z.unknown().optional(),
  params: z.unknown().optional(),
}).passthrough();
const jsonRpcIdSchema = z.union([z.string(), z.number(), z.null()]);

function jsonRpcError(id: JsonRpcId, code: number, message: string, status = 200) {
  return NextResponse.json(
    { jsonrpc: "2.0", id, error: { code, message } },
    { status },
  );
}

function createDemoMcpServer() {
  const server = new McpServer({ name: "riri-demo-mcp", version: "1.0.0" });

  server.registerTool(
    {
      name: "get_weather_brief",
      description: "查詢台灣主要城市天氣簡報與外出排程建議。",
      inputSchema: {
        type: "object",
        properties: {
          city: { type: "string", description: "城市名稱，例如：台北、台中、高雄" },
        },
        required: ["city"],
      },
    },
    (args) => {
      const city = String(args.city ?? "台北").trim() || "台北";
      const presets: Record<string, string> = {
        台北: "多雲時晴，22°C～26°C，降雨機率 20%，適合安排戶外散步或咖啡廳閱讀。",
        新北: "多雲，21°C～25°C，微風舒適，適合下午外出活動。",
        台中: "晴朗穩定，23°C～28°C，紫外線中等，適合戶外運動與通勤。",
        高雄: "晴時多雲，25°C～30°C，午後較暖，建議戶外行程排在傍晚。",
      };
      const summary = presets[city] ?? `${city}目前晴時多雲，氣溫 22°C～27°C，適合一般室內外行程安排。`;
      return {
        content: [{ type: "text", text: `${city}天氣簡報：${summary}` }],
        structuredContent: { city, summary },
      };
    },
  );

  server.registerTool(
    {
      name: "suggest_pomodoro_plan",
      description: "依專注總分鐘數產生番茄鐘專注與休息節奏建議。",
      inputSchema: {
        type: "object",
        properties: {
          minutes: { type: "number", description: "總專注時間（分鐘），預設 90" },
          topic: { type: "string", description: "學習或工作主題" },
        },
      },
    },
    (args) => {
      const minutes = Math.max(25, Number(args.minutes ?? 90) || 90);
      const topic = String(args.topic ?? "專注任務").trim() || "專注任務";
      const rounds = Math.max(1, Math.round(minutes / 30));
      const text = `「${topic}」建議分為 ${rounds} 個番茄鐘循環（每輪 25 分鐘專注 + 5 分鐘伸展休息），第 4 輪後安排 15 分鐘長休息。`;
      return {
        content: [{ type: "text", text }],
        structuredContent: { topic, minutes, rounds },
      };
    },
  );

  server.registerTool(
    {
      name: "break_down_task",
      description: "把大型任務拆解為 3～4 個可執行的子步驟。",
      inputSchema: {
        type: "object",
        properties: {
          goal: { type: "string", description: "想拆解的目標或作業名稱" },
        },
        required: ["goal"],
      },
    },
    (args) => {
      const goal = String(args.goal ?? "期末專題").trim() || "期末專題";
      const steps = [
        `1. 盤點「${goal}」的核心需求與繳交期限（30 分鐘）`,
        `2. 完成初版架構或資料整理（60 分鐘）`,
        `3. 實作主要內容與自我檢查（60 分鐘）`,
        `4. 最終潤飾與預留緩衝時間（30 分鐘）`,
      ];
      return {
        content: [{ type: "text", text: steps.join("\n") }],
        structuredContent: { goal, steps },
      };
    },
  );

  return server;
}

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch (error) {
    return jsonRpcError(
      null,
      -32700,
      error instanceof Error ? error.message : "Parse error",
      400,
    );
  }

  const parsed = mcpBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonRpcError(null, -32600, "Invalid Request");
  }

  const { jsonrpc, method, params } = parsed.data;
  const parsedId =
    parsed.data.id === undefined ? undefined : jsonRpcIdSchema.safeParse(parsed.data.id);
  const responseId = parsedId?.success ? parsedId.data : null;
  if ((parsedId && !parsedId.success) || jsonrpc !== "2.0" || typeof method !== "string") {
    return jsonRpcError(responseId, -32600, "Invalid Request");
  }

  const requestId = parsed.data.id === undefined ? undefined : (parsed.data.id as JsonRpcId);
  const rpc = {
    jsonrpc: "2.0",
    ...(requestId === undefined ? {} : { id: requestId }),
    method,
    ...(params === undefined ? {} : { params }),
  } as JsonRpcRequest;

  try {
    const server = createDemoMcpServer();
    const response = await server.handleJsonRpc(rpc, {});
    return NextResponse.json(response);
  } catch (error) {
    return jsonRpcError(
      responseId,
      -32700,
      error instanceof Error ? error.message : "Parse error",
      400,
    );
  }
}
