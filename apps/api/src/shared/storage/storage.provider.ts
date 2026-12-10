/**
 * @file Storage abstraction for private binary assets (avatars and future
 * signature scans). Implementations must keep files outside public web roots.
 */

export interface StoredObject {
  storageKey: string;
  sizeBytes: number;
  mimeType: string;
}

export interface StorageProvider {
  /**
   * Persists binary content under a private key.
   *
   * @param {string} key Relative storage key (e.g. `avatars/<userId>/<hash>.webp`).
   * @param {Buffer} buffer Raw bytes to write.
   * @param {string} mimeType Content type.
   * @returns {Promise<StoredObject>}
   */
  put(key: string, buffer: Buffer, mimeType: string): Promise<StoredObject>;

  /**
   * Reads binary content by key, or returns `null` if not found.
   *
   * @param {string} key Relative storage key.
   * @returns {Promise<Buffer | null>}
   */
  get(key: string): Promise<Buffer | null>;

  /**
   * Deletes an object by key if it exists (idempotent).
   *
   * @param {string} key Relative storage key.
   * @returns {Promise<void>}
   */
  delete(key: string): Promise<void>;
}
