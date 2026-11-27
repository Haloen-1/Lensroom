"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { useSiteCopy } from "./site-copy-provider";

type Entry = { dirty: boolean; saving: boolean; save: () => Promise<boolean> };
type SaveContext = { register: (id: number, entry: Entry) => void; unregister: (id: number) => void; busy: boolean; pending: number; progress: string; saveAll: () => Promise<void> };
const Context = createContext<SaveContext | null>(null);

export function usePhotoSaves() { return useContext(Context); }

export function PhotoSaveProvider({ children }: { children: ReactNode }) {
  const entries = useRef(new Map<number, Entry>());
  const running = useRef(false);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const register = useCallback((id: number, entry: Entry) => {
    const old = entries.current.get(id);
    entries.current.set(id, entry);
    if (!old || old.dirty !== entry.dirty || old.saving !== entry.saving) setRevision((value) => value + 1);
  }, []);
  const unregister = useCallback((id: number) => { entries.current.delete(id); setRevision((value) => value + 1); }, []);
  const saveAll = useCallback(async () => {
    if (running.current) return;
    const queue = [...entries.current.values()].filter((entry) => entry.dirty && !entry.saving);
    if (!queue.length) return;
    running.current = true; setBusy(true);
    let next = 0; let done = 0; let failed = 0;
    setProgress(`Saving 0 of ${queue.length} photos`);
    async function worker() {
      while (next < queue.length) {
        const entry = queue[next++];
        try { if (!await entry.save()) failed++; } catch { failed++; }
        done++; setProgress(`Saving ${done} of ${queue.length} photos`);
      }
    }
    try {
      await Promise.all(Array.from({ length: Math.min(4, queue.length) }, worker));
      setProgress(failed ? `${queue.length - failed} saved; ${failed} could not save. Click Save all photo changes to retry.` : `All ${queue.length} photo changes saved.`);
    } finally { running.current = false; setBusy(false); }
  }, []);
  const value = useMemo(() => ({ register, unregister, busy, progress, saveAll,
    pending: [...entries.current.values()].filter((entry) => entry.dirty).length,
  // Revision tracks changes to the registry without rebuilding editor callbacks.
  }), [register, unregister, busy, progress, saveAll, revision]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function PhotoSaveBar() {
  const context = usePhotoSaves();
  const { t } = useSiteCopy();
  if (!context) return null;
  return <div className="photo-save-bar" data-saving={context.busy}>
    <div><strong>{t("Photo changes")}</strong><p role="status" aria-live="polite">{context.busy ? context.progress : context.pending ? `${context.pending} ${t("photos with unsaved changes")}` : context.progress || t("All photo changes saved")}</p>
      {!context.busy && context.pending > 0 && context.progress.includes("could not save") && <p role="alert">{context.progress}</p>}
    </div>
    <button type="button" disabled={context.busy || !context.pending} onClick={context.saveAll}>{context.busy ? t("Saving...") : t("Save all photo changes")}</button>
  </div>;
}
