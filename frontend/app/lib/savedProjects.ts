import { useSyncExternalStore } from "react";

// Отложенные проекты: человек собирает подборку домов и бань, настраивает
// комплектацию на странице /otlozhennye и отправляет её нам — заявкой, в
// WhatsApp, в Telegram или почтой.
//
// Список живёт в браузере посетителя (localStorage), на сервер ничего не
// уходит, пока он сам не отправит подборку. Поэтому подборка не переносится
// на другое устройство — это осознанный размен: ничего не просим до того,
// как человек сам решит написать.

export type SavedProject = {
  slug: string;
  // Название храним рядом: панель и счётчик показывают подборку сразу,
  // не дожидаясь запроса к API.
  title: string;
  addedAt: number;
  comment: string;
  // Выбор на странице отложенных: комплектация из price_options и
  // дополнения из addons проекта. null — «не выбрано».
  offerId: number | null;
  foundationId: number | null;
  roofId: number | null;
};

const STORAGE_KEY = "brusodel-saved-projects-v1";
const CHANGED_EVENT = "brusodel-saved-projects-changed";
const ADDED_EVENT = "brusodel-saved-project-added";
const MAX_ITEMS = 30;

const EMPTY: SavedProject[] = [];

// useSyncExternalStore сравнивает снимки по ссылке, поэтому разобранный
// список держим в переменной и обновляем только при настоящем изменении.
let snapshot: SavedProject[] | null = null;

function parse(raw: string | null): SavedProject[] {
  if (!raw) return EMPTY;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return EMPTY;

    const items = parsed
      .filter((item): item is Record<string, unknown> => !!item && typeof item === "object")
      .map((item) => ({
        slug: String(item.slug || ""),
        title: String(item.title || ""),
        addedAt: Number(item.addedAt) || 0,
        comment: String(item.comment || ""),
        offerId: typeof item.offerId === "number" ? item.offerId : null,
        foundationId: typeof item.foundationId === "number" ? item.foundationId : null,
        roofId: typeof item.roofId === "number" ? item.roofId : null,
      }))
      .filter((item) => item.slug);

    return items.length ? items : EMPTY;
  } catch {
    // Испорченная запись — считаем, что подборка пуста.
    return EMPTY;
  }
}

function readStorage(): SavedProject[] {
  if (typeof window === "undefined") return EMPTY;

  try {
    return parse(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    // Приватный режим или запрет хранилища — подборка работает до
    // перезагрузки страницы.
    return EMPTY;
  }
}

function writeStorage(items: SavedProject[]) {
  snapshot = items.length ? items : EMPTY;

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Не смогли сохранить — подборка проживёт до перезагрузки.
  }

  window.dispatchEvent(new Event(CHANGED_EVENT));
}

export function getSavedProjects(): SavedProject[] {
  if (snapshot === null) {
    snapshot = readStorage();
  }
  return snapshot;
}

function subscribe(onChange: () => void) {
  function handleLocalChange() {
    onChange();
  }

  function handleStorageChange(event: StorageEvent) {
    if (event.key && event.key !== STORAGE_KEY) return;
    // Подборку изменили в соседней вкладке — перечитываем.
    snapshot = readStorage();
    onChange();
  }

  window.addEventListener(CHANGED_EVENT, handleLocalChange);
  window.addEventListener("storage", handleStorageChange);
  return () => {
    window.removeEventListener(CHANGED_EVENT, handleLocalChange);
    window.removeEventListener("storage", handleStorageChange);
  };
}

// На сервере подборка неизвестна: рендерим как пустую, клиент дочитает.
export function useSavedProjects(): SavedProject[] {
  return useSyncExternalStore(subscribe, getSavedProjects, () => EMPTY);
}

export function isProjectSaved(slug: string): boolean {
  return getSavedProjects().some((item) => item.slug === slug);
}

export function addSavedProject(slug: string, title: string) {
  const items = getSavedProjects();
  if (items.some((item) => item.slug === slug)) return;

  const item: SavedProject = {
    slug,
    title,
    addedAt: Date.now(),
    comment: "",
    offerId: null,
    foundationId: null,
    roofId: null,
  };

  // Новые сверху и не больше MAX_ITEMS: подборка — это выбор из нескольких
  // проектов, а не весь каталог.
  writeStorage([item, ...items].slice(0, MAX_ITEMS));
  window.dispatchEvent(new CustomEvent(ADDED_EVENT, { detail: { slug, title } }));
}

export function removeSavedProject(slug: string) {
  const items = getSavedProjects();
  const next = items.filter((item) => item.slug !== slug);
  if (next.length !== items.length) {
    writeStorage(next);
  }
}

export function toggleSavedProject(slug: string, title: string): boolean {
  if (isProjectSaved(slug)) {
    removeSavedProject(slug);
    return false;
  }
  addSavedProject(slug, title);
  return true;
}

export function updateSavedProject(slug: string, patch: Partial<Omit<SavedProject, "slug">>) {
  const items = getSavedProjects();
  let changed = false;
  const next = items.map((item) => {
    if (item.slug !== slug) return item;
    changed = true;
    return { ...item, ...patch };
  });

  if (changed) {
    writeStorage(next);
  }
}

export function clearSavedProjects() {
  if (getSavedProjects().length) {
    writeStorage([]);
  }
}

// Подписка для панели «Отложено N»: она показывает подсказку «Перейти в
// отложенные» сразу после добавления.
export function subscribeToSavedAdded(onAdded: (title: string) => void) {
  function handle(event: Event) {
    const detail = (event as CustomEvent<{ title?: string }>).detail;
    onAdded(detail?.title || "");
  }

  window.addEventListener(ADDED_EVENT, handle);
  return () => window.removeEventListener(ADDED_EVENT, handle);
}
