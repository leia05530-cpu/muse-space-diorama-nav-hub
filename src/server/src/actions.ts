import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { asc, desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const COMPONENTS = ["window", "desk", "bookshelf", "wardrobe", "sofa", "fridge", "door", "bed", "plant"] as const;
const componentEnum = z.enum(COMPONENTS);

const entryOut = z.object({
  id: z.number(), title: z.string(), url: z.string(), component: z.string(),
  category: z.string(), note: z.string(), color: z.string(),
  pinned: z.boolean(), isExample: z.boolean(), clicks: z.number(),
});
const profileOut = z.object({
  nickname: z.string(), roomName: z.string(), city: z.string(),
  weatherText: z.string(), temp: z.string(), motto: z.string(), onboarded: z.boolean(),
});

function normalizeUrl(raw: string): string {
  const t = raw.trim();
  if (/^https?:\/\//i.test(t)) return t;
  return `https://${t}`;
}

async function ensureProfile(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.profile).limit(1);
  if (rows[0]) return rows[0];
  const [row] = await db.insert(schema.profile).values({ id: 1 }).returning();
  return row!;
}

const EXAMPLES: Array<{ title: string; component: string; category: string; note: string; color: string; pinned: number }> = [
  { title: "[示例] 工作台入口", component: "desk", category: "工作", note: "把链接改成你常用的工作台 / 空间地址", color: "#c75b39", pinned: 1 },
  { title: "[示例] 创作空间", component: "desk", category: "创作", note: "点电脑就能直达，编辑换成你的空间链接", color: "#7a9b76", pinned: 1 },
  { title: "[示例] 阅读收藏", component: "bookshelf", category: "阅读", note: "书架放文章、文档、电子书入口", color: "#b07d4f", pinned: 0 },
  { title: "[示例] 学习课程", component: "bookshelf", category: "学习", note: "课程与教程都收在书架上", color: "#5b7fa6", pinned: 1 },
  { title: "[示例] 购物清单", component: "wardrobe", category: "购物", note: "衣柜放购物与穿搭灵感", color: "#c46a8a", pinned: 0 },
  { title: "[示例] 追剧影音", component: "sofa", category: "影音", note: "沙发电视区放视频与音乐", color: "#8a6bb8", pinned: 1 },
  { title: "[示例] 外卖美食", component: "fridge", category: "美食", note: "冰箱放外卖、菜谱、买菜入口", color: "#d99a3d", pinned: 0 },
  { title: "[示例] 出行地图", component: "door", category: "出行", note: "大门放地图、打车、旅行入口", color: "#4f8a8b", pinned: 0 },
  { title: "[示例] 睡前放松", component: "bed", category: "休息", note: "床头放冥想、白噪音、健康记录", color: "#6b7fa3", pinned: 0 },
  { title: "[示例] 生活服务", component: "plant", category: "生活", note: "绿植角放缴费、快递等生活服务", color: "#7a9b76", pinned: 0 },
  { title: "[示例] 天气预报", component: "window", category: "天气", note: "窗户放天气与日历入口", color: "#5b9bd5", pinned: 0 },
];

export const Actions = {
  getState: defineAction({
    description: "读取房间资料与全部导航入口。",
    request: z.object({}),
    response: z.object({ profile: profileOut, entries: z.array(entryOut) }),
    async handler(ctx) {
      const p = await ensureProfile(ctx);
      const rows = await ctx.db<typeof schema>().select().from(schema.navEntries)
        .orderBy(desc(schema.navEntries.pinned), desc(schema.navEntries.clicks), asc(schema.navEntries.id));
      return {
        profile: {
          nickname: p.nickname, roomName: p.roomName, city: p.city,
          weatherText: p.weatherText, temp: p.temp, motto: p.motto, onboarded: p.onboarded === 1,
        },
        entries: rows.map((r) => ({
          id: r.id, title: r.title, url: r.url, component: r.component, category: r.category,
          note: r.note, color: r.color, pinned: r.pinned === 1, isExample: r.isExample === 1, clicks: r.clicks,
        })),
      };
    },
  }),

  saveProfile: defineAction({
    description: "保存房间资料、天气与首次引导状态。",
    request: z.object({
      nickname: z.string().max(30), roomName: z.string().trim().min(1).max(30),
      city: z.string().max(30), weatherText: z.string().max(20), temp: z.string().max(12),
      motto: z.string().max(60), onboarded: z.boolean(),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      await ensureProfile(ctx);
      await ctx.db<typeof schema>().update(schema.profile).set({
        nickname: args.nickname.trim(), roomName: args.roomName.trim(), city: args.city.trim(),
        weatherText: args.weatherText.trim() || "晴", temp: args.temp.trim(),
        motto: args.motto.trim(), onboarded: args.onboarded ? 1 : 0,
      }).where(eq(schema.profile.id, 1));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  addEntry: defineAction({
    description: "新增一个导航入口并挂到房间部件上。",
    request: z.object({
      title: z.string().trim().min(1).max(60), url: z.string().trim().min(1).max(500),
      component: componentEnum, category: z.string().max(20), note: z.string().max(120),
      color: z.string().max(9), pinned: z.boolean(),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const [row] = await ctx.db<typeof schema>().insert(schema.navEntries).values({
        title: args.title.trim(), url: normalizeUrl(args.url), component: args.component,
        category: args.category.trim(), note: args.note.trim(), color: args.color,
        pinned: args.pinned ? 1 : 0,
      }).returning();
      ctx.invalidateQueries();
      return { id: row!.id };
    },
  }),

  updateEntry: defineAction({
    description: "编辑一个导航入口。",
    request: z.object({
      id: z.number(), title: z.string().trim().min(1).max(60), url: z.string().trim().min(1).max(500),
      component: componentEnum, category: z.string().max(20), note: z.string().max(120),
      color: z.string().max(9), pinned: z.boolean(),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      await ctx.db<typeof schema>().update(schema.navEntries).set({
        title: args.title.trim(), url: normalizeUrl(args.url), component: args.component,
        category: args.category.trim(), note: args.note.trim(), color: args.color,
        pinned: args.pinned ? 1 : 0, isExample: 0,
      }).where(eq(schema.navEntries.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteEntry: defineAction({
    description: "删除一个导航入口。",
    request: z.object({ id: z.number() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      await ctx.db<typeof schema>().delete(schema.navEntries).where(eq(schema.navEntries.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  togglePin: defineAction({
    description: "把入口固定到常用菜单或取消固定。",
    request: z.object({ id: z.number(), pinned: z.boolean() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      await ctx.db<typeof schema>().update(schema.navEntries)
        .set({ pinned: args.pinned ? 1 : 0 }).where(eq(schema.navEntries.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  recordClick: defineAction({
    description: "记录一次入口点击，用于常用排序。",
    request: z.object({ id: z.number() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.navEntries).where(eq(schema.navEntries.id, args.id)).limit(1);
      if (rows[0]) {
        await db.update(schema.navEntries).set({ clicks: rows[0].clicks + 1 })
          .where(eq(schema.navEntries.id, args.id));
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  loadExamples: defineAction({
    description: "载入标有[示例]的演示入口，可一键清空。",
    request: z.object({}),
    response: z.object({ added: z.number() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.navEntries).where(eq(schema.navEntries.isExample, 1));
      if (existing.length > 0) return { added: 0 };
      for (const e of EXAMPLES) {
        await db.insert(schema.navEntries).values({
          title: e.title, url: "https://example.com", component: e.component,
          category: e.category, note: e.note, color: e.color, pinned: e.pinned, isExample: 1,
        });
      }
      ctx.invalidateQueries();
      return { added: EXAMPLES.length };
    },
  }),

  clearExamples: defineAction({
    description: "清空全部[示例]入口，不影响用户自己的入口。",
    request: z.object({}),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx) {
      await ctx.db<typeof schema>().delete(schema.navEntries).where(eq(schema.navEntries.isExample, 1));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  importEntries: defineAction({
    description: "批量导入入口，每行 标题|链接|部件(可选)。",
    request: z.object({ text: z.string().min(1).max(20000) }),
    response: z.object({ added: z.number(), skipped: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      let added = 0; let skipped = 0;
      const compByLabel: Record<string, string> = {
        window: "window", desk: "desk", bookshelf: "bookshelf", wardrobe: "wardrobe",
        sofa: "sofa", fridge: "fridge", door: "door", bed: "bed", plant: "plant",
        "窗户": "window", "电脑": "desk", "书桌": "desk", "书架": "bookshelf", "衣柜": "wardrobe",
        "沙发": "sofa", "电视": "sofa", "冰箱": "fridge", "厨房": "fridge", "大门": "door",
        "床": "bed", "绿植": "plant", "阳台": "plant",
      };
      for (const line of args.text.split("\n")) {
        const parts = line.split(/[|\t]/).map((s) => s.trim());
        const [title, url, comp] = parts;
        if (!title || !url) { if (line.trim()) skipped++; continue; }
        await db.insert(schema.navEntries).values({
          title: title.slice(0, 60), url: normalizeUrl(url),
          component: (comp && compByLabel[comp]) || "desk",
          category: parts[3]?.slice(0, 20) ?? "",
        });
        added++;
      }
      ctx.invalidateQueries();
      return { added, skipped };
    },
  }),
} satisfies ActionsModule;
