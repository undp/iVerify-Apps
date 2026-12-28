import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PasswordService } from './password.service';
import { AppConfig } from '../config/configuration';
import { RolesService } from '../roles/roles.service';
import { UsersService } from '../users/users.service';

const MIN_BOOTSTRAP_PASSWORD_LENGTH = 10;

/** On start-up of a fresh install: creates the default roles and the first Admin. */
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
    await this.roles.seedDefaultRoles();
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

    // Whichever role can manage users, so this still works if admins have renamed "Admin"
    const adminRole = await this.roles.findFirstWithPermission('user.manage');
    if (!adminRole) {
      this.logger.error(
        'No role has the user.manage permission, so the first Admin cannot be created.',
      );
      return;
    }

    await this.users.create(
      {
        email,
        name: 'Administrator',
        roleId: adminRole.id,
        passwordHash: await this.passwords.hash(password),
        // The password came from the deployment settings, so the Admin replaces it at the first sign-in
        mustChangePassword: true,
      },
      null, // made by the system, so the audit log shows no actor
    );
    this.logger.log(
      `Created the first Admin (${email}), who has to change the password at the first sign-in.`,
    );
  }
}
