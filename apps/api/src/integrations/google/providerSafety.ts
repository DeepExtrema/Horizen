import { createHash } from "node:crypto";

export function makeDeterministicCalendarEventId(idempotencyKey: string): string {
  return createHash("sha256")
    .update(idempotencyKey)
    .digest("base64")
    .toLowerCase()
    .replace(/[w-z+/=]/g, "0")
    .slice(0, 32);
}

export function requireMapsFieldMask(fields: string[]): string {
  if (fields.length === 0) {
    throw new Error("missing_maps_field_mask");
  }
  return fields.join(",");
}

export class DriveFileLock {
  private readonly locks = new Map<string, Promise<void>>();

  async withFileLock<T>(fileId: string, work: () => Promise<T>): Promise<T> {
    const previous = this.locks.get(fileId) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    const chained = previous.then(() => current);
    this.locks.set(fileId, chained);

    await previous;
    try {
      return await work();
    } finally {
      release();
      if (this.locks.get(fileId) === chained) {
        this.locks.delete(fileId);
      }
    }
  }
}
