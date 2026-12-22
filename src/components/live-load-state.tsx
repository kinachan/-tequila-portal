export function LiveLoadState({ error, retry }: { error: string; retry: () => void }) {
  return error ? (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-panel p-5">
      <p className="text-sm text-danger">{error}</p>
      <button type="button" className="button-secondary" onClick={retry}>再試行</button>
    </div>
  ) : <p role="status" className="rounded-2xl border border-line bg-panel p-5 text-sm text-muted">読み込み中…</p>;
}
