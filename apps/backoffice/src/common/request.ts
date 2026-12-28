import { ExecutionContext } from '@nestjs/common';
import { GqlContextType, GqlExecutionContext } from '@nestjs/graphql';
import { AuthUser } from './auth-user';

export interface AuthenticatedRequest {
  headers: Record<string, string | string[] | undefined>;
  /** The client address; behind a proxy this is only right when TRUST_PROXY_HOPS is set */
  ip?: string;
  user?: AuthUser;
}

/** The underlying HTTP request, whether the call came in through GraphQL or a REST route. */
export function getRequest(context: ExecutionContext): AuthenticatedRequest {
  if (context.getType<GqlContextType>() === 'graphql') {
    return GqlExecutionContext.create(context).getContext().req;
  }
  return context.switchToHttp().getRequest();
}
