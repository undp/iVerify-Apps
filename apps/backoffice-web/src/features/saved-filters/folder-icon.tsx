import { Folder } from 'lucide-react';
import type { SavedFilterScope } from './saved-filters-api';

/**
 * The outline folder of a saved filter, in the colour it was given. Folders of Intake are a plain folder; folders of
 * Stories have a small solid file at the bottom right (a story is a file of claims), so the two are told apart at a glance in
 * the navigation. The icon set has no folder with a file, so it is drawn here in the same style: the folder of the set,
 * with its bottom right corner left open for the file.
 */
export function FolderIcon({
  scope,
  colour,
  className = 'size-4',
}: {
  scope: SavedFilterScope;
  colour: string;
  className?: string;
}) {
  if (scope !== 'STORY') {
    return (
      <Folder
        aria-hidden="true"
        data-icon="folder"
        className={`shrink-0 ${className}`}
        style={{ color: colour }}
      />
    );
  }
  return (
    <svg
      aria-hidden="true"
      data-icon="folder-file"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
      style={{ color: colour }}
    >
      <path d="M10.7 20H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H20a2 2 0 0 1 2 2v4.1" />
      <path
        d="M14 12.5h3.5L21 16v5a1 1 0 0 1-1 1h-6a1 1 0 0 1-1-1v-7.5a1 1 0 0 1 1-1z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
    </svg>
  );
}
