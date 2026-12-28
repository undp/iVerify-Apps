import { Args, ID, Mutation, Query, Resolver } from '@nestjs/graphql';
import { AuthUser } from '../common/auth-user';
import { Caller } from '../common/caller';
import {
  CurrentCaller,
  CurrentUser,
  RequirePermissions,
} from '../common/decorators';
import { PageInput } from '../common/paging';
import {
  IntakeFilterInput,
  IntakePageType,
  IntakeType,
  SimilarIntakeType,
  toIntakeType,
} from './dto/intake.types';
import { IntakeService } from './intake.service';

const canSeeContact = (user: AuthUser) =>
  user.permissions.includes('intake.view_contact');

@Resolver()
export class IntakeResolver {
  constructor(private readonly intakes: IntakeService) {}

  /** Newest first. The Rejected Forms page is the same list filtered to REJECTED. */
  @RequirePermissions('intake.view')
  @Query(() => IntakePageType, { name: 'intakes' })
  async listIntakes(
    @CurrentUser() user: AuthUser,
    @Args('filter', { nullable: true }) filter?: IntakeFilterInput,
    @Args('page', { nullable: true }) page?: PageInput,
  ): Promise<IntakePageType> {
    const result = await this.intakes.list(filter, page);
    return {
      items: result.items.map((i) => toIntakeType(i, canSeeContact(user))),
      total: result.total,
    };
  }

  /** `id` is the database ID or the Intake ID (INTAKE-2026-0412). */
  @RequirePermissions('intake.view')
  @Query(() => IntakeType)
  async intake(
    @Args('id', { type: () => ID }) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return toIntakeType(await this.intakes.get(id), canSeeContact(user));
  }

  /**
   * Other intakes that may be the same claim, each with why (the same link, the same file, an alike text), for the
   * admit popup. Only suggestions: nothing is joined until someone picks it.
   */
  @RequirePermissions('intake.view')
  @Query(() => [SimilarIntakeType])
  async similarIntakes(
    @Args('id', { type: () => ID }) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<SimilarIntakeType[]> {
    return (await this.intakes.similar(id)).map(({ intake, reasons }) => ({
      intake: toIntakeType(intake, canSeeContact(user)),
      reasons: reasons as SimilarIntakeType['reasons'],
    }));
  }

  /** Puts a rejected intake back among the new ones. */
  @RequirePermissions('intake.manage')
  @Mutation(() => IntakeType)
  async restoreIntake(
    @Args('id', { type: () => ID }) id: string,
    @CurrentCaller() by: Caller,
  ) {
    return toIntakeType(
      await this.intakes.restore(id, by),
      canSeeContact(by.user),
    );
  }

  @RequirePermissions('intake.manage')
  @Mutation(() => IntakeType)
  async rejectIntake(
    @Args('id', { type: () => ID }) id: string,
    @Args('reason', { type: () => String, nullable: true })
    reason: string | null,
    @CurrentCaller() by: Caller,
  ) {
    return toIntakeType(
      await this.intakes.reject(id, reason, by),
      canSeeContact(by.user),
    );
  }
}
