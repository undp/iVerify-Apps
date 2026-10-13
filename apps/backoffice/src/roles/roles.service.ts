import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DEFAULT_ROLES } from './default-roles';
import { Permission } from '../common/permissions';
import { Role } from '../database/entities/role.entity';

@Injectable()
export class RolesService {
  private readonly logger = new Logger(RolesService.name);

  constructor(
    @InjectRepository(Role) private readonly roles: Repository<Role>,
  ) {}

  findAll(): Promise<Role[]> {
    return this.roles.find({ order: { name: 'ASC' } });
  }

  async getById(id: string): Promise<Role> {
    const role = await this.roles.findOne({ where: { id } });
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

  create(data: {
    name: string;
    description: string | null;
    permissions: string[];
  }): Promise<Role> {
    return this.roles.save(this.roles.create(data));
  }

  async update(
    id: string,
    changes: {
      name?: string;
      description?: string | null;
      permissions?: string[];
    },
  ): Promise<Role> {
    await this.roles.update(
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
    return this.getById(id);
  }

  async remove(id: string): Promise<void> {
    await this.roles.delete({ id });
  }

  /** The oldest role that grants the permission, whatever admins have renamed it to. */
  findFirstWithPermission(permission: Permission): Promise<Role | null> {
    return this.roles
      .createQueryBuilder('role')
      .where(':permission = ANY(role.permissions)', { permission })
      .orderBy('role.createdAt', 'ASC')
      .getOne();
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

      await roles.save(DEFAULT_ROLES.map((defaults) => roles.create(defaults)));
      this.logger.log(
        `Created the default roles: ${DEFAULT_ROLES.map((role) => role.name).join(', ')}`,
      );
    });
  }
}
