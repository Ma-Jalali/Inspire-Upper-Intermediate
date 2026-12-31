// The parts of the teacher function that need no server, so they can be tested on their own.
export const PASSWORD_MIN = 10;
export function passwordProblem(p: unknown): string | null {
  if (typeof p !== "string" || p.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`;
  if (new TextEncoder().encode(p).length > 72) return "That password is too long.";
  if (new Set(p).size < 5) return "Please choose a stronger password.";
  return null;
}
/* only this is kept in the database, so reading the table doesn't give anyone the link */
export async function linkHash(token: string): Promise<string> {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)))].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export const id = (n: unknown) => { const v = Math.trunc(Number(n)); return v > 0 && v < 1e15 ? v : 0; };
/* the same rules as the student chat function: photos and PDFs, checked by their first bytes */
const START: Record<string, (b: string) => boolean> = {
  "image/jpeg": (b) => b.startsWith("\xff\xd8\xff"),
  "image/png": (b) => b.startsWith("\x89PNG"),
  "image/webp": (b) => b.startsWith("RIFF") && b.slice(8, 12) === "WEBP",
  "application/pdf": (b) => b.startsWith("%PDF-"),
};
// deno-lint-ignore no-explicit-any
export function cleanFile(f: any): Record<string, unknown> {
  const mime = String(f?.mime ?? ""), data = String(f?.data ?? ""), pdf = mime === "application/pdf";
  if (!Object.hasOwn(START, mime)) return { error: "Photos and PDFs only." };
  if (data.length > 4_300_000) return { error: "That file is too big." };
  if (data.length < 24 || data.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return { error: "That file can't be read." };
  const size = data.length / 4 * 3 - (data.endsWith("==") ? 2 : data.endsWith("=") ? 1 : 0);
  if (size > (pdf ? 3 * 1048576 : 450 * 1024)) return { error: "That file is too big." };
  if (!START[mime](atob(data.slice(0, 24)))) return { error: "That file can't be read." };
  const side = (n: unknown) => { const v = Math.round(Number(n)); return v > 0 && v < 10000 ? v : null; };
  // deno-lint-ignore no-control-regex
  const name = String(f?.name ?? "").replace(/[\u0000-\u001f\\/:*?"<>|]+/g, " ").trim().slice(0, 90) || (pdf ? "file.pdf" : "photo.jpg");
  return { name, mime, size, w: side(f?.w), h: side(f?.h), data };
}
