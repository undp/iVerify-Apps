import {
  render,
  screen,
  waitFor,
  fireEvent,
  within,
} from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RichTextEditor } from './components/rich-text-editor';
import './i18n';

vi.mock('./api/protected-file', () => ({
  useProtectedFile: () => null,
}));

const address = `/stories/s1/text-images/${'a'.repeat(32)}`;

describe('the text editor', () => {
  it('takes a new description of the box, such as an error that appears under it', async () => {
    const { rerender } = render(<RichTextEditor value="" label="Summary" />);
    const box = await screen.findByRole('textbox', { name: 'Summary' });
    expect(box).not.toHaveAttribute('aria-describedby');
    rerender(
      <RichTextEditor
        value=""
        label="Summary"
        aria-describedby="summary-error"
      />,
    );
    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: 'Summary' })).toHaveAttribute(
        'aria-describedby',
        'summary-error',
      ),
    );
  });

  it('adds a picture after what is selected, never in its place', async () => {
    const written: string[] = [];
    const second = `/stories/s1/text-images/${'b'.repeat(32)}`;
    render(
      <RichTextEditor
        value={`<p>Words</p><img src="${address}" alt="First"><p>More</p>`}
        label="Justification"
        onChange={(html) => written.push(html)}
        pictures={{ storyId: 's1', upload: async () => second }}
      />,
    );
    const box = await screen.findByRole('textbox', { name: 'Justification' });
    // Everything is selected, with the cursor in the text
    fireEvent.focus(box);
    fireEvent.keyDown(box, { key: 'a', code: 'KeyA', ctrlKey: true });
    fireEvent.click(screen.getByRole('button', { name: 'Add image' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add image' });
    fireEvent.change(within(dialog).getByLabelText('Image file'), {
      target: { files: [new File(['x'], 'b.png', { type: 'image/png' })] },
    });
    fireEvent.change(within(dialog).getByLabelText(/^Alt text( \*|$)/), {
      target: { value: 'Second' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add image' }));
    await waitFor(() => expect(written.at(-1)).toContain(second));
    const html = written.at(-1) as string;
    expect(html).toContain('Words');
    expect(html).toContain('More');
    expect(html.indexOf(address)).toBeGreaterThan(-1);
    expect(html.indexOf(address)).toBeLessThan(html.indexOf(second));
  });
});
