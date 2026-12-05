import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { parseImport } from '../src/app/core/data.ts';

export const defaultDatabase = fileURLToPath(new URL('../.reptrx/inbox.sqlite', import.meta.url));
export function openDatabase(path = process.env.REPTRX_DATABASE ?? defaultDatabase) {
  if (path !== ':memory:') mkdirSync(dirname(resolve(path)), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS inbox (key TEXT PRIMARY KEY, payload TEXT NOT NULL, hash TEXT NOT NULL, version INTEGER NOT NULL, state TEXT NOT NULL, received_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS inbox_history (key TEXT NOT NULL, version INTEGER NOT NULL, payload TEXT NOT NULL, replaced_at TEXT NOT NULL, PRIMARY KEY(key, version));`);
  const get = (key) => db.prepare('SELECT value FROM settings WHERE key=?').get(key)?.value;
  const set = (key, value) =>
    db
      .prepare(
        'INSERT INTO settings VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
      )
      .run(key, value);
  const profiles = () => JSON.parse(get('profiles') ?? '[]');
  const enabled = () => get('enabled') === 'true';
  const transaction = (fn) => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  };
  const requireEnabled = () => {
    if (!enabled())
      throw new Error('Recepción desactivada. Actívala desde la pantalla ChatGPT de REPTRX.');
  };
  const touch = () => set('last_tool_at', new Date().toISOString());
  return {
    close: () => db.close(),
    profiles,
    status: () => ({
      enabled: enabled(),
      profiles: profiles(),
      lastToolAt: get('last_tool_at') ?? null,
      pending: db.prepare("SELECT COUNT(*) AS total FROM inbox WHERE state='pending'").get().total,
    }),
    configure(input) {
      return transaction(() => {
        const checked = parseImport(
          JSON.stringify({ version: 1, profiles: input, measurements: [], workouts: [] }),
        );
        const old = profiles();
        for (const p of old)
          if (!checked.profiles.some((n) => n.id === p.id && n.display_name === p.display_name))
            throw new Error('El puente ya tiene perfiles vinculados. Conserva sus IDs y nombres.');
        if (checked.profiles.some((p) => p.id.startsWith('demo-')))
          throw new Error('Usa perfiles personales, no los perfiles DEMO.');
        set('profiles', JSON.stringify(checked.profiles));
        set('enabled', 'true');
        return this.status();
      });
    },
    disable() {
      set('enabled', 'false');
      return this.status();
    },
    listProfiles() {
      requireEnabled();
      touch();
      return profiles();
    },
    recent(profileId) {
      requireEnabled();
      if (!profiles().some((p) => p.id === profileId)) throw new Error('Perfil no autorizado.');
      touch();
      return db
        .prepare(
          'SELECT key, payload, version, state, received_at FROM inbox ORDER BY received_at DESC',
        )
        .all()
        .filter((r) => JSON.parse(r.payload).profiles[0].id === profileId)
        .slice(0, 30)
        .map((r) => ({ ...r, payload: JSON.parse(r.payload) }));
    },
    submit(kind, record) {
      return transaction(() => {
        requireEnabled();
        const profile = profiles().find((p) => p.id === record.profile_id);
        if (!profile) throw new Error('Perfil no autorizado. Consulta list_profiles primero.');
        const payload = parseImport(
          JSON.stringify({
            version: 1,
            profiles: [profile],
            measurements: kind === 'measurement' ? [record] : [],
            workouts: kind === 'workout' ? [record] : [],
          }),
        );
        const json = JSON.stringify(payload, (_k, v) =>
          v && typeof v === 'object' && !Array.isArray(v)
            ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)))
            : v,
        );
        const hash = createHash('sha256').update(json).digest('hex');
        const key = `${kind}:${record.id}`;
        const old = db.prepare('SELECT * FROM inbox WHERE key=?').get(key);
        if (old && JSON.parse(old.payload).profiles[0].id !== record.profile_id)
          throw new Error('Este ID pertenece a otro perfil.');
        touch();
        if (old?.hash === hash)
          return {
            key,
            version: old.version,
            state: old.state,
            duplicate: true,
            message:
              old.state === 'imported'
                ? 'Este registro ya se importó.'
                : 'Ya está en la bandeja, pendiente de revisar.',
          };
        if (
          db.prepare("SELECT COUNT(*) AS total FROM inbox WHERE state='pending'").get().total >=
            500 &&
          !old
        )
          throw new Error('La bandeja está llena. Revisa los registros pendientes.');
        const now = new Date().toISOString();
        const version = (old?.version ?? 0) + 1;
        if (old)
          db.prepare('INSERT INTO inbox_history VALUES(?,?,?,?)').run(
            key,
            old.version,
            old.payload,
            now,
          );
        db.prepare(
          "INSERT INTO inbox VALUES(?,?,?,?,'pending',?) ON CONFLICT(key) DO UPDATE SET payload=excluded.payload,hash=excluded.hash,version=excluded.version,state='pending',received_at=excluded.received_at",
        ).run(key, json, hash, version, now);
        return {
          key,
          version,
          state: 'pending',
          duplicate: false,
          message:
            'Recibido en REPTRX. Falta revisar y confirmar en la app; aún no está en el historial.',
        };
      });
    },
    pending() {
      return db
        .prepare(
          "SELECT key,version,payload,received_at FROM inbox WHERE state='pending' ORDER BY received_at ASC LIMIT 100",
        )
        .all()
        .map((r) => ({ ...r, payload: JSON.parse(r.payload) }));
    },
    acknowledge(key, version) {
      const result = db
        .prepare("UPDATE inbox SET state='imported' WHERE key=? AND version=?")
        .run(key, version);
      if (!result.changes)
        throw new Error(
          'El registro cambió mientras lo revisabas. Actualiza la bandeja para revisar su nueva versión.',
        );
      return { ok: true };
    },
  };
}
