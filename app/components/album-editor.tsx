"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Album, AlbumPhoto, albumPhotos } from "../albums-data";
import PhotoImage from "./photo-image";
import { useSiteCopy } from "./site-copy-provider";

export default function AlbumEditor({ photos, photosLoading, photosError }: { photos: AlbumPhoto[]; photosLoading: boolean; photosError: string }) {
  const { t } = useSiteCopy();
  const [albums, setAlbums] = useState<Album[]>([]);
  const [saved, setSaved] = useState("[]");
  const [version, setVersion] = useState<string | null>(null);
  const [active, setActive] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  const busy = useRef(false);
  const dirty = JSON.stringify(albums) !== saved;
  const album = albums.find((item) => item.id === active);
  async function load() {
    setLoading(true);
    try {
      const response = await fetch("/api/albums", { cache: "no-store", signal: AbortSignal.timeout(30000) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setAlbums(data.albums); setSaved(JSON.stringify(data.albums)); setVersion(data.version);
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
    update({ photoIds: ids, coverId: album.coverId !== null && ids.includes(album.coverId) ? album.coverId : ids[0] ?? null });
  }
  function move(id: number, direction: number) {
    if (!album) return;
    const ids = [...album.photoIds]; const index = ids.indexOf(id); const target = index + direction;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]]; update({ photoIds: ids });
  }
  async function save() {
    if (busy.current) return;
    busy.current = true; setSaving(true); setStatus("");
    try {
      const response = await fetch("/api/albums", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ albums, version }), signal: AbortSignal.timeout(30000) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save albums.");
      setSaved(JSON.stringify(data.albums)); setAlbums(data.albums); setVersion(data.version); setStatus("Albums saved");
    } catch (error) { setStatus(error instanceof Error ? error.message : "Could not save albums."); }
    finally { setSaving(false); busy.current = false; }
  }
  return <section id="albums" className="studio-panel" data-dirty={dirty}>
    <div className="section-heading"><h2>{t("Albums")}</h2><Link href="/albums">{t("View albums")}</Link></div>
    <div className="album-actions">
      <button disabled={!ready || loading || saving} onClick={() => {
        const item: Album = { id: crypto.randomUUID(), title: "Untitled album", description: "", photoIds: [], coverId: null };
        setAlbums([...albums, item]); setActive(item.id); setSearch(""); setStatus("");
      }}>{t("New album")}</button>
      <button className="secondary-button" disabled={loading || saving} onClick={() => { if (!dirty || window.confirm("Discard unsaved album changes and reload?")) void load(); }}>{t("Reload saved albums")}</button>
      <button disabled={!ready || loading || saving || !dirty || albums.some((item) => !item.title.trim())} onClick={save}>{saving ? t("Saving...") : t("Save albums")}</button>
    </div>
    <p className="form-status" role="status">{loading ? t("Loading albums...") : status || (dirty ? t("Unsaved changes") : "")}</p>
    <fieldset className="album-workspace" disabled={saving || loading || !ready}>
      <div className="album-index" aria-label={t("Albums")}>
        {albums.map((item) => <button key={item.id} className="album-index-item" aria-pressed={item.id === active} onClick={() => { setActive(item.id); setSearch(""); }}><span>{item.title || t("Untitled album")}</span><small>{albumPhotos(item, photos).length}</small></button>)}
      </div>
      {album && <div className="album-edit-fields">
        <label className="field"><span>{t("Album title")}</span><input maxLength={160} value={album.title} onChange={(event) => update({ title: event.target.value })} /></label>
        <label className="field"><span>{t("Album description")}</span><textarea maxLength={4000} value={album.description} onChange={(event) => update({ description: event.target.value })} /></label>
        <h3>{t("Selected photographs")}</h3>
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
        <label className="field"><span>{t("Find photographs")}</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        {photosLoading ? <p role="status">{t("Loading photographs")}</p> : photosError ? <p role="alert">{photosError}</p> : <div className="album-photo-picker">
          {photos.filter((photo) => photo.title.toLowerCase().includes(search.toLowerCase())).map((photo) => <div className="album-photo-option" key={photo.id}>
            <PhotoImage thumbnail src={photo.imageUrl} alt={photo.title} />
            <label><input type="checkbox" checked={album.photoIds.includes(photo.id)} onChange={() => toggle(photo.id)} /><span>{photo.title}</span></label>
          </div>)}
          {!photos.length && <p>{t("No photographs yet.")}</p>}
        </div>}
        <button className="ghost-button album-delete" onClick={() => {
          if (window.confirm(`Delete album "${album.title}"? Its photographs will be kept. Save albums to publish this change.`)) { setAlbums(albums.filter((item) => item.id !== active)); setActive(""); }
        }}>{t("Delete album")}</button>
      </div>}
    </fieldset>
  </section>;
}
