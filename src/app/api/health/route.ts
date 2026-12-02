// Health probe used by the hosting platform only.
// The app itself is 100% client-side: no database, no auth, no data upload.
export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({ ok: true, app: "excel-hypothesis-testing-studio" });
}
