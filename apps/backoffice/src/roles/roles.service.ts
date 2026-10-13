import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DEFAULT_ROLES } from './default-roles';
import { Role } from '../database/entities/role.entity';

@Injectable()
export class RolesService {
  private readonly logger = new Logger(RolesService.name);

  constructor(
    @InjectRepository(Role) private readonly roles: Repository<Role>,
  ) {}

  findByName(name: string): Promise<Role | null> {
    return this.roles.findOne({ where: { name } });
  }

  findAll(): Promise<Role[]> {
    return this.roles.find({ order: { name: 'ASC' } });
  }

  /** Creates the default roles that do not exist yet. Existing roles are never changed. */
  async ensureDefaultRoles(): Promise<void> {
    for (const defaults of DEFAULT_ROLES) {
      if (await this.findByName(defaults.name)) continue;
      await this.roles.save(this.roles.create(defaults));
      this.logger.log(`Created default role "${defaults.name}"`);
    }
  }
}
