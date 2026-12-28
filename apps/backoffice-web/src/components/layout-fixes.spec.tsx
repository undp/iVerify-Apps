import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DataTable } from './data-table';
import { DateRangeField } from './date-range-field';
import { MediaTile } from './media-tile';
import { Pagination } from './pagination';
import { Tooltip } from './tooltip';
import { Tabs } from './tabs';

describe('Pagination on a narrow phone', () => {
  it('wraps onto a second line, instead of the page arrows going past the edge of the screen', () => {
    render(
      <Pagination
        page={1}
        pageSize={10}
        total={25}
        onPageChange={() => undefined}
        onPageSizeChange={() => undefined}
      />,
    );
    // jsdom has no layout: the classes are what keeps the arrows on the screen
    expect(screen.getByRole('navigation')).toHaveClass('flex-wrap');
  });
});

describe('Tooltip', () => {
  it('describes what it wraps, also when that is a disabled button', () => {
    render(
      <Tooltip content="Tick everything first">
        <button disabled>Admit</button>
      </Tooltip>,
    );
    const hint = screen.getByRole('tooltip');
    expect(hint).toHaveTextContent('Tick everything first');
    expect(
      screen.getByText('Admit').closest('[aria-describedby]'),
    ).toHaveAttribute('aria-describedby', hint.id);
  });

  it('adds nothing without a hint, and does not remount what it wraps when the hint goes away', () => {
    const { rerender } = render(
      <Tooltip content="Wait">
        <button>Admit</button>
      </Tooltip>,
    );
    const button = screen.getByRole('button', { name: 'Admit' });
    rerender(
      <Tooltip content={undefined}>
        <button>Admit</button>
      </Tooltip>,
    );
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Admit' })).toBe(button);
  });
});

describe('Tabs', () => {
  it('does not scroll the page or dialog it is in when the content under it changes', () => {
    const scroll = vi.fn();
    const original = window.HTMLElement.prototype.scrollIntoView;
    window.HTMLElement.prototype.scrollIntoView = scroll;
    const tabs = (text: string) => (
      <Tabs
        label="Sections"
        value="a"
        onValueChange={() => undefined}
        tabs={[
          {
            value: 'a',
            label: 'One',
            content: <input aria-label="Field" value={text} readOnly />,
          },
          { value: 'b', label: 'Two', content: null },
        ]}
      />
    );
    const { rerender } = render(tabs('x'));
    rerender(tabs('xy'));
    rerender(tabs('xyz'));
    expect(scroll).not.toHaveBeenCalled();
    window.HTMLElement.prototype.scrollIntoView = original;
  });

  it('takes no focus ring for a tab chosen with the mouse, and keeps it for the keyboard', () => {
    render(
      <Tabs
        label="Sections"
        value="a"
        onValueChange={() => undefined}
        tabs={[{ value: 'a', label: 'One', content: null }]}
      />,
    );
    const list = screen.getByRole('tablist');
    fireEvent.pointerDown(screen.getByRole('tab', { name: 'One' }));
    expect(list).toHaveAttribute('data-pointer', 'true');
    fireEvent.keyDown(screen.getByRole('tab', { name: 'One' }), {
      key: 'ArrowRight',
    });
    expect(list).not.toHaveAttribute('data-pointer');
  });
});

describe('DataTable with fixed widths', () => {
  const columns = [{ key: 'n', header: 'Name', cell: (r: string) => r }];

  it('keeps the column widths from the classes, not from the rows', () => {
    render(
      <DataTable
        label="P"
        columns={columns}
        rows={['A']}
        rowId={(r) => r}
        fixed
        minWidth="min-w-[40rem]"
      />,
    );
    expect(screen.getByRole('table', { name: 'P' })).toHaveClass(
      'table-fixed',
      'min-w-[40rem]',
    );
  });

  it('lets the columns follow their content by default', () => {
    render(
      <DataTable label="P" columns={columns} rows={['A']} rowId={(r) => r} />,
    );
    expect(screen.getByRole('table', { name: 'P' })).not.toHaveClass(
      'table-fixed',
    );
  });
});

describe('MediaTile pictures', () => {
  it('draws an image from the web inside the frame, with no referrer', () => {
    const { container } = render(
      <MediaTile address="https://files.example.org/a/photo.png" />,
    );
    const picture = container.querySelector('img');
    expect(picture).toHaveAttribute(
      'src',
      'https://files.example.org/a/photo.png',
    );
    expect(picture).toHaveAttribute('referrerpolicy', 'no-referrer');
    expect(picture).toHaveClass('object-contain');
  });

  it('draws nothing for an address that is not an image, and drops a picture that will not load', () => {
    const video = render(
      <MediaTile address="https://files.example.org/a/clip.mp4" />,
    );
    expect(video.container.querySelector('img')).toBeNull();
    video.unmount();
    const { container } = render(
      <MediaTile address="https://files.example.org/a/broken.jpg" />,
    );
    fireEvent.error(container.querySelector('img') as HTMLImageElement);
    expect(container.querySelector('img')).toBeNull();
  });
});

describe('DateRangeField near the edge of the window', () => {
  afterEach(() => vi.restoreAllMocks());

  const box = (left: number, top: number) => ({
    left,
    right: left + 200,
    top,
    bottom: top + 40,
    width: 200,
    height: 40,
    x: left,
    y: top,
    toJSON: () => ({}),
  });
  const setWindow = (width: number, height: number) => {
    Object.defineProperty(window, 'innerWidth', {
      value: width,
      configurable: true,
    });
    Object.defineProperty(window, 'innerHeight', {
      value: height,
      configurable: true,
    });
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(480);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(300);
  };
  const openPicker = () => {
    render(
      <DateRangeField
        value={{ from: '', to: '' }}
        onChange={() => undefined}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Any time/ }));
    return screen.getByRole('dialog', { name: 'Choose a period' });
  };

  it('pins its panel to the right edge of the field, so it grows to the left, away from the edge of the screen', () => {
    setWindow(1000, 800);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
      box(800, 100),
    );
    const panel = openPicker();
    expect(panel).toHaveClass('right-0');
    expect(panel).not.toHaveClass('left-0');
    // 1000 - 480 leaves its left side at 520, well inside the window: nothing to move
    expect(panel).toHaveStyle({ transform: 'translateX(0px)' });
  });

  it('moves the panel back in when a field near the left edge would put it off the screen', () => {
    setWindow(1000, 800);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
      box(50, 100),
    );
    // right edge 250 - 480 = -230: moved 238 px to the right to sit 8 px from the edge
    expect(openPicker()).toHaveStyle({ transform: 'translateX(238px)' });
  });

  it('opens upwards when there is no room below it', () => {
    setWindow(1400, 500);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
      box(100, 400),
    );
    expect(openPicker()).toHaveClass('bottom-full');
  });
});
