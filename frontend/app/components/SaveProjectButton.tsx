"use client";

import { useSyncExternalStore } from "react";

import { reachGoal } from "../lib/metrika";
import { toggleSavedProject, useSavedProjects } from "../lib/savedProjects";
import styles from "./SaveProjectButton.module.css";

type SaveProjectButtonProps = {
  slug: string;
  title: string;
  // На странице проекта кнопка с подписью, в карточке каталога — только сердце.
  withLabel?: boolean;
  className?: string;
};

function subscribeToNothing() {
  return () => undefined;
}

function HeartIcon({ filled }: { filled: boolean }) {
  return (
    <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true" data-filled={filled}>
      <path d="M12 20s-7.5-4.7-7.5-9.8A4.2 4.2 0 0 1 12 7.2a4.2 4.2 0 0 1 7.5 3c0 5.1-7.5 9.8-7.5 9.8Z" />
    </svg>
  );
}

// «Отложить» — сердце на карточке проекта и на его странице. Подборка
// хранится в браузере (lib/savedProjects.ts), настраивается и отправляется
// на странице /otlozhennye.
export default function SaveProjectButton({
  slug,
  title,
  withLabel = false,
  className,
}: SaveProjectButtonProps) {
  const saved = useSavedProjects();
  // До гидратации состояние подборки неизвестно, поэтому рисуем кнопку
  // «не отложено»: иначе разметка сервера и браузера разойдутся.
  const isClient = useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false
  );
  const isSaved = isClient && saved.some((item) => item.slug === slug);

  return (
    <button
      type="button"
      className={[styles.button, withLabel ? styles.withLabel : "", className || ""]
        .filter(Boolean)
        .join(" ")}
      aria-pressed={isSaved}
      aria-label={isSaved ? `Убрать «${title}» из отложенных` : `Отложить «${title}»`}
      title={isSaved ? "Убрать из отложенных" : "Отложить проект"}
      data-saved={isSaved}
      onClick={(event) => {
        // Кнопка живёт внутри ссылки-карточки: без этого нажатие увело бы
        // человека на страницу проекта.
        event.preventDefault();
        event.stopPropagation();

        if (toggleSavedProject(slug, title)) {
          reachGoal("saved_add", { slug });
        }
      }}
    >
      <HeartIcon filled={isSaved} />
      {withLabel && <span>{isSaved ? "В отложенных" : "Отложить"}</span>}
    </button>
  );
}
