import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();

type State = ApiResponse<typeof api, "getState">;
type Entry = State["entries"][number];
type Profile = State["profile"];

const COMPONENTS = [
  { key: "window", label: "窗户", sub: "天气 · 日历", x: 34, y: 27 },
  { key: "desk", label: "电脑书桌", sub: "工作 · 创作 · 空间", x: 51, y: 66 },
  { key: "bookshelf", label: "书架", sub: "阅读 · 学习", x: 71, y: 34 },
  { key: "wardrobe", label: "衣柜", sub: "购物 · 穿搭", x: 90, y: 40 },
  { key: "sofa", label: "沙发电视", sub: "影音 · 娱乐", x: 19, y: 82 },
  { key: "fridge", label: "冰箱厨房", sub: "美食 · 外卖", x: 22, y: 62 },
  { key: "door", label: "大门", sub: "出行 · 地图", x: 10, y: 50 },
  { key: "bed", label: "床头", sub: "休息 · 健康", x: 83, y: 82 },
  { key: "plant", label: "绿植角", sub: "生活服务", x: 40, y: 86 },
] as const;
type CompKey = (typeof COMPONENTS)[number]["key"];
const compLabel = (k: string) => COMPONENTS.find((c) => c.key === k)?.label ?? k;
const COLORS = ["#c75b39", "#7a9b76", "#5b7fa6", "#c46a8a", "#d99a3d", "#8a6bb8", "#4f8a8b", "#b07d4f"];

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export function App() {
  const queryClient = useQueryClient();
  const state = useQuery({ queryKey: ["state"], queryFn: () => api.getState({}) });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });
  const [selected, setSelected] = useState<CompKey>("desk");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<string>("all");
  const [editing, setEditing] = useState<Entry | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [notice, setNotice] = useState("");
  const [importText, setImportText] = useState("");
  const now = useClock();
  const hour = now.getHours();
  const isNight = hour < 6 || hour >= 19;

  const recordClick = useMutation({ mutationFn: (id: number) => api.recordClick({ id }), onSettled: invalidate, onError: () => {} });
  const togglePin = useMutation({ mutationFn: (e: Entry) => api.togglePin({ id: e.id, pinned: !e.pinned }), onSettled: invalidate, onError: () => setNotice("操作失败，请重试。") });
  const deleteEntry = useMutation({ mutationFn: (id: number) => api.deleteEntry({ id }), onSuccess: () => setNotice("入口已删除。"), onSettled: invalidate, onError: () => setNotice("删除失败，请重试。") });
  const loadExamples = useMutation({ mutationFn: () => api.loadExamples({}), onSuccess: (r) => setNotice(r.added ? `已载入 ${r.added} 个示例入口，编辑换成你的链接即可。` : "示例入口已经在房间里了。"), onSettled: invalidate, onError: () => setNotice("载入示例失败，请重试。") });
  const clearExamples = useMutation({ mutationFn: () => api.clearExamples({}), onSuccess: () => setNotice("示例入口已清空，你自己的入口不受影响。"), onSettled: invalidate, onError: () => setNotice("清空失败，请重试。") });
  const importMut = useMutation({ mutationFn: () => api.importEntries({ text: importText }), onSuccess: (r) => { setNotice(`导入完成：新增 ${r.added} 个${r.skipped ? `，跳过 ${r.skipped} 行` : ""}。`); setImportText(""); }, onSettled: invalidate, onError: () => setNotice("导入失败，请检查格式后重试。") });

  const entries = useMemo(() => state.data?.entries ?? [], [state.data]);
  const profile = state.data?.profile;
  const pinned = entries.filter((e) => e.pinned);
  const selectedEntries = entries.filter((e) => e.component === selected);
  const filtered = entries.filter((e) =>
    (filter === "all" || e.component === filter) &&
    (!search.trim() || `${e.title}${e.category}${e.note}${e.url}`.toLowerCase().includes(search.trim().toLowerCase())));
  const totalClicks = entries.reduce((s, e) => s + e.clicks, 0);
  const hasExamples = entries.some((e) => e.isExample);

  const openEntry = (e: Entry) => {
    recordClick.mutate(e.id);
    window.open(e.url, "_blank", "noopener,noreferrer");
  };
  const startAdd = (comp?: CompKey) => { setEditing(null); if (comp) setSelected(comp); setShowForm(true); };
  const startEdit = (e: Entry) => { setEditing(e); setShowForm(true); };

  const copyList = async () => {
    const text = entries.map((e) => `${e.title}|${e.url}|${compLabel(e.component)}|${e.category}`).join("\n");
    try { await navigator.clipboard.writeText(text); setNotice("入口清单已复制，可粘贴到别处备份或导入。"); }
    catch { setNotice("复制失败，请用下方导出 JSON。"); }
  };
  const exportJson = () => {
    const blob = new Blob([JSON.stringify(entries, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "箱庭导航入口.json"; a.click();
    URL.revokeObjectURL(url);
  };

  const weekdays = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  const timeStr = `${String(hour).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}`;

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto max-w-5xl px-4 pb-16">
        {/* 头部：时钟天气 */}
        <header className="flex flex-wrap items-end justify-between gap-3 pt-5 pb-4">
          <div>
            <h1 className="font-display text-3xl font-bold">{profile?.roomName ?? "我的小房间"}</h1>
            <p className="mt-1 text-sm text-[var(--dim)]">
              {profile?.nickname ? `${profile.nickname} · ` : ""}{profile?.motto || "点房间里的部件，直达你的常用入口"}
            </p>
          </div>
          <div className="text-right">
            <div className="font-display text-4xl font-bold tabular-nums" aria-label={`当前时间 ${timeStr}`}>{timeStr}</div>
            <button type="button" onClick={() => setSelected("window")} aria-label="查看窗户天气入口"
              className="mt-1 rounded-full bg-[var(--surface)] border border-[var(--border)] px-3 py-1 text-sm">
              {now.getMonth() + 1}月{now.getDate()}日 {weekdays[now.getDay()]} · {profile?.city ? `${profile.city} ` : ""}窗外{profile?.weatherText ?? "晴"}{profile?.temp ? ` ${profile.temp}` : ""}（手动）{isNight ? "· 夜晚" : "· 白天"}
            </button>
          </div>
        </header>

        {state.isPending && <p className="py-16 text-center text-[var(--dim)]">正在打开房间…</p>}
        {state.error && <p className="py-16 text-center">房间打开失败，请刷新重试。</p>}

        {state.data && profile && (
          <>
            {/* 房间场景 */}
            <section aria-label="房间场景" className="relative overflow-hidden rounded-3xl border-4 border-[#8a5a3b] shadow-lg">
              <RoomScene isNight={isNight} weatherText={profile.weatherText} />
              {COMPONENTS.map((c) => {
                const count = entries.filter((e) => e.component === c.key).length;
                const active = selected === c.key;
                return (
                  <button key={c.key} type="button" onClick={() => setSelected(c.key)}
                    aria-label={`打开${c.label}入口，共 ${count} 个`}
                    aria-pressed={active}
                    className="absolute -translate-x-1/2 -translate-y-1/2 group"
                    style={{ left: `${c.x}%`, top: `${c.y}%` }}>
                    <span className={`flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-1 text-[11px] sm:px-2.5 sm:text-xs font-semibold shadow-md border transition ${active ? "bg-[var(--accent)] text-white border-transparent scale-110" : "bg-white/90 text-[#3d2b1f] border-black/10"}`}>
                      <span className={`hot-dot inline-block h-2 w-2 rounded-full ${active ? "bg-white" : "bg-[var(--accent)]"}`} />
                      {c.label}
                      {count > 0 && <span className={`rounded-full px-1.5 text-[11px] ${active ? "bg-white/25" : "bg-[#f3e7d7]"}`}>{count}</span>}
                    </span>
                  </button>
                );
              })}
            </section>
            <p className="mt-2 text-center text-xs text-[var(--dim)]">点任意部件查看它的入口 · 场景随时间切换白天 / 夜晚</p>

            {/* 选中部件面板 */}
            <section aria-label={`${compLabel(selected)}入口`} className="mt-5 rounded-3xl bg-[var(--surface)] border border-[var(--border)] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-xl font-bold">
                  {compLabel(selected)}
                  <span className="ml-2 text-sm font-normal text-[var(--dim)]">{COMPONENTS.find((c) => c.key === selected)?.sub}</span>
                </h2>
                <button type="button" onClick={() => startAdd(selected)} className="rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--on-accent)]">
                  ＋ 给{compLabel(selected)}加入口
                </button>
              </div>
              {selected === "window" && <WeatherEditor key={`${profile.weatherText}-${profile.temp}-${profile.city}`} profile={profile} onSaved={() => { invalidate(); setNotice("天气已更新，窗外景色跟着变。"); }} />}
              {selectedEntries.length === 0 ? (
                <div className="mt-4 rounded-2xl border border-dashed border-[var(--border)] p-6 text-center text-sm text-[var(--dim)]">
                  {compLabel(selected)}还没有入口。把你常用的链接或空间地址挂到这里，下次点一下就到。
                </div>
              ) : (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {selectedEntries.map((e) => (
                    <EntryCard key={e.id} entry={e} onOpen={() => openEntry(e)} onEdit={() => startEdit(e)}
                      onPin={() => togglePin.mutate(e)} onDelete={() => deleteEntry.mutate(e.id)} />
                  ))}
                </div>
              )}
            </section>

            {/* 常用菜单 */}
            <section aria-label="常用菜单" className="mt-8">
              <div className="flex items-end justify-between">
                <h2 className="font-display text-2xl font-bold">常用菜单</h2>
                <span className="text-sm text-[var(--dim)]">固定 {pinned.length} 个 · 累计打开 {totalClicks} 次</span>
              </div>
              {pinned.length === 0 ? (
                <p className="mt-3 rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-5 text-sm text-[var(--dim)]">
                  还没有固定的入口。在任意入口上点「固定」，它就会出现在这个一键菜单里。
                </p>
              ) : (
                <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
                  {pinned.map((e) => (
                    <button key={e.id} type="button" onClick={() => openEntry(e)} aria-label={`打开常用入口 ${e.title}`}
                      className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-3 text-center shadow-sm active:scale-95 transition">
                      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl text-lg font-bold text-white" style={{ background: e.color }}>
                        {e.title.replace("[示例] ", "").slice(0, 1)}
                      </span>
                      <span className="mt-2 block truncate text-sm font-medium">{e.title.replace("[示例] ", "")}</span>
                      <span className="block text-xs text-[var(--dim)]">{compLabel(e.component)}{e.clicks ? ` · ${e.clicks}次` : ""}</span>
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* 全部入口 */}
            <section aria-label="全部入口" className="mt-10">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <h2 className="font-display text-2xl font-bold">全部入口 <span className="text-base font-normal text-[var(--dim)]">共 {entries.length} 个</span></h2>
                <button type="button" onClick={() => startAdd()} className="rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--on-accent)]">＋ 新增入口</button>
              </div>
              <div className="mt-3 flex flex-col gap-3">
                <input aria-label="搜索入口" value={search} onChange={(ev) => setSearch(ev.target.value)}
                  placeholder="搜索标题、分类、备注或链接…" className="w-full rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm outline-none focus:border-[var(--accent)]" />
                <div className="flex flex-wrap gap-2" role="group" aria-label="按部件筛选">
                  <FilterChip label="全部" active={filter === "all"} onClick={() => setFilter("all")} />
                  {COMPONENTS.map((c) => (
                    <FilterChip key={c.key} label={`${c.label} ${entries.filter((e) => e.component === c.key).length}`}
                      active={filter === c.key} onClick={() => setFilter(c.key)} />
                  ))}
                </div>
              </div>
              {entries.length === 0 ? (
                <div className="mt-4 rounded-3xl bg-[var(--surface)] border border-dashed border-[var(--border)] p-8 text-center">
                  <p className="font-display text-lg font-bold">房间还空着</p>
                  <p className="mt-2 text-sm text-[var(--dim)]">先载入示例看看每个部件能放什么，或直接新增你的第一个入口。</p>
                  <div className="mt-4 flex justify-center gap-3">
                    <button type="button" onClick={() => loadExamples.mutate()} disabled={loadExamples.isPending} className="rounded-full bg-[var(--accent)] px-5 py-2.5 font-semibold text-[var(--on-accent)]">载入示例入口</button>
                    <button type="button" onClick={() => startAdd()} className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-5 py-2.5 font-semibold">新增入口</button>
                  </div>
                </div>
              ) : filtered.length === 0 ? (
                <p className="mt-4 rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-6 text-center text-sm text-[var(--dim)]">没有符合条件的入口，换个关键词试试。</p>
              ) : (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {filtered.map((e) => (
                    <EntryCard key={e.id} entry={e} showComponent onOpen={() => openEntry(e)} onEdit={() => startEdit(e)}
                      onPin={() => togglePin.mutate(e)} onDelete={() => deleteEntry.mutate(e.id)} />
                  ))}
                </div>
              )}
            </section>

            {/* 资料与工具 */}
            <section aria-label="房间资料与工具" className="mt-10 grid gap-4 md:grid-cols-2">
              <div className="rounded-3xl bg-[var(--surface)] border border-[var(--border)] p-5">
                <h2 className="font-display text-xl font-bold">我的房间资料</h2>
                <ProfileForm key={String(profile.onboarded)} profile={profile} onSaved={() => { invalidate(); setNotice("房间资料已保存。"); }} />
                <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--border)] pt-4">
                  <button type="button" onClick={() => loadExamples.mutate()} className="rounded-full border border-[var(--border)] px-4 py-2 text-sm font-medium">载入示例入口</button>
                  {hasExamples && (
                    <button type="button" onClick={() => clearExamples.mutate()} className="rounded-full border border-red-300 px-4 py-2 text-sm font-medium text-red-600">一键清空示例</button>
                  )}
                </div>
              </div>
              <div className="rounded-3xl bg-[var(--surface)] border border-[var(--border)] p-5">
                <h2 className="font-display text-xl font-bold">备份与导入</h2>
                <p className="mt-1 text-sm text-[var(--dim)]">复制清单或导出 JSON 备份；导入时每行一条：标题|链接|部件（部件可写电脑/书架/衣柜等，也可省略）。</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" onClick={copyList} disabled={entries.length === 0} className="rounded-full border border-[var(--border)] px-4 py-2 text-sm font-medium disabled:opacity-40">复制入口清单</button>
                  <button type="button" onClick={exportJson} disabled={entries.length === 0} className="rounded-full border border-[var(--border)] px-4 py-2 text-sm font-medium disabled:opacity-40">导出 JSON</button>
                </div>
                <label className="mt-4 block text-sm font-medium" htmlFor="import-box">粘贴导入</label>
                <textarea {...FIELDS.importEntries.text} id="import-box" value={importText} onChange={(ev) => setImportText(ev.target.value)} rows={4}
                  placeholder={"我的空间|https://example.com|电脑\n阅读收藏|https://example.com|书架"}
                  className="mt-1 w-full rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]" />
                <button type="button" disabled={!importText.trim() || importMut.isPending} onClick={() => importMut.mutate()}
                  className="mt-2 rounded-full bg-[var(--accent)] px-5 py-2 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-40">
                  {importMut.isPending ? "导入中…" : "导入这些入口"}
                </button>
              </div>
            </section>

            {notice && <p role="status" className="mt-6 rounded-2xl bg-[var(--surface)] border border-[var(--border)] px-4 py-3 text-sm">{notice}</p>}
          </>
        )}
      </main>

      {showForm && (
        <EntryForm editing={editing} defaultComponent={selected}
          onClose={() => setShowForm(false)}
          onSaved={() => { setShowForm(false); invalidate(); setNotice(editing ? "入口已更新。" : "新入口已挂到房间里。"); }} />
      )}
      {profile && !profile.onboarded && (
        <Onboarding profile={profile}
          onDone={() => { invalidate(); setNotice("欢迎来到你的小房间，点部件开始逛吧。"); }}
          onLoadExamples={async () => { await loadExamples.mutateAsync(); }} />
      )}
    </div>
  );
}

function FilterChip({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className={`rounded-full px-3.5 py-1.5 text-sm font-medium border ${active ? "bg-[var(--text)] text-[var(--bg)] border-transparent" : "bg-[var(--surface)] border-[var(--border)]"}`}>
      {label}
    </button>
  );
}

function EntryCard({ entry, showComponent, onOpen, onEdit, onPin, onDelete }: {
  entry: Entry; showComponent?: boolean;
  onOpen: () => void; onEdit: () => void; onPin: () => void; onDelete: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  return (
    <article className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
      <div className="flex items-start gap-3">
        <button type="button" onClick={onOpen} aria-label={`打开入口 ${entry.title}`}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-lg font-bold text-white" style={{ background: entry.color }}>
          {entry.title.replace("[示例] ", "").slice(0, 1)}
        </button>
        <div className="min-w-0 flex-1">
          <button type="button" onClick={onOpen} className="block max-w-full truncate text-left font-semibold" aria-label={`打开 ${entry.title}`}>
            {entry.title} <span aria-hidden className="text-[var(--accent)]">↗</span>
          </button>
          <p className="truncate text-xs text-[var(--dim)]">{entry.url}</p>
          <p className="mt-1 flex flex-wrap gap-1.5 text-xs">
            {showComponent && <span className="rounded-full bg-[var(--surface)] border border-[var(--border)] px-2 py-0.5">{compLabel(entry.component)}</span>}
            {entry.category && <span className="rounded-full bg-[var(--surface)] border border-[var(--border)] px-2 py-0.5">{entry.category}</span>}
            {entry.clicks > 0 && <span className="rounded-full bg-[var(--surface)] border border-[var(--border)] px-2 py-0.5">打开 {entry.clicks} 次</span>}
          </p>
          {entry.note && <p className="mt-1.5 text-sm text-[var(--dim)]">{entry.note}</p>}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2 text-sm">
        <button type="button" onClick={onPin} aria-pressed={entry.pinned} className={`rounded-full px-3 py-1.5 font-medium border ${entry.pinned ? "bg-[var(--accent)] text-[var(--on-accent)] border-transparent" : "border-[var(--border)] bg-[var(--surface)]"}`}>
          {entry.pinned ? "已固定到常用" : "固定到常用"}
        </button>
        <button type="button" onClick={onEdit} className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 font-medium">编辑</button>
        {confirming ? (
          <>
            <button type="button" onClick={onDelete} className="rounded-full bg-red-600 px-3 py-1.5 font-medium text-white">确认删除</button>
            <button type="button" onClick={() => setConfirming(false)} className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 font-medium">取消</button>
          </>
        ) : (
          <button type="button" onClick={() => setConfirming(true)} className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 font-medium text-red-600">删除</button>
        )}
      </div>
    </article>
  );
}

function EntryForm({ editing, defaultComponent, onClose, onSaved }: {
  editing: Entry | null; defaultComponent: CompKey; onClose: () => void; onSaved: () => void;
}) {
  const [title, setTitle] = useState(editing?.title.replace("[示例] ", "") ?? "");
  const [url, setUrl] = useState(editing && !editing.isExample ? editing.url : "");
  const [component, setComponent] = useState<string>(editing?.component ?? defaultComponent);
  const [category, setCategory] = useState(editing?.category ?? "");
  const [note, setNote] = useState(editing?.note ?? "");
  const [color, setColor] = useState(editing?.color ?? COLORS[0]!);
  const [pinned, setPinned] = useState(editing?.pinned ?? false);
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: async () => {
      const payload = { title: title.trim(), url: url.trim(), component: component as CompKey, category, note, color, pinned };
      return editing ? await api.updateEntry({ id: editing.id, ...payload }) : await api.addEntry(payload);
    },
    onSuccess: onSaved,
    onError: () => setError("保存失败，请检查链接后重试。"),
  });
  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    if (!title.trim()) { setError("请填写入口名称。"); return; }
    if (!url.trim()) { setError("请填写链接地址，例如 example.com 或完整的 https:// 链接。"); return; }
    setError(""); save.mutate();
  };
  const inputCls = "mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-sm outline-none focus:border-[var(--accent)]";
  return (
    <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4" role="dialog" aria-modal="true" aria-label={editing ? "编辑入口" : "新增入口"}>
      <form onSubmit={submit} className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[var(--surface)] p-5 pb-safe">
        <h2 className="font-display text-2xl font-bold">{editing ? "编辑入口" : "新增入口"}</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">把常用网站、自己的空间或应用链接挂到房间部件上。</p>
        <label className="mt-4 block text-sm font-medium">入口名称
          <input {...FIELDS.addEntry.title} aria-label="入口名称" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例如：我的创作空间" className={inputCls} />
        </label>
        <label className="mt-3 block text-sm font-medium">链接地址
          <input {...FIELDS.addEntry.url} aria-label="链接地址" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…（不写 https:// 也可以）" className={inputCls} />
        </label>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="block text-sm font-medium">挂到哪个部件
            <select aria-label="挂到哪个部件" value={component} onChange={(e) => setComponent(e.target.value)} className={inputCls}>
              {COMPONENTS.map((c) => <option key={c.key} value={c.key}>{c.label}（{c.sub}）</option>)}
            </select>
          </label>
          <label className="block text-sm font-medium">分类（可选）
            <input {...FIELDS.addEntry.category} aria-label="分类" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="工作 / 阅读…" className={inputCls} />
          </label>
        </div>
        <label className="mt-3 block text-sm font-medium">备注（可选）
          <input {...FIELDS.addEntry.note} aria-label="备注" value={note} onChange={(e) => setNote(e.target.value)} placeholder="一句话说明这个入口" className={inputCls} />
        </label>
        <div className="mt-4">
          <span className="text-sm font-medium">图标颜色</span>
          <div className="mt-2 flex flex-wrap gap-2">
            {COLORS.map((c) => (
              <button key={c} type="button" onClick={() => setColor(c)} aria-label={`选择颜色 ${c}`} aria-pressed={color === c}
                className={`h-9 w-9 rounded-full ${color === c ? "ring-2 ring-offset-2 ring-[var(--text)]" : ""}`} style={{ background: c }} />
            ))}
          </div>
        </div>
        <label className="mt-4 flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} className="h-5 w-5 accent-[#c75b39]" />
          固定到常用菜单
        </label>
        {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
        <div className="mt-5 flex gap-3">
          <button type="submit" disabled={save.isPending} className="flex-1 rounded-full bg-[var(--accent)] py-3 font-semibold text-[var(--on-accent)] disabled:opacity-50">
            {save.isPending ? "保存中…" : editing ? "保存修改" : "挂到房间里"}
          </button>
          <button type="button" onClick={onClose} className="rounded-full border border-[var(--border)] px-6 py-3 font-semibold">取消</button>
        </div>
      </form>
    </div>
  );
}

function ProfileForm({ profile, onSaved }: { profile: Profile; onSaved: () => void }) {
  const [nickname, setNickname] = useState(profile.nickname);
  const [roomName, setRoomName] = useState(profile.roomName);
  const [city, setCity] = useState(profile.city);
  const [motto, setMotto] = useState(profile.motto);
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.saveProfile({ nickname, roomName, city, weatherText: profile.weatherText, temp: profile.temp, motto, onboarded: true }),
    onSuccess: onSaved, onError: () => setError("保存失败，请重试。"),
  });
  const inputCls = "mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-sm outline-none focus:border-[var(--accent)]";
  return (
    <form className="mt-3" onSubmit={(ev) => { ev.preventDefault(); if (!roomName.trim()) { setError("房间名不能为空。"); return; } setError(""); save.mutate(); }}>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-medium">你的昵称
          <input {...FIELDS.saveProfile.nickname} aria-label="你的昵称" value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="例如：小林" className={inputCls} />
        </label>
        <label className="block text-sm font-medium">房间名
          <input {...FIELDS.saveProfile.roomName} aria-label="房间名" value={roomName} onChange={(e) => setRoomName(e.target.value)} placeholder="例如：小林的箱庭" className={inputCls} />
        </label>
      </div>
      <label className="mt-3 block text-sm font-medium">所在城市（显示在天气旁）
        <input {...FIELDS.saveProfile.city} aria-label="所在城市" value={city} onChange={(e) => setCity(e.target.value)} placeholder="例如：上海" className={inputCls} />
      </label>
      <label className="mt-3 block text-sm font-medium">房间标语（一句话）
        <input {...FIELDS.saveProfile.motto} aria-label="房间标语" value={motto} onChange={(e) => setMotto(e.target.value)} placeholder="例如：所有常用入口，都在这间小屋里" className={inputCls} />
      </label>
      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
      <button type="submit" disabled={save.isPending} className="mt-4 rounded-full bg-[var(--accent)] px-6 py-2.5 font-semibold text-[var(--on-accent)] disabled:opacity-50">
        {save.isPending ? "保存中…" : "保存资料"}
      </button>
    </form>
  );
}

function WeatherEditor({ profile, onSaved }: { profile: Profile; onSaved: () => void }) {
  const [weatherText, setWeatherText] = useState(profile.weatherText);
  const [temp, setTemp] = useState(profile.temp);
  const save = useMutation({
    mutationFn: () => api.saveProfile({ nickname: profile.nickname, roomName: profile.roomName, city: profile.city, weatherText, temp, motto: profile.motto, onboarded: profile.onboarded }),
    onSuccess: onSaved, onError: () => {},
  });
  const options = ["晴", "多云", "阴", "小雨", "大雨", "雷阵雨", "雪", "雾"];
  return (
    <div className="mt-4 rounded-2xl bg-[var(--bg)] border border-[var(--border)] p-3.5">
      <p className="text-sm font-medium">窗外天气（手动填写，窗景会跟着变）</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((o) => (
          <button key={o} type="button" onClick={() => setWeatherText(o)} aria-pressed={weatherText === o}
            className={`rounded-full px-3.5 py-1.5 text-sm font-medium border ${weatherText === o ? "bg-[#5b9bd5] text-white border-transparent" : "bg-[var(--surface)] border-[var(--border)]"}`}>{o}</button>
        ))}
        <input {...FIELDS.saveProfile.temp} aria-label="温度" value={temp} onChange={(e) => setTemp(e.target.value)} placeholder="如 18°"
          className="w-24 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm outline-none" />
        <button type="button" onClick={() => save.mutate()} disabled={save.isPending}
          className="rounded-full bg-[var(--accent)] px-4 py-1.5 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50">
          {save.isPending ? "保存中…" : "更新天气"}
        </button>
      </div>
    </div>
  );
}

