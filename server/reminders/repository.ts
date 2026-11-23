import { DatabaseSync } from "node:sqlite";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import {
  validAirDate,
  type ShowSchedule,
} from "../../src/features/shows/progress.ts";
const positive = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const hash = (token: string) =>
  createHash("sha256").update(token).digest("hex");
export interface ReminderItem {
  seriesTitle?: string;
  seriesId: number;
  episodeId: number;
  season: number;
  episode: number;
  airDate: string;
}
export class ReminderRepository {
  db: DatabaseSync;
  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db
      .exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS households (id TEXT PRIMARY KEY, timezone TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS subscriptions (household TEXT REFERENCES households(id) ON DELETE CASCADE, series INTEGER, following INTEGER NOT NULL, enabled INTEGER NOT NULL, revision INTEGER NOT NULL, baseline TEXT, PRIMARY KEY(household,series));
      CREATE TABLE IF NOT EXISTS reminders (household TEXT REFERENCES households(id) ON DELETE CASCADE, series INTEGER, episode INTEGER, payload TEXT NOT NULL, acknowledged INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(household,series,episode));
      CREATE TABLE IF NOT EXISTS snapshots (series INTEGER PRIMARY KEY, fetched INTEGER NOT NULL, payload TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS leases (name TEXT PRIMARY KEY, owner TEXT NOT NULL, expires INTEGER NOT NULL);
      PRAGMA user_version=1;`);
  }
  close() {
    this.db.close();
  }
  enroll(timezone: string) {
    new Intl.DateTimeFormat("en", { timeZone: timezone }).format();
    const token = randomBytes(32).toString("hex");
    this.db
      .prepare("INSERT INTO households VALUES (?,?)")
      .run(hash(token), timezone);
    return token;
  }
  authorize(token: string) {
    const id = hash(token);
    if (!this.db.prepare("SELECT id FROM households WHERE id=?").get(id))
      throw Error("Unauthorized");
    return id;
  }
  transaction<T>(action: () => T): T {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const value = action();
      this.db.exec("COMMIT");
      return value;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }
  follow(
    token: string,
    seriesId: number,
    following: boolean,
    enabled: boolean,
    revision: number,
  ) {
    positive.parse(seriesId);
    positive.parse(revision);
    z.boolean().parse(following);
    z.boolean().parse(enabled);
    const id = this.authorize(token);
    this.transaction(() =>
      this.writeFollow(id, seriesId, following, enabled, revision),
    );
  }
  sync(
    token: string,
    follows: Array<{
      seriesId: number;
      following: boolean;
      remindersEnabled: boolean;
      clientRevision: number;
    }>,
  ) {
    const items = z
      .array(
        z.object({
          seriesId: positive,
          following: z.boolean(),
          remindersEnabled: z.boolean(),
          clientRevision: positive,
        }),
      )
      .max(500)
      .parse(follows);
    const id = this.authorize(token);
    return this.transaction(() =>
      items.map((item) => {
        const previous = this.db
          .prepare(
            "SELECT revision,following,enabled FROM subscriptions WHERE household=? AND series=?",
          )
          .get(id, item.seriesId);
        const revision = Number(previous?.revision ?? 0);
        const conflict =
          previous &&
          revision === item.clientRevision &&
          (Boolean(previous.following) !== item.following ||
            Boolean(previous.enabled) !==
              (item.following && item.remindersEnabled));
        const status =
          revision > item.clientRevision
            ? "ignored"
            : conflict
              ? "conflict"
              : "applied";
        if (status === "applied")
          this.writeFollow(
            id,
            item.seriesId,
            item.following,
            item.remindersEnabled,
            item.clientRevision,
          );
        return {
          seriesId: item.seriesId,
          status,
          following:
            status === "applied"
              ? item.following
              : Boolean(previous!.following),
          remindersEnabled:
            status === "applied"
              ? item.following && item.remindersEnabled
              : Boolean(previous!.enabled),
          clientRevision: status === "applied" ? item.clientRevision : revision,
        };
      }),
    );
  }
  private writeFollow(
    id: string,
    seriesId: number,
    following: boolean,
    enabled: boolean,
    revision: number,
  ) {
    const previous = this.db
      .prepare(
        "SELECT revision, following FROM subscriptions WHERE household=? AND series=?",
      )
      .get(id, seriesId);
    if (previous && Number(previous.revision) > revision)
      throw Error("Stale revision");
    if (previous && Number(previous.revision) === revision) {
      const same = this.db
        .prepare(
          "SELECT following,enabled FROM subscriptions WHERE household=? AND series=?",
        )
        .get(id, seriesId)!;
      if (
        Number(same.following) !== Number(following) ||
        Number(same.enabled) !== Number(following && enabled)
      )
        throw Error("Stale revision");
      return;
    }
    this.db
      .prepare(
        `INSERT INTO subscriptions VALUES (?,?,?,?,?,NULL) ON CONFLICT(household,series) DO UPDATE SET following=excluded.following,enabled=excluded.enabled,revision=excluded.revision,baseline=CASE WHEN subscriptions.following=0 OR excluded.following=0 THEN NULL ELSE subscriptions.baseline END`,
      )
      .run(
        id,
        seriesId,
        Number(following),
        Number(following && enabled),
        revision,
      );
    if (!following || !enabled)
      this.db
        .prepare(
          "UPDATE reminders SET acknowledged=1 WHERE household=? AND series=?",
        )
        .run(id, seriesId);
  }

  inbox(token: string): ReminderItem[] {
    return this.db
      .prepare(
        "SELECT payload FROM reminders WHERE household=? AND acknowledged=0 ORDER BY series,episode",
      )
      .all(this.authorize(token))
      .map((row) => JSON.parse(String(row.payload)));
  }
  acknowledge(token: string, episodeIds: number[]) {
    z.array(positive).max(500).parse(episodeIds);
    const id = this.authorize(token);
    this.transaction(() => {
      for (const episode of episodeIds)
        this.db
          .prepare(
            "UPDATE reminders SET acknowledged=1 WHERE household=? AND episode=?",
          )
          .run(id, episode);
    });
  }
  deleteHousehold(token: string) {
    this.db
      .prepare("DELETE FROM households WHERE id=?")
      .run(this.authorize(token));
  }
  seriesIds(): number[] {
    return this.db
      .prepare(
        "SELECT DISTINCT series FROM subscriptions WHERE following=1 AND enabled=1",
      )
      .all()
      .map((r) => Number(r.series));
  }
  cached(series: number, now: number): ShowSchedule | null {
    const row = this.db
      .prepare("SELECT payload FROM snapshots WHERE series=? AND fetched>?")
      .get(series, now - 6 * 3600_000);
    return row ? JSON.parse(String(row.payload)) : null;
  }
  acquire(now: number): string | null {
    const owner = randomBytes(16).toString("hex");
    const result = this.db
      .prepare(
        `INSERT INTO leases VALUES ('check',?,?) ON CONFLICT(name) DO UPDATE SET owner=excluded.owner,expires=excluded.expires WHERE leases.expires<=?`,
      )
      .run(owner, now + 300_000, now);
    return Number(result.changes) ? owner : null;
  }
  renew(owner: string, now: number) {
    const result = this.db
      .prepare("UPDATE leases SET expires=? WHERE owner=? AND expires>?")
      .run(now + 300_000, owner, now);
    return Number(result.changes) === 1;
  }
  release(owner: string) {
    this.db.prepare("DELETE FROM leases WHERE owner=?").run(owner);
  }
  apply(snapshot: ShowSchedule, now: Date, owner: string, fresh = true) {
    this.transaction(() => {
      if (
        !this.db
          .prepare("SELECT owner FROM leases WHERE owner=? AND expires>?")
          .get(owner, now.getTime())
      )
        throw Error("Lease expired");
      if (fresh)
        this.db
          .prepare(
            "INSERT INTO snapshots VALUES (?,?,?) ON CONFLICT(series) DO UPDATE SET fetched=excluded.fetched,payload=excluded.payload",
          )
          .run(snapshot.seriesId, now.getTime(), JSON.stringify(snapshot));
      const subscriptions = this.db
        .prepare(
          "SELECT s.household,s.baseline,h.timezone FROM subscriptions s JOIN households h ON h.id=s.household WHERE series=? AND following=1 AND enabled=1",
        )
        .all(snapshot.seriesId);
      for (const subscription of subscriptions) {
        const parts = new Intl.DateTimeFormat("en-CA", {
          timeZone: String(subscription.timezone),
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        }).formatToParts(now);
        const part = (type: string) =>
          parts.find((p) => p.type === type)!.value;
        const today = `${part("year")}-${part("month")}-${part("day")}`;
        const aired = snapshot.episodes.filter(
          (e) => e.season > 0 && validAirDate(e.airDate) && e.airDate <= today,
        );
        const seen = new Set<number>(
          subscription.baseline === null
            ? []
            : JSON.parse(String(subscription.baseline)),
        );
        for (const episode of aired) {
          if (subscription.baseline !== null && !seen.has(episode.id)) {
            const item: ReminderItem = {
              seriesId: snapshot.seriesId,
              seriesTitle: snapshot.title,
              episodeId: episode.id,
              season: episode.season,
              episode: episode.number,
              airDate: episode.airDate!,
            };
            this.db
              .prepare(
                "INSERT OR IGNORE INTO reminders (household,series,episode,payload) VALUES (?,?,?,?)",
              )
              .run(
                subscription.household,
                snapshot.seriesId,
                episode.id,
                JSON.stringify(item),
              );
          }
          seen.add(episode.id);
        }
        this.db
          .prepare(
            "UPDATE subscriptions SET baseline=? WHERE household=? AND series=?",
          )
          .run(
            JSON.stringify([...seen]),
            subscription.household,
            snapshot.seriesId,
          );
      }
    });
  }
}
