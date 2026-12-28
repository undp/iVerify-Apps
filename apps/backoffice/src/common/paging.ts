import { Field, InputType, Int } from '@nestjs/graphql';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 200;

export interface Page<T> {
  items: T[];
  /** How many rows match in all, not only on this page */
  total: number;
}

@InputType()
export class PageInput {
  @Field(() => Int, {
    nullable: true,
    description: `How many to return, up to ${MAX_PAGE_SIZE} (default ${DEFAULT_PAGE_SIZE})`,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  limit?: number;

  @Field(() => Int, {
    nullable: true,
    description: 'How many to skip (default 0)',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  offset?: number;
}

export const pageWindow = (
  page?: PageInput,
): { take: number; skip: number } => ({
  take: page?.limit ?? DEFAULT_PAGE_SIZE,
  skip: page?.offset ?? 0,
});
