import { describe, expect, test } from "bun:test";
import { backupFileName, createBackup, MAX_BACKUP_BYTES, parseBackup } from "./backup";

const now = new Date("2026-12-04T12:00:00Z");

describe("backup", () => {
  test("round-trips FloraScape keys and skips everything else", () => {
    const backup = createBackup(
      {
        florascape_albums: JSON.stringify([{ id: "a" }]),
        florascape_progress: JSON.stringify({ xp: 120 }),
        florascape_album_abc_quests: JSON.stringify(["q1"]),
        florascape_broken: "{not json",
        other_app: JSON.stringify({ secret: true }),
      },
      now,
    );
    expect(Object.keys(backup.data)).toEqual([
      "florascape_album_abc_quests",
      "florascape_albums",
      "florascape_progress",
    ]);
    expect(backup.exportedAt).toBe("2026-12-04T12:00:00.000Z");

    const parsed = parseBackup(JSON.stringify(backup));
    expect(parsed).toEqual({
      ok: true,
      count: 3,
      entries: {
        florascape_album_abc_quests: '["q1"]',
        florascape_albums: '[{"id":"a"}]',
        florascape_progress: '{"xp":120}',
      },
    });
  });

  test("names the file by date", () => {
    expect(backupFileName(now)).toBe("florascape-backup-2026-12-04.json");
  });

  test("rejects files that aren't backups", () => {
    expect(parseBackup("hello").ok).toBe(false);
    expect(parseBackup("null").ok).toBe(false);
    expect(parseBackup(JSON.stringify({ app: "other", version: 1, data: {} })).ok).toBe(false);
    expect(parseBackup(JSON.stringify({ app: "florascape", version: 2, data: { florascape_x: 1 } })).ok).toBe(false);
    expect(parseBackup(JSON.stringify({ app: "florascape", version: 1, data: [] })).ok).toBe(false);
    expect(parseBackup("x".repeat(MAX_BACKUP_BYTES + 1)).ok).toBe(false);
  });

  test("ignores keys outside FloraScape's namespace", () => {
    const parsed = parseBackup(JSON.stringify({ app: "florascape", version: 1, data: { token: "x", florascape_progress: { xp: 1 } } }));
    expect(parsed).toEqual({ ok: true, count: 1, entries: { florascape_progress: '{"xp":1}' } });
    expect(parseBackup(JSON.stringify({ app: "florascape", version: 1, data: { token: "x" } })).ok).toBe(false);
  });
});
