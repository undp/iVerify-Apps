import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { DEFAULT_ROLES } from './default-roles';
import { Permission } from '../common/permissions';
import { Role } from '@iverify/backoffice-db';

@Injectable()
export class RolesService {
  private readonly logger = new Logger(RolesService.name);

  constructor(
    @InjectRepository(Role) private readonly roles: Repository<Role>,
  ) {}

  findAll(): Promise<Role[]> {
    return this.roles.find({ order: { name: 'ASC' } });
  }

  /** Runs the work in one transaction. Pass the manager to the methods below to include them. */
  runInTransaction<T>(
    work: (manager: EntityManager) => Promise<T>,
  ): Promise<T> {
    return this.roles.manager.transaction(work);
  }

  async getById(id: string, manager?: EntityManager): Promise<Role> {
    const repository = manager ? manager.getRepository(Role) : this.roles;
    const role = await repository.findOne({ where: { id } });
    if (!role) throw new NotFoundException('Role not found');
    return role;
  }

  /** Role names are unique regardless of upper or lower case. */
  findByName(name: string): Promise<Role | null> {
    return this.roles
      .createQueryBuilder('role')
      .where('LOWER(role.name) = LOWER(:name)', { name: name.trim() })
      .getOne();
  }

  /** Role keys are unique. */
  findByKey(key: string): Promise<Role | null> {
    return this.roles.findOne({ where: { key } });
  }

  create(
    data: {
      key: string;
      name: string;
      description: string | null;
      permissions: string[];
    },
    manager?: EntityManager,
  ): Promise<Role> {
    const repository = manager ? manager.getRepository(Role) : this.roles;
    return repository.save(repository.create(data));
  }

  async update(
    id: string,
    changes: {
      name?: string;
      description?: string | null;
      permissions?: string[];
    },
    manager?: EntityManager,
  ): Promise<Role> {
    const repository = manager ? manager.getRepository(Role) : this.roles;
    await repository.update(
      { id },
      {
        ...(changes.name !== undefined && { name: changes.name }),
        ...(changes.description !== undefined && {
          description: changes.description,
        }),
        ...(changes.permissions !== undefined && {
          permissions: changes.permissions,
        }),
      },
    );
    return this.getById(id, manager);
  }

  async remove(id: string, manager?: EntityManager): Promise<void> {
    const repository = manager ? manager.getRepository(Role) : this.roles;
    await repository.delete({ id });
  }

  /** The oldest role that grants the permission, whatever admins have renamed it to. */
  findFirstWithPermission(permission: Permission): Promise<Role | null> {
    return this.roles
      .createQueryBuilder('role')
      .where(':permission = ANY(role.permissions)', { permission })
      .orderBy('role.createdAt', 'ASC')
      .getOne();
  }

  /** The names and descriptions of the new roles in the delivered languages (English is the role's own). */
  private async seedTexts(manager: EntityManager, created: Role[]) {
    const languages: { id: string; code: string }[] = await manager.query(
      `SELECT "id", "code" FROM "languages" WHERE "code" IN ('en', 'fr', 'es')`,
    );
    for (const role of created) {
      const defaults = DEFAULT_ROLES.find((item) => item.key === role.key);
      if (!defaults) continue;
      for (const language of languages) {
        const texts =
          language.code === 'en'
            ? { name: defaults.name, description: defaults.description }
            : defaults.texts[language.code as 'fr' | 'es'];
        for (const field of ['name', 'description'] as const) {
          await manager.query(
            `INSERT INTO "translations" ("languageId", "entityType", "entityId", "field", "value") VALUES ($1, 'role', $2, $3, $4)
             ON CONFLICT ("languageId", "entityType", "entityId", "field") DO NOTHING`,
            [language.id, role.id, field, texts[field]],
          );
        }
      }
    }
  }

  /**
   * Creates the default roles on a fresh install, when there are no roles at all. After that the
   * roles belong to the admins, so a default role that was renamed or removed is never brought back.
   */
  async seedDefaultRoles(): Promise<void> {
    await this.roles.manager.transaction(async (manager) => {
      // One instance at a time, so two instances starting together cannot both seed
      await manager.query(
        `SELECT pg_advisory_xact_lock(hashtext('iverify:seed-default-roles'))`,
      );
      const roles = manager.getRepository(Role);
      if ((await roles.count()) > 0) return;

      // Made together they would all get the time the transaction started; a millisecond apart they list in this order
      const first = Date.now();
      const created = await roles.save(
        DEFAULT_ROLES.map(({ texts, ...defaults }, index) =>
          roles.create({ ...defaults, createdAt: new Date(first + index) }),
        ),
      );
      await this.seedTexts(manager, created);
      this.logger.log(
        `Created the default roles: ${DEFAULT_ROLES.map((role) => role.name).join(', ')}`,
      );
    });
  }
}
