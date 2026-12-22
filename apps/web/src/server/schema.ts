import { COLORS, type Recurrence } from "@gmt/core";
import { integer, sqliteTable, text, index } from "drizzle-orm/sqlite-core";

export const tasks = sqliteTable(
  "tasks",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    links: text("links", { mode: "json" }).$type<string[]>().notNull(),
    images: text("images", { mode: "json" }).$type<string[]>().notNull(),
    priority: integer("priority").notNull(),
    difficulty: text("difficulty", { enum: ["easy", "medium", "hard"] }).notNull(),
    estimateMin: integer("estimate_min").notNull(),
    status: text("status", { enum: ["pending", "done", "archived"] }).notNull(),
    origin: text("origin").notNull().default("manual"),
    date: text("date"),
    startMin: integer("start_min"),
    endMin: integer("end_min"),
    startedAt: text("started_at"),
    completedAt: text("completed_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    // Added after the first release: each has a default, so the previous version can still insert.
    allDay: integer("all_day", { mode: "boolean" }).notNull().default(false),
    endDate: text("end_date"),
    recurrence: text("recurrence", { mode: "json" }).$type<Recurrence>(),
    location: text("location").notNull().default(""),
    reminders: text("reminders", { mode: "json" }).$type<number[]>().notNull().default([]),
    color: text("color", { enum: COLORS }),
    pinned: integer("pinned", { mode: "boolean" }).notNull().default(false),
    labels: text("labels", { mode: "json" }).$type<string[]>().notNull().default([]),
    checklist: text("checklist", { mode: "json" }).$type<{ text: string; done: boolean }[]>().notNull().default([]),
    projectId: text("project_id"),
    parentId: text("parent_id"),
    blockedBy: text("blocked_by", { mode: "json" }).$type<string[]>().notNull().default([]),
    trashedAt: text("trashed_at"),
  },
  (t) => [index("tasks_date_idx").on(t.date), index("tasks_status_idx").on(t.status)],
);

/** XP is kept apart from tasks so deleting a finished task never takes points away. */
export const completions = sqliteTable("completions", {
  taskId: text("task_id").primaryKey(),
  xp: integer("xp").notNull(),
  date: text("date").notNull(),
});

export const history = sqliteTable(
  "history",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    taskId: text("task_id").notNull(),
    action: text("action").notNull(),
    at: text("at").notNull(),
  },
  (t) => [index("history_task_idx").on(t.taskId)],
);

export const apiTokens = sqliteTable("api_tokens", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  hash: text("hash").notNull().unique(),
  createdAt: text("created_at").notNull(),
  lastUsedAt: text("last_used_at"),
});

export const oauthClients = sqliteTable("oauth_clients", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  redirectUris: text("redirect_uris", { mode: "json" }).$type<string[]>().notNull(),
  createdAt: text("created_at").notNull(),
});

export const oauthCodes = sqliteTable("oauth_codes", {
  hash: text("hash").primaryKey(),
  clientId: text("client_id").notNull(),
  redirectUri: text("redirect_uri").notNull(),
  challenge: text("challenge").notNull(),
  expiresAt: text("expires_at").notNull(),
});

/** One row per authorized connection. Only hashes of the tokens are kept. */
export const oauthGrants = sqliteTable("oauth_grants", {
  id: text("id").primaryKey(),
  clientId: text("client_id").notNull(),
  name: text("name").notNull(),
  accessHash: text("access_hash").notNull().unique(),
  accessExpiresAt: text("access_expires_at").notNull(),
  refreshHash: text("refresh_hash").notNull().unique(),
  refreshExpiresAt: text("refresh_expires_at").notNull(),
  createdAt: text("created_at").notNull(),
  lastUsedAt: text("last_used_at"),
});

export const projects = sqliteTable("projects", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  color: text("color", { enum: COLORS }),
  createdAt: text("created_at").notNull(),
});
