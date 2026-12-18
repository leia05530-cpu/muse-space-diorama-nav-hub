import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const profile = sqliteTable("profile", {
  id: integer("id").primaryKey(),
  nickname: text("nickname").notNull().default(""),
  roomName: text("room_name").notNull().default("我的小房间"),
  city: text("city").notNull().default(""),
  weatherText: text("weather_text").notNull().default("晴"),
  temp: text("temp").notNull().default(""),
  motto: text("motto").notNull().default(""),
  onboarded: integer("onboarded").notNull().default(0),
});

export const navEntries = sqliteTable("nav_entries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  url: text("url").notNull(),
  component: text("component").notNull().default("desk"),
  category: text("category").notNull().default(""),
  note: text("note").notNull().default(""),
  color: text("color").notNull().default("#c75b39"),
  pinned: integer("pinned").notNull().default(0),
  isExample: integer("is_example").notNull().default(0),
  clicks: integer("clicks").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});
