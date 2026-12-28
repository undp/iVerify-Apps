import { Node, ReactNodeViewRenderer } from '@tiptap/react';
import { isPictureOfStory } from '../lib/text-images';
import { PictureView } from './picture-view';

/**
 * The picture node of the editor. Only a picture of this story is read from a text, so one pasted from another website (or
 * from another story, which would not be published with this one) is left out.
 */
export const storyPicture = (storyId: string) =>
  Node.create({
    name: 'image',
    group: 'block',
    atom: true,
    selectable: true,
    addAttributes() {
      return { src: { default: null }, alt: { default: '' } };
    },
    parseHTML() {
      return [
        {
          tag: 'img[src]',
          getAttrs: (element) =>
            isPictureOfStory(element.getAttribute('src') ?? '', storyId)
              ? null
              : false,
        },
      ];
    },
    renderHTML({ HTMLAttributes }) {
      return ['img', HTMLAttributes];
    },
    addNodeView() {
      return ReactNodeViewRenderer(PictureView);
    },
  });
