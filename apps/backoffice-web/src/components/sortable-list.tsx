import { GripVertical } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from './cx';

/**
 * A list whose rows can be put in another order: drag a row by its handle, or focus the handle and press the up
 * or down arrow. `onReorder` gets the ids in the new order. Each row is drawn by `children`, which is given the
 * handle to place where it wants it.
 */
export function SortableList<Item extends { id: string }>({
  items,
  onReorder,
  children,
  label,
}: {
  items: Item[];
  onReorder: (ids: string[]) => void;
  label: string;
  children: (item: Item, handle: ReactNode, index: number) => ReactNode;
}) {
  const { t } = useTranslation();
  const [dragging, setDragging] = useState<string | null>(null);

  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length || from === to) return;
    const ids = items.map((item) => item.id);
    const [moved] = ids.splice(from, 1);
    ids.splice(to, 0, moved);
    onReorder(ids);
  };

  return (
    <ul aria-label={label} className="flex flex-col gap-3">
      {items.map((item, index) => {
        const handle = (
          <button
            type="button"
            aria-label={t('common.reorder')}
            title={t('common.reorder')}
            className="cursor-grab text-slate-300 hover:text-slate-500 active:cursor-grabbing"
            onKeyDown={(event) => {
              if (event.key === 'ArrowUp') {
                event.preventDefault();
                move(index, index - 1);
              } else if (event.key === 'ArrowDown') {
                event.preventDefault();
                move(index, index + 1);
              }
            }}
          >
            <GripVertical aria-hidden="true" className="size-4" />
          </button>
        );
        return (
          <li
            key={item.id}
            draggable
            onDragStart={() => setDragging(item.id)}
            onDragEnd={() => setDragging(null)}
            onDragOver={(event) => event.preventDefault()}
            onDrop={() => {
              if (dragging)
                move(
                  items.findIndex((candidate) => candidate.id === dragging),
                  index,
                );
              setDragging(null);
            }}
            className={cx(dragging === item.id && 'opacity-50')}
          >
            {children(item, handle, index)}
          </li>
        );
      })}
    </ul>
  );
}
