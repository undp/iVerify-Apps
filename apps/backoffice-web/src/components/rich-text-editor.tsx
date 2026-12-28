import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {
  Bold,
  Heading1,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Quote,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  Underline,
  Undo2,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from './cx';
import { AddPictureDialog } from './add-picture-dialog';
import { storyPicture } from './rich-text-picture';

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
 * strike, heading, lists, quote, link, clear formatting, undo, redo) over the text. It reads and writes
 * HTML for now; which format is stored is still to be decided (plan, section 4.3).
 */
export function RichTextEditor({
  value,
  onChange,
  label,
  placeholder,
  minHeight = 88,
  editable = true,
  id,
  pictures,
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
  id?: string;
  'aria-describedby'?: string;
  /** Given where pictures can be placed in the text: the story they belong to, and how one is sent (answers its address) */
  pictures?: { storyId: string; upload: (file: File) => Promise<string> };
}) {
  const { t } = useTranslation();
  const [adding, setAdding] = useState(false);
  // Whether the person has put the cursor in the text: without one, a picture goes to the end of it
  const placed = useRef(false);
  const storyId = pictures?.storyId;
  // No list of dependencies: with one the editor is no longer told of a new description, language or placeholder. The
  // story cannot change under it, since the screen gives each story its own editor (see `key` where pictures are on).
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1] } }),
      ...(storyId ? [storyPicture(storyId)] : []),
    ],
    content: value,
    editable,
    onUpdate: ({ editor: current }) => onChange?.(current.getHTML()),
    onFocus: () => {
      placed.current = true;
    },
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

  const addPicture = async (file: File, alt: string) => {
    if (!pictures) return;
    const src = await pictures.upload(file);
    // After what is selected, never in its place
    const at = placed.current
      ? editor.state.selection.to
      : editor.state.doc.content.size;
    editor
      .chain()
      .focus()
      // With a paragraph after it, so that what is typed next does not take the picture's place
      .insertContentAt(at, [
        { type: 'image', attrs: { src, alt } },
        { type: 'paragraph' },
      ])
      .run();
  };

  return (
    <div className="overflow-hidden rounded-lg border border-line-strong bg-white shadow-xs focus-within:border-primary focus-within:outline-2 focus-within:outline-azure-200">
      <div
        role="toolbar"
        aria-label={t('editor.toolbar')}
        // Nothing in the toolbar can be used while the text cannot be changed
        inert={!editable}
        className={cx(
          'flex flex-wrap items-center gap-0.5 border-b border-line bg-surface px-2 py-1.5',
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
        {pictures && (
          <Tool
            icon={ImagePlus}
            label={t('editor.addImage')}
            onClick={() => setAdding(true)}
          />
        )}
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
      {pictures && (
        <AddPictureDialog
          open={adding}
          onClose={() => setAdding(false)}
          onAdd={addPicture}
        />
      )}
    </div>
  );
}
