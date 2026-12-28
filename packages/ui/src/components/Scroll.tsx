import type { ReactNode } from 'react';
import styles from '@colosseum/ui/components/Scroll.module.css';
import { ChevronIcon } from '@colosseum/ui/icons/icons';

export type ScrollIcon = (props: { size?: number; colored?: boolean }) => ReactNode;

/** Holds the scrolls that the rules of a game are written on. It goes into a `Drawer`. */
export function Scrolls({ children }: { children: ReactNode }) {
  return <div className={styles.scrolls}>{children}</div>;
}

interface ScrollProps {
  title: string;
  /** The level of its heading, which depends on what it lies under. */
  heading?: 'h2' | 'h3';
  children: ReactNode;
}

/** Parchment between two rods, the same in every theme. */
export function Scroll({ title, heading: Heading = 'h3', children }: ScrollProps) {
  return (
    <section className={styles.scroll}>
      <Heading className={styles.title}>{title}</Heading>
      {children}
    </section>
  );
}

interface TitledProps {
  icon: ScrollIcon;
  title: string;
  children: ReactNode;
}

/** A scroll that stays rolled up until it is wanted. */
export function FoldedScroll({ icon: Icon, title, children }: TitledProps) {
  return (
    <details className={`${styles.scroll} ${styles.folded}`}>
      <summary>
        <Icon size={28} colored />
        <strong>{title}</strong>
        <ChevronIcon size={22} />
      </summary>
      <div className={styles.many}>{children}</div>
    </details>
  );
}

/** What the whole of it comes down to, in four words. */
export function Steps({ of }: { of: readonly { icon: ScrollIcon; name: string }[] }) {
  return (
    <ol className={styles.steps}>
      {of.map(({ icon: Icon, name }) => (
        <li key={name}>
          <Icon size={30} colored />
          {name}
        </li>
      ))}
    </ol>
  );
}

/** Lies beside others where there is room for that. */
export function Chapters({ children }: { children: ReactNode }) {
  return <div className={styles.chapters}>{children}</div>;
}

export function Chapter({ icon: Icon, title, children }: TitledProps) {
  return (
    <section className={styles.chapter}>
      <h4>
        <span aria-hidden="true">
          <Icon size={22} colored />
        </span>
        {title}
      </h4>
      {children}
    </section>
  );
}

export function Rule(props: { icon: ScrollIcon; title: string; text: string }) {
  const { icon: Icon, title, text } = props;
  return (
    <div className={styles.rule}>
      <span>
        <Icon size={28} colored />
      </span>
      <div>
        <h5>{title}</h5>
        <p>{text}</p>
      </div>
    </div>
  );
}
