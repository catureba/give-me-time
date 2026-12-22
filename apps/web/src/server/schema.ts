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
