"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import SiteHeader from "../components/site-header";
import PhotoImage from "../components/photo-image";
import { useSiteCopy } from "../components/site-copy-provider";
import { Album, AlbumPhoto, albumPhotos } from "../albums-data";

export default function Albums() {
  const { t } = useSiteCopy();
  const [albums, setAlbums] = useState<Album[]>([]);
  const [photos, setPhotos] = useState<AlbumPhoto[]>([]);
  const [selected, setSelected] = useState("");
  const [selectedSeries, setSelectedSeries] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const sync = () => { const params = new URLSearchParams(window.location.search); setSelected(params.get("album") || ""); setSelectedSeries(params.get("series") || ""); };
    sync(); window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    Promise.all(["albums", "photos"].map(async (name) => {
      const response = await fetch(`/api/${name}`, { cache: "no-store", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30000)]) });
      if (!response.ok) throw new Error("Albums could not load.");
      return response.json();
    })).then(([a, p]) => { setAlbums(a.albums); setPhotos(p.photos); setError(""); })
      .catch(() => { if (!controller.signal.aborted) setError("Albums could not load."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [attempt]);
  function open(id: string) {
    window.history.pushState(null, "", id ? `/albums?album=${encodeURIComponent(id)}` : "/albums");
    setSelected(id); setSelectedSeries(""); window.scrollTo({ top: 0, behavior: "instant" });
  }
  const album = albums.find((item) => item.id === selected);
  const series = album?.series?.find((item) => item.id === selectedSeries);
  const allPhotos = album ? albumPhotos(album, photos) : [];
  const collection = series ? allPhotos.filter((photo) => series.photoIds.includes(photo.id)) : allPhotos;
  function openSeries(id: string) {
    const params = new URLSearchParams({ album: selected });
    if (id) params.set("series", id);
    window.history.pushState(null, "", `/albums?${params}`); setSelectedSeries(id);
  }
  return <main className="site-shell">
    <SiteHeader active="albums" />
    <section className="intro">
      <p className="eyebrow">{t("Albums")}</p>
      <h1>{album ? album.title : t("Collections")}</h1>
      {album?.description && <p className="album-description">{album.description}</p>}
      {selected && <button className="ghost-button" onClick={() => open("")}>{t("All albums")}</button>}
    </section>
    {loading ? <p role="status">{t("Loading albums...")}</p> : error ? <div role="alert"><p>{error}</p><button onClick={() => { setLoading(true); setAttempt(attempt + 1); }}>{t("Try again")}</button></div>
      : selected && !album ? <p>{t("Album not found.")}</p>
      : album ? <>
      {!!album.series?.length && <nav className="series-navigation" aria-label={t("Sub-series")}>
        <button type="button" aria-pressed={!series} onClick={() => openSeries("")}>{t("All photographs")}<span>{allPhotos.length}</span></button>
        {album.series.map((item) => <button type="button" key={item.id} aria-pressed={item.id === series?.id} onClick={() => openSeries(item.id)}>{item.title}<span>{allPhotos.filter((photo) => item.photoIds.includes(photo.id)).length}</span></button>)}
      </nav>}
      {series && <h2 className="series-heading">{series.title}</h2>}
      <p className="gallery-count">{collection.length} {t("photographs")}</p><section className="photo-grid" key={series?.id || album.id} aria-label={series ? `${album.title}: ${series.title}` : album.title}>
        {collection.map((photo, index) => <article className="photo-card" key={photo.id}><PhotoImage src={photo.imageUrl} alt={photo.title} eager={index === 0} /><p className="album-caption">{photo.title}</p></article>)}
        {!collection.length && <p>{t("No photographs yet.")}</p>}
      </section></> : <section className="album-grid" aria-label={t("Albums")}>
        {albums.map((item) => {
          const members = albumPhotos(item, photos);
          const cover = members.find((photo) => photo.id === item.coverId) || members[0];
          return <article className="album-card" key={item.id}>
            <div className="album-cover">{cover ? <PhotoImage src={cover.imageUrl} alt={cover.title} /> : <div className="album-placeholder">{t("No photographs yet.")}</div>}</div>
            <a href={`/albums?album=${item.id}`} onClick={(event) => { if (!event.ctrlKey && !event.metaKey && !event.shiftKey) { event.preventDefault(); open(item.id); } }}><h2>{item.title}</h2></a>
            <p className="gallery-count">{members.length} {t("photographs")}</p>
            {item.description && <p className="album-summary">{item.description}</p>}
          </article>;
        })}
        {!albums.length && <p>{t("No albums yet.")}</p>}
      </section>}
    <footer className="site-footer"><span>{t("Lensroom")}</span><Link href="/">{t("Back to gallery")}</Link></footer>
  </main>;
}
