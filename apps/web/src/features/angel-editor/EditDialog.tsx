import type { Angel, AngelInput } from '../../shared/contract';
import { ALLOWED_IMAGE_TYPES } from '../../shared/contract';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { ApiError } from '../../shared/api/client';
import { imageUrl } from '../../shared/api/endpoints';
import { messageFor } from '../../shared/api/messages';
import { useAddPhoto, useRemovePhoto, useUpdateAngel } from '../../shared/api/queries';
import { Modal } from '../../shared/ui/Modal';
import { useAuth } from '../auth/AuthProvider';
import type { Suggestions } from '../picker/suggestions';
import type { AngelFormFields } from './AngelFields';
import { AngelFields, angelFormResolver } from './AngelFields';
import styles from './EditDialog.module.css';

interface EditDialogProps {
  /** Edytowana figurka (z pamięci podręcznej, więc zmiany zdjęć od razu widać) albo `null`. */
  angel: Angel | null;
  suggestions: Suggestions;
  onClose: () => void;
  /** Zapisano właściwości. */
  onSaved: (angel: Angel) => void;
}

const ACCEPT = ALLOWED_IMAGE_TYPES.join(',');

export function EditDialog({ angel, suggestions, onClose, onSaved }: EditDialogProps) {
  return (
    <Modal
      open={angel !== null}
      onClose={onClose}
      className="modal modal-wide"
      aria-labelledby="edit-title"
    >
      {angel && (
        <EditForm
          key={angel.id}
          angel={angel}
          suggestions={suggestions}
          onClose={onClose}
          onSaved={onSaved}
        />
      )}
    </Modal>
  );
}

function EditForm({
  angel,
  suggestions,
  onClose,
  onSaved,
}: Omit<EditDialogProps, 'angel'> & { angel: Angel }) {
  const { limits } = useAuth();
  const update = useUpdateAngel();
  const addPhoto = useAddPhoto();
  const removePhoto = useRemovePhoto();
  const fileInput = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState('');
  const [uploading, setUploading] = useState(false);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<AngelFormFields, unknown, AngelInput>({
    resolver: angelFormResolver,
    defaultValues: {
      height: String(angel.height),
      color: angel.color,
      material: angel.material,
      kind: angel.kind,
    },
  });

  const total = angel.images.length;
  const busy = update.isPending || removePhoto.isPending || uploading;

  async function onRemovePhoto(imageId: string) {
    if (busy) return;
    setStatus('');
    try {
      await removePhoto.mutateAsync({ id: angel.id, imageId });
    } catch (err) {
      setStatus(messageFor(err));
    }
  }

  async function onFilesChosen(chosen: File[]) {
    if (fileInput.current) fileInput.current.value = '';
    if (!chosen.length || busy) return;
    const room = Math.max(0, limits.maxPhotos - total);
    const accepted = chosen.slice(0, room);
    const skipped = chosen.length - accepted.length;
    const note = skipped ? `Pominięte zdjęcia: ${skipped}. Limit to ${limits.maxPhotos}.` : '';
    setStatus(note);
    setUploading(true);
    try {
      for (const [index, file] of accepted.entries()) {
        setStatus(`Wysyłanie ${index + 1} / ${accepted.length}…`);
        if (file.size > limits.maxPhotoBytes) throw new ApiError(413, null);
        await addPhoto.mutateAsync({ id: angel.id, file });
      }
      setStatus(note);
    } catch (err) {
      setStatus([messageFor(err), note].filter(Boolean).join(' '));
    } finally {
      setUploading(false);
    }
  }

  const onSubmit = handleSubmit(async (fields) => {
    if (busy) return;
    setMessage('');
    try {
      const fresh = await update.mutateAsync({ id: angel.id, fields });
      onClose();
      onSaved(fresh);
    } catch (err) {
      setMessage(messageFor(err));
    }
  });

  return (
    <form id="edit-form" noValidate onSubmit={onSubmit}>
      <h2 id="edit-title">Edytuj właściwości</h2>
      <div className="form-grid">
        <AngelFields
          prefix="edit"
          register={register}
          control={control}
          errors={errors}
          suggestions={suggestions}
          autoFocusHeight
        />
      </div>
      <p className="form-message" id="edit-message" role="alert">
        {message}
      </p>
      <fieldset className={styles.photos}>
        <legend>
          Zdjęcia{' '}
          <span id="edit-count">
            {total} / {limits.maxPhotos}
          </span>
        </legend>
        <ul className={styles.thumbs} id="edit-thumbs">
          {angel.images.map((image, index) => (
            <li className={styles.thumb} key={image.id}>
              <img src={imageUrl(angel.id, image.id)} alt={`Zdjęcie ${index + 1}`} />
              <span className={styles.number} aria-hidden="true">
                {index + 1}
              </span>
              {total > 1 && (
                <button
                  type="button"
                  className={styles.remove}
                  aria-label={`Usuń zdjęcie ${index + 1}`}
                  disabled={busy}
                  onClick={() => onRemovePhoto(image.id)}
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
        <div className="field">
          <span id="edit-files-label">Dodaj zdjęcia</span>
          <div className="file-picker">
            <input
              ref={fileInput}
              type="file"
              id="edit-files"
              className="file-input"
              multiple
              accept={ACCEPT}
              aria-labelledby="edit-files-label"
              disabled={busy || total >= limits.maxPhotos}
              onChange={(event) => onFilesChosen([...(event.target.files ?? [])])}
            />
            <label htmlFor="edit-files" className="btn file-btn">
              Wybierz pliki
            </label>
          </div>
        </div>
        <p className={`form-message ${styles.status}`} id="edit-status" role="status">
          {status}
        </p>
      </fieldset>
      <div className="modal-actions">
        <button type="button" className="btn" id="edit-cancel" onClick={onClose}>
          Anuluj
        </button>
        <button type="submit" className="btn btn-primary" id="edit-save" disabled={busy}>
          Zapisz
        </button>
      </div>
    </form>
  );
}
