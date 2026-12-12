/** A download name prefixed with the app's name: ("GoalNexa", "export-2026-12-02") -> "goalnexa-export-2026-12-02.json". */
export function exportFileName(appName: string | undefined, rest: string): string {
  const slug = (appName ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${slug || "export"}-${rest}.json`;
}
