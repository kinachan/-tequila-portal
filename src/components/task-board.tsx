"use client";

import { CalendarDays, ChevronDown, ExternalLink, ListChecks, MessageSquare, Pencil, Plus, Upload, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { request } from "@/lib/api";
import { todayInJst } from "@/lib/task-dates";
import { ALL_MEMBERS, TASK_CATEGORIES, TASK_STATUSES, memberLabel, type Task, type TaskCategory, type TaskInput, type TaskList, type TaskStatus } from "@/types/task";
import { TaskEditor } from "./task-editor";
import { TaskImportDialog } from "./task-import-dialog";
import { TaskNotesDialog } from "./task-notes-dialog";
import { taskStatus } from "./task-status";
import { useMemberId } from "./workspace";
import { JstDate } from "./jst-date";

type Filter = "all" | TaskStatus;
const filters = ["all", ...TASK_STATUSES] as const;

export function TaskBoard() {
  const memberId = useMemberId();
  const [data, setData] = useState<TaskList | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [category, setCategory] = useState<"all" | TaskCategory>("all");
  const [editor, setEditor] = useState<Task | "new" | "import" | null>(null);
  const [noteTaskId, setNoteTaskId] = useState<string | null>(null);
  const [pendingTask, setPendingTask] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    if (editor || noteTaskId || pendingTask) return;
    const controller = new AbortController();
    function refresh(reportError = false) {
      void request("/api/tasks", { signal: controller.signal, cache: "no-store" })
        .then((response) => response.json() as Promise<TaskList>)
        .then((result) => { if (!controller.signal.aborted) setData(result); })
        .catch(() => { if (reportError && !controller.signal.aborted) setError("タスクを読み込めませんでした。"); });
    }
    refresh(true);
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") refresh(); }, 10_000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [loadAttempt, editor, noteTaskId, pendingTask]);

  const tasks = data?.tasks ?? [];
  const members = new Map(data?.members.map((member) => [member.uid, memberLabel(member)]));
  const activeMembers = data?.members.filter((member) => !member.disabled) ?? [];
  const noteTask = noteTaskId ? tasks.find((task) => task.id === noteTaskId) : undefined;
  const categorized = tasks.filter((task) => category === "all" || (task.category ?? "other") === category);
  const visible = categorized.filter((task) => filter === "all" || task.status === filter);
  const today = todayInJst();

  async function save(input: Partial<TaskInput>, id?: string) {
    const response = await request(id ? `/api/tasks/${encodeURIComponent(id)}` : "/api/tasks", {
      method: id ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    const { task } = (await response.json()) as { task: Task };
    setData((current) => current && {
      ...current,
      tasks: id ? current.tasks.map((item) => item.id === id ? task : item) : [task, ...current.tasks],
    });
  }

  async function changeStatus(task: Task, status: TaskStatus) {
    setError("");
    setNotice("");
    setPendingTask(task.id);
    try {
      await save({ status }, task.id);
      setNotice("ステータスを更新しました。");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "ステータスを更新できませんでした。");
    } finally {
      setPendingTask(null);
    }
  }

  async function changeCheck(task: Task, checked: boolean) {
    setError("");
    setNotice("");
    setPendingTask(task.id);
    try {
      const response = await request(`/api/tasks/${encodeURIComponent(task.id)}/checks`, {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ memberId, checked }),
      });
      const { task: updated } = (await response.json()) as { task: Task };
      setData((current) => current && {
        ...current,
        tasks: current.tasks.flatMap((item) => item.id !== task.id ? [item] : updated.archived ? [] : [updated]),
      });
      setNotice(updated.archived ? "全員のチェックが完了し、一覧から外れました。" : "チェックを更新しました。");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "チェックを更新できませんでした。");
    } finally {
      setPendingTask(null);
    }
  }

  function openEditor(task: Task | "new" | "import") {
    setError("");
    setNotice("");
    setEditor(task);
  }

  const editedTask = typeof editor === "string" ? undefined : editor ?? undefined;

  return (
    <>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4 sm:mb-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-[2.5rem] sm:leading-tight">タスク管理</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted sm:text-[0.95rem]">ライブ準備やバンド運営のタスクを管理します。</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="button-secondary" disabled={!data || !!pendingTask} onClick={() => openEditor("import")}><Upload size={16} aria-hidden="true" />JSONをインポート</button>
          <button type="button" className="button-primary" disabled={!data || !!pendingTask} onClick={() => openEditor("new")}>
            <Plus size={18} aria-hidden="true" /> タスクを追加
          </button>
        </div>
      </div>

      {data && (
        <ul aria-label="ステータス別の件数" className="mb-7 grid grid-cols-3 gap-2 sm:mb-9 sm:gap-4">
          {TASK_STATUSES.map((status) => {
            const { label, icon: Icon, colors } = taskStatus[status];
            const count = categorized.filter((task) => task.status === status).length;
            return (
              <li key={status} className="rounded-2xl border border-line bg-panel p-3.5 sm:flex sm:items-center sm:gap-4 sm:p-5">
                <span className={`mb-2 grid size-8 place-items-center rounded-lg sm:mb-0 sm:size-11 sm:rounded-xl ${colors}`}><Icon size={18} aria-hidden="true" /></span>
                <div>
                  <div className="text-xs font-semibold text-muted sm:text-sm">{label}</div>
                  <div className="mt-0.5 text-2xl leading-tight font-bold tabular-nums sm:text-3xl">{count}</div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <section aria-labelledby="task-list-heading" aria-busy={!data && !error} className="overflow-hidden rounded-2xl border border-line bg-panel">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-4 sm:px-6">
          <h2 id="task-list-heading" className="text-lg font-bold">タスク一覧</h2>
          {data && <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm tabular-nums text-muted">{visible.length} 件</span>
            <select aria-label="カテゴリで絞り込む" className="form-control w-auto" value={category} onChange={(event) => setCategory(event.target.value as "all" | TaskCategory)}>
              <option value="all">すべてのカテゴリ</option>
              {Object.entries(TASK_CATEGORIES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>}
        </div>
        {data && (
          <div role="group" aria-label="ステータスで絞り込む" className="flex flex-wrap gap-x-2 gap-y-1 border-b border-line px-4 pb-3 sm:px-6">
            {filters.map((option) => (
              <button key={option} type="button" aria-pressed={filter === option} onClick={() => setFilter(option)} className={`min-h-11 rounded-lg px-2.5 text-sm whitespace-nowrap sm:px-3 ${filter === option ? "bg-green-soft font-semibold text-green-ink" : "text-muted hover:bg-subtle"}`}>
                {option === "all" ? "すべて" : taskStatus[option].label}
              </button>
            ))}
          </div>
        )}
        <p role="status" className={notice ? "mx-4 my-3 rounded-lg bg-green-soft p-3 text-sm text-green-ink sm:mx-6" : "sr-only"}>{notice}</p>
        {error && (
          <div role="alert" className="mx-4 my-4 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-danger-soft p-3 text-sm text-danger sm:mx-6">
            <p>{error}</p>
            {!data && <button type="button" className="button-secondary" onClick={() => { setError(""); setLoadAttempt((attempt) => attempt + 1); }}>再試行</button>}
          </div>
        )}
        {!data && !error && <p className="p-6 text-sm text-muted">読み込み中…</p>}
        {data && visible.length === 0 && (
          <div className="grid justify-items-center gap-2 px-5 py-12 text-center">
            <ListChecks size={25} className="text-muted" aria-hidden="true" />
            <p className="font-semibold">{filter === "all" && category === "all" ? "タスクがありません" : "該当するタスクがありません"}</p>
          </div>
        )}
        {visible.length > 0 && (
          <>
            <div aria-hidden="true" className="hidden grid-cols-[minmax(0,1fr)_5.5rem_10.5rem_7rem_2.75rem] gap-4 border-b border-line bg-subtle/60 px-6 py-2.5 text-xs font-semibold text-muted md:grid">
              <span>タスク名</span><span>担当者</span><span>期限</span><span>ステータス</span><span />
            </div>
            <ul className="divide-y divide-line">
              {visible.map((task) => {
                const status = taskStatus[task.status];
                const latestNote = task.noteEntries?.at(-1)?.text ?? task.notes;
                const noteCount = (task.noteEntries?.length ?? 0) + Number(Boolean(task.notes));
                const groupTask = task.assigneeId === ALL_MEMBERS;
                const checks = task.checkedBy ?? [];
                const overdue = task.status !== "done" && task.dueDate !== null && task.dueDate < today;
                return (
                  <li key={task.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3.5 sm:px-6 md:grid-cols-[minmax(0,1fr)_5.5rem_10.5rem_7rem_2.75rem] md:gap-x-4 md:py-4">
                    <div className="col-start-1 row-start-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <h3 className="text-sm font-semibold wrap-anywhere sm:text-base">{task.title}</h3>
                        <span className="rounded-md bg-subtle px-1.5 py-0.5 text-xs font-medium text-muted">{TASK_CATEGORIES[task.category ?? "other"]}</span>
                      </div>
                      {latestNote && <p className="mt-1 line-clamp-2 text-xs leading-relaxed wrap-anywhere text-muted sm:text-sm">{latestNote}</p>}
                      <div className="flex flex-wrap items-center gap-x-3">
                        <button type="button" aria-label={`${task.title}のメモを開く`} disabled={!!pendingTask} onClick={() => setNoteTaskId(task.id)} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg text-sm font-semibold text-green-ink hover:underline"><MessageSquare size={15} aria-hidden="true" />メモ{noteCount > 0 && `（${noteCount}）`}</button>
                        {task.audioUrl && <a href={task.audioUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 rounded-lg text-sm font-semibold text-green-ink hover:underline"><ExternalLink size={15} aria-hidden="true" />音源を開く<span className="sr-only">（新しいタブ）</span></a>}
                      </div>
                    </div>
                    <div className="col-start-1 row-start-2 flex min-w-0 items-center gap-1.5 text-xs text-muted md:col-start-2 md:row-start-1 md:text-sm">
                      <UserRound size={15} aria-hidden="true" className="shrink-0" />
                      <span className="sr-only">担当者</span>{groupTask ? "全員" : members.get(task.assigneeId ?? "") ?? "未割当"}
                    </div>
                    <div className={`col-start-1 row-start-3 flex flex-wrap items-center gap-1.5 text-xs md:col-start-3 md:row-start-1 md:text-sm ${overdue ? "text-danger" : "text-muted"}`}>
                      <CalendarDays size={15} aria-hidden="true" className="shrink-0" />
                      <span className="sr-only">期限</span>
                      {task.dueDate ? <JstDate value={task.dueDate} /> : "未設定"}
                      {overdue && <span className="text-xs font-semibold">期限超過</span>}
                    </div>
                    {groupTask ? (
                      <div className={`col-start-2 row-start-2 rounded-lg px-2.5 py-2 text-sm font-semibold md:col-start-4 md:row-start-1 ${status.colors}`}>
                        {activeMembers.filter((member) => checks.includes(member.uid)).length}/{activeMembers.length} 人確認
                      </div>
                    ) : <div className="relative col-start-2 row-span-2 row-start-2 md:col-start-4 md:row-span-1 md:row-start-1">
                      <select aria-label={`${task.title}のステータス`} value={task.status} disabled={!!pendingTask} onChange={(event) => void changeStatus(task, event.target.value as TaskStatus)} className={`min-h-11 w-full appearance-none rounded-lg pr-7 pl-2.5 text-base font-semibold sm:text-sm ${status.colors}`}>
                        {TASK_STATUSES.map((option) => <option key={option} value={option} className="bg-panel text-ink">{taskStatus[option].label}</option>)}
                      </select>
                      <ChevronDown size={15} aria-hidden="true" className={`pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 ${status.colors}`} />
                    </div>}
                    <button type="button" aria-label={`${task.title}を編集`} disabled={!!pendingTask} onClick={() => openEditor(task)} className="col-start-2 row-start-1 grid size-11 place-items-center justify-self-end rounded-lg text-muted hover:bg-subtle hover:text-ink md:col-start-5">
                      <Pencil size={17} aria-hidden="true" />
                    </button>
                    {groupTask && (
                      <div className="col-span-full mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl bg-subtle px-3">
                        <ul aria-label={`${task.title}のメンバー別チェック`} className="flex flex-wrap gap-x-3 gap-y-1 py-2 text-xs text-muted">
                          {data?.members.filter((member) => !member.disabled || checks.includes(member.uid)).map((member) => <li key={member.uid}>{checks.includes(member.uid) ? "✓" : "○"} {members.get(member.uid)}<span className="sr-only">{checks.includes(member.uid) ? "確認済み" : "未確認"}</span></li>)}
                        </ul>
                        <label className="inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-semibold text-ink">
                          <input type="checkbox" className="size-5 accent-primary" checked={checks.includes(memberId)} disabled={!!pendingTask || !memberId} onChange={(event) => void changeCheck(task, event.target.checked)} />
                          {memberId ? `${members.get(memberId) ?? "選択中のメンバー"}としてチェック` : "有効なメンバーなし"}<span className="sr-only"> {task.title}</span>
                        </label>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>

      {editor === "import" && data && <TaskImportDialog members={data.members} onClose={() => setEditor(null)} onImported={(count) => {
        setEditor(null);
        setFilter("all");
        setCategory("all");
        setNotice(`${count} 件のタスクをインポートしました。`);
      }} />}
      {editor && editor !== "import" && data && (
        <TaskEditor
          task={editedTask}
          members={data.members}
          onClose={() => setEditor(null)}
          onSave={async (input) => {
            await save(input, editedTask?.id);
            setFilter("all");
            setCategory("all");
            setNotice(editedTask ? "タスクを保存しました。" : "タスクを追加しました。");
          }}
          onDelete={async () => {
            if (!editedTask) return;
            await request(`/api/tasks/${encodeURIComponent(editedTask.id)}`, { method: "DELETE" });
            setData((current) => current && { ...current, tasks: current.tasks.filter((task) => task.id !== editedTask.id) });
            setNotice("タスクを削除しました。");
          }}
        />
      )}
      {noteTask && <TaskNotesDialog key={noteTask.id} task={noteTask} onClose={() => setNoteTaskId(null)} onUpdate={(saved) => {
        setData((current) => current && { ...current, tasks: current.tasks.map((task) => task.id === saved.id ? saved : task) });
      }} />}
    </>
  );
}
