"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { pluralizeProjects } from "../lib/plural";
import { subscribeToSavedAdded, useSavedProjects } from "../lib/savedProjects";
import styles from "./SavedProjectsBar.module.css";

const JUST_ADDED_MS = 7000;

// Плавающая панель «Отложено N проектов». Появляется, как только человек
// отложил первый проект, и ведёт на страницу подборки. Сразу после
// добавления разворачивается в подсказку «Перейти в отложенные» — чтобы
// человек понял, куда делся проект, и мог сразу перейти к отправке.
export default function SavedProjectsBar() {
  const saved = useSavedProjects();
  const pathname = usePathname();
  const [justAdded, setJustAdded] = useState(false);

  useEffect(() => {
    let timer = 0;

    const unsubscribe = subscribeToSavedAdded(() => {
      setJustAdded(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setJustAdded(false), JUST_ADDED_MS);
    });

    return () => {
      window.clearTimeout(timer);
      unsubscribe();
    };
  }, []);

  // На самой странице подборки панель не нужна — там всё это и так есть.
  if (!saved.length || pathname === "/otlozhennye") {
    return null;
  }

  return (
    <aside className={styles.bar} data-expanded={justAdded} aria-label="Отложенные проекты">
      <span className={styles.count} aria-hidden="true">
        {saved.length}
      </span>

      <span className={styles.text}>
        {justAdded ? (
          <>
            <strong>Проект отложен</strong>
            <span className={styles.hint}>
              Настройте комплектацию и отправьте подборку нам
            </span>
          </>
        ) : (
          <strong>
            Отложено {saved.length} {pluralizeProjects(saved.length)}
          </strong>
        )}
      </span>

      <Link className={styles.action} href="/otlozhennye">
        {justAdded ? "Перейти" : "Открыть"}
      </Link>
    </aside>
  );
}
