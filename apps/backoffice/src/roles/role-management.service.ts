import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { Caller } from '../common/caller';
import {
  isPermission,
  lockoutMessage,
  Permission,
  PERMISSIONS,
  PROTECTED_PERMISSIONS,
} from '../common/permissions';
import { Role } from '@iverify/backoffice-db';
import {
  diffTexts,
  LanguageTexts,
  TextChange,
  TranslationsService,
} from '../translations/translations.service';
import { UsersService } from '../users/users.service';
import { RolesService } from './roles.service';

/** The texts of a role in one language. A field left out stays as it is; null or empty goes back to inherited. */
export interface RoleTexts {
  languageCode: string;
  name?: string | null;
  description?: string | null;
}

export const ROLE_LIMITS = { name: 100, description: 255 };
const ENTITY = 'role';
const FIELDS = ['name', 'description'];

/** A role with its name and description as one language shows them, and every language's texts for the admin form. */
export interface RoleWithUserCount {
  role: Role;
  userCount: number;
  name: string;
  description: string | null;
  translations: LanguageTexts[];
}

export interface NewRole {
  key: string;
  /** The English name; other languages come in `translations` */
  name: string;
  description?: string | null;
  permissions: string[];
  translations?: RoleTexts[];
}

export interface RoleChanges {
  name?: string;
  description?: string | null;
  permissions?: string[];
  translations?: RoleTexts[];
}

/** English is the role's own name and description, so a text sent for English is taken from them instead. */
const toTextChanges = (texts: RoleTexts[]): TextChange[] =>
  texts
    .filter((text) => text.languageCode.trim().toLowerCase() !== 'en')
    .map(({ languageCode, name, description }) => ({
      languageCode,
      fields: { name, description },
    }));

/**
 * The rules for changing roles and their permissions. It sits above both the roles and the users
 * because the rules need to know who holds a role.
 */
@Injectable()
export class RoleManagementService {
  constructor(
    private readonly roles: RolesService,
    private readonly users: UsersService,
    private readonly audit: AuditService,
    private readonly translations: TranslationsService,
  ) {}

  /** In name order, with names and descriptions as the language shows them (default English). */
  async list(languageCode?: string): Promise<RoleWithUserCount[]> {
    const [roles, counts] = await Promise.all([
      this.roles.findAll(),
      this.users.countUsersPerRole(),
    ]);
    return this.view(roles, counts, languageCode);
  }

  /** The roles as one language shows them. English is the role's own name and description. */
  private async view(
    roles: Role[],
    counts: Record<string, number>,
    languageCode?: string,
  ): Promise<RoleWithUserCount[]> {
    const ids = roles.map((role) => role.id);
    const [resolved, perLanguage] = await Promise.all([
      this.translations.resolve(ENTITY, ids, languageCode),
      this.translations.forAdmin(ENTITY, ids, FIELDS),
    ]);
    return roles.map((role) => {
      const texts = resolved.get(role.id) ?? {};
      const translations = (perLanguage.get(role.id) ?? []).map((language) =>
        language.languageCode === 'en'
          ? {
              ...language,
              texts: { name: role.name, description: role.description ?? '' },
              inherited: { name: false, description: false },
            }
          : language,
      );
      return {
        role,
        userCount: counts[role.id] ?? 0,
        name: texts.name || role.name,
        description: texts.description || role.description || null,
        translations,
      };
    });
  }

  private async viewOne(
    role: Role,
    languageCode?: string,
  ): Promise<RoleWithUserCount> {
    return (
      await this.view(
        [role],
        { [role.id]: await this.userCountOf(role.id) },
        languageCode,
      )
    )[0];
  }

  async create(input: NewRole, by: Caller): Promise<RoleWithUserCount> {
    const name = input.name.trim();
    const key = input.key.trim();
    await this.assertNameIsFree(name);
    if (await this.roles.findByKey(key)) {
      throw new ConflictException('A role with this key already exists');
    }

    const data = {
      key,
      name,
      description: input.description?.trim() || null,
      permissions: this.cleanPermissions(input.permissions),
    };
    const texts = toTextChanges(input.translations ?? []);
    const role = await this.roles.runInTransaction(async (manager) => {
      const created = await this.roles.create(data, manager);
      await this.translations.apply(
        ENTITY,
        created.id,
        [
          {
            languageCode: 'en',
            fields: { name: data.name, description: data.description },
          },
          ...texts,
        ],
        { requiredInEnglish: ['name'], maxLength: ROLE_LIMITS },
        manager,
      );
      await this.audit.record(
        {
          by,
          action: 'role.created',
          entityType: 'role',
          entityId: created.id,
          changes: { ...data, texts: diffTexts({}, texts).diff },
        },
        manager,
      );
      return created;
    });
    return this.viewOne(role);
  }