function Onboarding({ profile, onDone, onLoadExamples }: { profile: Profile; onDone: () => void; onLoadExamples: () => Promise<void> }) {
  const [nickname, setNickname] = useState("");
  const [roomName, setRoomName] = useState("");
  const [city, setCity] = useState("");
  const [motto, setMotto] = useState("");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: async (withExamples: boolean) => {
      await api.saveProfile({
        nickname, roomName: roomName.trim() || "我的小房间", city,
        weatherText: profile.weatherText, temp: profile.temp, motto, onboarded: true,
      });
      if (withExamples) await onLoadExamples();
    },
    onSuccess: onDone, onError: () => setError("保存失败，请重试。"),
  });
  const inputCls = "mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-sm outline-none focus:border-[var(--accent)]";
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 sm:p-4" role="dialog" aria-modal="true" aria-label="欢迎来到箱庭导航中控">
      <div className="max-h-[94vh] w-full max-w-lg overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[var(--surface)] p-6 pb-safe">
        <p className="text-sm text-[var(--dim)]">欢迎来到</p>
        <h2 className="font-display mt-1 text-3xl font-bold">箱庭导航中控</h2>
        <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
          一间属于你的小房间：点电脑去工作空间、点书架去阅读、点衣柜去购物、点大门去出行。把常用链接和自己的空间入口挂到部件上，常用菜单一键直达，窗外还有时钟与天气。先花半分钟填你的信息，之后随时能在「我的房间资料」里改。
        </p>
        <label className="mt-4 block text-sm font-medium">你的昵称
          <input {...FIELDS.saveProfile.nickname} aria-label="你的昵称" value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="例如：小林" className={inputCls} />
        </label>
        <label className="mt-3 block text-sm font-medium">给房间起个名
          <input {...FIELDS.saveProfile.roomName} aria-label="房间名" value={roomName} onChange={(e) => setRoomName(e.target.value)} placeholder="例如：小林的箱庭" className={inputCls} />
        </label>
        <label className="mt-3 block text-sm font-medium">所在城市（可选，显示在天气旁）
          <input {...FIELDS.saveProfile.city} aria-label="所在城市" value={city} onChange={(e) => setCity(e.target.value)} placeholder="例如：上海" className={inputCls} />
        </label>
        <label className="mt-3 block text-sm font-medium">房间标语（一句话，可选）
          <input {...FIELDS.saveProfile.motto} aria-label="房间标语" value={motto} onChange={(e) => setMotto(e.target.value)} placeholder="例如：所有常用入口，都在这间小屋里" className={inputCls} />
        </label>
        {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
        <div className="mt-5 flex flex-wrap gap-3">
          <button type="button" disabled={save.isPending} onClick={() => save.mutate(false)}
            className="rounded-full bg-[var(--accent)] px-6 py-3 font-semibold text-[var(--on-accent)] disabled:opacity-50">保存并开始</button>
          <button type="button" disabled={save.isPending} onClick={() => save.mutate(true)}
            className="rounded-full border border-[var(--border)] px-6 py-3 font-semibold disabled:opacity-50">载入示例入口看看</button>
          <button type="button" disabled={save.isPending} onClick={() => save.mutate(false)}
            className="rounded-full px-4 py-3 font-medium text-[var(--dim)] disabled:opacity-50">先逛逛，跳过</button>
        </div>
        <p className="mt-4 text-xs leading-relaxed text-[var(--dim)]">示例入口都标着[示例]，看懂用法后可在页面下方一键清空，不影响你自己的入口。你的数据只存在你自己的空间里。</p>
      </div>
    </div>
  );
}

