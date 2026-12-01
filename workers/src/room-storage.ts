import type { RoomState } from "@repo/shared/contract";

export type PendingKind = "result" | "void";

export interface PendingRow {
  id: number;
  kind: PendingKind;
  body: string;
  attempts: number;
  nextTry: number;
  firstTry: number;
}

/** The Room object's SQLite tables: the machine state in one row, and calls still to deliver. */
export class RoomStorage {
  constructor(private readonly sql: SqlStorage) {
    sql.exec(
      "CREATE TABLE IF NOT EXISTS room (id INTEGER PRIMARY KEY CHECK (id = 1), state TEXT NOT NULL)",
    );
    sql.exec(
      "CREATE TABLE IF NOT EXISTS pending (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, body TEXT NOT NULL, attempts INTEGER NOT NULL, next_try INTEGER NOT NULL, first_try INTEGER NOT NULL)",
    );
  }

  load(): RoomState | null {
    const row = this.sql
      .exec<{ state: string }>("SELECT state FROM room WHERE id = 1")
      .toArray()[0];
    return row ? (JSON.parse(row.state) as RoomState) : null;
  }

  /** Saves everything but the current drawing, which lives in memory only. */
  save(state: RoomState): void {
    const stored = JSON.stringify({ ...state, ops: [] });
    this.sql.exec(
      "INSERT INTO room (id, state) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET state = excluded.state",
      stored,
    );
  }

  enqueue(kind: PendingKind, body: unknown, now: number): void {
    this.sql.exec(
      "INSERT INTO pending (kind, body, attempts, next_try, first_try) VALUES (?, ?, 0, ?, ?)",
      kind,
      JSON.stringify(body),
      now,
      now,
    );
  }

  due(now: number): PendingRow[] {
    return this.sql
      .exec<{
        id: number;
        kind: PendingKind;
        body: string;
        attempts: number;
        next_try: number;
        first_try: number;
      }>("SELECT * FROM pending WHERE next_try <= ? ORDER BY id", now)
      .toArray()
      .map((r) => ({
        id: r.id,
        kind: r.kind,
        body: r.body,
        attempts: r.attempts,
        nextTry: r.next_try,
        firstTry: r.first_try,
      }));
  }

  retryAt(id: number, attempts: number, nextTry: number): void {
    this.sql.exec(
      "UPDATE pending SET attempts = ?, next_try = ? WHERE id = ?",
      attempts,
      nextTry,
      id,
    );
  }

  drop(id: number): void {
    this.sql.exec("DELETE FROM pending WHERE id = ?", id);
  }

  nextPendingAt(): number | null {
    const row = this.sql
      .exec<{ at: number | null }>("SELECT MIN(next_try) AS at FROM pending")
      .toArray()[0];
    return row?.at ?? null;
  }

  clearRoom(): void {
    this.sql.exec("DELETE FROM room");
  }
}
