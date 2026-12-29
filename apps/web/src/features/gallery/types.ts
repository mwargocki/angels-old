/** Jednorazowy efekt na karcie. `token` rośnie przy każdym nowym efekcie, więc można go powtórzyć. */
export interface CardFx {
  kind: 'fall' | 'pulse';
  token: number;
}

/** Elementy karty potrzebne podglądowi do animacji lotu zdjęcia. */
export interface CardPhoto {
  photo: HTMLElement;
  img: HTMLImageElement;
}

export type CardRegistry = Map<string, CardPhoto>;