function RoomScene({ isNight, weatherText }: { isNight: boolean; weatherText: string }) {
  const rainy = weatherText.includes("雨");
  const snowy = weatherText.includes("雪");
  const cloudy = weatherText.includes("云") || weatherText.includes("阴") || weatherText.includes("雾");
  return (
    <svg viewBox="0 0 800 600" className="block h-auto w-full" role="img" aria-label={isNight ? "夜晚的房间场景" : "白天的房间场景"}>
      {/* 墙与地板 */}
      <rect x="0" y="0" width="800" height="430" fill={isNight ? "#3a3f5c" : "#f7e3c3"} />
      <rect x="0" y="430" width="800" height="170" fill={isNight ? "#5a4030" : "#c98d5a"} />
      {[460, 495, 530, 565].map((y) => <line key={y} x1="0" y1={y} x2="800" y2={y} stroke={isNight ? "#4a3428" : "#b57a48"} strokeWidth="3" />)}
      <ellipse cx="400" cy="530" rx="230" ry="42" fill={isNight ? "#6b4a5a" : "#e8b4a0"} opacity="0.85" />
      <ellipse cx="400" cy="530" rx="170" ry="30" fill={isNight ? "#7d5a6b" : "#f2cdbd"} opacity="0.9" />
      {/* 大门 */}
      <g>
        <rect x="28" y="170" width="104" height="300" rx="8" fill="#8a5a3b" />
        <rect x="42" y="188" width="76" height="110" rx="6" fill="#a06a42" />
        <rect x="42" y="318" width="76" height="130" rx="6" fill="#a06a42" />
        <circle cx="118" cy="325" r="7" fill="#e8c15a" />
        <rect x="52" y="140" width="56" height="22" rx="6" fill="#7a9b76" />
      </g>
      {/* 冰箱 */}
      <g>
        <rect x="148" y="285" width="78" height="190" rx="10" fill={isNight ? "#9fb3c8" : "#dcebf5"} stroke="#8fa9bd" strokeWidth="3" />
        <line x1="148" y1="350" x2="226" y2="350" stroke="#8fa9bd" strokeWidth="3" />
        <rect x="212" y="305" width="6" height="32" rx="3" fill="#8fa9bd" />
        <rect x="212" y="365" width="6" height="42" rx="3" fill="#8fa9bd" />
        <circle cx="175" cy="318" r="9" fill="#e07a52" /><circle cx="198" cy="330" r="7" fill="#7a9b76" />
      </g>
      {/* 窗户 */}
      <g>
        <rect x="185" y="55" width="235" height="215" rx="12" fill={isNight ? "#1d2a4a" : rainy || cloudy ? "#b8c9d4" : "#aee2f5"} stroke="#8a5a3b" strokeWidth="10" />
        <line x1="302" y1="55" x2="302" y2="270" stroke="#8a5a3b" strokeWidth="8" />
        <line x1="185" y1="162" x2="420" y2="162" stroke="#8a5a3b" strokeWidth="8" />
        {isNight ? (
          <>
            <circle cx="360" cy="105" r="26" fill="#f5e6b8" /><circle cx="348" cy="98" r="22" fill="#1d2a4a" />
            {[[220, 90], [260, 130], [230, 200], [370, 210], [330, 235], [255, 240]].map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r="3" fill="#fff7d6" />
            ))}
          </>
        ) : cloudy || rainy ? (
          <>
            <ellipse cx="270" cy="110" rx="55" ry="26" fill="#eef3f6" /><ellipse cx="340" cy="95" rx="48" ry="24" fill="#e2ebf0" />
          </>
        ) : (
          <>
            <circle cx="355" cy="105" r="30" fill="#ffd95e" />
            <ellipse cx="255" cy="215" rx="52" ry="20" fill="#ffffff" opacity="0.9" />
            <path d="M185 270 Q260 215 330 255 T420 245 V270 Z" fill="#8fc98a" />
          </>
        )}
        {rainy && [215, 250, 285, 330, 365, 395].map((x, i) => (
          <line key={i} x1={x} y1={180 + (i % 3) * 22} x2={x - 8} y2={212 + (i % 3) * 22} stroke="#5b9bd5" strokeWidth="4" strokeLinecap="round" />
        ))}
        {snowy && [[220, 190], [270, 220], [330, 195], [380, 230], [300, 250]].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="5" fill="#ffffff" />
        ))}
        <path d="M175 45 h34 v235 q-17 14 -34 0 Z" fill="#c46a8a" opacity="0.9" />
        <path d="M430 45 h-34 v235 q17 14 34 0 Z" fill="#c46a8a" opacity="0.9" />
      </g>
      {/* 挂画与吊灯 */}
      <rect x="452" y="80" width="66" height="84" rx="6" fill="#fffaf2" stroke="#8a5a3b" strokeWidth="5" />
      <circle cx="485" cy="112" r="15" fill="#e07a52" /><path d="M460 155 Q485 128 510 155 Z" fill="#7a9b76" />
      <line x1="400" y1="0" x2="400" y2="42" stroke="#8a5a3b" strokeWidth="4" />
      <path d="M368 72 L400 38 L432 72 Z" fill="#e8c15a" />
      {isNight && <circle cx="400" cy="82" r="34" fill="#ffd95e" opacity="0.35" />}
      {/* 书架 */}
      <g>
        <rect x="538" y="75" width="112" height="275" rx="6" fill="#8a5a3b" />
        {[140, 205, 270].map((y) => <rect key={y} x="546" y={y} width="96" height="8" fill="#6f4529" />)}
        {[
          ["#c75b39", 552, 96], ["#5b7fa6", 572, 90], ["#7a9b76", 592, 100], ["#d99a3d", 612, 94],
          ["#8a6bb8", 552, 162], ["#c46a8a", 574, 156], ["#4f8a8b", 596, 166], ["#b07d4f", 616, 160],
          ["#5b9bd5", 552, 228], ["#e07a52", 574, 222], ["#7a9b76", 596, 232], ["#c75b39", 616, 226],
        ].map(([fill, x, y], i) => <rect key={i} x={x as number} y={y as number} width="16" height="44" rx="3" fill={fill as string} />)}
        <rect x="560" y="292" width="68" height="44" rx="5" fill="#a06a42" />
      </g>
      {/* 衣柜 */}
      <g>
        <rect x="662" y="65" width="118" height="320" rx="8" fill="#a06a42" />
        <line x1="721" y1="65" x2="721" y2="385" stroke="#7d5230" strokeWidth="5" />
        <rect x="674" y="82" width="36" height="120" rx="5" fill="#b57a48" />
        <rect x="732" y="82" width="36" height="120" rx="5" fill="#b57a48" />
        <circle cx="712" cy="235" r="6" fill="#e8c15a" /><circle cx="730" cy="235" r="6" fill="#e8c15a" />
        <path d="M690 300 l14 -26 l14 26 v52 h-28 Z" fill="#c46a8a" />
        <path d="M738 300 l14 -26 l14 26 v52 h-28 Z" fill="#5b7fa6" />
      </g>
      {/* 书桌电脑 */}
      <g>
        <rect x="318" y="300" width="150" height="92" rx="8" fill="#2e4057" />
        <rect x="328" y="310" width="130" height="72" rx="5" fill={isNight ? "#7fb3d9" : "#bfe6f7"} />
        <rect x="340" y="322" width="70" height="10" rx="5" fill="#ffffff" opacity="0.85" />
        <rect x="340" y="340" width="105" height="8" rx="4" fill="#ffffff" opacity="0.6" />
        <rect x="340" y="355" width="88" height="8" rx="4" fill="#ffffff" opacity="0.6" />
        <rect x="382" y="392" width="22" height="22" fill="#2e4057" />
        <rect x="285" y="414" width="230" height="16" rx="6" fill="#8a5a3b" />
        <rect x="300" y="430" width="14" height="62" fill="#6f4529" /><rect x="486" y="430" width="14" height="62" fill="#6f4529" />
        <rect x="348" y="398" width="92" height="12" rx="5" fill="#e8ddcb" />
        <circle cx="492" cy="392" r="13" fill="#c75b39" /><rect x="488" y="402" width="8" height="12" fill="#a34a2e" />
        <rect x="368" y="448" width="58" height="14" rx="7" fill="#5b7fa6" />
        <rect x="390" y="462" width="12" height="34" fill="#41597a" />
      </g>
      {/* 绿植 */}
      <g>
        <path d="M318 545 h52 l-8 48 h-36 Z" fill="#c75b39" />
        {[[344, 500], [318, 518], [370, 518], [330, 485], [360, 488]].map(([x, y], i) => (
          <ellipse key={i} cx={x} cy={y} rx="14" ry="26" fill={i % 2 ? "#5f8a5c" : "#7a9b76"} transform={`rotate(${i * 18 - 36} ${x} ${y})`} />
        ))}
      </g>
      {/* 沙发电视 */}
      <g>
        <rect x="52" y="440" width="205" height="58" rx="20" fill="#7a9b76" />
        <rect x="40" y="478" width="229" height="62" rx="20" fill="#68855f" />
        <rect x="66" y="488" width="82" height="40" rx="12" fill="#86a87f" />
        <rect x="158" y="488" width="82" height="40" rx="12" fill="#86a87f" />
        <rect x="92" y="452" width="42" height="36" rx="10" fill="#e8c15a" />
        <rect x="180" y="452" width="42" height="36" rx="10" fill="#c46a8a" />
      </g>
      {/* 床 */}
      <g>
        <rect x="578" y="440" width="202" height="34" rx="10" fill="#8a5a3b" />
        <rect x="578" y="468" width="202" height="66" rx="14" fill="#f2e4d5" />
        <path d="M578 496 h202 v24 a14 14 0 0 1 -14 14 h-174 a14 14 0 0 1 -14 -14 Z" fill="#c46a8a" />
        <rect x="592" y="452" width="62" height="30" rx="12" fill="#ffffff" />
        <circle cx="720" cy="505" r="17" fill="#e8c15a" />
        <circle cx="714" cy="500" r="3" fill="#3d2b1f" /><circle cx="727" cy="500" r="3" fill="#3d2b1f" />
      </g>
      {/* 小猫 */}
      <g>
        <ellipse cx="505" cy="552" rx="30" ry="16" fill={isNight ? "#8a7360" : "#e8a87c"} />
        <circle cx="533" cy="540" r="15" fill={isNight ? "#8a7360" : "#e8a87c"} />
        <path d="M522 530 l-4 -12 l12 7 Z M540 529 l4 -12 l9 10 Z" fill={isNight ? "#8a7360" : "#e8a87c"} />
        <circle cx="529" cy="539" r="2.4" fill="#3d2b1f" /><circle cx="540" cy="539" r="2.4" fill="#3d2b1f" />
        <path d="M478 548 q-22 -6 -18 -26" stroke={isNight ? "#8a7360" : "#e8a87c"} strokeWidth="8" fill="none" strokeLinecap="round" />
      </g>
    </svg>
  );
}
