import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { StatusMessage } from '@colosseum/ui/components/StatusMessage';
import { TextField } from '@colosseum/ui/components/TextField';
import { CloseIcon, PlusIcon } from '@colosseum/ui/icons/icons';
import { TRIVIA_ICONS } from '@colosseum/ui/icons/triviaIcons';
import { CATEGORIES, SHELVES } from '@/trivia/shelves';
import { plain } from '@/trivia/judge';
import { PACK_CATEGORIES } from '@/trivia/pack';
import { clean, LONGEST, MOST_CATEGORIES, sameCategory } from '@/trivia/rules';
import styles from '@/trivia/Trivia.module.css';

interface CategoriesProps {
  chosen: readonly string[];
  /** Whether an AI writes the questions. If not, only what is kept here can be asked about. */
  written: boolean;
  onAdd: (category: string) => void;
  onDrop: (category: string) => void;
}

export function Categories({ chosen, written, onAdd, onDrop }: CategoriesProps) {
  const t = useTranslations('trivia');
  const [query, setQuery] = useState('');
  const wanted = plain(query);
  const own = clean(query, LONGEST.category);
  const isFull = chosen.length >= MOST_CATEGORIES;
  const isChosen = (category: string) => chosen.some((each) => sameCategory(each, category));
  const shelves = SHELVES.map((shelf) => ({
    shelf,
    categories: CATEGORIES[shelf].filter(
      (each) => plain(each).includes(wanted) && (written || PACK_CATEGORIES.includes(each)),
    ),
  })).filter(({ categories }) => categories.length > 0);
  const isListed = SHELVES.some((shelf) =>
    CATEGORIES[shelf].some((each) => sameCategory(each, own)),
  );

  function add(category: string) {
    onAdd(category);
    setQuery('');
  }

  return (
    <>
      {/* The quiz is in English in every language of the interface. */}
      {chosen.length > 0 && (
        <ul className={styles.chosen} aria-label={t('chosen')}>
          {chosen.map((category) => (
            <li key={category}>
              <button
                type="button"
                aria-label={t('drop', { category })}
                onClick={() => onDrop(category)}
              >
                <span lang="en">{category}</span>
                <CloseIcon size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {isFull ? (
        <StatusMessage tone="info">{t('enough', { count: MOST_CATEGORIES })}</StatusMessage>
      ) : (
        <>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const [found] = shelves.flatMap(({ categories }) => categories);
              if (written && own) add(own);
              else if (own && found) add(found);
            }}
          >
            <TextField
              label={t(written ? 'search' : 'searchPack')}
              value={query}
              maxLength={LONGEST.category}
              onChange={setQuery}
            />
          </form>
          <div className={styles.shelves}>
            {written && own && !isListed && !isChosen(own) && (
              <button type="button" className={styles.category} onClick={() => add(own)}>
                <PlusIcon size={16} />
                {t('addOwn', { category: own })}
              </button>
            )}
            {shelves.map(({ shelf, categories }) => {
              const Icon = TRIVIA_ICONS[shelf];
              return (
                <section key={shelf} aria-label={t(`shelves.${shelf}`)}>
                  <h3>
                    <Icon size={20} colored />
                    {t(`shelves.${shelf}`)}
                  </h3>
                  <div>
                    {categories.map((category) => (
                      <button
                        key={category}
                        type="button"
                        lang="en"
                        className={styles.category}
                        aria-pressed={isChosen(category)}
                        onClick={() => (isChosen(category) ? onDrop(category) : add(category))}
                      >
                        {category}
                      </button>
                    ))}
                  </div>
                </section>
              );
            })}
            {!written && shelves.length === 0 && (
              <p className={styles.quiet}>{t('nothingFound')}</p>
            )}
          </div>
        </>
      )}
    </>
  );
}
