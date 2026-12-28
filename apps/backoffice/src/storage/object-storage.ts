/** A file as kept in storage. */
export interface StoredObject {
  data: Buffer;
  mimeType: string;
}

/** Storage could not be reached or refused; `retryable` says whether trying again can help. */
export class StorageError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
    /** There is no file under the key (not a failure of storage itself) */
    readonly missing = false,
  ) {
    super(message);
    this.name = 'StorageError';
  }
}

/**
 * Where files such as story pictures are kept. Nothing else in the back office knows that this is S3:
 * it asks for a key (a name such as `stories/story-2026-001`) and gets the bytes. A file put under a
 * key that is already used replaces it.
 */
export abstract class ObjectStorage {
  /** Whether a place to keep files is set up. When it is not, nothing can be stored or read. */
  abstract isConfigured(): boolean;

  abstract put(key: string, data: Buffer, mimeType: string): Promise<void>;

  /** The file, or null when there is none under that key. */
  abstract get(key: string): Promise<StoredObject | null>;

  abstract exists(key: string): Promise<boolean>;

  /** The type the file was stored with (`audio/ogg`), asked without reading the file; null when there is none. */
  abstract mimeType(key: string): Promise<string | null>;

  /** Removes the file; nothing happens when there is none. */
  abstract delete(key: string): Promise<void>;
}
