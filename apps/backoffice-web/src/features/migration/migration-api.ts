import { useMutation, useQuery } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { describeError } from '../../api/errors';
import { graphql } from '../../gql';
import type {
  MigrationCheckQuery,
  MigrationFindingSeverity,
  MigrationImportQuery,
} from '../../gql/graphql';
import { GraphqlError } from '../../graphql/transport';
import { execute } from '../../graphql/execute';

export type MigrationCheck = MigrationCheckQuery['migrationCheck'];
export type MigrationReport = NonNullable<MigrationCheck['report']>;
export type Severity = MigrationFindingSeverity;

/** What the person types. The key stays in the memory of the screen and goes only to the API, in each call. */
export interface Connection {
  workspace: string;
  apiKey: string;
  /** YYYY-MM-DD */
  startDate: string;
  /** YYYY-MM-DD, or '' for up to now */
  endDate: string;
  language: string;
  resolvedStatus: 'final_approval' | 'ready_for_review';
  /** Meedan verdict and category names that stand for one that exists here, by the Meedan name */
  verdictAliases: Record<string, string>;
  categoryAliases: Record<string, string>;
  /** Import only: keep the picture of each report */
  importImages: boolean;
}

const aliases = (map: Record<string, string>) =>
  Object.entries(map).map(([from, to]) => ({ from, to }));

const MigrationSetupDocument = graphql(`
  query MigrationSetup {
    migrationSetup {
      labelLanguages
      serverLanguage
      storageConfigured
    }
  }
`);

const ProbeMeedanDocument = graphql(`
  mutation ProbeMeedan($input: MeedanConnectionInput!) {
    probeMeedan(input: $input) {
      teamName
      itemsInWorkspace
      matching
    }
  }
`);

const StartMigrationCheckDocument = graphql(`
  mutation StartMigrationCheck($input: MeedanConnectionInput!) {
    startMigrationCheck(input: $input) {
      id
      status
    }
  }
`);

const MigrationCheckDocument = graphql(`
  query MigrationCheck($id: ID!) {
    migrationCheck(id: $id) {
      id
      status
      workspace
      startDate
      endDate
      read
      total
      failure
      failureMessage
      report {
        teamName
        itemsInWorkspace
        matching
        read
        wouldCreate
        alreadyHere
        cannotImport
        ready
        problems {
          checkId
          message
        }
        byMeedanStatus {
          name
          count
        }
        byReportState {
          name
          count
        }
        byImportedStatus {
          name
          count
        }
        withRatingJustification
        withEvidence
        withCategory
        withPicture
        withSubmitterEmail
        verdicts {
          name
          stories
          found
        }
        categories {
          name
          stories
          found
        }
        findings {
          code
          severity
          count
          detail
        }
      }
    }
  }
`);

const CancelMigrationCheckDocument = graphql(`
  mutation CancelMigrationCheck($id: ID!) {
    cancelMigrationCheck(id: $id) {
      id
      status
    }
  }
`);

/** The dates as the API takes them: the start at the beginning of its day and the end at the end of its day (UTC). */
const input = (connection: Connection) => ({
  workspace: connection.workspace.trim(),
  apiKey: connection.apiKey.trim(),
  startDate: `${connection.startDate}T00:00:00.000Z`,
  endDate: connection.endDate ? `${connection.endDate}T23:59:59.999Z` : null,
  language: connection.language,
  resolvedStatus: connection.resolvedStatus,
  verdictAliases: aliases(connection.verdictAliases),
  categoryAliases: aliases(connection.categoryAliases),
  importImages: connection.importImages,
});

export function useMigrationSetup() {
  return useQuery({
    queryKey: ['migration', 'setup'],
    queryFn: async () => (await execute(MigrationSetupDocument)).migrationSetup,
    staleTime: Infinity,
  });
}

/** Asks Meedan whether the key and the workspace are right. Nothing is kept. */
export function useProbeMeedan() {
  return useMutation({
    mutationFn: async (connection: Connection) =>
      (await execute(ProbeMeedanDocument, { input: input(connection) }))
        .probeMeedan,
  });
}

