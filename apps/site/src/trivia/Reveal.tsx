import { useTranslations } from 'use-intl';
import { Button } from '@colosseum/ui/components/Button';
import { StatusMessage } from '@colosseum/ui/components/StatusMessage';
import { ToggleGroup } from '@colosseum/ui/components/ToggleGroup';
import { CheckIcon, CloseIcon, QuestionIcon } from '@colosseum/ui/icons/icons';
import { TRIVIA_ICONS } from '@colosseum/ui/icons/triviaIcons';
import { Heading } from '@/trivia/Asking';
import { OPINIONS, type Reply } from '@/trivia/rules';
import { Sigil } from '@/trivia/Sigil';
import type { SceneProps } from '@/trivia/TableTop';
import styles from '@/trivia/Trivia.module.css';

const markOf = ({ right }: Reply) => (right === null ? 'open' : right ? 'right' : 'wrong');
const MARKS = { open: QuestionIcon, right: CheckIcon, wrong: CloseIcon };

export function Reveal({ table, state, view }: SceneProps) {
  const t = useTranslations('trivia');
  const { host } = table;
  const { question, players, replies, opinions, number, settings, hostId } = view;
  if (!question) return null;
  const isUnjudged = Object.values(replies).some(({ right }) => right === null);
  const isLast = number >= settings.length;
  return (
    <section className={styles.tablet} aria-label={t('question')} data-motion="shown">
      <Heading view={view} />
      <p lang="en" className={styles.asked}>
        {question.text}
      </p>
      <div className={styles.answer} role="status">
        <small>{t('theAnswer')}</small>
        <h2 lang="en">{question.answer}</h2>
        <p lang="en">{question.fact}</p>
      </div>
      {isUnjudged && (
        <StatusMessage tone="danger">{t(host ? 'unjudgedHost' : 'unjudged')}</StatusMessage>
      )}
      <ul className={styles.replies}>
        {players.map(({ id, name, sigil }) => {
          const reply = replies[id];
          if (!reply) return null;
          const mark = markOf(reply);
          const Mark = MARKS[mark];
          return (
            <li key={id} data-mark={mark}>
              <Sigil of={sigil} />
              <div>
                <span className={styles.name}>{name}</span>
                <span lang="en" className={styles.said}>
                  {reply.text || t('passed')}
                </span>
                {reply.remark && (
                  <em lang="en" className={styles.remark}>
                    {reply.remark}
                  </em>
                )}
              </div>
              <span className={styles.gain}>
                <span role="img" aria-label={t(`marks.${mark}`)}>
                  <Mark size={18} />
                </span>
                {reply.right ? `+${reply.wager}` : '0'}
              </span>
              {host && reply.text && (
                <div className={styles.overrule}>
                  {reply.right !== true && (
                    <Button variant="quiet" onClick={() => host.rule(id, true)}>
                      {t('countIt')}
                    </Button>
                  )}
                  {reply.right !== false && (
                    <Button variant="quiet" onClick={() => host.rule(id, false)}>
                      {t('strikeIt')}
                    </Button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {view.written && (
        <ToggleGroup
          legend={t('opinion')}
          hint={t('opinionHint')}
          layout="even"
          options={OPINIONS.map((value) => {
            const Icon = TRIVIA_ICONS[value];
            return { value, label: t(`opinions.${value}`), icon: <Icon size={24} colored /> };
          })}
          selected={opinions[state.me] ?? []}
          onToggle={(opinion) => table.act({ do: 'opine', number, opinion })}
        />
      )}
      {host ? (
        <Button variant="grand" onClick={host.next}>
          {t(isLast ? 'finish' : 'next')}
        </Button>
      ) : (
        <p className={styles.quiet}>
          {t('waitForNext', { name: players.find(({ id }) => id === hostId)?.name ?? '' })}
        </p>
      )}
    </section>
  );
}
