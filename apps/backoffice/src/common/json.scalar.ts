import { CustomScalar, Scalar } from '@nestjs/graphql';

/** Any JSON value, for fields such as the changes recorded in the audit log. Only used in responses. */
@Scalar('JSON')
export class JsonScalar implements CustomScalar<unknown, unknown> {
  description = 'Any JSON value';

  serialize(value: unknown): unknown {
    return value;
  }

  parseValue(value: unknown): unknown {
    return value;
  }

  parseLiteral(): never {
    throw new Error(
      'JSON values cannot be written inline; send them as a variable',
    );
  }
}
