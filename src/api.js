import { CONFIG, isApiConfigured } from "./config.js";
import { supabase } from "./supabase-client.js";

async function request(path, options = {}) {
  if (!isApiConfigured || !supabase) throw new Error("Secure API is not configured yet.");
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error("Please sign in first.");
  const response = await fetch(`${CONFIG.API_BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${session.access_token}`,
      ...(options.headers || {})
    }
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || `Request failed (${response.status})`);
  return payload;
}

export const api = {
  listWorkspaces: () => request("/api/workspaces"),
  createWorkspace: (body) => request("/api/workspaces", { method: "POST", body: JSON.stringify(body) }),
  listTasks: (orgId) => request(`/api/tasks?org_id=${encodeURIComponent(orgId)}`),
  createTask: (body) => request("/api/tasks", { method: "POST", body: JSON.stringify(body) }),
  completeTask: (id, orgId) => request(`/api/tasks/${encodeURIComponent(id)}`, {
    method: "PATCH", body: JSON.stringify({ org_id: orgId, status: "completed" })
  })
};
