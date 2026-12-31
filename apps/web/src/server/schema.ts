import { COLORS, ACTIVITIES, MEALS, OBJECTIVES, SEXES, type Birthday, type Recipe, type Recurrence, type Serving, type Synced } from "@gmt/core";
import { integer, sqliteTable, text, index, primaryKey, real } from "drizzle-orm/sqlite-core";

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
  /** May this connection read and change people? New connections start with it on. */
  people: integer("people", { mode: "boolean" }).notNull().default(false),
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
  people: integer("people", { mode: "boolean" }).notNull().default(false),
});

export const projects = sqliteTable("projects", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  color: text("color", { enum: COLORS }),
  createdAt: text("created_at").notNull(),
});

export const people = sqliteTable("people", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  nickname: text("nickname").notNull().default(""),
  photo: text("photo"),
  photos: text("photos", { mode: "json" }).$type<string[]>().notNull().default([]),
  emails: text("emails", { mode: "json" }).$type<string[]>().notNull(),
  phones: text("phones", { mode: "json" }).$type<string[]>().notNull(),
  birthday: text("birthday", { mode: "json" }).$type<Birthday>(),
  city: text("city").notNull().default(""),
  notes: text("notes").notNull().default(""),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const circles = sqliteTable("circles", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  color: text("color", { enum: COLORS }),
  description: text("description").notNull().default(""),
  places: text("places", { mode: "json" }).$type<string[]>().notNull(),
});

export const circleMembers = sqliteTable(
  "circle_members",
  {
    circleId: text("circle_id").notNull(),
    personId: text("person_id").notNull(),
    role: text("role").notNull().default(""),
  },
  (t) => [primaryKey({ columns: [t.circleId, t.personId] })],
);

export const relationships = sqliteTable("relationships", {
  id: text("id").primaryKey(),
  personId: text("person_id").notNull(),
  relatedId: text("related_id").notNull(),
  type: text("type").notNull(),
});

/** What the user said about suggested pairs. Each answer but "skip" is worth XP. */
export const connectionAnswers = sqliteTable("connection_answers", {
  /** Both ids in a fixed order, from `pairKey`. */
  pair: text("pair").primaryKey(),
  answer: text("answer", { enum: ["related", "none", "skip"] }).notNull(),
  at: text("at").notNull(),
});

/** The one Google account whose calendar is synced. The refresh token is encrypted. */
export const googleSync = sqliteTable("google_sync", {
  id: text("id").primaryKey(),
  refreshToken: text("refresh_token").notNull(),
  calendarId: text("calendar_id").notNull().default("primary"),
  direction: text("direction", { enum: ["off", "import", "export", "both"] }).notNull().default("off"),
  birthdays: integer("birthdays", { mode: "boolean" }).notNull().default(true),
  syncToken: text("sync_token"),
  lastSyncAt: text("last_sync_at"),
  lastReport: text("last_report"),
  lockedUntil: text("locked_until"),
});

/** Which event stands for which task or birthday, and what both looked like when last equal. */
export const googleLinks = sqliteTable(
  "google_links",
  {
    calendarId: text("calendar_id").notNull(),
    /** A task id, or `birthday:personId`. */
    key: text("key").notNull(),
    eventId: text("event_id").notNull(),
    /** Who created the pair: it decides what a one-way sync may delete. */
    owner: text("owner", { enum: ["gmt", "google"] }).notNull(),
    snapshot: text("snapshot", { mode: "json" }).$type<Synced | Record<string, unknown>>(),
    /** For an edited day of a Google series: the series event and the day it replaces. */
    seriesEventId: text("series_event_id"),
    day: text("day"),
  },
  (t) => [primaryKey({ columns: [t.calendarId, t.key] }), index("google_links_event_idx").on(t.calendarId, t.eventId)],
);

const nutrition = () => ({
  kcal: real("kcal"),
  protein: real("protein"),
  carbs: real("carbs"),
  fat: real("fat"),
  fiber: real("fiber"),
  sugar: real("sugar"),
  satFat: real("sat_fat"),
  sodium: real("sodium"),
});

/** Values per 100 g/ml. A recipe is a food that also keeps its ingredients. */
export const foods = sqliteTable("foods", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  brand: text("brand").notNull().default(""),
  unit: text("unit", { enum: ["g", "ml"] }).notNull(),
  servings: text("servings", { mode: "json" }).$type<Serving[]>().notNull(),
  aliases: text("aliases", { mode: "json" }).$type<string[]>().notNull(),
  source: text("source").notNull().default(""),
  recipe: text("recipe", { mode: "json" }).$type<Recipe>(),
  ...nutrition(),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

/** What was eaten, with the numbers of that moment. */
export const foodEntries = sqliteTable(
  "food_entries",
  {
    id: text("id").primaryKey(),
    date: text("date").notNull(),
    meal: text("meal", { enum: MEALS }).notNull(),
    foodId: text("food_id").notNull(),
    name: text("name").notNull(),
    unit: text("unit", { enum: ["g", "ml"] }).notNull(),
    amount: real("amount").notNull(),
    measure: text("measure").notNull(),
    note: text("note").notNull().default(""),
    ...nutrition(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("food_entries_date_idx").on(t.date)],
);

/** One weighing a day: saving the same day again corrects it. */
export const bodyWeights = sqliteTable("body_weights", {
  date: text("date").primaryKey(),
  kg: real("kg").notNull(),
});

const goalColumns = () => ({
  kcal: real("kcal"),
  protein: real("protein"),
  carbs: real("carbs"),
  fat: real("fat"),
  fiber: real("fiber"),
});

/** The goals from that day on, until the next change. */
export const goalHistory = sqliteTable("goal_history", { date: text("date").primaryKey(), ...goalColumns() });

/** What the calculator was last filled with. A single row, id 1. */
export const dietProfile = sqliteTable("diet_profile", {
  id: integer("id").primaryKey(),
  sex: text("sex", { enum: SEXES }).notNull(),
  birthYear: integer("birth_year").notNull(),
  heightCm: real("height_cm").notNull(),
  activity: text("activity", { enum: ACTIVITIES }).notNull(),
  objective: text("objective", { enum: OBJECTIVES }).notNull(),
});

/** Replaced by goalHistory. Kept so that nothing is dropped during a deploy. */
export const dietGoals = sqliteTable("diet_goals", {
  id: integer("id").primaryKey(),
  kcal: real("kcal"),
  protein: real("protein"),
  carbs: real("carbs"),
  fat: real("fat"),
  fiber: real("fiber"),
});
