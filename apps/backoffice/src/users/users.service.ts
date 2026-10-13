import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PasswordService } from '../auth/password.service';
import { RefreshTokensService } from '../auth/refresh-tokens.service';
import { generateTemporaryPassword } from '../auth/temporary-password';
import { MANAGE_USERS_PERMISSION } from '../common/permissions';
import { User } from '../database/entities/user.entity';
import { RolesService } from '../roles/roles.service';

export interface CreateUserData {
  email: string;
  name: string;
  roleId: string;
  passwordHash?: string | null;
  mustChangePassword?: boolean;
}

export interface UserChanges {
  name?: string;
  roleId?: string;
}

/** A user together with the password an admin has to hand over. The password is not kept anywhere. */
export interface UserWithTemporaryPassword {
  user: User;
  temporaryPassword: string;
}

export const normaliseEmail = (email: string): string =>
  email.trim().toLowerCase();

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly roles: RolesService,
    private readonly passwords: PasswordService,
    private readonly refreshTokens: RefreshTokensService,
  ) {}

  findAll(): Promise<User[]> {
    return this.users.find({ order: { name: 'ASC' } });
  }

  findById(id: string): Promise<User | null> {
    return this.users.findOne({ where: { id } });
  }

  findByEmail(email: string): Promise<User | null> {
    return this.users.findOne({ where: { email: normaliseEmail(email) } });
  }

  count(): Promise<number> {
    return this.users.count();
  }

  async getById(id: string): Promise<User> {
    const user = await this.findById(id);
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async create(data: CreateUserData): Promise<User> {
    const email = normaliseEmail(data.email);
    if (await this.users.exists({ where: { email } })) {
      throw new ConflictException('A user with this email already exists');
    }
    const user = await this.users.save(
      this.users.create({
        ...data,
        email,
        passwordHash: data.passwordHash ?? null,
        mustChangePassword: data.mustChangePassword ?? false,
      }),
    );
    return this.getById(user.id);
  }

  /**
   * Creates a user with a random password. The password is returned once, for the admin to pass on,
   * and the user has to replace it at their first sign-in.
   */
  async createWithTemporaryPassword(data: {
    email: string;
    name: string;
    roleId: string;
  }): Promise<UserWithTemporaryPassword> {
    await this.roles.getById(data.roleId);

    const temporaryPassword = generateTemporaryPassword();
    const user = await this.create({
      ...data,
      passwordHash: await this.passwords.hash(temporaryPassword),
      mustChangePassword: true,
    });
    return { user, temporaryPassword };
  }

  /** Gives the user a new random password and ends their sessions. Same hand-over rules as a new user. */
  async resetPassword(id: string): Promise<UserWithTemporaryPassword> {
    await this.getById(id);

    const temporaryPassword = generateTemporaryPassword();
    await this.setPassword(id, await this.passwords.hash(temporaryPassword), {
      mustChangePassword: true,
    });
    await this.refreshTokens.revokeAllForUser(id);
    return { user: await this.getById(id), temporaryPassword };
  }

  async setPassword(
    id: string,
    passwordHash: string,
    options: { mustChangePassword: boolean },
  ): Promise<void> {
    await this.users.update(
      { id },
      { passwordHash, mustChangePassword: options.mustChangePassword },
    );
  }

  async update(id: string, changes: UserChanges): Promise<User> {
    const user = await this.getById(id);

    if (changes.roleId && changes.roleId !== user.roleId) {
      const newRole = await this.roles.getById(changes.roleId);
      if (
        user.isActive &&
        this.canManageUsers(user) &&
        !newRole.permissions.includes(MANAGE_USERS_PERMISSION)
      ) {
        await this.assertAnotherUserCanManageUsers(id);
      }
    }

    await this.users.update(
      { id },
      {
        ...(changes.name !== undefined && { name: changes.name }),
        ...(changes.roleId !== undefined && { roleId: changes.roleId }),
      },
    );
    return this.getById(id);
  }

  /** Deactivating also ends the user's sessions at once. */
  async setActive(id: string, isActive: boolean): Promise<User> {
    const user = await this.getById(id);

    if (!isActive && user.isActive && this.canManageUsers(user)) {
      await this.assertAnotherUserCanManageUsers(id);
    }

    await this.users.update({ id }, { isActive });
    if (!isActive) await this.refreshTokens.revokeAllForUser(id);
    return this.getById(id);
  }

  async markLoggedIn(id: string): Promise<void> {
    await this.users.update({ id }, { lastLoginAt: new Date() });
  }

  private canManageUsers(user: User): boolean {
    return user.role.permissions.includes(MANAGE_USERS_PERMISSION);
  }

  /** Lock-out guard: refuses a change that would leave nobody able to manage users. */
  private async assertAnotherUserCanManageUsers(
    changingUserId: string,
  ): Promise<void> {
    const others = await this.users
      .createQueryBuilder('user')
      .innerJoin('user.role', 'role')
      .where('user.isActive = true')
      .andWhere('user.id != :changingUserId', { changingUserId })
      .andWhere(':permission = ANY(role.permissions)', {
        permission: MANAGE_USERS_PERMISSION,
      })
      .getCount();

    if (others === 0) {
      throw new ConflictException(
        'There must always be at least one active user who can manage users',
      );
    }
  }
}
