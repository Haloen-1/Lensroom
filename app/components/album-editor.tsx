"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { Album, AlbumPhoto, albumPhotos, validAlbums } from "../albums-data";
import AlbumSeriesEditor from "./album-series-editor";
import PhotoImage from "./photo-image";
import { Icon } from "./icons";
import { useSiteCopy } from "./site-copy-provider";
import { uploadAlbumPhoto, type AlbumUpload } from "../album-upload";
import type { EditablePhoto } from "./photo-editor";

export default function AlbumEditor({ photos, photosLoading, photosError, onPhotoUploaded }: { photos: AlbumPhoto[]; photosLoading: boolean; photosError: string; onPhotoUploaded: (photo: EditablePhoto) => void }) {
  const { t } = useSiteCopy();
  const panelId = useId();
  const tabs = ["Details", "Upload", "Photos", "Sub-series"] as const;
  const [tab, setTab] = useState<typeof tabs[number]>("Details");
  const [albums, setAlbums] = useState<Album[]>([]);
  const [saved, setSaved] = useState("[]");
  const [version, setVersion] = useState<string | null>(null);
  const [active, setActive] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [queue, setQueue] = useState<AlbumUpload[]>([]);
  const [uploading, setUploading] = useState(false);
  const [showInGallery, setShowInGallery] = useState(false);
  const busy = useRef(false);
  const dirty = JSON.stringify(albums) !== saved || uploading;
  const album = albums.find((item) => item.id === active);
  async function load() {
    setLoading(true);
    try {
      const response = await fetch("/api/albums", { cache: "no-store", signal: AbortSignal.timeout(30000) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setAlbums(data.albums); setSaved(JSON.stringify(data.albums)); setVersion(data.version);
      setActive((current) => data.albums.some((item: Album) => item.id === current) ? current : data.albums[0]?.id || "");
      setReady(true); setStatus("");
    } catch { setStatus("Could not load albums. Please retry."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (dirty) { event.preventDefault(); event.returnValue = ""; } };
    const guard = (event: MouseEvent) => {
      const link = (event.target as Element).closest("a[href]");
      if (dirty && link && !link.getAttribute("href")?.startsWith("#") && !window.confirm("Leave without saving album changes?")) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn); document.addEventListener("click", guard, true);
    return () => { window.removeEventListener("beforeunload", warn); document.removeEventListener("click", guard, true); };
  }, [dirty]);
  function update(patch: Partial<Album>) {
    setAlbums((items) => items.map((item) => item.id === active ? { ...item, ...patch } : item)); setStatus("");
  }
  function toggle(id: number) {
    if (!album) return;
    const ids = album.photoIds.includes(id) ? album.photoIds.filter((value) => value !== id) : [...album.photoIds, id];
    update({ photoIds: ids, coverId: album.coverId !== null && ids.includes(album.coverId) ? album.coverId : ids[0] ?? null,
      series: album.series?.map((series) => ({ ...series, photoIds: series.photoIds.filter((photoId) => ids.includes(photoId)) })) });
  }
  function move(id: number, direction: number) {
    if (!album) return;
    const ids = [...album.photoIds]; const index = ids.indexOf(id); const target = index + direction;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]]; update({ photoIds: ids });
  }
  async function save() {
    if (busy.current) return;
    if (!validAlbums(albums)) { setStatus("Each album and sub-series needs a unique, non-empty name within its album."); return; }
    busy.current = true; setSaving(true); setStatus("");
    try {
      const response = await fetch("/api/albums", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ albums, version }), signal: AbortSignal.timeout(30000) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save albums.");
      setSaved(JSON.stringify(data.albums)); setAlbums(data.albums); setVersion(data.version); setStatus("Albums saved");
    } catch (error) { setStatus(error instanceof Error ? error.message : "Could not save albums."); }
    finally { setSaving(false); busy.current = false; }
  }
  async function uploadBatch() {
    if (!album || busy.current || !album.title.trim()) return;
    if (!validAlbums(albums)) { setStatus("Each album and sub-series needs a unique, non-empty name within its album."); return; }
    busy.current = true; setUploading(true); setSaving(true); setStatus("");
    let nextAlbums = albums;
    let nextVersion = version;
    async function persist() {
      const response = await fetch("/api/albums", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ albums: nextAlbums, version: nextVersion }), signal: AbortSignal.timeout(30000) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save album. Retry without uploading the photos again.");
      nextVersion = data.version; setVersion(data.version); setSaved(JSON.stringify(data.albums)); setAlbums(data.albums);
    }
    try {
      await persist();
      for (const item of queue.filter((entry) => entry.state !== "saved")) {
        item.state = "uploading"; item.error = undefined; setQueue([...queue]);
        try {
          const photo = await uploadAlbumPhoto(item, !showInGallery);
          onPhotoUploaded(photo);
          nextAlbums = nextAlbums.map((entry) => entry.id !== album.id ? entry : {
            ...entry, photoIds: [...new Set([...entry.photoIds, photo.id])], coverId: entry.coverId ?? photo.id,
          });
          setAlbums(nextAlbums);
          await persist();
          item.state = "saved";
        } catch (error) {
          item.state = "failed"; item.error = error instanceof Error ? error.message : "Upload failed. Please retry.";
          // Stop on album-save failure: subsequent uploads must not overwrite a stale revision.
          if (item.photo) { setQueue([...queue]); throw error; }
        }
        setQueue([...queue]);
      }
      setStatus(queue.some((item) => item.state === "failed") ? "Some photos could not upload. Retry failed uploads." : "Photos uploaded and saved to album");
    } catch (error) { setStatus(error instanceof Error ? error.message : "Could not upload photos."); }
    finally { setUploading(false); setSaving(false); busy.current = false; }
  }
  return <section id="albums" className="studio-panel" data-dirty={dirty} data-uploading={uploading}>
    <div className="section-heading"><h2>{t("Albums")}</h2><Link href="/albums">{t("View albums")}</Link></div>
    <div className="album-save-bar">
    <div className="album-actions">
      <button disabled={!ready || loading || saving} onClick={() => {
        const item: Album = { id: crypto.randomUUID(), title: "Untitled album", description: "", photoIds: [], coverId: null };
        setAlbums([...albums, item]); setActive(item.id); setSearch(""); setStatus(""); setQueue([]); setTab("Details");
      }}>{t("New album")}</button>
      <button className="secondary-button" disabled={loading || saving} onClick={() => { if (!dirty || window.confirm("Discard unsaved album changes and reload?")) void load(); }}>{t("Reload saved albums")}</button>
      <button disabled={!ready || loading || saving || !dirty || albums.some((item) => !item.title.trim())} onClick={save}>{saving ? t("Saving...") : t("Save albums")}</button>
    </div>
    <p className="form-status" role="status">{loading ? t("Loading albums...") : status || (dirty ? t("Unsaved changes") : "")}</p>
    </div>
    <fieldset className="album-workspace" disabled={saving || loading || !ready}>
      <div className="album-index" aria-label={t("Albums")}>
        {albums.map((item) => <button key={item.id} className="album-index-item" aria-pressed={item.id === active} onClick={() => { if (item.id !== active && (!queue.some((entry) => entry.state !== "saved") || window.confirm("Switch albums and clear the pending upload queue?"))) { setActive(item.id); setSearch(""); setQueue([]); } }}><span>{item.title || t("Untitled album")}</span><small>{albumPhotos(item, photos).length}</small></button>)}
      </div>
      {album && <div className="album-edit-fields">
        <div className="album-tabs" role="tablist" aria-label={t("Album sections")}>
          {tabs.map((item, index) => <button type="button" role="tab" key={item} id={`${panelId}-tab-${index}`}
            aria-controls={`${panelId}-panel-${index}`} aria-selected={tab === item} tabIndex={tab === item ? 0 : -1}
            onClick={() => setTab(item)} onKeyDown={(event) => {
              if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
              event.preventDefault();
              const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
              setTab(tabs[next]); document.getElementById(`${panelId}-tab-${next}`)?.focus();
            }}>{t(item)}{item === "Sub-series" && !!album.series?.length && <small>{album.series.length}</small>}</button>)}
        </div>
        <div className="album-tab-panel" role="tabpanel" id={`${panelId}-panel-0`} aria-labelledby={`${panelId}-tab-0`} hidden={tab !== "Details"}>
        <label className="field"><span>{t("Album title")}</span><input maxLength={160} value={album.title} onChange={(event) => update({ title: event.target.value })} /></label>
        <label className="field"><span>{t("Album description")}</span><textarea maxLength={4000} value={album.description} onChange={(event) => update({ description: event.target.value })} /></label>
        <button className="ghost-button album-delete" onClick={() => {
          if (window.confirm(`Delete album "${album.title}"? Its photographs will be kept. Save albums to publish this change.`)) { setAlbums(albums.filter((item) => item.id !== active)); setActive(""); }
        }}>{t("Delete album")}</button>
        </div>
        <div className="album-tab-panel" role="tabpanel" id={`${panelId}-panel-1`} aria-labelledby={`${panelId}-tab-1`} hidden={tab !== "Upload"}>
        <div className="album-upload">
          <h3>{t("Upload to this album")}</h3>
          <label className="field"><span>{t("Choose photographs")}</span><input type="file" accept="image/*" multiple onChange={(event) => {
            const files = Array.from(event.target.files || []);
            setQueue((current) => [...current, ...files.filter((file) => !current.some((item) => item.file.name === file.name && item.file.size === file.size && item.file.lastModified === file.lastModified)).map((file): AlbumUpload => ({ id: crypto.randomUUID(), file, state: "queued" }))]);
            event.target.value = "";
          }} /></label>
          <label className="album-upload-visibility"><input type="checkbox" checked={showInGallery} onChange={(event) => setShowInGallery(event.target.checked)} />{t("Also show in main Gallery")}</label>
          {queue.length > 0 && <ul className="album-upload-queue" aria-live="polite">{queue.map((item) => <li key={item.id}><span>{item.file.name}</span><span>{item.state === "saved" ? t("Saved") : item.state === "uploading" ? t("Uploading...") : item.error || t(item.state === "failed" ? "Failed" : "Queued")}</span></li>)}</ul>}
          <button type="button" disabled={!queue.some((item) => item.state !== "saved") || !album.title.trim()} onClick={uploadBatch}>{uploading ? t("Uploading...") : t("Upload and save to album")}</button>
        </div>
        </div>
        <div className="album-tab-panel" role="tabpanel" id={`${panelId}-panel-2`} aria-labelledby={`${panelId}-tab-2`} hidden={tab !== "Photos"}>
        <details className="album-order-details">
        <summary>{t("Photo order and cover")}<span>{album.photoIds.length}</span></summary>
        <ol className="album-sequence">
          {album.photoIds.map((id, index) => {
            const photo = photos.find((item) => item.id === id);
            return <li key={id}><span>{photo?.title || (photosLoading || photosError ? `Photo ${id}` : "Deleted photograph")}</span><div className="album-actions">
              <button className="secondary-button" aria-label={`Move ${photo?.title || id} earlier`} title="Move earlier" disabled={index === 0} onClick={() => move(id, -1)}>&uarr;</button>
              <button className="secondary-button" aria-label={`Move ${photo?.title || id} later`} title="Move later" disabled={index === album.photoIds.length - 1} onClick={() => move(id, 1)}>&darr;</button>
              <label className="album-cover-radio"><input type="radio" name={`cover-${album.id}`} checked={album.coverId === id} disabled={!photo} onChange={() => update({ coverId: id })} />{t("Cover")}</label>
              <button className="ghost-button" onClick={() => toggle(id)}>{t("Remove")}</button>
            </div></li>;
          })}
        </ol>
        </details>
        <label className="field"><span>{t("Find photographs")}</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        {photosLoading ? <p role="status">{t("Loading photographs")}</p> : photosError ? <p role="alert">{photosError}</p> : <div className="album-photo-picker">
          {photos.filter((photo) => photo.title.toLowerCase().includes(search.toLowerCase())).map((photo) => <div className="album-photo-option" key={photo.id} data-selected={album.photoIds.includes(photo.id)}>
            <div className="album-selection-image">
              <PhotoImage thumbnail src={photo.imageUrl} alt={photo.title} />
              <span className="album-selection-wash" aria-hidden="true" />
              <span className="album-selection-check" aria-hidden="true"><Icon name="check" /></span>
            </div>
            <label className="album-selection-label">
              <input className="visually-hidden" type="checkbox" aria-label={photo.title} checked={album.photoIds.includes(photo.id)} onChange={() => toggle(photo.id)} />
              <span className="album-selection-title">{photo.title}</span>
            </label>
          </div>)}
          {!photos.length && <p>{t("No photographs yet.")}</p>}
        </div>}
        </div>
        <div className="album-tab-panel" role="tabpanel" id={`${panelId}-panel-3`} aria-labelledby={`${panelId}-tab-3`} hidden={tab !== "Sub-series"}>
        <AlbumSeriesEditor key={album.id} album={album} photos={photos} onChange={(series) => update({ series })} />
        </div>
      </div>}
    </fieldset>
  </section>;
}
