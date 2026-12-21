import { ParseUUIDPipe } from '@nestjs/common';
import { Args, ID, Mutation, Query, Resolver } from '@nestjs/graphql';
import { GraphQLError } from 'graphql';
import { Caller } from '../common/caller';
import { CurrentCaller, RequirePermissions } from '../common/decorators';
import { MeedanError } from './meedan.client';
import { MigrationCheckService } from './migration-check.service';
import {
  CheckType,
  MeedanConnectionInput,
  MeedanProbeType,
  MigrationSetupType,
  toCheckInput,
  toCheckType,
} from './migration-check.types';

/**
 * The first half of the migration wizard: connect to a Meedan workspace and check what is missing here. Nothing
 * is written. Who may use it is who may import stories. The key comes in the input of a mutation, so it is never
 * in an address, and it is used for the call and not kept.
 */
@Resolver()
export class MigrationCheckResolver {
  constructor(private readonly checks: MigrationCheckService) {}

  @RequirePermissions('story.import')
  @Query(() => MigrationSetupType, { name: 'migrationSetup' })
  setup(): MigrationSetupType {
    return this.checks.setup();
  }

  /** Asks Meedan whether the key and the workspace are right and how many items match. */
  @RequirePermissions('story.import')
  @Mutation(() => MeedanProbeType)
  async probeMeedan(@Args('input') input: MeedanConnectionInput) {
    try {
      return await this.checks.probe(toCheckInput(input));
    } catch (error) {
      throw error instanceof MeedanError ? meedanProblem(error) : error;
    }
  }

  /** Starts the check in the background; read its progress with `migrationCheck`. */
  @RequirePermissions('story.import')
  @Mutation(() => CheckType)
  async startMigrationCheck(
    @Args('input') input: MeedanConnectionInput,
    @CurrentCaller() by: Caller,
  ) {
    return toCheckType(await this.checks.start(toCheckInput(input), by));
  }

  @RequirePermissions('story.import')
  @Query(() => CheckType, { name: 'migrationCheck' })
  migrationCheck(
    @Args('id', { type: () => ID }, ParseUUIDPipe) id: string,
    @CurrentCaller() by: Caller,
  ) {
    return toCheckType(this.checks.get(id, by.user.id));
  }

  @RequirePermissions('story.import')
  @Mutation(() => CheckType)
  cancelMigrationCheck(
    @Args('id', { type: () => ID }, ParseUUIDPipe) id: string,
    @CurrentCaller() by: Caller,
  ) {
    return toCheckType(this.checks.cancel(id, by.user.id));
  }
}

/**
 * What went wrong with Meedan, as an error whose code the screen has words for (MEEDAN_KEY, MEEDAN_WORKSPACE,
 * MEEDAN_UNREACHABLE, MEEDAN_BUSY, MEEDAN_INVALID). The message never holds the key.
 */
export const meedanProblem = (error: MeedanError): GraphQLError =>
  new GraphQLError(error.message, {
    extensions: { code: `MEEDAN_${error.kind.toUpperCase()}` },
  });
