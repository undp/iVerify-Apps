import type { TypedDocumentString } from '../gql/graphql';

/** The API's GraphQL endpoint. Same origin by default: the Vite proxy in development, the load balancer when deployed. */
const API_URL = import.meta.env.VITE_API_URL || '/graphql';

/**
 * Where files the API serves are fetched from (a verdict's icon, a story's picture). The API answers its address plus
 * a path such as /verdicts/1/icon; the same origin as /graphql unless VITE_API_URL says otherwise.
 */
export const apiAddress = (path: string): string => {
  if (/^https?:/i.test(path)) return path;
  try {
    return new URL(path, new URL(API_URL, window.location.origin)).toString();
  } catch {
    return path;
  }
};

export class GraphqlError extends Error {
  constructor(
    message: string,
    readonly code?: string,
  ) {
    super(message);
    this.name = 'GraphqlError';
  }
}

interface GraphqlResponse<TResult> {
  data?: TResult | null;
  errors?: { message: string; extensions?: { code?: string } }[];
}

/**
 * One request to the API, with the access token if there is one, and nothing else: no sign-in handling, no
 * retry. Everything the screens send goes through `execute` (which adds those); this is what it and the token
 * refresh are built on.
 */
export async function post<TResult, TVariables>(
  operation: TypedDocumentString<TResult, TVariables>,
  variables: TVariables | undefined,
  accessToken: string | null,
): Promise<TResult> {
  let response: Response;
  try {
    response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/graphql-response+json, application/json',
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: JSON.stringify({ query: operation.toString(), variables }),
    });
  } catch {
    throw new GraphqlError('The server cannot be reached', 'NETWORK');
  }

  let body: GraphqlResponse<TResult>;
  try {
    body = (await response.json()) as GraphqlResponse<TResult>;
  } catch {
    throw new GraphqlError(
      `Request failed with HTTP ${response.status}`,
      response.status === 429 ? 'RATE_LIMITED' : undefined,
    );
  }
  const [error] = body.errors ?? [];
  if (error) throw new GraphqlError(error.message, error.extensions?.code);
  if (!response.ok || body.data == null) {
    throw new GraphqlError(`Request failed with HTTP ${response.status}`);
  }
  return body.data;
}
