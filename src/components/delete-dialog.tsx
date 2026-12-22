"use client";

import { useEffect, useId, useRef, useState } from "react";

export function DeleteDialog({ title, description, onClose, onDelete }: {
  title: string;
  description: string;
  onClose: () => void;
  onDelete: () => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  async function confirm() {
    setBusy(true);
    setError("");
    try {
      await onDelete();
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "削除に失敗しました。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      className="m-auto w-[calc(100%-1.5rem)] max-w-md rounded-2xl border border-line bg-panel p-5 text-ink shadow-xl backdrop:bg-black/55"
    >
      <h2 id={titleId} className="text-lg font-bold wrap-anywhere">{title}</h2>
      <p id={descriptionId} className="mt-2 text-sm text-muted">{description}</p>
      {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <button type="button" className="button-secondary" disabled={busy} onClick={onClose}>キャンセル</button>
        <button type="button" className="button-secondary text-danger" disabled={busy} onClick={() => void confirm()}>{busy ? "削除中…" : "削除する"}</button>
      </div>
    </dialog>
  );
}
