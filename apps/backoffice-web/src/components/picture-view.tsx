import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import { Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useProtectedFile } from '../api/protected-file';
import { cx } from './cx';

/** A picture inside the editor. Its address needs the sign-in, so what is drawn is a local copy of the file. */
export function PictureView({ node, selected, deleteNode }: NodeViewProps) {
  const { t } = useTranslation();
  const alt = String(node.attrs.alt ?? '');
  const kept = useProtectedFile(String(node.attrs.src));
  return (
    <NodeViewWrapper className="rich-text-picture relative my-2 w-fit max-w-full">
      {kept ? (
        <img
          src={kept.url}
          alt={alt}
          className={cx(
            'block max-h-80 max-w-full rounded-md border border-line',
            selected && 'outline-2 outline-primary',
          )}
        />
      ) : (
        <span className="block rounded-md border border-dashed border-line-strong px-3 py-6 text-xs text-text-muted">
          {alt}
        </span>
      )}
      {/* Hidden by the style sheet while the text cannot be changed */}
      <button
        type="button"
        contentEditable={false}
        aria-label={t('editor.removeImage', { alt })}
        title={t('editor.removeImage', { alt })}
        onClick={deleteNode}
        className="rich-text-picture-remove absolute top-1 right-1 rounded bg-white/90 p-1.5 text-slate-500 shadow-xs hover:text-danger"
      >
        <Trash2 aria-hidden="true" className="size-3.5" />
      </button>
    </NodeViewWrapper>
  );
}
