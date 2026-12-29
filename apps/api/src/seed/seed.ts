import fs from 'node:fs';
import type { AngelService } from '../modules/angels/angel.service';
import type { MetaRepository } from '../modules/angels/angel.repository';
import type { ImageStorage, ReceivedUpload } from '../modules/images/image-storage';
import { FIGURES, VIEWS, angelSvg } from './angel-svg';

const SEEDED_KEY = 'seeded';

/**
 * Tylko przy pierwszym uruchomieniu: sześć figur po trzy widoki. Znacznik w tabeli `meta`
 * sprawia, że po ich usunięciu nie wracają.
 */
export function seedIfFirstRun(deps: {
  service: AngelService;
  meta: MetaRepository;
  storage: ImageStorage;
}): void {
  const { service, meta, storage } = deps;
  if (meta.get(SEEDED_KEY)) return;

  if (service.list().length === 0) {
    for (const figure of FIGURES) {
      const [front, ...rest] = VIEWS.map((view): ReceivedUpload => {
        const tmpPath = storage.tmpFile();
        const svg = angelSvg(figure, view);
        fs.writeFileSync(tmpPath, svg, { mode: 0o600 });
        return { type: 'image/svg+xml', size: Buffer.byteLength(svg), tmpPath };
      });
      const fields = {
        height: figure.height,
        color: figure.color,
        material: figure.material,
        kind: '',
      };
      const angel = service.create(fields, front!);
      for (const upload of rest) service.addImage(angel.id, upload);
    }
  }
  meta.set(SEEDED_KEY, '1');
}
