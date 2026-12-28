import { EntityManager } from 'typeorm';

/**
 * How a store reaches the database: an entity manager, or a function that gives one (so a service can connect only
 * when it first needs to). A manager bound to an open transaction works too; the store's own transactions then
 * become savepoints inside it.
 */
export type DatabaseAccess = EntityManager | (() => Promise<EntityManager>);

export const managerOf = (access: DatabaseAccess): Promise<EntityManager> =>
  typeof access === 'function' ? access() : Promise.resolve(access);

/** PostgreSQL error 23505: a unique key refused a second row (TypeORM keeps the driver's error). */
export const isUniqueViolation = (error: unknown): boolean => {
  const failure = error as { code?: string; driverError?: { code?: string } };
  return failure?.code === '23505' || failure?.driverError?.code === '23505';
};