  async update(
    id: string,
    changes: RoleChanges,
    by: Caller,
  ): Promise<RoleWithUserCount> {
    const role = await this.roles.getById(id);

    const name = changes.name?.trim();
    if (name !== undefined) await this.assertNameIsFree(name, id);

    const description =
      changes.description === undefined
        ? undefined
        : changes.description?.trim() || null;
    const permissions =
      changes.permissions && this.cleanPermissions(changes.permissions);
    if (permissions)
      await this.assertProtectedPermissionsRemain(role, permissions);

    const before = await this.translations.ownTexts(ENTITY, id);
    const texts = diffTexts(before, toTextChanges(changes.translations ?? []));

    // Only what really changes is saved and recorded
    const changed: Record<string, unknown> = {};
    if (Object.keys(texts.diff).length) changed.texts = texts.diff;
    if (name !== undefined && name !== role.name) {
      changed.name = [role.name, name];
    }
    if (description !== undefined && description !== role.description) {
      changed.description = [role.description, description];
    }
    if (permissions) {
      const added = permissions.filter((p) => !role.permissions.includes(p));
      const removed = role.permissions.filter((p) => !permissions.includes(p));
      if (added.length || removed.length) {
        changed.permissions = { added, removed };
      }
    }
    if (!Object.keys(changed).length) return this.viewOne(role);

    const updated = await this.roles.runInTransaction(async (manager) => {
      const result = await this.roles.update(
        id,
        {
          name: changed.name ? name : undefined,
          description: changed.description ? description : undefined,
          permissions: changed.permissions ? permissions : undefined,
        },
        manager,
      );
      // English follows the role's own name and description; the other languages are what was sent
      const english: TextChange['fields'] = {};
      if (changed.name) english.name = name;
      if (changed.description) english.description = description ?? null;
      const apply = [
        ...(Object.keys(english).length
          ? [{ languageCode: 'en', fields: english }]
          : []),
        ...texts.changes,
      ];
      if (apply.length) {
        await this.translations.apply(
          ENTITY,
          id,
          apply,
          { requiredInEnglish: [], maxLength: ROLE_LIMITS },
          manager,
        );
      }
      await this.audit.record(
        {
          by,
          action: 'role.updated',
          entityType: 'role',
          entityId: id,
          changes: changed,
        },
        manager,
      );
      return result;
    });
    return this.viewOne(updated);
  }

  /** A role that still has users cannot be removed, so nobody is left without permissions. */
  async remove(id: string, by: Caller): Promise<boolean> {
    const role = await this.roles.getById(id);

    const userCount = await this.userCountOf(id);
    if (userCount > 0) {
      throw new ConflictException(
        `This role is assigned to ${userCount} ${userCount === 1 ? 'user' : 'users'}. Move them to another role first`,
      );
    }
    await this.roles.runInTransaction(async (manager) => {
      await this.roles.remove(id, manager);
      await this.translations.removeAll(ENTITY, id, manager);
      await this.audit.record(
        {
          by,
          action: 'role.deleted',
          entityType: 'role',
          entityId: id,
          changes: { name: role.name, permissions: role.permissions },
        },
        manager,
      );
    });
    return true;
  }

  private async userCountOf(roleId: string): Promise<number> {
    return (await this.users.countUsersPerRole())[roleId] ?? 0;
  }

  private async assertNameIsFree(name: string, ownId?: string): Promise<void> {
    const existing = await this.roles.findByName(name);
    if (existing && existing.id !== ownId) {
      throw new ConflictException('A role with this name already exists');
    }
  }

  /** Rejects unknown permissions, drops repeats and keeps the order of the permission list. */
  private cleanPermissions(permissions: string[]): string[] {
    const unknown = permissions.filter(
      (permission) => !isPermission(permission),
    );
    if (unknown.length) {
      throw new BadRequestException(
        `Unknown permission${unknown.length === 1 ? '' : 's'}: ${unknown.join(', ')}`,
      );
    }
    return PERMISSIONS.filter((permission) => permissions.includes(permission));
  }

  /**
   * Lock-out guard: refuses to take user.manage or role.manage away from a role when nobody
   * active would still hold it through another role.
   */
  private async assertProtectedPermissionsRemain(
    role: Role,
    remaining: string[],
  ): Promise<void> {
    for (const permission of Object.keys(
      PROTECTED_PERMISSIONS,
    ) as Permission[]) {
      if (
        !role.permissions.includes(permission) ||
        remaining.includes(permission)
      ) {
        continue;
      }
      const others = await this.users.countActiveWithPermission(permission, {
        roleId: role.id,
      });
      if (others === 0) throw new ConflictException(lockoutMessage(permission));
    }
  }
}
