import { ParseUUIDPipe } from '@nestjs/common';
import { Args, ID, Mutation, Query, Resolver } from '@nestjs/graphql';
import { Caller } from '../common/caller';
import {
  CurrentCaller,
  Public,
  RequirePermissions,
} from '../common/decorators';
import {
  CreateLanguageInput,
  LanguageType,
  toLanguageTypes,
  UpdateLanguageInput,
} from './dto/languages.types';
import { LanguagesService } from './languages.service';

@Resolver()
export class LanguagesResolver {
  constructor(private readonly languages: LanguagesService) {}

  /** Public, so the sign-in screen can offer the languages before anyone has signed in. */
  @Public()
  @Query(() => [LanguageType], { name: 'languages' })
  async listLanguages() {
    return toLanguageTypes(await this.languages.findAll());
  }

  /** Adds a language that uses its base language's texts until a text is edited. */
  @RequirePermissions('config.manage')
  @Mutation(() => LanguageType)
  async createLanguage(
    @Args('input') input: CreateLanguageInput,
    @CurrentCaller() by: Caller,
  ) {
    const created = await this.languages.create(input, by);
    return this.one(created.id);
  }

  @RequirePermissions('config.manage')
  @Mutation(() => LanguageType)
  async updateLanguage(
    @Args('input') input: UpdateLanguageInput,
    @CurrentCaller() by: Caller,
  ) {
    const { id, ...changes } = input;
    await this.languages.update(id, changes, by);
    return this.one(id);
  }

  /** The language new users and the website start in. There is always one. */
  @RequirePermissions('config.manage')
  @Mutation(() => LanguageType)
  async setDefaultLanguage(
    @Args('id', { type: () => ID }, ParseUUIDPipe) id: string,
    @CurrentCaller() by: Caller,
  ) {
    await this.languages.setDefault(id, by);
    return this.one(id);
  }

  /** Not possible for the delivered languages or for one that another language is based on. */
  @RequirePermissions('config.manage')
  @Mutation(() => Boolean)
  deleteLanguage(
    @Args('id', { type: () => ID }, ParseUUIDPipe) id: string,
    @CurrentCaller() by: Caller,
  ) {
    return this.languages.remove(id, by);
  }

  private async one(id: string): Promise<LanguageType> {
    return toLanguageTypes(await this.languages.findAll()).find(
      (language) => language.id === id,
    );
  }
}
