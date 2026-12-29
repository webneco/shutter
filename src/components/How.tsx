import { WORDS, type Tongue } from "@/lib/words";
import { Icon } from "./Icon";
import { Page } from "./Page";
import styles from "./How.module.css";
import ui from "./Ui.module.css";

/** Everything a first-time visitor may want to know, kept off the first screen. */
export function How({ tongue, onBack, onSample }: { tongue: Tongue; onBack: () => void; onSample: () => void }) {
  const t = WORDS[tongue];
  return (
    <Page title={t.how} tongue={tongue} onBack={onBack}>
      <ol className={styles.steps}>
        {t.howSteps.map(([step, how]) => (
          <li key={step}>
            <b>{step}</b>
            {how}
          </li>
        ))}
      </ol>
      <button type="button" className={ui.big} onClick={onSample}>
        <Icon name="play" />
        {t.sample}
      </button>
      <h3 className={styles.more}>{t.howMore}</h3>
      <dl className={styles.ways}>
        <div>
          <Icon name="camera" size={26} />
          <dt>{t.howCard}</dt>
          <dd>{t.howCardWhy}</dd>
        </div>
        <div>
          <Icon name="phone" size={26} />
          <dt>{t.howLive}</dt>
          <dd>{t.howLiveWhy}</dd>
        </div>
      </dl>
      <div className={styles.privacy}>
        <h3>{t.privacy}</h3>
        <p>{t.noFace}</p>
      </div>
    </Page>
  );
}
