import { createHash } from 'node:crypto';
import { DefaultNamingStrategy, NamingStrategyInterface, Table } from 'typeorm';

/** PostgreSQL cuts identifiers longer than this, which could make two different names collide */
const MAX_IDENTIFIER_LENGTH = 63;
const HASH_LENGTH = 8;

const toUpperSnakeCase = (value: string): string =>
  value
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .toUpperCase();

/**
 * Names primary keys, unique constraints, foreign keys and indexes after what they
 * cover, in upper snake case: PK_USERS, UQ_USERS_EMAIL, FK_USERS_ROLE_ID,
 * IDX_REFRESH_TOKENS_USER_ID. TypeORM's default is a hash, which tells nobody anything
 * when it shows up in an error message.
 *
 * A name that would be longer than PostgreSQL allows is shortened and ends with a short
 * hash of the full name, so it stays readable and still unique.
 */
export class ConstraintNamingStrategy
  extends DefaultNamingStrategy
  implements NamingStrategyInterface
{
  primaryKeyName(tableOrName: Table | string, columnNames: string[]): string {
    // The primary key is the table's only one, so the columns add nothing to the name
    void columnNames;
    return this.name('PK', tableOrName, []);
  }

  uniqueConstraintName(
    tableOrName: Table | string,
    columnNames: string[],
  ): string {
    return this.name('UQ', tableOrName, columnNames);
  }

  relationConstraintName(
    tableOrName: Table | string,
    columnNames: string[],
  ): string {
    return this.name('REL', tableOrName, columnNames);
  }

  foreignKeyName(tableOrName: Table | string, columnNames: string[]): string {
    return this.name('FK', tableOrName, columnNames);
  }

  indexName(tableOrName: Table | string, columnNames: string[]): string {
    return this.name('IDX', tableOrName, columnNames);
  }

  private name(
    prefix: string,
    tableOrName: Table | string,
    columnNames: string[],
  ): string {
    const table = toUpperSnakeCase(this.getTableName(tableOrName));
    // Sorted so the same columns in another order give the same name
    const columns = [...columnNames].sort().map(toUpperSnakeCase);
    const name = [prefix, table, ...columns].join('_');

    if (name.length <= MAX_IDENTIFIER_LENGTH) return name;

    const hash = createHash('sha1')
      .update(name)
      .digest('hex')
      .slice(0, HASH_LENGTH)
      .toUpperCase();
    return `${name.slice(0, MAX_IDENTIFIER_LENGTH - HASH_LENGTH - 1)}_${hash}`;
  }
}
