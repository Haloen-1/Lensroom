import type { EditablePhoto } from "./components/photo-editor";

export type AlbumUpload = {
  id: string; file: File; state: "queued" | "uploading" | "saved" | "failed"; error?: string;
  storagePath?: string; signedUrl?: string; uploaded?: boolean; photo?: EditablePhoto;
};

async function json(response: Response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || data.message || `Upload failed (${response.status}).`);
  return data;
}

// Keep each completed stage on the queue item so retries do not upload a file twice.
export async function uploadAlbumPhoto(item: AlbumUpload, albumOnly: boolean): Promise<EditablePhoto> {
  if (item.photo) return item.photo;
  if (!item.file.type.startsWith("image/")) throw new Error("Choose an image file.");
  if (!item.storagePath) {
    const data = await json(await fetch("/api/photos/upload-url", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ filename: item.file.name, contentType: item.file.type, albumOnly }),
      signal: AbortSignal.timeout(30000),
    }));
    if (!data.storagePath || !data.signedUrl) throw new Error("Upload link was incomplete.");
    item.storagePath = data.storagePath; item.signedUrl = data.signedUrl;
  }
  if (!item.uploaded) {
    const response = await fetch(item.signedUrl!, { method: "PUT", headers: { "content-type": item.file.type }, body: item.file, signal: AbortSignal.timeout(300000) });
    if (!response.ok) throw new Error(`Photo upload failed (${response.status}).`);
    item.uploaded = true;
  }
  const data = await json(await fetch("/api/photos", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ storagePath: item.storagePath, filename: item.file.name,
      title: item.file.name.replace(/\.[^.]+$/, ""), category: "Unsorted", labels: "", notes: "", contentType: item.file.type, size: item.file.size }),
    signal: AbortSignal.timeout(30000),
  }));
  if (!data.photo?.id) throw new Error("The photo record was not returned. Retry this upload.");
  item.photo = data.photo;
  return data.photo;
}
