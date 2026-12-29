import fs from 'node:fs';
import type { IncomingMessage } from 'node:http';
import { AppError } from '../../http/app-error';
import { contentType } from '../../http/request-utils';
import type { ReceivedUpload } from './image-storage';
import { SNIFF_BYTES, isAllowedImageType, sniffImageType } from './image-types';
import type { AllowedImageType } from '@angels/shared';

/**
 * Strumieniuje ciało żądania do `tmpPath`, pilnując rozmiaru i typu w trakcie odbioru.
 * Plik tymczasowy jest usuwany przy każdej porażce.
 */
export function receiveUpload(
  req: IncomingMessage,
  { maxBytes, tmpPath }: { maxBytes: number; tmpPath: string },
): Promise<ReceivedUpload> {
  const declared = contentType(req);
  if (!isAllowedImageType(declared)) {
    return Promise.reject(new AppError(415, 'unsupported_type'));
  }
  const length = req.headers['content-length'];
  if (length !== undefined && Number(length) > maxBytes) {
    return Promise.reject(new AppError(413, 'too_large'));
  }

  return new Promise((resolve, reject) => {
    const out = fs.createWriteStream(tmpPath, { flags: 'wx', mode: 0o600 });
    let total = 0;
    let head: Buffer[] | null = [];
    let headLength = 0;
    let type: AllowedImageType | null = null;
    let settled = false;

    const detach = () => {
      req.off('data', onData);
      req.off('end', onEnd);
      req.off('error', fail);
      req.off('close', onClose);
    };

    function fail(err: Error): void {
      if (settled) return;
      settled = true;
      detach();
      req.pause();
      // Plik może być jeszcze w trakcie otwierania, więc usuwamy go dopiero po zamknięciu strumienia.
      out.once('close', () => fs.rm(tmpPath, { force: true }, () => reject(err)));
      out.destroy();
    }

    // Typ rozstrzygamy po pierwszych bajtach: musi zgadzać się z deklaracją klienta.
    const decide = (): boolean => {
      const buf = Buffer.concat(head ?? []);
      head = null;
      type = sniffImageType(buf);
      if (type !== declared) {
        fail(new AppError(415, 'unsupported_type'));
        return false;
      }
      out.write(buf);
      return true;
    };

    function onData(chunk: Buffer): void {
      total += chunk.length;
      if (total > maxBytes) {
        fail(new AppError(413, 'too_large'));
        return;
      }
      if (type === null && head) {
        head.push(chunk);
        headLength += chunk.length;
        if (headLength >= SNIFF_BYTES) decide();
        return;
      }
      if (!out.write(chunk)) {
        req.pause();
        out.once('drain', () => req.resume());
      }
    }

    function onEnd(): void {
      if (settled) return;
      if (total === 0) {
        fail(new AppError(400, 'empty_file'));
        return;
      }
      if (head && !decide()) return;
      out.end(() => {
        if (settled) return;
        settled = true;
        detach();
        resolve({ type: type as AllowedImageType, size: total, tmpPath });
      });
    }

    function onClose(): void {
      if (!req.complete) fail(new AppError(400, 'aborted'));
    }

    out.on('error', fail);
    req.on('data', onData);
    req.on('end', onEnd);
    req.on('error', fail);
    req.on('close', onClose);
  });
}
