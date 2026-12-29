import { randomUUID } from 'node:crypto';
import type { Angel } from '@angels/shared';
import { AppError } from '../../http/app-error';
import type { ImageStorage, ReceivedUpload, StoredFile } from '../images/image-storage';
import type { AngelFields, AngelRepository } from './angel.repository';

export interface ServedImage {
  id: string;
  filePath: string;
  type: string;
}

/** Reguły biznesowe: limit zdjęć, "ostatniego zdjęcia nie można usunąć", sprzątanie plików. */
export class AngelService {
  constructor(
    private readonly repo: AngelRepository,
    private readonly storage: ImageStorage,
    private readonly maxPhotos: number,
  ) {}

  list(): Angel[] {
    return this.repo.list();
  }

  create(fields: AngelFields, upload: ReceivedUpload): Angel {
    const id = randomUUID();
    const stored = this.storage.moveIntoPlace(upload);
    try {
      this.repo.create(id, fields, stored);
    } catch (err) {
      this.storage.remove(stored.file);
      throw err;
    }
    return this.require(id);
  }

  update(id: string, fields: AngelFields): Angel {
    if (!this.repo.update(id, fields)) throw notFound();
    return this.require(id);
  }

  remove(id: string): void {
    const files = this.repo.remove(id);
    if (!files) throw notFound();
    for (const file of files) this.storage.remove(file);
  }

  /**
   * Sprawdza z wyprzedzeniem (przed odbiorem pliku), czy do figurki można dodać zdjęcie,
   * żeby nie przyjmować uploadu, który i tak zostanie odrzucony.
   */
  assertCanAddImage(angelId: string): void {
    if (!this.repo.get(angelId)) throw notFound();
    if (this.repo.photoCount(angelId) >= this.maxPhotos) throw new AppError(409, 'photo_limit');
  }

  addImage(angelId: string, upload: ReceivedUpload): Angel {
    const stored: StoredFile = this.storage.moveIntoPlace(upload);
    try {
      this.assertCanAddImage(angelId);
      this.repo.addImage(angelId, stored);
    } catch (err) {
      this.storage.remove(stored.file);
      throw err;
    }
    return this.require(angelId);
  }

  removeImage(angelId: string, imageId: string): Angel {
    const image = this.repo.findImage(angelId, imageId);
    if (!image) throw notFound();
    if (this.repo.photoCount(angelId) <= 1) throw new AppError(409, 'last_photo');
    this.repo.removeImage(angelId, imageId);
    this.storage.remove(image.file);
    return this.require(angelId);
  }

  findImage(angelId: string, imageId: string): ServedImage | null {
    const image = this.repo.findImage(angelId, imageId);
    if (!image) return null;
    return { id: imageId, filePath: this.storage.pathOf(image.file), type: image.type };
  }

  private require(id: string): Angel {
    const angel = this.repo.get(id);
    if (!angel) throw notFound();
    return angel;
  }
}

const notFound = () => new AppError(404, 'not_found');
