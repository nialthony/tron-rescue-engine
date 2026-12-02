import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config/index.js';

export interface ReportRecord {
  id: string;
  address: string;
  network: string;
  created_at: string;
  scan_json: string;
}

export interface AuditRecord {
  id: string;
  created_at: string;
  action: string;
  source_address: string | null;
  destination_address: string | null;
  network: string | null;
  asset: string | null;
  proposal_id: string | null;
  status: string | null;
  tx_hash: string | null;
  details_json: string;
}

/**
 * Data layer is intentionally thin. SQLite is used for local development and
 * the repository interface is designed so a PostgreSQL implementation can be
 * added without changing route/service code.
 */
export interface Repository {
  saveReport(report: ReportRecord): void;
  getReport(id: string): ReportRecord | undefined;
  appendAudit(entry: AuditRecord): void;
  listAudit(limit: number): AuditRecord[];
  close(): void;
}

class SqliteRepository implements Repository {
  private db: Database.Database;

  constructor(dbPath: string) {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    this.db = new Database(dbPath);
    this.db.pragma('journal_mode = WAL');
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS reports (
        id TEXT PRIMARY KEY,
        address TEXT NOT NULL,
        network TEXT NOT NULL,
        created_at TEXT NOT NULL,
        scan_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS audit_log (
        id TEXT PRIMARY KEY,
        created_at TEXT NOT NULL,
        action TEXT NOT NULL,
        source_address TEXT,
        destination_address TEXT,
        network TEXT,
        asset TEXT,
        proposal_id TEXT,
        status TEXT,
        tx_hash TEXT,
        details_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_audit_created_at ON audit_log(created_at DESC);
    `);
  }

  saveReport(report: ReportRecord): void {
    this.db
      .prepare('INSERT OR REPLACE INTO reports (id, address, network, created_at, scan_json) VALUES (?, ?, ?, ?, ?)')
      .run(report.id, report.address, report.network, report.created_at, report.scan_json);
  }

  getReport(id: string): ReportRecord | undefined {
    return this.db.prepare('SELECT * FROM reports WHERE id = ?').get(id) as ReportRecord | undefined;
  }

  appendAudit(entry: AuditRecord): void {
    this.db
      .prepare(
        `INSERT INTO audit_log (id, created_at, action, source_address, destination_address, network, asset, proposal_id, status, tx_hash, details_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        entry.id,
        entry.created_at,
        entry.action,
        entry.source_address,
        entry.destination_address,
        entry.network,
        entry.asset,
        entry.proposal_id,
        entry.status,
        entry.tx_hash,
        entry.details_json
      );
  }

  listAudit(limit: number): AuditRecord[] {
    return this.db.prepare('SELECT * FROM audit_log ORDER BY created_at DESC LIMIT ?').all(limit) as AuditRecord[];
  }

  close(): void {
    this.db.close();
  }
}

let repository: Repository | null = null;

export function getRepository(): Repository {
  if (!repository) {
    repository = new SqliteRepository(config.databaseUrl);
  }
  return repository;
}

export function setRepositoryForTests(repo: Repository | null): void {
  repository = repo;
}