"use strict";

const fs = require("node:fs");
const assert = require("node:assert/strict");

const app = fs.readFileSync("js/real-app.js", "utf8");
const css = fs.readFileSync("css/real.css", "utf8");
const workflow = fs.readFileSync(".github/workflows/web-checks.yml", "utf8");
const inviteMigration = fs.readFileSync("supabase/migrations/0007_invite_acceptance_idempotency.sql", "utf8");
const pollMigration = fs.readFileSync("supabase/migrations/0003_notifications_poll_results.sql", "utf8");
const realtimeMigration = fs.readFileSync("supabase/migrations/0005_enable_app_realtime.sql", "utf8");
const statusMigration = fs.readFileSync("supabase/migrations/0006_add_set_event_status_rpc.sql", "utf8");
const productionDelta = fs.readFileSync("supabase/migrations/20261227130000_eventvote_production_delta.sql", "utf8");
const creatorDeleteMigration = fs.readFileSync("supabase/migrations/20261227150000_event_creator_delete_policy.sql", "utf8");
const deleteApi = fs.readFileSync("api/delete-account.js", "utf8");

function section(source, start, end) {
  const from = source.indexOf(start);
  assert.notEqual(from, -1, `Missing source marker: ${start}`);
  const to = source.indexOf(end, from + start.length);
  assert.notEqual(to, -1, `Missing end marker: ${end}`);
  return source.slice(from, to);
}

