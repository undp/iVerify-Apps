import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {
  Bold,
  Heading1,
  Italic,
  Link2,
  List,
  ListOrdered,
  Paperclip,
  Quote,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  Underline,
  Undo2,
  type LucideIcon,
} from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from './cx';

function Tool({
  icon: Icon,
  label,
  active = false,
  disabled = false,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      disabled={disabled}
      // Keep the selection in the text while a tool is used
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={cx(
        'flex size-7 items-center justify-center rounded text-text-muted transition-colors hover:bg-slate-100 hover:text-text disabled:opacity-40',
        active && 'bg-slate-100 text-text',
      )}
    >
      <Icon aria-hidden="true" className="size-3.5" strokeWidth={2.25} />
    </button>
  );
}

const Divider = () => (
  <span aria-hidden="true" className="mx-1 h-4 w-px bg-line-strong" />
);

/**
 * The text box of the research notes, the summary and the justification: a toolbar (bold, italic, underline,
 * strike, heading, lists, quote, link, attachment, clear formatting, undo, redo) over the text. It reads and writes
 * HTML for now; which format is stored is still to be decided (plan, section 4.3).
 */
export function RichTextEditor({
  value,
  onChange,
  label,
  placeholder,
  minHeight = 88,
  editable = true,
  onAttach,
  id,
  ...aria
}: {
  value: string;
  onChange?: (html: string) => void;
  /** Names the text area for screen readers (the visible label sits above it) */
  label: string;
  placeholder?: string;
  minHeight?: number;
  /** false shows the text without the toolbar being usable and without letting it be changed */
  editable?: boolean;
  /** The paperclip: gets a function that writes text where the cursor is, for the answer of the dialog it opens */
  onAttach?: (insert: (text: string) => void) => void;
  id?: string;
  'aria-describedby'?: string;
}) {
  const { t } = useTranslation();
  const editor = useEditor({
    extensions: [StarterKit.configure({ heading: { levels: [1] } })],
    content: value,
    editable,
    onUpdate: ({ editor: current }) => onChange?.(current.getHTML()),
    editorProps: {
      attributes: {
        id: id ?? '',
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': label,
        ...(aria['aria-describedby']
          ? { 'aria-describedby': aria['aria-describedby'] }
          : {}),
        ...(placeholder ? { 'data-placeholder': placeholder } : {}),
        class: 'rich-text px-3.5 py-3 text-sm leading-6 text-text outline-none',
        style: `min-height:${minHeight}px`,
      },
    },
  });

  // Follow a change that came from outside (a draft loaded, a form reset), but not what is being typed
  useEffect(() => {
    if (editor && value !== editor.getHTML()) {
      editor.commands.setContent(value, { emitUpdate: false });
    }
  }, [editor, value]);

  useEffect(() => {
    // false: changing whether it can be edited is not a change of the text, so it must not report one
    editor?.setEditable(editable, false);
  }, [editor, editable]);

  if (!editor) return null;
  const chain = () => editor.chain().focus();
  const setLink = () => {
    const previous = (editor.getAttributes('link').href as string) ?? '';
    const href = window.prompt(t('editor.linkPrompt'), previous);
    if (href === null) return;
    if (href === '') chain().extendMarkRange('link').unsetLink().run();
    else chain().extendMarkRange('link').setLink({ href }).run();
  };

  return (
    <div className="overflow-hidden rounded-lg border border-line-strong bg-white shadow-xs focus-within:border-primary focus-within:outline-2 focus-within:outline-azure-200">
      <div
        role="toolbar"
        aria-label={t('editor.toolbar')}
        // Nothing in the toolbar can be used while the text cannot be changed
        inert={!editable}
        className={cx(
          'flex items-center gap-0.5 border-b border-line bg-surface px-2 py-1.5',
          !editable && 'opacity-50',
        )}
      >
        <Tool
          icon={Bold}
          label={t('editor.bold')}
          active={editor.isActive('bold')}
          onClick={() => chain().toggleBold().run()}
        />
        <Tool
          icon={Italic}
          label={t('editor.italic')}
          active={editor.isActive('italic')}
          onClick={() => chain().toggleItalic().run()}
        />
        <Tool
          icon={Underline}
          label={t('editor.underline')}
          active={editor.isActive('underline')}
          onClick={() => chain().toggleUnderline().run()}
        />
        <Tool
          icon={Strikethrough}
          label={t('editor.strike')}
          active={editor.isActive('strike')}
          onClick={() => chain().toggleStrike().run()}
        />
        <Divider />
        <Tool
          icon={Heading1}
          label={t('editor.heading')}
          active={editor.isActive('heading')}
          onClick={() => chain().toggleHeading({ level: 1 }).run()}
        />
        <Tool
          icon={List}
          label={t('editor.bulletList')}
          active={editor.isActive('bulletList')}
          onClick={() => chain().toggleBulletList().run()}
        />
        <Tool
          icon={ListOrdered}
          label={t('editor.orderedList')}
          active={editor.isActive('orderedList')}
          onClick={() => chain().toggleOrderedList().run()}
        />
        <Tool
          icon={Quote}
          label={t('editor.quote')}
          active={editor.isActive('blockquote')}
          onClick={() => chain().toggleBlockquote().run()}
        />
        <Divider />
        <Tool
          icon={Link2}
          label={t('editor.link')}
          active={editor.isActive('link')}
          onClick={setLink}
        />
        <Tool
          icon={Paperclip}
          label={t('editor.attach')}
          disabled={!onAttach}
          onClick={() => {
            // Where the cursor is, if the person was writing in this text; otherwise at the end of it
            const atCursor = editor.isFocused;
            onAttach?.((text) =>
              editor
                .chain()
                .focus(atCursor ? undefined : 'end')
                .insertContent(text)
                .run(),
            );
          }}
        />
        <Tool
          icon={RemoveFormatting}
          label={t('editor.clear')}
          onClick={() => chain().unsetAllMarks().clearNodes().run()}
        />
        <span className="ml-auto flex">
          <Tool
            icon={Undo2}
            label={t('editor.undo')}
            disabled={!editor.can().undo()}
            onClick={() => chain().undo().run()}
          />
          <Tool
            icon={Redo2}
            label={t('editor.redo')}
            disabled={!editor.can().redo()}
            onClick={() => chain().redo().run()}
          />
        </span>
      </div>
      <EditorContent editor={editor} />
    </div>
  );
}