export function useStartMigrationCheck() {
  return useMutation({
    mutationFn: async (connection: Connection) =>
      (
        await execute(StartMigrationCheckDocument, {
          input: input(connection),
        })
      ).startMigrationCheck,
  });
}

/** A check, read again every second while it runs. */
export function useMigrationCheck(id: string | null) {
  return useQuery({
    queryKey: ['migration', 'check', id],
    enabled: !!id,
    queryFn: async () =>
      (await execute(MigrationCheckDocument, { id: id as string }))
        .migrationCheck,
    refetchInterval: (query) =>
      query.state.data?.status === 'RUNNING' ? 1000 : false,
    // A check is not shown again from an old copy: it is read afresh when the screen comes back
    gcTime: 0,
  });
}

export function useCancelMigrationCheck() {
  return useMutation({
    mutationFn: async (id: string) =>
      (await execute(CancelMigrationCheckDocument, { id }))
        .cancelMigrationCheck,
  });
}

const StartMigrationImportDocument = graphql(`
  mutation StartMigrationImport(
    $input: MeedanConnectionInput!
    $checkId: ID!
    $acknowledgeSkipped: Boolean!
  ) {
    startMigrationImport(
      input: $input
      checkId: $checkId
      acknowledgeSkipped: $acknowledgeSkipped
    ) {
      id
      status
    }
  }
`);

const MigrationImportDocument = graphql(`
  query MigrationImport($id: ID!) {
    migrationImport(id: $id) {
      id
      status
      workspace
      importImages
      read
      total
      created
      alreadyHere
      failed
      failure
      failureMessage
      failures {
        checkId
        message
      }
      warnings {
        name
        count
      }
    }
  }
`);

const CancelMigrationImportDocument = graphql(`
  mutation CancelMigrationImport($id: ID!) {
    cancelMigrationImport(id: $id) {
      id
      status
    }
  }
`);

export type MigrationImport = MigrationImportQuery['migrationImport'];

/** Starts the import that follows a finished check made with the same settings. */
export function useStartMigrationImport() {
  return useMutation({
    mutationFn: async (variables: {
      connection: Connection;
      checkId: string;
      acknowledgeSkipped: boolean;
    }) =>
      (
        await execute(StartMigrationImportDocument, {
          input: input(variables.connection),
          checkId: variables.checkId,
          acknowledgeSkipped: variables.acknowledgeSkipped,
        })
      ).startMigrationImport,
  });
}

/** An import, read again every second while it runs. */
export function useMigrationImport(id: string | null) {
  return useQuery({
    queryKey: ['migration', 'import', id],
    enabled: !!id,
    queryFn: async () =>
      (await execute(MigrationImportDocument, { id: id as string }))
        .migrationImport,
    refetchInterval: (query) =>
      query.state.data?.status === 'RUNNING' ? 1000 : false,
    gcTime: 0,
  });
}

export function useCancelMigrationImport() {
  return useMutation({
    mutationFn: async (id: string) =>
      (await execute(CancelMigrationImportDocument, { id }))
        .cancelMigrationImport,
  });
}

const MEEDAN_CODES = [
  'MEEDAN_KEY',
  'MEEDAN_WORKSPACE',
  'MEEDAN_UNREACHABLE',
  'MEEDAN_BUSY',
  'MEEDAN_INVALID',
];

/** What went wrong in words of the interface language: Meedan's problems have their own texts, the rest the usual ones. */
export function describeMigrationError(error: unknown, t: TFunction): string {
  if (
    error instanceof GraphqlError &&
    error.code &&
    MEEDAN_CODES.includes(error.code)
  ) {
    return t(`migration.errors.${error.code}`);
  }
  return describeError(error, t);
}

/** The words for a check that stopped: its failure code, as the API names it. */
export const failureKey = (failure: string | null | undefined): string =>
  `migration.failures.${failure ?? 'unexpected'}`;
