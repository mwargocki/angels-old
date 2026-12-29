import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { AllowedImageType } from '@angels/shared';
import { EXTENSIONS } from './image-types';

export interface ReceivedUpload {
  type: AllowedImageType;
  size: number;
  /** Plik tymczasowy z całą zawartością. */
  tmpPath: string;
}

export interface StoredFile {
  id: string;
  file: string;
  type: AllowedImageType;
}

/**
 * Pliki zdjęć leżą w `<dataDir>/images/<uuid>.<rozszerzenie>` i nigdy nie są nadpisywane.
 * Przyjmowane uploady trafiają najpierw do `<dataDir>/tmp/`, który czyścimy przy starcie.
 */
export class ImageStorage {
  readonly imagesDir: string;
  readonly tmpDir: string;

  constructor(dataDir: string) {
    this.imagesDir = path.join(dataDir, 'images');
    this.tmpDir = path.join(dataDir, 'tmp');
    fs.mkdirSync(this.imagesDir, { recursive: true });
    fs.rmSync(this.tmpDir, { recursive: true, force: true });
    fs.mkdirSync(this.tmpDir, { recursive: true });
  }

  tmpFile(): string {
    return path.join(this.tmpDir, randomUUID());
  }

  moveIntoPlace(upload: ReceivedUpload): StoredFile {
    const id = randomUUID();
    const file = `${id}.${EXTENSIONS[upload.type]}`;
    fs.renameSync(upload.tmpPath, path.join(this.imagesDir, file));
    return { id, file, type: upload.type };
  }

  remove(file: string): void {
    fs.rmSync(path.join(this.imagesDir, file), { force: true });
  }

  pathOf(file: string): string {
    return path.join(this.imagesDir, file);
  }
}
