import { describe, it, expect } from "vitest";
import Database from "libsql";

// The Vercel deployment uses the `libsql` driver (Turso) in place of better-sqlite3.
// These check, against a local database, the driver behaviour the app relies on.
describe("libsql driver compatibility", () => {
  const db = new Database(":memory:");
  db.exec(`
    CREATE TABLE a (id INTEGER PRIMARY KEY AUTOINCREMENT, v TEXT);
    CREATE TABLE b (a INTEGER REFERENCES a(id));
  `);

  it("runs inserts and reads rows back", () => {
    const result = db.prepare("INSERT INTO a (v) VALUES (?)").run("x");
    expect(Number(result.lastInsertRowid)).toBe(1);
    expect(result.changes).toBe(1);
    expect(db.prepare("SELECT * FROM a WHERE id = ?").get(1)).toMatchObject({ id: 1, v: "x" });
    expect(db.prepare("SELECT * FROM a WHERE id = ?").get(99)).toBeUndefined();
    expect(db.prepare("SELECT * FROM a WHERE id IN (?, ?)").all(1, 2)).toHaveLength(1);
  });

  it("rolls back a failed transaction", () => {
    expect(() =>
      db.transaction(() => {
        db.prepare("INSERT INTO a (v) VALUES ('r')").run();
        throw new Error("stop");
      })()
    ).toThrow("stop");
    expect(db.prepare("SELECT COUNT(*) AS c FROM a").get()).toMatchObject({ c: 1 });
  });

  it("throws on a duplicate column, as the schema upgrades expect", () => {
    expect(() => db.exec("ALTER TABLE a ADD COLUMN v TEXT")).toThrow();
  });
});
