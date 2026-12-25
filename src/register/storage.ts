import {
  blank,
  checkBook,
  type Book,
  type Customer,
  type Entry,
} from "./model";
type SQL = {
  execSync: (query: string) => void;
  runSync: (query: string, ...values: (string | number)[]) => unknown;
  getAllSync: <T>(query: string) => T[];
};
export class Register {
  constructor(private db: SQL) {
    db.execSync(`PRAGMA foreign_keys=ON;
 PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS customers(id TEXT PRIMARY KEY, data TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS movements(id TEXT PRIMARY KEY, customer TEXT NOT NULL REFERENCES customers(id),day TEXT NOT NULL,kind TEXT NOT NULL,data TEXT NOT NULL);
 CREATE UNIQUE INDEX IF NOT EXISTS one_drop ON movements(customer,day) WHERE kind='delivery';
 CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY,v TEXT NOT NULL);
 PRAGMA user_version=1;`);
  }
  get(key: "settings" | "revision" | "safety" | "drive") {
    return this.db.getAllSync<{ v: string }>(
      `SELECT v FROM meta WHERE k='${key}'`,
    )[0]?.v;
  }
  private put(k: string, value: string) {
    this.db.runSync("INSERT OR REPLACE INTO meta(k,v) VALUES (?,?)", k, value);
  }
  setDrive(v: object) {
    this.put("drive", JSON.stringify(v));
  }
  rev() {
    return Number(this.get("revision") || 0);
  }
  private rows<T>(table: "customers" | "movements"): T[] {
    return this.db
      .getAllSync<{ data: string }>(
        "SELECT data FROM " + table + " ORDER BY rowid",
      )
      .map((x) => JSON.parse(x.data));
  }
  load(): Book {
    return {
      ...blank(),
      ...JSON.parse(this.get("settings") || "{}"),
      people: this.rows<Customer>("customers"),
      entries: this.rows<Entry>("movements"),
    };
  }
  recovery(): Book | null {
    const raw = this.get("safety");
    return raw ? checkBook(JSON.parse(raw)) : null;
  }
  restore(next: Book, expected: number, drive?: object) {
    this.save(next, expected, true, drive);
  }
  save(input: Book, expected: number, safety = false, drive?: object) {
    const next = checkBook(input);
    const db = this.db;
    db.execSync("BEGIN IMMEDIATE");
    try {
      if (this.rev() !== expected) throw Error("stale");
      const old = this.load();
      if (safety) this.put("safety", JSON.stringify(old));
      const people = new Map(next.people.map((c) => [c.id, c]));
      const entries = new Map(next.entries.map((e) => [e.id, e]));
      for (const e of old.entries) {
        const curr = entries.get(e.id);
        if (curr && JSON.stringify(curr) === JSON.stringify(e)) {
          entries.delete(e.id);
          continue;
        }
        db.runSync("DELETE FROM movements WHERE id=?", e.id);
      }
      for (const c of old.people) {
        const curr = people.get(c.id);
        if (!curr) db.runSync("DELETE FROM customers WHERE id=?", c.id);
        else if (JSON.stringify(c) === JSON.stringify(curr))
          people.delete(c.id);
      }
      for (const c of people.values())
        db.runSync(
          "INSERT INTO customers(id,data) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
          c.id,
          JSON.stringify(c),
        );
      for (const e of entries.values())
        db.runSync(
          "INSERT INTO movements VALUES (?,?,?,?,?)",
          e.id,
          e.customer,
          e.day,
          e.kind,
          JSON.stringify(e),
        );
      this.put(
        "settings",
        JSON.stringify({
          business: next.business,
          phone: next.phone,
          hi: next.hi,
        }),
      );
      this.put("revision", String(expected + 1));
      if (drive) this.setDrive(drive);
      db.execSync("COMMIT");
    } catch (err) {
      db.execSync("ROLLBACK");
      throw err;
    }
  }
}
