import { createContext, useContext } from 'react';
import type { EvidenceItem } from './evidence';
import type { Story } from './story-api';

/** The texts of a story that are written in the workspace, as they are in the form. */
export interface Draft {
  title: string;
  claim: string;
  subtitle: string;
  methodology: string;
  researchNotes: string;
  imageAltText: string;
  ratingJustification: string;
  /** The references, one by one; the evidence text of the story is written from them by the API */
  evidence: EvidenceItem[];
  categoryId: string;
  /** The verdict the fact-checker proposes for the editor to confirm or change; empty while none is chosen */
  proposedVerdictId: string;
  /** Lower case words that group stories (health, election); they go on the website as its tags */
  tags: string[];
}

export interface DraftContextValue {
  story: Story;
  draft: Draft;
  setField: <K extends keyof Draft>(field: K, value: Draft[K]) => void;
  dirty: boolean;
  saving: boolean;
  /**
   * Whether the person may change the texts: they may edit stories, and the story is still being written (Pending or
   * In Progress), not with the editor, in final approval, published or taken off the site
   */
  editable: boolean;
  /** Why the story is read only because of where it is in the workflow, if it is */
  lockedBy: 'review' | 'final' | 'published' | 'unpublished' | null;
  /**
   * Saves what changed; resolves to whether it was saved (or there was nothing to save). `instead` gives fields that
   * were just changed and are not in the form yet, for a change that has to be saved at the moment it is made.
   */
  save: (quiet?: boolean, instead?: Partial<Draft>) => Promise<boolean>;
}

export const DraftContext = createContext<DraftContextValue | null>(null);

export function useDraft(): DraftContextValue {
  const value = useContext(DraftContext);
  if (!value) throw new Error('useDraft needs a DraftProvider above it');
  return value;
}
