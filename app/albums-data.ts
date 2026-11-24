export type Album = { id: string; title: string; description: string; photoIds: number[]; coverId: number | null };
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
      (album.coverId === null || album.photoIds.includes(album.coverId));
  });
}

export function albumPhotos(album: Album, photos: AlbumPhoto[]) {
  const byId = new Map(photos.map((photo) => [photo.id, photo]));
  return album.photoIds.flatMap((id) => { const photo = byId.get(id); return photo ? [photo] : []; });
}
