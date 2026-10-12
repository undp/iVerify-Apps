import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PasswordService } from './authentication/password.service';
import { AppConfig } from '../../shared/config/configuration';
import { RolesService } from './roles/roles.service';
import { UsersService } from './users/users.service';

const MIN_BOOTSTRAP_PASSWORD_LENGTH = 10;

/** On start-up: makes sure the default roles exist and, on an empty install, creates the first Admin. */
@Injectable()
export class BootstrapService implements OnApplicationBootstrap {
  private readonly logger = new Logger(BootstrapService.name);

  constructor(
    private readonly roles: RolesService,
    private readonly users: UsersService,
    private readonly passwords: PasswordService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.roles.ensureDefaultRoles();
    await this.ensureFirstAdmin();
  }

  private async ensureFirstAdmin(): Promise<void> {
    if ((await this.users.count()) > 0) return;

    const { email, password } = this.config.get('bootstrapAdmin', {
      infer: true,
    });
    if (!email || !password) {
      this.logger.warn(
        'No users exist. Set BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD to create the first Admin.',
      );
      return;
    }
    if (password.length < MIN_BOOTSTRAP_PASSWORD_LENGTH) {
      this.logger.error(
        `BOOTSTRAP_ADMIN_PASSWORD must be at least ${MIN_BOOTSTRAP_PASSWORD_LENGTH} characters; no Admin was created.`,
      );
      return;
    }

    const adminRole = await this.roles.findByName('Admin');
    await this.users.create({
      email,
      name: 'Administrator',
      roleId: adminRole.id,
      passwordHash: await this.passwords.hash(password),
    });
    this.logger.log(
      `Created the first Admin (${email}). Change the password after signing in.`,
    );
  }
}
