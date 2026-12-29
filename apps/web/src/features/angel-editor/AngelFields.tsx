import type { AngelInput } from '../../shared/contract';
import { angelInputSchema } from '../../shared/contract';
import { zodResolver } from '@hookform/resolvers/zod';
import type { Control, FieldErrors, Resolver, UseFormRegister } from 'react-hook-form';
import { Controller } from 'react-hook-form';
import { fieldMessage } from '../../shared/api/messages';
import { MultiSelectPicker } from '../picker/MultiSelectPicker';
import type { Suggestions } from '../picker/suggestions';

/** Pola formularza figurki to teksty. Liczbę z wysokości robi dopiero schemat. */
export interface AngelFormFields {
  height: string;
  color: string;
  material: string;
  kind: string;
}

/** Walidacja formularza ze schematu w `shared/contract`, odpowiadającego regułom walidacji w API. */
export const angelFormResolver = zodResolver(angelInputSchema) as unknown as Resolver<
  AngelFormFields,
  unknown,
  AngelInput
>;

interface AngelFieldsProps {
  /** Przedrostek identyfikatorów: "add", "edit". */
  prefix: string;
  register: UseFormRegister<AngelFormFields>;
  control: Control<AngelFormFields, unknown, AngelInput>;
  errors: FieldErrors<AngelFormFields>;
  suggestions: Suggestions;
  /** Czy pokazać podpowiedzi pod polami (w formularzu dodawania). */
  hints?: boolean;
  /** Pole wysokości dostaje fokus po otwarciu okna. */
  autoFocusHeight?: boolean;
}

/** Cztery pola figurki: wysokość, kolor, materiał, rodzaj. Wspólne dla dodawania i edycji. */
export function AngelFields({
  prefix,
  register,
  control,
  errors,
  suggestions,
  hints,
  autoFocusHeight,
}: AngelFieldsProps) {
  return (
    <>
      <label className="field">
        <span>Wysokość (cm)</span>
        <input
          type="number"
          id={`${prefix}-height`}
          min="1"
          step="1"
          inputMode="numeric"
          data-autofocus={autoFocusHeight ? '' : undefined}
          aria-invalid={errors.height ? 'true' : undefined}
          {...register('height')}
        />
        {errors.height && <p className="field-error">{fieldMessage(errors.height.message)}</p>}
      </label>
      <div className="field">
        <span id={`${prefix}-color-label`}>Kolor</span>
        <Controller
          name="color"
          control={control}
          render={({ field }) => (
            <MultiSelectPicker
              testId={`${prefix}-color`}
              labelId={`${prefix}-color-label`}
              noun="kolor"
              empty="Brak"
              value={field.value}
              options={suggestions.color}
              invalid={Boolean(errors.color)}
              onChange={field.onChange}
            />
          )}
        />
        {hints && <small>Zaznacz kolory albo wpisz własny i naciśnij Enter.</small>}
        {errors.color && <p className="field-error">{fieldMessage(errors.color.message)}</p>}
      </div>
      <div className="field">
        <span id={`${prefix}-material-label`}>Materiał</span>
        <Controller
          name="material"
          control={control}
          render={({ field }) => (
            <MultiSelectPicker
              testId={`${prefix}-material`}
              labelId={`${prefix}-material-label`}
              noun="materiał"
              empty="Brak"
              value={field.value}
              options={suggestions.material}
              invalid={Boolean(errors.material)}
              onChange={field.onChange}
            />
          )}
        />
        {hints && <small>Zaznacz materiały albo wpisz własny i naciśnij Enter.</small>}
        {errors.material && <p className="field-error">{fieldMessage(errors.material.message)}</p>}
      </div>
      <div className="field">
        <span id={`${prefix}-kind-label`}>Rodzaj</span>
        <Controller
          name="kind"
          control={control}
          render={({ field }) => (
            <MultiSelectPicker
              testId={`${prefix}-kind`}
              labelId={`${prefix}-kind-label`}
              noun="rodzaj"
              empty="Brak"
              value={field.value}
              options={suggestions.kind}
              invalid={Boolean(errors.kind)}
              onChange={field.onChange}
            />
          )}
        />
        {hints && <small>Opcjonalnie. Zaznacz rodzaje albo wpisz własny i naciśnij Enter.</small>}
        {errors.kind && <p className="field-error">{fieldMessage(errors.kind.message)}</p>}
      </div>
    </>
  );
}
