import { Parent, ResolveField, Resolver } from '@nestjs/graphql';
import { TranslationsService } from '../translations/translations.service';
import { AuthUserType } from './dto/auth.types';

/**
 * The signed-in person's role as their own language shows it (the language kept on their account, or the default).
 * The role's own name and description are English.
 */
@Resolver(() => AuthUserType)
export class AuthUserFieldsResolver {
  constructor(private readonly translations: TranslationsService) {}

  private async texts(user: AuthUserType) {
    const resolved = await this.translations.resolve(
      'role',
      [user.roleId],
      user.language ?? undefined,
    );
    return resolved.get(user.roleId) ?? {};
  }

  @ResolveField(() => String)
  async roleName(@Parent() user: AuthUserType): Promise<string> {
    return (await this.texts(user)).name || user.roleName;
  }

  @ResolveField(() => String, { nullable: true })
  async roleDescription(@Parent() user: AuthUserType): Promise<string | null> {
    return (await this.texts(user)).description || user.roleDescription;
  }
}
