import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { PasswordService } from '../auth/password.service';
import { RefreshTokensService } from '../auth/refresh-tokens.service';
import { generateTemporaryPassword } from '../auth/temporary-password';
import { Caller } from '../common/caller';
import {
  lockoutMessage,
  Permission,
  PROTECTED_PERMISSIONS,
} from '../common/permissions';
import { Story, User } from '@iverify/backoffice-db';
import { LoginAttemptsService } from '../rate-limit/login-attempts.service';
import { avatarUrlOf, checkAvatar } from './avatar';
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

/** What people change about themselves */
export interface ProfileChanges {
  name?: string;
  /** A language code, or null to follow the default */
  language?: string | null;
}

/** A user together with the password an admin has to hand over. The password is not kept anywhere. */
export interface UserWithTemporaryPassword {
  user: User;
  temporaryPassword: string;
}

export const normaliseEmail = (email: string): string =>
  email.trim().toLowerCase();

/**
 * Every change made on behalf of a person is recorded in the audit log in the same transaction, so a
 * change cannot be saved without its record. `by` is the person making it, or null for the system.
 */
@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly roles: RolesService,
    private readonly passwords: PasswordService,
    private readonly refreshTokens: RefreshTokensService,
    private readonly loginAttempts: LoginAttemptsService,
    private readonly audit: AuditService,
  ) {}

  findAll(): Promise<User[]> {
    return this.users.find({ order: { name: 'ASC' } });
  }

  findByIds(ids: string[]): Promise<User[]> {
    return ids.length
      ? this.users.findBy({ id: In(ids) })
      : Promise.resolve([]);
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

  async create(data: CreateUserData, by: Caller | null): Promise<User> {
    const email = normaliseEmail(data.email);
    if (await this.users.exists({ where: { email } })) {
      throw new ConflictException('A user with this email already exists');
    }
    const role = await this.roles.getById(data.roleId);

    const created = await this.users.manager.transaction(async (manager) => {
      const user = await manager.save(
        manager.create(User, {
          ...data,
          email,
          passwordHash: data.passwordHash ?? null,
          passwordChangedAt: data.passwordHash ? new Date() : null,
          mustChangePassword: data.mustChangePassword ?? false,
        }),
      );
      await this.audit.record(
        {
          by,
          action: 'user.created',
          entityType: 'user',
          entityId: user.id,
          changes: { email, name: data.name, role: role.name },
        },
        manager,
      );
      return user;
    });
    return this.getById(created.id);
  }

  /**
   * Creates a user with a random password. The password is returned once, for the admin to pass on,
   * and the user has to replace it at their first sign-in.
   */
  async createWithTemporaryPassword(
    data: {
      email: string;
      name: string;
      roleId: string;
      temporaryPassword?: string;
    },
    by: Caller,
  ): Promise<UserWithTemporaryPassword> {
    await this.roles.getById(data.roleId);

    const { temporaryPassword: given, ...rest } = data;
    const temporaryPassword = given ?? generateTemporaryPassword();
    const user = await this.create(
      {
        ...rest,
        passwordHash: await this.passwords.hash(temporaryPassword),
        mustChangePassword: true,
      },
      by,
    );
    return { user, temporaryPassword };
  }

  /**
   * Gives the user a new random password and ends their sessions. Same hand-over rules as a new user.
   * Any rate limit block on the user is lifted, since they are about to sign in with a new password.
   */
  async resetPassword(
    id: string,
    by: Caller,
  ): Promise<UserWithTemporaryPassword> {
    const user = await this.getById(id);

    const temporaryPassword = generateTemporaryPassword();
    const passwordHash = await this.passwords.hash(temporaryPassword);
    await this.users.manager.transaction(async (manager) => {
      await manager.update(
        User,
        { id },
        {
          passwordHash,
          passwordChangedAt: new Date(),
          mustChangePassword: true,
        },
      );
      await this.audit.record(
        {
          by,
          action: 'user.password_reset',
          entityType: 'user',
          entityId: id,
          changes: { email: user.email },
        },
        manager,
      );
    });
    await this.refreshTokens.revokeAllForUser(id);
    await this.loginAttempts.clearForUser(user.email, id);
    return { user: await this.getById(id), temporaryPassword };
  }

  /** Used when people change their own password; that is a security event, not an audit one. */
  async setPassword(
    id: string,
    passwordHash: string,
    options: { mustChangePassword: boolean },
  ): Promise<void> {
    await this.users.update(
      { id },
      {
        passwordHash,
        passwordChangedAt: new Date(),
        mustChangePassword: options.mustChangePassword,
      },
    );
  }

  /** People changing their own name and language; their role and email are for an admin. */
  async updateProfile(
    id: string,
    changes: ProfileChanges,
    by: Caller,
  ): Promise<User> {
    const user = await this.getById(id);
    const data: ProfileChanges = {};
    const changed: Record<string, [string | null, string | null]> = {};
    if (changes.name !== undefined && changes.name !== user.name) {
      data.name = changes.name;
      changed.name = [user.name, changes.name];
    }
    if (
      changes.language !== undefined &&
      changes.language !== (user.language ?? null)
    ) {
      data.language = changes.language;
      changed.language = [user.language ?? null, changes.language];
    }
    if (!Object.keys(data).length) return user;

    await this.users.manager.transaction(async (manager) => {
      await manager.update(User, { id }, data);
      await this.audit.record(
        {
          by,
          action: 'user.profile_updated',
          entityType: 'user',
          entityId: id,
          changes: changed,
        },
        manager,
      );
    });
    return this.getById(id);
  }

  /** Keeps the person's own picture. Only PNG, JPEG and WebP images up to 512 KB are accepted. */
  async setAvatar(
    id: string,
    data: Buffer,
    mimeType: string,
    by: Caller,
  ): Promise<User> {
    const type = checkAvatar(data, mimeType);
    await this.getById(id);
    await this.users.manager.transaction(async (manager) => {
      await manager.update(
        User,
        { id },
        { avatarData: data, avatarMimeType: type, avatarUpdatedAt: new Date() },
      );
      await this.audit.record(
        {
          by,
          action: 'user.avatar_changed',
          entityType: 'user',
          entityId: id,
          changes: { type, size: data.length },
        },
        manager,
      );
    });
    return this.getById(id);
  }

  async removeAvatar(id: string, by: Caller): Promise<User> {
    const user = await this.getById(id);
    if (!user.avatarUpdatedAt) return user;
    await this.users.manager.transaction(async (manager) => {
      await manager.update(
        User,
        { id },
        { avatarData: null, avatarMimeType: null, avatarUpdatedAt: null },
      );
      await this.audit.record(
        {
          by,
          action: 'user.avatar_removed',
          entityType: 'user',
          entityId: id,
          changes: {},
        },
        manager,
      );
    });
    return this.getById(id);
  }

  /** The picture as stored, for the route that serves it. */
  async getAvatar(
    id: string,
  ): Promise<{ data: Buffer; mimeType: string; updatedAt: Date }> {
    const user = await this.users
      .createQueryBuilder('user')
      .addSelect('user.avatarData')
      .where('user.id = :id', { id })
      .getOne();
    if (!user?.avatarData || !user.avatarMimeType || !user.avatarUpdatedAt) {
      throw new NotFoundException('This person has no picture');
    }
    return {
      data: user.avatarData,
      mimeType: user.avatarMimeType,
      updatedAt: user.avatarUpdatedAt,
    };
  }

  avatarUrlOf(user: User): string | null {
    return avatarUrlOf(user);
  }

  async update(id: string, changes: UserChanges, by: Caller): Promise<User> {
    const user = await this.getById(id);
    const data: UserChanges = {};
    const changed: Record<string, [string, string]> = {};

    if (changes.name !== undefined && changes.name !== user.name) {
      data.name = changes.name;
      changed.name = [user.name, changes.name];
    }
    if (changes.roleId && changes.roleId !== user.roleId) {
      const newRole = await this.roles.getById(changes.roleId);
      if (user.isActive) {
        await this.assertProtectedPermissionsRemain(user, newRole.permissions);
      }
      data.roleId = changes.roleId;
      changed.role = [user.role.name, newRole.name];
    }
    if (!Object.keys(data).length) return user;

    await this.users.manager.transaction(async (manager) => {
      await manager.update(User, { id }, data);
      await this.audit.record(
        {
          by,
          action: 'user.updated',
          entityType: 'user',
          entityId: id,
          changes: changed,
        },
        manager,
      );
    });
    return this.getById(id);
  }

  /** Deactivating also ends the user's sessions at once. */
  async setActive(id: string, isActive: boolean, by: Caller): Promise<User> {
    const user = await this.getById(id);
    if (user.isActive === isActive) return user;

    if (!isActive) await this.assertProtectedPermissionsRemain(user, []);

    await this.users.manager.transaction(async (manager) => {
      await manager.update(User, { id }, { isActive });
      await this.audit.record(
        {
          by,
          action: isActive ? 'user.reactivated' : 'user.deactivated',
          entityType: 'user',
          entityId: id,
          changes: { email: user.email },
        },
        manager,
      );
    });
    if (!isActive) await this.refreshTokens.revokeAllForUser(id);
    return this.getById(id);
  }

  async markLoggedIn(id: string): Promise<void> {
    await this.users.update({ id }, { lastLoginAt: new Date() });
  }

  /** How many users each role has, keyed by role id. Roles nobody has are left out. */
  /** Stories assigned to the user that are neither archived nor published. */
  async countOpenStories(userId: string): Promise<number> {
    return this.users.manager
      .createQueryBuilder(Story, 'story')
      .where('story.assigneeId = :userId', { userId })
      .andWhere('story.archivedAt IS NULL')
      .andWhere("story.status <> 'published'")
      .getCount();
  }

  async countUsersPerRole(): Promise<Record<string, number>> {
    const rows: { roleId: string; total: string }[] = await this.users
      .createQueryBuilder('user')
      .select('user.roleId', 'roleId')
      .addSelect('COUNT(*)', 'total')
      .groupBy('user.roleId')
      .getRawMany();
    return Object.fromEntries(
      rows.map((row) => [row.roleId, Number(row.total)]),
    );
  }

  /** How many active users hold the permission through their role, optionally leaving one user or role out. */
  countActiveWithPermission(
    permission: Permission,
    exclude: { userId?: string; roleId?: string } = {},
  ): Promise<number> {
    const query = this.users
      .createQueryBuilder('user')
      .innerJoin('user.role', 'role')
      .where('user.isActive = true')
      .andWhere(':permission = ANY(role.permissions)', { permission });
    if (exclude.userId) {
      query.andWhere('user.id != :excludedUserId', {
        excludedUserId: exclude.userId,
      });
    }
    if (exclude.roleId) {
      query.andWhere('role.id != :excludedRoleId', {
        excludedRoleId: exclude.roleId,
      });
    }
    return query.getCount();
  }

  /**
   * Lock-out guard: the user is about to keep only `remaining` permissions (none, if deactivated).
   * Refuses when that would leave nobody active holding user.manage or role.manage.
   */
  private async assertProtectedPermissionsRemain(
    user: User,
    remaining: string[],
  ): Promise<void> {
    for (const permission of Object.keys(
      PROTECTED_PERMISSIONS,
    ) as Permission[]) {
      if (
        !user.role.permissions.includes(permission) ||
        remaining.includes(permission)
      ) {
        continue;
      }
      const others = await this.countActiveWithPermission(permission, {
        userId: user.id,
      });
      if (others === 0) throw new ConflictException(lockoutMessage(permission));
    }
  }
}
