/** "Nie wybrano plików" słowami odwiedzającego, a nie przeglądarki. */
export function describeFiles(files: readonly File[]): string {
  if (!files.length) return 'Nie wybrano plików';
  if (files.length === 1) return files[0]!.name;
  return `Wybrano plików: ${files.length}`;
}
