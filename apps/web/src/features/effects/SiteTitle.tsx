import type { CSSProperties } from 'react';
import { Fragment } from 'react';
import styles from './SiteTitle.module.css';

const TITLE = 'Galeria aniołów';

/** Tytuł, którego litery pojawiają się jedna po drugiej, a potem przebiega przez nie fala światła. */
export function SiteTitle() {
  const wordList = TITLE.split(' ');
  // Numer pierwszej litery każdego słowa. Spacja też zajmuje miejsce w fali światła.
  const starts = wordList.map((_, i) =>
    wordList.slice(0, i).reduce((sum, word) => sum + [...word].length + 1, 0),
  );
  const words = wordList.map((word, wordIndex) => (
    <Fragment key={wordIndex}>
      {wordIndex > 0 && ' '}
      <span className={styles.word}>
        {[...word].map((char, charIndex) => (
          <span
            className={styles.ch}
            style={{ '--i': starts[wordIndex]! + charIndex } as CSSProperties}
            key={`${wordIndex}-${charIndex}`}
          >
            {char}
          </span>
        ))}
      </span>
    </Fragment>
  ));

  return (
    <h1 className={styles.title} aria-label={TITLE}>
      <span className={styles.star} aria-hidden="true">
        ✦
      </span>
      <span className={styles.letters} aria-hidden="true">
        {words}
      </span>
      <span className={`${styles.star} ${styles.starRight}`} aria-hidden="true">
        ✦
      </span>
    </h1>
  );
}
