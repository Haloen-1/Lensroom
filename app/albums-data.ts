export type AlbumSeries = { id: string; title: string; photoIds: number[] };
export type Album = { id: string; title: string; description: string; photoIds: number[]; coverId: number | null; series?: AlbumSeries[] };
export type AlbumPhoto = { id: number; title: string; imageUrl: string };

export function validAlbums(value: unknown): value is Album[] {
  if (!Array.isArray(value)) return false;
  const ids = new Set<string>();
  return value.every((album) => {
    if (!album || typeof album.id !== "string" || !/^[a-zA-Z0-9-]{1,80}$/.test(album.id) || ids.has(album.id)) return false;
    ids.add(album.id);
    return typeof album.title === "string" && album.title.trim().length > 0 && album.title.length <= 160 &&
      typeof album.description === "string" && album.description.length <= 4000 &&
      Array.isArray(album.photoIds) && album.photoIds.every((id: unknown) => Number.isSafeInteger(id) && Number(id) > 0) &&
      new Set(album.photoIds).size === album.photoIds.length &&
      (album.coverId === null || album.photoIds.includes(album.coverId)) && validSeries(album.series, album.photoIds);
  });
}

function validSeries(value: unknown, photoIds: number[]) {
  if (value === undefined) return true;
  if (!Array.isArray(value)) return false;
  const ids = new Set<string>();
  const names = new Set<string>();
  return value.every((series) => {
    if (!series || typeof series.id !== "string" || !/^[a-zA-Z0-9-]{1,80}$/.test(series.id) || ids.has(series.id) ||
      typeof series.title !== "string" || !series.title.trim() || series.title.length > 160) return false;
    const name = series.title.trim().normalize("NFKC").toLowerCase();
    if (names.has(name)) return false;
    ids.add(series.id); names.add(name);
    return Array.isArray(series.photoIds) && new Set(series.photoIds).size === series.photoIds.length &&
      series.photoIds.every((id: unknown) => typeof id === "number" && photoIds.includes(id));
  });
}

export function albumPhotos(album: Album, photos: AlbumPhoto[]) {
  const byId = new Map(photos.map((photo) => [photo.id, photo]));
  return album.photoIds.flatMap((id) => { const photo = byId.get(id); return photo ? [photo] : []; });
}
