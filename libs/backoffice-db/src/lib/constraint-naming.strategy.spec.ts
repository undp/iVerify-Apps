import { ConstraintNamingStrategy } from './constraint-naming.strategy';

describe('ConstraintNamingStrategy', () => {
  const naming = new ConstraintNamingStrategy();

  it('names a primary key after its table', () => {
    expect(naming.primaryKeyName('users', ['id'])).toBe('PK_USERS');
    expect(naming.primaryKeyName('refresh_tokens', ['id'])).toBe(
      'PK_REFRESH_TOKENS',
    );
  });

  it('names a unique constraint after its table and column', () => {
    expect(naming.uniqueConstraintName('users', ['email'])).toBe(
      'UQ_USERS_EMAIL',
    );
  });

  it('names a foreign key after its table and column, turning camelCase into snake case', () => {
    expect(naming.foreignKeyName('users', ['roleId'])).toBe('FK_USERS_ROLE_ID');
  });

  it('names an index after its table and column', () => {
    expect(naming.indexName('refresh_tokens', ['userId'])).toBe(
      'IDX_REFRESH_TOKENS_USER_ID',
    );
  });

  it('names a one-to-one relation constraint', () => {
    expect(naming.relationConstraintName('users', ['profileId'])).toBe(
      'REL_USERS_PROFILE_ID',
    );
  });

  it('gives the same name for the same columns in any order', () => {
    expect(naming.indexName('stories', ['status', 'assigneeId'])).toBe(
      naming.indexName('stories', ['assigneeId', 'status']),
    );
    expect(naming.indexName('stories', ['status', 'assigneeId'])).toBe(
      'IDX_STORIES_ASSIGNEE_ID_STATUS',
    );
  });

  it('ignores the schema part of a table name', () => {
    expect(naming.uniqueConstraintName('public.users', ['email'])).toBe(
      'UQ_USERS_EMAIL',
    );
  });

  describe('names that are too long for PostgreSQL', () => {
    const longTable = 'story_review_criteria_assignments';
    const a = naming.indexName(longTable, ['reviewerAssignmentStartedAt']);
    const b = naming.indexName(longTable, ['reviewerAssignmentFinishedAt']);

    it('stay within 63 characters', () => {
      expect(a.length).toBeLessThanOrEqual(63);
      expect(b.length).toBeLessThanOrEqual(63);
    });

    it('keep the readable start and stay different from each other', () => {
      expect(a.startsWith('IDX_STORY_REVIEW_CRITERIA_ASSIGNMENTS_')).toBe(true);
      expect(a).not.toBe(b);
    });

    it('are the same every time', () => {
      expect(naming.indexName(longTable, ['reviewerAssignmentStartedAt'])).toBe(
        a,
      );
    });
  });
});
