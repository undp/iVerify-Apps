/** The pictures placed in the text of a report: the text holds the address of each on the API. */

export const TEXT_IMAGE_ADDRESS =
  /^\/stories\/[\w-]+\/text-images\/[a-f0-9]{32}$/;

/** The same, to find the addresses inside a text. */
export const TEXT_IMAGE_ADDRESSES =
  /\/stories\/[\w-]+\/text-images\/[a-f0-9]{32}/g;

export const TEXT_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

export const TEXT_IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp';

export const isTextImageType = (type: string): boolean =>
  /^image\/(jpeg|png|webp)$/i.test(type);

/** Whether an address is a picture of this story: only those are kept when a text is pasted or published. */
export const isPictureOfStory = (address: string, storyId: string): boolean =>
  TEXT_IMAGE_ADDRESS.test(address) &&
  address.startsWith(`/stories/${storyId}/`);
