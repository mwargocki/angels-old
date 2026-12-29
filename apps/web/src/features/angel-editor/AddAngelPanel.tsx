import type { Angel, AngelInput } from '../../shared/contract';
import { ALLOWED_IMAGE_TYPES } from '../../shared/contract';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { ApiError } from '../../shared/api/client';
import { messageFor } from '../../shared/api/messages';
import { useCreateAngel } from '../../shared/api/queries';
import { useAuth } from '../auth/AuthProvider';
import type { Suggestions } from '../picker/suggestions';
import type { AngelFormFields } from './AngelFields';
import { AngelFields, angelFormResolver } from './AngelFields';
import { describeFiles } from './files';

interface AddAngelPanelProps {
  suggestions: Suggestions;
  onCreated: (angel: Angel) => void;
}

const EMPTY: AngelFormFields = { height: '', color: '', material: '', kind: '' };
const ACCEPT = ALLOWED_IMAGE_TYPES.join(',');

/** Panel "Dodaj anioła" (tylko dla zalogowanych): pola figurki i do 12 zdjęć. */
export function AddAngelPanel({ suggestions, onCreated }: AddAngelPanelProps) {
  const { limits } = useAuth();
  const create = useCreateAngel();
  const fileInput = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState('');
  const [message, setMessage] = useState('');

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<AngelFormFields, unknown, AngelInput>({
    resolver: angelFormResolver,
    defaultValues: EMPTY,
  });

  const tooManyText = `Wybierz najwyżej ${limits.maxPhotos} zdjęć.`;

  function onFilesChange(chosen: File[]) {
    setFiles(chosen);
    setFileError('');
    setMessage(chosen.length > limits.maxPhotos ? tooManyText : '');
  }

  async function submitFields(fields: AngelInput) {
    setMessage('');
    if (files.length > limits.maxPhotos) {
      setMessage(tooManyText);
      return;
    }
    if (!files.length) return;

    try {
      // Sprawdzamy każdy plik z góry, żeby zły plik nie zostawił po sobie na wpół utworzonej figurki.
      for (const file of files) {
        if (!(ALLOWED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
          throw new ApiError(415, 'unsupported_type');
        }
        if (file.size === 0 || file.size > limits.maxPhotoBytes) {
          throw new ApiError(file.size ? 413 : 400, null);
        }
      }
      const { angel, failure } = await create.mutateAsync({
        fields,
        files,
        onProgress: (current, total) => {
          if (total > 1) setMessage(`Wysyłanie ${current} / ${total}…`);
        },
      });
      reset(EMPTY);
      setFiles([]);
      if (fileInput.current) fileInput.current.value = '';
      setMessage(
        failure
          ? `Anioł został dodany, ale zdjęcie ${failure.number} nie powiodło się: ${messageFor(failure.error)}`
          : '',
      );
      onCreated(angel);
    } catch (err) {
      setMessage(messageFor(err));
    }
  }

  // Brak pliku zgłaszamy razem z ewentualnymi błędami pól, a nie dopiero po ich poprawieniu.
  function onFormSubmit(event: React.FormEvent<HTMLFormElement>) {
    if (!files.length) setFileError('Wybierz plik.');
    return handleSubmit(submitFields)(event);
  }

  return (
    <section className="panel" aria-labelledby="add-title" id="add-panel">
      <h2 id="add-title">Dodaj anioła</h2>
      <form id="add-form" className="form-grid" noValidate onSubmit={onFormSubmit}>
        <div className="field field-wide">
          <span id="add-files-label">Zdjęcia</span>
          <div className="file-picker">
            <input
              ref={fileInput}
              type="file"
              id="add-files"
              className="file-input"
              multiple
              accept={ACCEPT}
              aria-labelledby="add-files-label"
              onChange={(event) => onFilesChange([...(event.target.files ?? [])])}
            />
            <label htmlFor="add-files" className="btn file-btn">
              Wybierz pliki
            </label>
            <span className="file-names" id="add-files-names">
              {describeFiles(files)}
            </span>
          </div>
          <small>
            Do {limits.maxPhotos}. Wybierz je w kolejności obrotu: przód, bok, tył, drugi bok…
            Pierwsze jest okładką.
          </small>
          {fileError && <p className="field-error">{fileError}</p>}
        </div>
        <AngelFields
          prefix="add"
          register={register}
          control={control}
          errors={errors}
          suggestions={suggestions}
          hints
        />
        <div className="form-actions">
          <button
            type="submit"
            className="btn btn-primary"
            id="add-submit"
            disabled={create.isPending}
          >
            Dodaj
          </button>
        </div>
        <p className="form-message" id="add-message" role="alert">
          {message}
        </p>
      </form>
    </section>
  );
}
