import LeadFormButton from "./LeadFormButton";
import styles from "./FestiveGarland.module.css";

const offer = "Бесплатный расчёт по вашей планировке";
const catalogOffer = "или по любому проекту из каталога";

export default function FestiveGarland({
  afterBanner = false,
  fallbackHref = afterBanner ? "#lead-form" : "/#lead-form",
}: {
  afterBanner?: boolean;
  fallbackHref?: string;
}) {
  return (
    <div className={afterBanner ? styles.afterBanner : styles.belowHeader}>
      <div className={styles.inner}>
        <span className={styles.branches} aria-hidden="true" />
        <LeadFormButton
          className={styles.offer}
          source="own_project"
          title={`${offer} ${catalogOffer}`}
          fallbackHref={fallbackHref}
        >
          <span className={styles.gift} aria-hidden="true"><span /></span>
          <span className={styles.offerText}>
            <span>{offer}</span>{" "}
            <span>{catalogOffer}</span>
          </span>
          <span className={styles.arrow} aria-hidden="true">→</span>
        </LeadFormButton>
      </div>
    </div>
  );
}
