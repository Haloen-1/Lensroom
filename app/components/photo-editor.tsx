"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import PhotoImage from "./photo-image";
import CommaPicker from "./comma-picker";
import { useSiteCopy } from "./site-copy-provider";
import { commaValues, photoTopics } from "../photo-metadata";
import { usePhotoSaves } from "./photo-save-provider";

export type EditablePhoto = {
  id: number;
  title: string;
  category: string;
  labels: string;
  notes: string;
  imageUrl: string;
  createdAt: string;
};

function fields(photo: EditablePhoto) {
  return { title: photo.title, category: photo.category, labels: photo.labels, notes: photo.notes };
}

export default function PhotoEditor({ photo, onSaved, onDelete, techniqueOptions = [], topicOptions = [] }: {
  photo: EditablePhoto;
  onSaved: (photo: EditablePhoto) => void;
  onDelete: (photo: EditablePhoto) => void;
  techniqueOptions?: string[];
  topicOptions?: string[];
}) {
  const { t } = useSiteCopy();
  const [source, setSource] = useState(photo);
  const [draft, setDraft] = useState(fields(photo));
  const [saved, setSaved] = useState(fields(photo));
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const batch = usePhotoSaves();
  const register = batch?.register;
  const unregister = batch?.unregister;
  const saveLatest = useRef<() => Promise<boolean>>(async () => true);
  useEffect(() => { saveLatest.current = () => save(); });
  useEffect(() => {
    register?.(photo.id, { dirty, saving, save: () => saveLatest.current() });
  }, [register, photo.id, dirty, saving]);
  useEffect(() => () => { unregister?.(photo.id); }, [unregister, photo.id]);
  const locked = saving || Boolean(batch?.busy);

  // Refresh clean editors after topic changes without discarding unsaved work.
  if (photo !== source) {
    setSource(photo);
    if (!dirty && !saving) {
      setDraft(fields(photo));
      setSaved(fields(photo));
    }
  }

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function edit(field: keyof typeof draft, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
    setMessage("");
    setFailed(false);
  }

  async function save(event?: FormEvent): Promise<boolean> {
    event?.preventDefault();
    if (!dirty) return true;
    if (savingRef.current) return false;
    const payload = {
      ...draft,
      title: draft.title.trim() || "Untitled",
      category: photoTopics(draft.category).join(", "),
      labels: commaValues(draft.labels).join(", "),
    };
    savingRef.current = true;
    setSaving(true);
    setFailed(false);
    setMessage("Saving...");
    try {
      const response = await fetch(`/api/photos/${photo.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(30000),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.ok !== true) throw new Error(result.error || "Could not save changes. Please try again.");
      setDraft(payload);
      setSaved(payload);
      setMessage("Saved");
      onSaved({ ...photo, ...payload });
      return true;
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : "Could not save changes. Please try again.");
      return false;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <article className="studio-item" aria-label={`Edit ${photo.title}`} data-dirty={dirty}>
      <PhotoImage src={photo.imageUrl} alt={photo.title} thumbnail />
      <form className="photo-fields" onSubmit={save}>
        <label className="field"><span>{t("Title")}</span>
          <input value={draft.title} disabled={locked} onChange={(event) => edit("title", event.target.value)} aria-label={t("Photo title")} />
        </label>
        <CommaPicker label={t("Topics (comma-separated)")} ariaLabel={t("Photo topics")} value={draft.category}
          disabled={locked} onChange={(value) => edit("category", value)} options={techniqueOptions} placeholder={t("Color, Rule of Thirds")} />
        <CommaPicker wide label={t("Labels (comma-separated)")} ariaLabel={t("Photo labels")} value={draft.labels}
          disabled={locked} onChange={(value) => edit("labels", value)} options={topicOptions} />
        <label className="field field-wide"><span>{t("Notes")}</span>
          <textarea value={draft.notes} disabled={locked} onChange={(event) => edit("notes", event.target.value)} aria-label={t("Photo notes")} />
        </label>
        <div className="form-actions field-wide">
          <p className="form-status" role={failed ? "alert" : "status"}>{t(message || (dirty ? "Unsaved changes" : ""))}</p>
          <button type="button" className="danger-button" disabled={locked} onClick={() => onDelete(photo)}>{t("Delete photo")}</button>
          {!batch && <button type="submit" disabled={saving || !dirty}>{saving ? t("Saving...") : t("Save changes")}</button>}
        </div>
      </form>
    </article>
  );
}
