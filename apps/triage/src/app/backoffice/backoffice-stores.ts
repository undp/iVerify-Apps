import { Injectable, OnApplicationShutdown } from '@nestjs/common';
import * as pg from 'pg';
import { DataSource, EntityManager } from 'typeorm';
import {
  buildDataSourceOptions,
  IntakeRecorder,
  TiplineStore,
} from '@iverify/backoffice-db';
import { TriageConfig } from '../config';

/**
 * The back office's database, which triage writes intakes to directly, with the back office's own entities
 * (libs/backoffice-db). The back office owns the tables and runs their migrations; triage never does. It connects only
 * when first used, so a country that still sends to Meedan Check needs no database settings at all.
 */
@Injectable()
export class BackofficeStores implements OnApplicationShutdown {
  private dataSource?: DataSource;
  private connecting?: Promise<EntityManager>;
  private intakeRecorder?: IntakeRecorder;
  private tiplineStore?: TiplineStore;

  constructor(private readonly config: TriageConfig) {}

  /** Whether intakes go to the back office (and so whether the tiplines can run). */
  get enabled(): boolean {
    return this.config.intakeTarget === 'backoffice';
  }

  get intakes(): IntakeRecorder {
    this.intakeRecorder ??= new IntakeRecorder(() => this.connect());
    return this.intakeRecorder;
  }

  get tipline(): TiplineStore {
    this.tiplineStore ??= new TiplineStore(() => this.connect());
    return this.tiplineStore;
  }

  async onApplicationShutdown(): Promise<void> {
    if (this.dataSource?.isInitialized) await this.dataSource.destroy();
  }

  private connect(): Promise<EntityManager> {
    // A failed connection is tried again next time instead of being remembered
    this.connecting ??= this.open().catch((error) => {
      this.connecting = undefined;
      throw error;
    });
    return this.connecting;
  }

  private async open(): Promise<EntityManager> {
    const missing = this.config.missingDatabaseSettings;
    if (missing.length) {
      throw new Error(
        `The back office's database is not set up: ${missing.join(', ')} must be set`,
      );
    }
    const { host, port, user, password, name } = this.config.database;
    const dataSource = new DataSource({
      ...buildDataSourceOptions({
        host: host as string,
        port,
        user: user as string,
        password: password as string,
        name: name as string,
      }),
      // Given explicitly: TypeORM would load it by name, which the bundle would not know it needs
      driver: pg,
      // The back office runs the migrations; triage only connects to the schema they made
      migrations: [],
      migrationsRun: false,
      extra: { max: 5 },
    });
    await dataSource.initialize();
    this.dataSource = dataSource;
    return dataSource.manager;
  }
}
