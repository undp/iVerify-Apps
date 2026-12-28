/** What the back office reads of an item of a Meedan workspace (the fields the query asks for). */
export interface MeedanNode {
  dbid: number | string;
  title?: string | null;
  description?: string | null;
  status?: string | null;
  /** Seconds since 1970 as text, or a date */
  created_at: string | number;
  tags?: { edges?: { node: { tag_text?: string } }[] } | null;
  tasks?: {
    edges?: {
      node: {
        fieldset?: string;
        label?: string;
        first_response_value?: string | null;
      };
    }[];
  } | null;
  verification?: {
    data?: {
      fields?: {
        field_name?: string;
        formatted_value?: string | null;
        value?: string | null;
      }[];
    } | null;
  } | null;
  report?: {
    data?: {
      state?: string;
      options?: ReportOptions | ReportOptions[] | null;
    } | null;
  } | null;
}

export interface ReportOptions {
  headline?: string;
  title?: string;
  description?: string;
  image?: string;
}

/** What is asked of Meedan: which items, and in which workspace. */
export interface MeedanRange {
  /** The first day to read, as a date or a date and time */
  startDate: string;
  endDate?: string | null;
}

export interface MeedanCredentials {
  workspace: string;
  apiKey: string;
}

export interface MeedanProbe {
  teamName: string;
  itemsInWorkspace: number;
  matching: number;
}

export interface MeedanPage {
  nodes: MeedanNode[];
  hasNextPage: boolean;
  endCursor: string | null;
  matching: number;
}
