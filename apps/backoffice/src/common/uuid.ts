const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Whether the text is shaped like a UUID. Asking the database about anything else is an error, not "not found". */
export const isUuid = (value: string | null | undefined): value is string =>
  !!value && UUID_PATTERN.test(value);