// Dashboard visibility must not depend on an inner membership join.
const loadEvents = section(app, "async function loadEvents(){", "async function loadProfile(){");
assert.match(loadEvents, /from\(["']events["']\)/);
assert.match(loadEvents, /creator_id/);
assert.match(loadEvents, /event_members\(user_id,status,role,archived_at\)/);
assert.doesNotMatch(loadEvents, /event_members!inner/);
assert.doesNotMatch(loadEvents, /\.eq\(["']event_members\.(user_id|status)["']/);
assert.match(loadEvents, /events=data\|\|\[\]/);

// Mobile layout and EventVote branding regressions.
assert.match(css, /@media\s*\(max-width:\s*620px\)/);
assert.match(css, /--purple:#7655e8/);
assert.match(css, /\.sidebar\{background:rgba\(255,255,255,\.92\)/);
assert.match(css, /\.sidebar>\.brand img\{width:112px;height:112px/);
assert.match(css, /\.event-grid\{grid-template-columns:1fr\}/);
const shell = section(app, "function shell(", "function empty(");
assert.ok(shell.includes('<aside class="sidebar">\'+brand()'));
assert.match(shell, /navMark\(ico\)/);
assert.match(app, /function navMark\(name\)\{return .*icon\(name\).*\}/);
assert.match(app, /function brand\(\)\{return .*alt="EventVote".*\}/);
assert.match(app, /data-manage-event=/);
assert.match(app, /ev\.stopPropagation\(\);manageEvent/);

// Password recovery must initialize Supabase before routing.
const authView = section(app, "function authView(", "function eyeIcon(");
assert.match(authView, /mode==="reset"/);
assert.match(authView, /data-mode="reset"/);
assert.match(authView, /data-mode="new-password"/);
assert.match(authView, /name="confirm_password"/);
const boot = section(app, "async function boot(){", "function startApp()");
assert.ok(boot.indexOf("await window.EV_SUPABASE_READY") < boot.indexOf("if(recoveryMode)"));
assert.match(app, /resetPasswordForEmail\(email,\{redirectTo:location\.origin\+location\.pathname\}\)/);
assert.match(app, /recoveryMode=new URLSearchParams\(location\.search\)\.has\("recovery"\)\|\|location\.hash\.includes\("type=recovery"\)/);
assert.match(app, /d\.get\("confirm_password"\)/);

// The branch must execute the same checks on pushes.
assert.match(workflow, /chore\/release-migration-reconciliation/);

// Invitation redemption: repeat acceptance is idempotent and restores archived members.
assert.match(app, /rpc\(["']accept_event_invitation["']/);
assert.match(inviteMigration, /create or replace function public\.accept_event_invitation\(p_token_hash text\)/i);
assert.match(inviteMigration, /p_token_hash !~ '\^\[a-f0-9\]\{64\}\$'/);
assert.match(inviteMigration, /status = 'joined'[\s\S]*?set archived_at = null/i);
assert.match(inviteMigration, /where public\.event_members\.status in \('left','invited'\)/i);
assert.match(inviteMigration, /get diagnostics v_changed = row_count/i);
assert.match(inviteMigration, /if v_changed > 0 then[\s\S]*?uses_count = uses_count \+ 1/i);
assert.match(inviteMigration, /revoke all on function public\.accept_event_invitation\(text\) from public/i);

// Poll RPCs must enforce authentication and event-level authorization.
assert.match(pollMigration, /create or replace function public\.get_poll_results\(p_poll_id uuid\)/i);
assert.match(pollMigration, /auth\.uid\(\)/);
assert.match(pollMigration, /public\.is_event_member\(v_poll\.event_id\)/);
assert.match(pollMigration, /results_visible_before_close=false/);
assert.match(pollMigration, /create or replace function public\.close_event_poll\(p_poll_id uuid\)/i);
assert.match(pollMigration, /public\.is_event_organizer\(v_poll\.event_id\)/);
assert.match(pollMigration, /v_poll\.created_by is distinct from v_uid/);
assert.match(pollMigration, /revoke all on function public\.get_poll_results\(uuid\) from public/i);
assert.match(pollMigration, /revoke all on function public\.close_event_poll\(uuid\) from public/i);

// Realtime publication setup must be duplicate-safe and limited to app sync tables.
for (const table of ["events", "event_members", "event_plans", "polls", "poll_options", "poll_votes", "notifications"]) {
  assert.match(realtimeMigration, new RegExp(`'${table}'`));
}
assert.match(realtimeMigration, /not exists \([\s\S]*?pg_publication_tables[\s\S]*?tablename = t[\s\S]*?\)/);
assert.match(realtimeMigration, /alter publication supabase_realtime add table public\.%I/i);

// Status changes must run as invoker and check organizer membership.
assert.match(statusMigration, /create or replace function public\.set_event_status/i);
assert.match(statusMigration, /security invoker/i);
assert.match(statusMigration, /public\.is_event_organizer\(p_event_id\)/);
assert.match(statusMigration, /revoke all on function public\.set_event_status\(uuid, public\.event_status\) from public/i);

// The timestamped production delta is self-contained and fail-closed.
assert.match(productionDelta, /required table public\.% is missing/i);
assert.match(productionDelta, /create or replace function public\.get_poll_results\(p_poll_id uuid\)/i);
assert.match(productionDelta, /public\.is_event_member\(v_poll\.event_id\)/i);
assert.match(productionDelta, /Results hidden until poll closes/);
assert.match(productionDelta, /create or replace function public\.close_event_poll\(p_poll_id uuid\)/i);
assert.match(productionDelta, /public\.is_event_organizer\(v_poll\.event_id\)/i);
assert.match(productionDelta, /v_poll\.created_by is distinct from v_uid/);
assert.match(productionDelta, /create or replace function public\.set_event_status/i);
assert.match(productionDelta, /security invoker/i);
assert.match(productionDelta, /create or replace function public\.accept_event_invitation\(p_token_hash text\)/i);
assert.match(productionDelta, /set archived_at = null/i);
assert.match(productionDelta, /if v_changed > 0 then[\s\S]*?uses_count = uses_count \+ 1/i);
assert.match(productionDelta, /alter publication supabase_realtime add table public\.%I/i);
assert.match(productionDelta, /notify pgrst, 'reload schema'/i);

assert.match(deleteApi, /req\.method !== "POST"/);
assert.match(deleteApi, /SUPABASE_SERVICE_ROLE_KEY/);
assert.match(deleteApi, /admin\.auth\.getUser\(token\)/);
assert.match(deleteApi, /admin\.auth\.admin\.deleteUser\(uid\)/);
assert.doesNotMatch(fs.readFileSync("js/supabase-client.js", "utf8"), /SERVICE_ROLE|service_role/i);

console.log("EventVote regression checks passed.");
