export const VIDEO = /\.(mp4|mov|webm|m4v|avi)$/i;

/** The videos and recordings a browser may be able to play. */
export const PLAYABLE_VIDEO = /\.(mp4|mov|webm|m4v)$/i;
export const AUDIO = /\.(mp3|m4a|aac|ogg|oga|opus|wav)$/i;

/** What a browser can draw in an <img>. */
export const IMAGE = /\.(png|jpe?g|gif|webp|avif|bmp)$/i;

/** The last part of an address, without the query: what the file is called. */
export const fileNameOf = (address: string): string => {
  try {
    const path = new URL(address).pathname;
    return decodeURIComponent(path.split('/').filter(Boolean).pop() ?? address);
  } catch {
    return address;
  }
};

/** MP4, JPG, PDF ...: the ending of the file name in capitals, or LINK when it has none. */
export const kindOf = (address: string): string => {
  const ending = /\.([a-z0-9]{2,5})$/i.exec(fileNameOf(address))?.[1];
  return ending ? ending.toUpperCase() : 'LINK';
};

export const isWebAddress = (address: string): boolean =>
  /^https?:\/\//i.test(address);
