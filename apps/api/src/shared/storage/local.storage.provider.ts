/**
 * @file Local-filesystem implementation of {@link StorageProvider} using
 * `STORAGE_LOCAL_DIR` and safe path traversal prevention.
 */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { StorageProvider, StoredObject } from "./storage.provider";

const DEFAULT_STORAGE_DIR = path.resolve(process.cwd(), "var/storage");

/**
 * Resolves and validates `STORAGE_LOCAL_DIR`.
 *
 * @returns {string} Absolute base directory path.
 */
export function getStorageBaseDir(): string {
  const configured = process.env.STORAGE_LOCAL_DIR?.trim();
  if (!configured) return DEFAULT_STORAGE_DIR;
  return path.resolve(configured);
}

/**
 * Resolves a relative storage key safely inside `baseDir`, preventing `../`
 * traversal escapes.
 *
 * @param {string} baseDir
 * @param {string} key
 * @returns {string}
 * @throws {Error} When the resolved path escapes `baseDir`.
 */
function resolveSafePath(baseDir: string, key: string): string {
  const normalizedKey = key.replace(/^\/+/, "");
  const resolved = path.resolve(baseDir, normalizedKey);
  const rootWithSep = baseDir.endsWith(path.sep)
    ? baseDir
    : `${baseDir}${path.sep}`;
  if (!resolved.startsWith(rootWithSep)) {
    throw new Error("Invalid storage key path");
  }
  return resolved;
}

export class LocalStorageProvider implements StorageProvider {
  private readonly baseDir: string;

  constructor(baseDir: string = getStorageBaseDir()) {
    this.baseDir = baseDir;
  }

  async put(
    key: string,
    buffer: Buffer,
    mimeType: string,
  ): Promise<StoredObject> {
    const filePath = resolveSafePath(this.baseDir, key);
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, buffer);
    return {
      storageKey: key,
      sizeBytes: buffer.byteLength,
      mimeType,
    };
  }

  async get(key: string): Promise<Buffer | null> {
    const filePath = resolveSafePath(this.baseDir, key);
    try {
      return await readFile(filePath);
    } catch (error: unknown) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        (error as { code?: string }).code === "ENOENT"
      ) {
        return null;
      }
      throw error;
    }
  }

  async delete(key: string): Promise<void> {
    const filePath = resolveSafePath(this.baseDir, key);
    await rm(filePath, { force: true });
  }
}

let defaultStorageInstance: StorageProvider | null = null;

/**
 * Returns a shared {@link StorageProvider} instance.
 *
 * @returns {StorageProvider}
 */
export function getStorageProvider(): StorageProvider {
  defaultStorageInstance ??= new LocalStorageProvider();
  return defaultStorageInstance;
}
