import { validAlbums } from "../../albums-data";
import { requireStudioSession } from "../studio-auth";
import { supabaseRequest } from "../supabase";

const key = "albums_v1";
const endpoint = "/rest/v1/studio_settings";
const headers = { "cache-control": "no-store" };
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const response = await supabaseRequest(`${endpoint}?select=value,updated_at&key=eq.${key}&limit=1`, { cache: "no-store" });
    if (!response.ok) throw new Error();
    const [row] = await response.json();
    const albums = row ? JSON.parse(row.value) : [];
    if (!validAlbums(albums)) throw new Error();
    return Response.json({ albums, version: row?.updated_at ?? null }, { headers });
  } catch {
    return Response.json({ error: "Could not load albums. Please retry." }, { status: 503, headers });
  }
}

export async function PUT(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return Response.json({ error: "Invalid origin." }, { status: 403 });
  try {
    const unauthorized = await requireStudioSession(request);
    if (unauthorized) return unauthorized;
    const raw = await request.text();
    if (raw.length > 1000000) return Response.json({ error: "Album collection is too large." }, { status: 413 });
    let body;
    try { body = JSON.parse(raw); } catch { return Response.json({ error: "Invalid album data." }, { status: 400 }); }
    if (!body || !validAlbums(body.albums) || !(body.version === null || (typeof body.version === "string" && Number.isFinite(Date.parse(body.version))))) {
      return Response.json({ error: "Check album names, covers, and photo selections." }, { status: 400 });
    }
    const version = new Date(Math.max(Date.now(), body.version ? Date.parse(body.version) + 1 : 0)).toISOString();
    // Compare revisions so another Studio tab cannot silently overwrite an album edit.
    const response = await supabaseRequest(body.version === null
      ? `${endpoint}?on_conflict=key&select=updated_at`
      : `${endpoint}?key=eq.${key}&updated_at=eq.${encodeURIComponent(body.version)}&select=updated_at`, {
      method: body.version === null ? "POST" : "PATCH",
      headers: { prefer: body.version === null ? "resolution=ignore-duplicates,return=representation" : "return=representation" },
      body: JSON.stringify({ key, value: JSON.stringify(body.albums), updated_at: version }),
    });
    if (!response.ok) throw new Error();
    const rows = await response.json();
    if (!rows.length) return Response.json({ error: "Albums changed in another tab. Reload saved albums before trying again." }, { status: 409 });
    return Response.json({ albums: body.albums, version: rows[0].updated_at }, { headers });
  } catch {
    return Response.json({ error: "Could not save albums. Your edits are still here." }, { status: 503 });
  }
}
