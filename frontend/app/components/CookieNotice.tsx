"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";

import { saveCookieConsent, useCookieConsent } from "../lib/cookieConsent";
import {
  getServerMetrikaFrameSnapshot,
  isInsideMetrikaFrame,
  subscribeToMetrikaFrame,
} from "../lib/metrika";
import styles from "./CookieNotice.module.css";

function subscribeToNothing() {
  return () => undefined;
}

// Уведомление показывается один раз на посетителя: через AUTO_HIDE_MS оно
// прячется само, и на следующих страницах его уже нет. Человек прочитал —
// дальше плашка только закрывает каталог: на телефоне она вместе с нижней
// панелью связи занимала пятую часть экрана (разбор Вебвизора 30.09.2026).
// Отметка живёт отдельно от согласия: на выбор «Согласен»/«Только
// необходимые» она не влияет, Метрика работает ровно как раньше.
const NOTICE_SEEN_KEY = "brusodel-cookie-notice-seen";
const AUTO_HIDE_MS = 10000;

function wasNoticeSeen() {
  try {
    return window.localStorage.getItem(NOTICE_SEEN_KEY) === "1";
  } catch {
    // Приватный режим или запрет хранилища — уведомление просто покажется снова.
    return false;
  }
}

function rememberNoticeSeen() {
  try {
    window.localStorage.setItem(NOTICE_SEEN_KEY, "1");
  } catch {
    // Не смогли запомнить — ничего страшного, уведомление не критично.
  }
}

// Уведомление о cookie в углу экрана. Ничего не спрашивает: Метрика работает
// с входа на сайт (YandexMetrika.tsx), уведомление об этом сообщает. Так
// решил владелец сайта; окно с выбором (CookieBanner.tsx) сохранено и
// отключено в layout.tsx — чтобы вернуть его, поменять компонент там.
//
// «Согласен» запоминается тем же выбором "all", что и в окне: уведомление
// больше не показывается, а карты Яндекса грузятся сразу. Крестик прячет
// уведомление до перезагрузки страницы. Кто раньше нажал в окне «Только
// необходимые», уведомление не видит, и Метрика у него не работает.
export default function CookieNotice() {
  const consent = useCookieConsent();
  const isClient = useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false
  );
  const insideMetrikaFrame = useSyncExternalStore(
    subscribeToMetrikaFrame,
    isInsideMetrikaFrame,
    getServerMetrikaFrameSnapshot
  );
  const [isClosed, setIsClosed] = useState(
    () => typeof window !== "undefined" && wasNoticeSeen()
  );

  useEffect(() => {
    if (consent !== null || isClosed) {
      return;
    }

    const timer = window.setTimeout(() => {
      rememberNoticeSeen();
      setIsClosed(true);
    }, AUTO_HIDE_MS);

    return () => window.clearTimeout(timer);
  }, [consent, isClosed]);

  const isVisible = isClient && !insideMetrikaFrame && consent === null && !isClosed;

  // Панель отложенных на телефоне встаёт над уведомлением, а не под ним:
  // высоту она берёт из этой переменной (SavedProjectsBar.module.css).
  useEffect(() => {
    if (!isVisible) return;

    const root = document.documentElement;
    root.style.setProperty("--cookie-notice-height", "72px");
    return () => {
      root.style.removeProperty("--cookie-notice-height");
    };
  }, [isVisible]);

  if (!isVisible) {
    return null;
  }

  return (
    <aside className={styles.notice} aria-label="Уведомление о cookie">
      <button
        type="button"
        className={styles.close}
        onClick={() => {
          rememberNoticeSeen();
          setIsClosed(true);
        }}
        aria-label="Закрыть уведомление"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>

      <svg className={styles.info} viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9.5" />
        <path d="M12 11v6M12 7.5v.01" />
      </svg>

      <p>
        Сайт использует cookie и Яндекс.Метрику. Оставаясь на сайте, вы
        соглашаетесь с этим. <Link href="/cookies">Подробнее</Link>
      </p>

      <button
        type="button"
        className={styles.agree}
        onClick={() => saveCookieConsent("all")}
      >
        Согласен
      </button>
    </aside>
  );
}
