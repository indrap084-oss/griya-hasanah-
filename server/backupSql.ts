import type { DatabaseSync } from 'node:sqlite';

interface SqliteMasterRow {
  type: string;
  name: string;
  tbl_name: string;
  sql: string | null;
}

interface TableInfoRow {
  name: string;
}

const PREFERRED_TABLE_ORDER = [
  'admins',
  'pengaturan_perumahan',
  'pengaturan_pengingat',
  'rumah',
  'warga',
  'tagihan_ipl',
  'pembayaran',
  'bukti_pembayaran',
  'riwayat_verifikasi',
  'permintaan_reset_password',
  'notifikasi_warga',
  'riwayat_pengingat',
  'pengaturan_autodebet',
  'riwayat_autodebet',
];

function quoteIdent(identifier: string): string {
  return `"${identifier.replace(/"/g, '""')}"`;
}

function escapeSqlString(str: string): string {
  if (!/[\r\n\0]/.test(str)) {
    return `'${str.replace(/'/g, "''")}'`;
  }

  const parts: string[] = [];
  let buf = '';
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code === 0 || code === 10 || code === 13) {
      if (buf.length > 0) {
        parts.push(`'${buf.replace(/'/g, "''")}'`);
        buf = '';
      }
      parts.push(`char(${code})`);
    } else {
      buf += str[i];
    }
  }
  if (buf.length > 0) {
    parts.push(`'${buf.replace(/'/g, "''")}'`);
  }

  return parts.length > 0 ? parts.join(' || ') : "''";
}

function toSqlLiteral(value: unknown): string {
  if (value === null || value === undefined) {
    return 'NULL';
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : 'NULL';
  }
  if (typeof value === 'bigint') {
    return String(value);
  }
  if (typeof value === 'boolean') {
    return value ? '1' : '0';
  }
  if (value instanceof Uint8Array || Buffer.isBuffer(value)) {
    return `X'${Buffer.from(value).toString('hex')}'`;
  }
  return escapeSqlString(String(value));
}

export function generateSqlDump(db: DatabaseSync): string {
  const lines: string[] = [];
  const exportedAt = new Date().toISOString();

  db.exec('BEGIN;');
  let committed = false;
  try {
    const masterRows = db
      .prepare(
        `SELECT type, name, tbl_name, sql
         FROM sqlite_master
         WHERE name NOT LIKE 'sqlite_%'
           AND sql IS NOT NULL`
      )
      .all() as unknown as SqliteMasterRow[];

    const tableRows = masterRows.filter((row) => row.type === 'table');
    const secondaryRows = masterRows.filter((row) => row.type !== 'table');

    const orderIndex = new Map<string, number>();
    PREFERRED_TABLE_ORDER.forEach((name, idx) => orderIndex.set(name, idx));

    const orderedTables = [...tableRows].sort((a, b) => {
      const idxA = orderIndex.get(a.name) ?? Number.MAX_SAFE_INTEGER;
      const idxB = orderIndex.get(b.name) ?? Number.MAX_SAFE_INTEGER;
      if (idxA !== idxB) return idxA - idxB;
      return a.name.localeCompare(b.name);
    });

    lines.push('-- ================================================================');
    lines.push('-- PORTAL IPL PERUMAHAN - CADANGAN DATABASE LENGKAP (SQL DUMP)');
    lines.push(`-- Diekspor pada : ${exportedAt}`);
    lines.push(`-- Jumlah Tabel  : ${orderedTables.length}`);
    lines.push('-- Format        : SQLite SQL Dump (Kompatibel sqlite3 / DB Browser)');
    lines.push('-- ================================================================');
    lines.push('');
    lines.push('PRAGMA foreign_keys = OFF;');
    lines.push('BEGIN TRANSACTION;');
    lines.push('');

    // Drop existing tables in reverse dependency order before recreating
    if (orderedTables.length > 0) {
      lines.push('-- Hapus tabel lama jika melakukan restore ke database yang sudah ada');
      for (let i = orderedTables.length - 1; i >= 0; i--) {
        lines.push(`DROP TABLE IF EXISTS ${quoteIdent(orderedTables[i].name)};`);
      }
      lines.push('');
    }

    let totalRows = 0;

    for (const table of orderedTables) {
      const quotedTable = quoteIdent(table.name);
      lines.push(`-- ----------------------------------------------------------------`);
      lines.push(`-- Struktur & Data Tabel: ${table.name}`);
      lines.push(`-- ----------------------------------------------------------------`);
      if (table.sql) {
        const trimmedSql = table.sql.trim().replace(/;+$/, '');
        lines.push(`${trimmedSql};`);
      }

      const columnsInfo = db
        .prepare(`PRAGMA table_info(${quotedTable})`)
        .all() as unknown as TableInfoRow[];
      const colNames = columnsInfo.map((c) => c.name);

      if (colNames.length > 0) {
        const rows = db
          .prepare(`SELECT * FROM ${quotedTable}`)
          .all() as unknown as Array<Record<string, unknown>>;

        if (rows.length > 0) {
          const quotedCols = colNames.map(quoteIdent).join(', ');
          for (const row of rows) {
            const valuesSql = colNames.map((col) => toSqlLiteral(row[col])).join(', ');
            lines.push(`INSERT INTO ${quotedTable} (${quotedCols}) VALUES (${valuesSql});`);
          }
          totalRows += rows.length;
        }
      }
      lines.push('');
    }

    // Preserve AUTOINCREMENT counters when sqlite_sequence exists
    const hasSeqTable = db
      .prepare(
        `SELECT 1 AS ok FROM sqlite_master WHERE type = 'table' AND name = 'sqlite_sequence'`
      )
      .get();

    if (hasSeqTable) {
      const seqRows = db
        .prepare('SELECT name, seq FROM sqlite_sequence')
        .all() as unknown as Array<{ name: string; seq: number }>;
      if (seqRows.length > 0) {
        lines.push('-- Sinkronisasi nilai AUTOINCREMENT');
        lines.push('DELETE FROM "sqlite_sequence";');
        for (const seqRow of seqRows) {
          lines.push(
            `INSERT INTO "sqlite_sequence" ("name", "seq") VALUES (${toSqlLiteral(seqRow.name)}, ${toSqlLiteral(seqRow.seq)});`
          );
        }
        lines.push('');
      }
    }

    // Emit custom indexes, views, and triggers
    if (secondaryRows.length > 0) {
      lines.push('-- Indeks, View, dan Trigger Tambahan');
      for (const item of secondaryRows) {
        if (item.sql) {
          const trimmedSql = item.sql.trim().replace(/;+$/, '');
          lines.push(`${trimmedSql};`);
        }
      }
      lines.push('');
    }

    lines.push('COMMIT;');
    lines.push('PRAGMA foreign_keys = ON;');
    lines.push(`-- Selesai. Total baris diekspor: ${totalRows}`);
    lines.push('');

    db.exec('COMMIT;');
    committed = true;
  } finally {
    if (!committed) {
      try {
        db.exec('ROLLBACK;');
      } catch {
        // ignore rollback failure
      }
    }
  }

  return lines.join('\n');
}
