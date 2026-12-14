import { createClient } from "@/lib/supabase/client";
import { loadLocalExternalMcpServers, saveLocalExternalMcpServers } from "./external";
import type { ExternalMcpServerConfig } from "./types";

type SupabaseMcpRow = {
  id: string;
  user_id?: string;
  name: string;
  url: string;
  transport: "http" | "sse";
  headers: Record<string, string> | null;
  enabled: boolean;
  require_confirmation: boolean;
  created_at: string;
  updated_at: string;
};

function rowToConfig(row: SupabaseMcpRow): ExternalMcpServerConfig {
  return {
    id: row.id,
    name: row.name,
    url: row.url,
    transport: row.transport === "sse" ? "sse" : "http",
    headers: row.headers ?? undefined,
    enabled: row.enabled,
    requireConfirmation: row.require_confirmation,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function loadExternalMcpServers(): Promise<{
  servers: ExternalMcpServerConfig[];
  storage: "supabase" | "local";
}> {
  const localServers = loadLocalExternalMcpServers();
  try {
    const supabase = createClient();
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      return { servers: localServers, storage: "local" };
    }

    const { data, error } = await supabase
      .from("mcp_servers")
      .select("id,name,url,transport,headers,enabled,require_confirmation,created_at,updated_at")
      .order("created_at", { ascending: true });

    if (error || !data) {
      return { servers: localServers, storage: "local" };
    }

    const synced = (data as SupabaseMcpRow[]).map(rowToConfig);
    if (synced.length === 0 && localServers.length > 0) {
      return { servers: localServers, storage: "local" };
    }
    saveLocalExternalMcpServers(synced);
    return { servers: synced, storage: "supabase" };
  } catch {
    return { servers: localServers, storage: "local" };
  }
}

export async function upsertExternalMcpServer(
  server: ExternalMcpServerConfig,
  currentList: ExternalMcpServerConfig[],
): Promise<{ servers: ExternalMcpServerConfig[]; storage: "supabase" | "local" }> {
  const exists = currentList.some((item) => item.id === server.id);
  const nextList = exists
    ? currentList.map((item) => (item.id === server.id ? server : item))
    : [...currentList, server];
  saveLocalExternalMcpServers(nextList);

  try {
    const supabase = createClient();
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      return { servers: nextList, storage: "local" };
    }

    const { error } = await supabase.from("mcp_servers").upsert({
      id: server.id,
      user_id: userData.user.id,
      name: server.name,
      url: server.url,
      transport: server.transport,
      headers: server.headers ?? {},
      enabled: server.enabled,
      require_confirmation: server.requireConfirmation,
      updated_at: server.updatedAt,
    });

    if (error) {
      return { servers: nextList, storage: "local" };
    }
    return { servers: nextList, storage: "supabase" };
  } catch {
    return { servers: nextList, storage: "local" };
  }
}

export async function removeExternalMcpServer(
  serverId: string,
  currentList: ExternalMcpServerConfig[],
): Promise<{ servers: ExternalMcpServerConfig[]; storage: "supabase" | "local" }> {
  const nextList = currentList.filter((item) => item.id !== serverId);
  saveLocalExternalMcpServers(nextList);

  try {
    const supabase = createClient();
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      return { servers: nextList, storage: "local" };
    }

    const { error } = await supabase.from("mcp_servers").delete().eq("id", serverId);
    if (error) {
      return { servers: nextList, storage: "local" };
    }
    return { servers: nextList, storage: "supabase" };
  } catch {
    return { servers: nextList, storage: "local" };
  }
}
