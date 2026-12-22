import type { LucideIcon } from "lucide-react";
import styles from "./KpiCard.module.css";

export type KpiTone = "emerald" | "blue" | "green" | "orange" | "red" | "violet";

type KpiCardProps = {
  name: string;
  value: number | string;
  Icon: LucideIcon;
  subName?: string;
  tone?: KpiTone;
};

export default function KpiCard({ name, value, Icon, subName, tone = "emerald" }: KpiCardProps) {
  return (
    <article className={styles.card} data-tone={tone}>
      <span className={styles.icon} aria-hidden="true"><Icon size={22} strokeWidth={2.1} /></span>
      <div className={styles.copy}>
        <h3 className={styles.name}>{name}</h3>
        <strong className={styles.value}>{typeof value === "number" ? value.toLocaleString() : value}</strong>
        {subName && <span className={styles.subName}>{subName}</span>}
      </div>
      <span className={styles.accent} aria-hidden="true" />
    </article>
  );
}