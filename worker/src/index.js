import { createClient } from "@supabase/supabase-js";
import { createRemoteJWKSet, jwtVerify } from "jose";

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", ...headers } });

function corsHeaders(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowed = env.ALLOWED_ORIGIN || "";
  if (origin && origin !== allowed) return null;
  return {
    "Access-Control-Allow-Origin": allowed || origin,
    "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS",
    "Access-Control-Allow-Headers": "Authorization,Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}
async function authenticate(request, env) {
  const auth = request.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) throw new Error("Sign in required.");
  const token = auth.slice(7);
  const projectUrl = env.SUPABASE_URL;
  if (!projectUrl || !env.SUPABASE_SERVICE_ROLE_KEY || !env.SUPABASE_JWT_ISSUER) {
    throw new Error("Server configuration is incomplete.");
  }
  const project = new URL(projectUrl);
  const jwks = createRemoteJWKSet(new URL(`${project.origin}/auth/v1/.well-known/jwks.json`));
  const { payload } = await jwtVerify(token, jwks, {
    issuer: env.SUPABASE_JWT_ISSUER,
    audience: "authenticated"
  });
  if (!payload.sub) throw new Error("Invalid access token.");
  const db = createClient(projectUrl, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  return { userId: payload.sub, db };
}
async function membership(db, userId, orgId, allowedRoles = ["owner","admin","member"]) {
  const { data, error } = await db.from("memberships")
    .select("organization_id, role")
    .eq("organization_id", orgId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error || !data || !allowedRoles.includes(data.role)) throw new Error("You do not have access to this workspace.");
  return data;
}
async function audit(db, userId, orgId, action, metadata = {}) {
  await db.from("audit_logs").insert({
    organization_id: orgId, actor_user_id: userId, action, metadata
  });
}
async function handle(request, env) {
  const cors = corsHeaders(request, env);
  if (!cors) return json({error:"Origin not allowed."}, 403);
  if (request.method === "OPTIONS") return new Response(null, {status:204, headers:cors});
  const url = new URL(request.url);
  try {
    if (url.pathname === "/api/health" && request.method === "GET") return json({ok:true, service:"NEXORA API"}, 200, cors);
    const { userId, db } = await authenticate(request, env);

    if (url.pathname === "/api/workspaces" && request.method === "GET") {
      const { data: memberships, error } = await db.from("memberships")
        .select("role, organizations(id,name,workspace_type,created_at)")
        .eq("user_id", userId);
      if (error) throw new Error("Could not load workspaces.");
      const workspaces = (memberships || []).map(m => ({...m.organizations, role:m.role})).filter(Boolean);
      return json({workspaces}, 200, cors);
    }

    if (url.pathname === "/api/workspaces" && request.method === "POST") {
      const body = await request.json();
      const name = String(body.name || "").trim().slice(0,80);
      const type = body.type;
      if (!name || !["personal","organization"].includes(type)) return json({error:"Valid name and workspace type are required."}, 400, cors);
      const { data: org, error: orgError } = await db.from("organizations")
        .insert({name, workspace_type:type, created_by:userId}).select("id,name,workspace_type,created_at").single();
      if (orgError) throw new Error("Could not create workspace.");
      const { error: memberError } = await db.from("memberships")
        .insert({organization_id:org.id,user_id:userId,role:"owner"});
      if (memberError) {
        await db.from("organizations").delete().eq("id", org.id);
        throw new Error("Could not assign workspace owner.");
      }
      await audit(db,userId,org.id,"workspace.created",{workspace_type:type});
      return json({workspace:{...org,role:"owner"}}, 201, cors);
    }

    if (url.pathname === "/api/tasks" && request.method === "GET") {
      const orgId = url.searchParams.get("org_id");
      if (!orgId) return json({error:"org_id is required."},400,cors);
      await membership(db,userId,orgId);
      const { data, error } = await db.from("tasks").select("id,title,status,created_at")
        .eq("organization_id",orgId).order("created_at",{ascending:false}).limit(100);
      if (error) throw new Error("Could not load tasks.");
      return json({tasks:data || []},200,cors);
    }

    if (url.pathname === "/api/tasks" && request.method === "POST") {
      const body = await request.json();
      const orgId = String(body.org_id || "");
      const title = String(body.title || "").trim();
      if (!orgId || !title || title.length > 160) return json({error:"Workspace and task title (1–160 characters) are required."},400,cors);
      await membership(db,userId,orgId);
      const { data, error } = await db.from("tasks").insert({
        organization_id:orgId,title,created_by:userId,status:"open"
      }).select("id,title,status,created_at").single();
      if (error) throw new Error("Could not create task.");
      await audit(db,userId,orgId,"task.created",{task_id:data.id});
      return json({task:data},201,cors);
    }

    const taskMatch = url.pathname.match(/^\/api\/tasks\/([0-9a-f-]+)$/i);
    if (taskMatch && request.method === "PATCH") {
      const body = await request.json();
      const orgId = String(body.org_id || "");
      if (body.status !== "completed" || !orgId) return json({error:"Only task completion is supported."},400,cors);
      await membership(db,userId,orgId);
      const { data, error } = await db.from("tasks").update({status:"completed",completed_at:new Date().toISOString()})
        .eq("id",taskMatch[1]).eq("organization_id",orgId).select("id,title,status,created_at").maybeSingle();
      if (error || !data) throw new Error("Task not found or could not be completed.");
      await audit(db,userId,orgId,"task.completed",{task_id:data.id});
      return json({task:data},200,cors);
    }

    return json({error:"Route not found."},404,cors);
  } catch (error) {
    const message = error?.message || "Unexpected server error.";
    const status = /sign in|access to this workspace|token/i.test(message) ? 401 : 400;
    return json({error:message},status,cors);
  }
}
export default { fetch: handle };
