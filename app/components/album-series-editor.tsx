"use client";

import { useState } from "react";
import { Album, AlbumSeries, AlbumPhoto, albumPhotos } from "../albums-data";
import { useSiteCopy } from "./site-copy-provider";
import PhotoImage from "./photo-image";
import { Icon } from "./icons";

export default function AlbumSeriesEditor({ album, photos, onChange }: {
  album: Album; photos: AlbumPhoto[]; onChange: (series: AlbumSeries[]) => void;
}) {
  const { t } = useSiteCopy();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [active, setActive] = useState("");
  const groups = album.series || [];
  const series = groups.find((item) => item.id === active);
  const members = albumPhotos(album, photos);
  function add() {
    const title = name.trim();
    if (!title || groups.some((item) => item.title.trim().toLocaleLowerCase() === title.toLocaleLowerCase())) {
      setError("Use a unique sub-series name."); return;
    }
    const item = { id: crypto.randomUUID(), title, photoIds: [] };
    onChange([...groups, item]); setActive(item.id); setName(""); setError("");
  }
  return <section className="album-series-editor" aria-label={t("Sub-series")}>
    <h3>{t("Sub-series")}</h3>
    <div className="album-series-create">
      <label className="field"><span>{t("New sub-series")}</span><input value={name} maxLength={160} onChange={(event) => setName(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); add(); } }} /></label>
      <button type="button" onClick={add} disabled={!name.trim()}>{t("Add sub-series")}</button>
    </div>
    {error && <p role="alert">{t(error)}</p>}
    <div className="series-navigation" role="group" aria-label={t("Sub-series")}>
      {groups.map((item) => <button type="button" key={item.id} aria-pressed={item.id === active} onClick={() => { setActive(item.id); setError(""); }}>{item.title}<span>{item.photoIds.filter((id) => members.some((photo) => photo.id === id)).length}</span></button>)}
    </div>
    {series && <>
      <label className="field"><span>{t("Sub-series name")}</span><input maxLength={160} value={series.title} onChange={(event) => onChange(groups.map((item) => item.id === active ? { ...item, title: event.target.value } : item))} /></label>
      <div className="album-actions">
        <button type="button" className="secondary-button" disabled={groups[0].id === active} onClick={() => {
          const next = [...groups]; const index = next.findIndex((item) => item.id === active);
          [next[index - 1], next[index]] = [next[index], next[index - 1]]; onChange(next);
        }} aria-label={t("Move sub-series earlier")} title={t("Move sub-series earlier")}>&uarr;</button>
        <button type="button" className="secondary-button" disabled={groups[groups.length - 1].id === active} onClick={() => {
          const next = [...groups]; const index = next.findIndex((item) => item.id === active);
          [next[index + 1], next[index]] = [next[index], next[index + 1]]; onChange(next);
        }} aria-label={t("Move sub-series later")} title={t("Move sub-series later")}>&darr;</button>
        <button type="button" className="ghost-button" onClick={() => {
          if (window.confirm(`Delete sub-series "${series.title}"? All photographs will stay in the album.`)) { onChange(groups.filter((item) => item.id !== active)); setActive(""); }
        }}>{t("Delete sub-series")}</button>
      </div>
      <div className="album-photo-picker">
        {members.map((photo) => <div className="album-photo-option" key={photo.id} data-selected={series.photoIds.includes(photo.id)}>
          <div className="album-selection-image"><PhotoImage thumbnail src={photo.imageUrl} alt={photo.title} /><span className="album-selection-wash" aria-hidden="true" /><span className="album-selection-check" aria-hidden="true"><Icon name="check" /></span></div>
          <label className="album-selection-label"><input className="visually-hidden" type="checkbox" aria-label={`${series.title}: ${photo.title}`} checked={series.photoIds.includes(photo.id)} onChange={() => {
            onChange(groups.map((item) => item.id !== active ? item : { ...item, photoIds: item.photoIds.includes(photo.id) ? item.photoIds.filter((id) => id !== photo.id) : [...item.photoIds, photo.id] }));
          }} /><span className="album-selection-title">{photo.title}</span></label>
        </div>)}
        {!members.length && <p>{t("No photographs yet.")}</p>}
      </div>
    </>}
  </section>;
}
