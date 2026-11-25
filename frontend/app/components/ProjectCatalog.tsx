"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import CatalogFilterPanel, {
  CatalogFacets,
  EMPTY_FILTERS,
  Filters,
  FilterGroupKey,
  ProjectCategory,
  RangeFilterKey,
  getActiveFilterChips,
} from "./CatalogFilterPanel";
import filterPanelStyles from "./CatalogFilterPanel.module.css";
import { trackProjectInterest } from "../lib/projectInterest";
import { useCardPeek } from "../lib/useCardPeek";
import CardPeekPreview from "./CardPeekPreview";
import peekStyles from "./CardPeekPreview.module.css";
import CustomProjectCard from "./CustomProjectCard";
import ProjectCardMedia from "./ProjectCardMedia";
import {
  buildFacetsUrl,
  buildProjectsUrl,
  getCatalogStart,
  orderingOptions,
  PAGE_SIZE,
  type CatalogView,
  type Ordering,
  type PaginatedProjects,
  type Project,
} from "../lib/catalogQuery";
import SaveProjectButton from "./SaveProjectButton";

type ProjectCatalogProps = {
  initialCategory?: string;
  initialView?: CatalogView | null;
  showCategoryFilter?: boolean;
  showFilters?: boolean;
  maxItems?: number;
  eyebrow?: string;
  title?: string;
  description?: string;
  moreHref?: string;
  moreLabel?: string;
  // Карточка "Свой проект" — предложение прислать эскиз/фото. Нужна на
  // страницах каталога (/doma-iz-brusa, /bani-iz-brusa), но не в мини-подборке
  // на главной — там уже есть отдельная карточка "Индивидуальный проект" в
  // блоке "Выберите направление" чуть выше, повторять предложение не нужно.
  showCustomProjectCard?: boolean;
  // Жёсткое ограничение по размеру footprint (например, для страницы
  // "Дома из бруса 6х6"). В отличие от Filters, это не пользовательский
  // фильтр — оно задаётся страницей и всегда применяется поверх остальных
  // условий, включая сброс фильтров и переключение сортировки/страниц.
  filterWidth?: number;
  filterLength?: number;
};

function formatPrice(price: string | number | null) {
  if (!price) {
    return "Цена по запросу";
  }

  const numericPrice = Number(price);

  if (Number.isNaN(numericPrice)) {
    return "Цена по запросу";
  }

  return `от ${numericPrice.toLocaleString("ru-RU")} ₽`;
}

// --- Фильтры в адресной строке -------------------------------------------
//
// Нужно, чтобы отфильтрованную выборку можно было переслать, положить в
// закладки и вернуться к ней кнопкой "Назад", а также чтобы вести рекламу
// сразу на нужный срез каталога без отдельной посадочной страницы.
//
// Для SEO это НЕ плюс: фасетная навигация плодит тысячи почти одинаковых
// адресов. Защита — canonical на чистый адрес страницы (см. metadata в
// app/[slug]/page.tsx) плюс Clean-param в robots.txt.
//
// Списки пишем через запятую (значения — латинские слаги, запятых внутри
// нет), но при чтении принимаем и повторяющиеся параметры вида
// ?type=timber&type=frame — так URL переживёт ручную правку.

// Ключи адреса, которыми управляет каталог. Всё остальное в query (utm_*,
// yclid и прочие параметры рекламы) syncBrowserUrl обязан оставлять
// нетронутым. Список должен совпадать с Clean-param в app/robots.txt.
const CATALOG_URL_KEYS = [
  "category",
  "type",
  "floors",
  "material",
  "size_min",
  "size_max",
  "area_min",
  "area_max",
  "price_min",
  "price_max",
  "ordering",
  "page",
] as const;

function filtersToSearchParams(
  filters: Filters,
  ordering: Ordering,
  page: number,
  initialCategory: string,
) {
  const params = new URLSearchParams();

  // Категорию пишем, только если пользователь сменил её сам: на странице
  // категории она задана самим адресом, дублировать её в query незачем.
  if (filters.category && filters.category !== initialCategory) {
    params.set("category", filters.category);
  }
  if (filters.construction_types.length) {
    params.set("type", filters.construction_types.join(","));
  }
  if (filters.floors_list.length) {
    params.set("floors", filters.floors_list.join(","));
  }
  if (filters.materials.length) {
    params.set("material", filters.materials.join(","));
  }
  if (filters.size_min) params.set("size_min", filters.size_min);
  if (filters.size_max) params.set("size_max", filters.size_max);
  if (filters.area_min) params.set("area_min", filters.area_min);
  if (filters.area_max) params.set("area_max", filters.area_max);
  if (filters.price_min) params.set("price_min", filters.price_min);
  if (filters.price_max) params.set("price_max", filters.price_max);

  if (ordering !== "default") params.set("ordering", ordering);
  if (page > 1) params.set("page", String(page));

  return params;
}

// --- Возврат к каталогу кнопкой «Назад» ----------------------------------
//
// Проекты каталог грузит уже в браузере. Раньше после «Назад» страница
// открывалась с «Загружаем проекты…», браузеру было некуда вернуть прокрутку,
// и человек оказывался не там, где был. Теперь последний показанный список и
// позиция прокрутки лежат в sessionStorage по адресу страницы: при возврате
// по истории (или обновлении страницы) каталог сразу рисует тот же список и
// встаёт на то же место, а свежие данные подтягиваются в фоне.

type CatalogViewSnapshot = CatalogView & {
  scrollY: number;
  savedAt: number;
};

const VIEW_SNAPSHOT_PREFIX = "catalog-view:";
const VIEW_SNAPSHOT_TTL_MS = 30 * 60 * 1000;
// Сколько после popstate ждём монтирования каталога, чтобы считать это
// возвратом по истории, а не обычным переходом по ссылке.
const HISTORY_RETURN_WINDOW_MS = 5000;

let lastPopStateAt = 0;
let isFirstCatalogMount = true;

if (typeof window !== "undefined") {
  window.addEventListener("popstate", () => {
    lastPopStateAt = Date.now();
  });
}

function currentViewKey() {
  return `${VIEW_SNAPSHOT_PREFIX}${window.location.pathname}${window.location.search}`;
}

function readViewSnapshot(key: string): CatalogViewSnapshot | null {
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;

    const snapshot = JSON.parse(raw) as CatalogViewSnapshot;
    if (
      !Array.isArray(snapshot.projects) ||
      Date.now() - snapshot.savedAt > VIEW_SNAPSHOT_TTL_MS
    ) {
      return null;
    }
    return snapshot;
  } catch {
    return null;
  }
}

function writeViewSnapshot(key: string, view: CatalogView, scrollY: number) {
  try {
    const snapshot: CatalogViewSnapshot = { ...view, scrollY, savedAt: Date.now() };
    window.sessionStorage.setItem(key, JSON.stringify(snapshot));
  } catch {
    // Приватный режим или переполненное хранилище — позицию просто не вернём.
  }
}

function scrollInstantly(top: number) {
  // У html плавная прокрутка (globals.css) — возврат на место должен быть
  // мгновенным, без «отмотки».
  const html = document.documentElement;
  const previousScrollBehavior = html.style.scrollBehavior;
  html.style.scrollBehavior = "auto";
  window.scrollTo(0, top);
  html.style.scrollBehavior = previousScrollBehavior;
}

export default function ProjectCatalog({
  initialCategory = "",
  initialView,
  showCategoryFilter = true,
  showFilters = true,
  maxItems,
  eyebrow = "Каталог",
  title = "Популярные проекты",
  description = "",
  moreHref,
  moreLabel = "Смотреть больше",
  filterWidth,
  filterLength,
  showCustomProjectCard = true,
}: ProjectCatalogProps) {
  const lockedSize =
    filterWidth || filterLength
      ? { width: filterWidth, length: filterLength }
      : undefined;

  // Размерная страница (/doma-iz-brusa-6x6) показывает только свой размер, и
  // человек упирался в тупик: проектов мало, а фильтры размер не отпускают —
  // он уходил, решив, что каталог маленький. Теперь размер со страницы — это
  // стартовый фильтр, из которого есть выход в общий каталог.
  const [isSizeUnlocked, setIsSizeUnlocked] = useState(false);
  const activeLockedSize = isSizeUnlocked ? undefined : lockedSize;
  const lockedSizeLabel = lockedSize
    ? [filterWidth, filterLength].filter(Boolean).join("х")
    : "";

  const initialFilters: Filters = {
    category: initialCategory,
    ...EMPTY_FILTERS,
  };

  const [categories, setCategories] = useState<ProjectCategory[]>([]);
  const [projects, setProjects] = useState<Project[]>(initialView?.projects ?? []);
  const [filters, setFilters] = useState<Filters>(initialView?.filters ?? initialFilters);
  const [appliedFilters, setAppliedFilters] = useState<Filters>(initialView?.filters ?? initialFilters);
  const [facets, setFacets] = useState<CatalogFacets | null>(null);
  const [isFacetsLoading, setIsFacetsLoading] = useState(false);
  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false);
  const [ordering, setOrdering] = useState<Ordering>(initialView?.ordering ?? "default");
  const [currentPage, setCurrentPage] = useState(initialView?.currentPage ?? 1);
  const [totalProjects, setTotalProjects] = useState(initialView?.totalProjects ?? 0);
  const [isLoading, setIsLoading] = useState(!initialView);
  const [errorMessage, setErrorMessage] = useState("");
  const [restoreScrollY, setRestoreScrollY] = useState<number | null>(null);
  const { peek, bindCard } = useCardPeek();

  const scrollYRef = useRef(0);
  const viewRef = useRef<{ key: string; view: CatalogView } | null>(null);

  const usesPagination = !maxItems;

  function persistView() {
    const entry = viewRef.current;
    if (entry) writeViewSnapshot(entry.key, entry.view, scrollYRef.current);
  }

  function applyProjectsResponse(data: Project[] | PaginatedProjects) {
    if (Array.isArray(data)) {
      setProjects(data);
      setTotalProjects(data.length);
      return;
    }
    setProjects(data.results);
    setTotalProjects(data.count);
  }

  function syncBrowserUrl(
    nextFilters: Filters,
    page: number,
    nextOrdering: Ordering,
  ) {
    if (!usesPagination || typeof window === "undefined") return;

    const url = new URL(window.location.href);

    // На размерной странице (/doma-iz-brusa-6x6) размер задан самим слагом,
    // и писать фильтры в query нельзя: получился бы адрес, который сам себе
    // противоречит. Там по-прежнему синхронизируем только страницу.
    if (lockedSize) {
      if (page > 1) {
        url.searchParams.set("page", String(page));
      } else {
        url.searchParams.delete("page");
      }
      window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
      return;
    }

    // Меняем только свои ключи. Раньше адрес пересобирался из одних
    // фильтров, и стоило посетителю с рекламы тронуть фильтр или сортировку,
    // как utm_* и yclid из адреса пропадали — а вместе с ними и источник
    // заявки.
    for (const key of CATALOG_URL_KEYS) {
      url.searchParams.delete(key);
    }
    filtersToSearchParams(
      nextFilters,
      nextOrdering,
      page,
      initialCategory,
    ).forEach((value, key) => {
      url.searchParams.set(key, value);
    });

    window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
  }

  async function loadProjects(
    nextFilters: Filters,
    nextPage = 1,
    nextOrdering: Ordering = ordering,
    // Замок размера передаётся явно: при снятии нужно загрузить уже без него,
    // не дожидаясь следующего рендера.
    nextUnlocked = isSizeUnlocked,
  ) {
    setIsLoading(true);
    setErrorMessage("");
    setAppliedFilters(nextFilters);

    try {
      const response = await fetch(
        buildProjectsUrl(
          nextFilters,
          nextPage,
          nextOrdering,
          usesPagination,
          nextUnlocked ? undefined : lockedSize,
        )
      );

      if (!response.ok) {
        throw new Error("Не удалось загрузить проекты");
      }

      const data = (await response.json()) as Project[] | PaginatedProjects;
      applyProjectsResponse(data);
      setCurrentPage(nextPage);
      syncBrowserUrl(nextFilters, nextPage, nextOrdering);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Произошла ошибка при загрузке каталога"
      );
    } finally {
      setIsLoading(false);
    }
  }

  function updateFilter<K extends keyof Filters>(field: K, value: Filters[K]) {
    setFilters((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function updateRange(field: RangeFilterKey, min: string, max: string) {
    setFilters((current) => {
      const next = { ...current };
      next[`${field}_min` as const] = min;
      next[`${field}_max` as const] = max;
      return next;
    });
  }

  function toggleListFilter(
    field: "construction_types" | "floors_list" | "materials",
    value: string,
  ) {
    setFilters((current) => {
      const list = current[field];
      const nextList = list.includes(value)
        ? list.filter((item) => item !== value)
        : [...list, value];
      return { ...current, [field]: nextList };
    });
  }

  function handleFilterSubmit() {
    loadProjects(filters, 1);
  }

  function unlockSize() {
    setIsSizeUnlocked(true);
    setIsMobileFiltersOpen(false);
    loadProjects(filters, 1, ordering, true);
  }

  function resetFilters() {
    const resetValues: Filters = {
      category: initialCategory,
      ...EMPTY_FILTERS,
    };

    setFilters(resetValues);
    setOrdering("default");
    loadProjects(resetValues, 1, "default");
  }

  function removeFilterGroup(group: FilterGroupKey) {
    const next: Filters = { ...filters };

    if (group === "construction_types") next.construction_types = [];
    else if (group === "floors_list") next.floors_list = [];
    else if (group === "materials") next.materials = [];
    else if (group === "size") {
      next.size_min = "";
      next.size_max = "";
    } else if (group === "area") {
      next.area_min = "";
      next.area_max = "";
    } else if (group === "price") {
      next.price_min = "";
      next.price_max = "";
    }

    setFilters(next);
    loadProjects(next, 1);
  }

  function handleOrderingChange(value: Ordering) {
    setOrdering(value);
    loadProjects(filters, 1, value);
  }

  function changePage(nextPage: number) {
    if (nextPage === currentPage || nextPage < 1) return;
    loadProjects(filters, nextPage);
    document.getElementById("projects")?.scrollIntoView({ behavior: "smooth" });
  }

  // Возврат по истории: сразу показываем прошлый список (до отрисовки, чтобы
  // не мелькало «Загружаем проекты…») и встаём на прошлое место прокрутки.
  useLayoutEffect(() => {
    const firstMount = isFirstCatalogMount;
    isFirstCatalogMount = false;

    const navigation = window.performance?.getEntriesByType?.("navigation")[0] as
      | PerformanceNavigationTiming
      | undefined;
    const returnedByHistory =
      Date.now() - lastPopStateAt < HISTORY_RETURN_WINDOW_MS ||
      (firstMount &&
        (navigation?.type === "back_forward" || navigation?.type === "reload"));
    if (!returnedByHistory) return;

    const snapshot = readViewSnapshot(currentViewKey());
    if (!snapshot) return;

    /* eslint-disable react-hooks/set-state-in-effect -- восстановление
       прошлого вида должно попасть в тот же кадр, до отрисовки */
    if (!initialView) {
      setProjects(snapshot.projects);
      setTotalProjects(snapshot.totalProjects);
      setCurrentPage(snapshot.currentPage);
      setFilters(snapshot.filters);
      setAppliedFilters(snapshot.filters);
      setOrdering(snapshot.ordering);
    }
    setIsLoading(false);
    setRestoreScrollY(snapshot.scrollY);
    /* eslint-enable react-hooks/set-state-in-effect */
    // eslint-disable-next-line react-hooks/exhaustive-deps -- восстанавливаем прокрутку только при монтировании
  }, []);

  useLayoutEffect(() => {
    if (restoreScrollY === null) return;

    scrollInstantly(restoreScrollY);
    scrollYRef.current = restoreScrollY;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- одноразовый флаг
    setRestoreScrollY(null);
  }, [restoreScrollY]);

  // Запоминаем показанный список — для возврата «Назад».
  useEffect(() => {
    if (isLoading || errorMessage) return;

    viewRef.current = {
      key: currentViewKey(),
      view: {
        projects: maxItems ? projects.slice(0, maxItems) : projects,
        totalProjects,
        currentPage,
        filters: appliedFilters,
        ordering,
      },
    };
    persistView();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projects, totalProjects, currentPage, appliedFilters, ordering, isLoading, errorMessage]);

  useEffect(() => {
    let saveTimer = 0;

    function handleScroll() {
      scrollYRef.current = window.scrollY;
      window.clearTimeout(saveTimer);
      saveTimer = window.setTimeout(persistView, 250);
    }

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.clearTimeout(saveTimer);
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  // Уход со страницы (например, клик по проекту): позицию сохраняем до того,
  // как Next прокрутит новую страницу к началу.
  useLayoutEffect(() => {
    return () => persistView();
  }, []);

  useEffect(() => {
    let isCancelled = false;

    async function initialLoad() {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL;

      const start = getCatalogStart(
        usesPagination ? window.location.search : "",
        initialCategory,
        lockedSize,
      );
      const { filters: startFilters, ordering: startOrdering, page: pageFromUrl } = start;
      const projectsUrl = buildProjectsUrl(
        startFilters, pageFromUrl, startOrdering, usesPagination, lockedSize,
      );
      const serverHasCurrentView = initialView && projectsUrl === buildProjectsUrl(
        initialView.filters, initialView.currentPage, initialView.ordering, usesPagination, lockedSize,
      );
      if (serverHasCurrentView) return;

      try {
        const [categoriesResponse, projectsResponse] = await Promise.all([
          showFilters && showCategoryFilter
            ? fetch(`${apiUrl}/categories/`).catch(() => null)
            : null,
          fetch(projectsUrl),
        ]);

        if (!projectsResponse.ok) {
          throw new Error("Не удалось загрузить проекты");
        }

        const categoriesData = categoriesResponse?.ok
          ? await categoriesResponse.json()
          : [];

        const projectsData = (await projectsResponse.json()) as
          | Project[]
          | PaginatedProjects;

        if (!isCancelled) {
          setCategories(categoriesData);
          applyProjectsResponse(projectsData);
          setCurrentPage(pageFromUrl);
          // Панель фильтров и чипсы должны показывать то же, что в адресе.
          setFilters(startFilters);
          setAppliedFilters(startFilters);
          setOrdering(startOrdering);
        }
      } catch (error) {
        if (!isCancelled) {
          setErrorMessage(
            error instanceof Error
              ? error.message
              : "Произошла ошибка при загрузке каталога"
          );
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    }

    initialLoad();

    return () => {
      isCancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Варианты фильтров и цифры напротив них для ЕЩЁ НЕ применённых (staged)
  // фильтров: пересчитываются при каждом изменении в панели, число на кнопке
  // «Показать N проектов» — оттуда же.
  useEffect(() => {
    if (!showFilters || isLoading) return;
    if (!isMobileFiltersOpen && window.matchMedia("(max-width: 900px)").matches) {
      return;
    }

    let isCancelled = false;
    const timer = setTimeout(async () => {
      setIsFacetsLoading(true);
      try {
        const response = await fetch(buildFacetsUrl(filters, activeLockedSize));
        if (!response.ok) throw new Error();
        const data = (await response.json()) as CatalogFacets;
        if (!isCancelled) setFacets(data);
      } catch {
        // Панель остаётся с прошлыми цифрами — отбирать проекты это не мешает.
      } finally {
        if (!isCancelled) setIsFacetsLoading(false);
      }
    }, 250);

    return () => {
      isCancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, showFilters, isLoading, isMobileFiltersOpen, isSizeUnlocked]);

  const visibleProjects = maxItems ? projects.slice(0, maxItems) : projects;
  const totalPages = usesPagination
    ? Math.max(1, Math.ceil(totalProjects / PAGE_SIZE))
    : 1;
  const pageNumbers = Array.from({ length: totalPages }, (_, index) => index + 1)
    .filter(
      (pageNumber) =>
        pageNumber === 1 ||
        pageNumber === totalPages ||
        Math.abs(pageNumber - currentPage) <= 2
    );

  const activeChips = getActiveFilterChips(appliedFilters, facets);

  return (
    <section className="container section catalogSection" id="projects">
      <div className="sectionHeader sectionHeaderRow">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
      </div>

      <div className={showFilters ? "catalogLayout" : "catalogLayout catalogLayoutPlain"}>
        {showFilters && (
          <CatalogFilterPanel
            categories={categories}
            showCategoryFilter={showCategoryFilter}
            filters={filters}
            facets={facets}
            isFacetsLoading={isFacetsLoading}
            isMobileOpen={isMobileFiltersOpen}
            onCloseMobile={() => setIsMobileFiltersOpen(false)}
            onUpdateFilter={updateFilter}
            onUpdateRange={updateRange}
            onToggleListFilter={toggleListFilter}
            onSubmit={handleFilterSubmit}
            onReset={resetFilters}
            lockedSizeLabel={activeLockedSize ? lockedSizeLabel : ""}
            onUnlockSize={activeLockedSize ? unlockSize : undefined}
          />
        )}

        <div className="catalogContent">
          {!isLoading && !errorMessage && (
            <>
              {showFilters && activeChips.length > 0 && (
                <div className={filterPanelStyles.chipsRow}>
                  {activeChips.map((chip) => (
                    <button
                      type="button"
                      className={filterPanelStyles.chip}
                      key={chip.key}
                      onClick={() => removeFilterGroup(chip.key)}
                    >
                      {chip.label}
                      <span aria-hidden="true">×</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    className={filterPanelStyles.chipReset}
                    onClick={resetFilters}
                  >
                    Сбросить все
                  </button>
                </div>
              )}

              <div className="catalogToolbar">
                <span className={filterPanelStyles.toolbarCount}>
                  Найдено проектов: <strong>{totalProjects}</strong>
                </span>

                <div className={filterPanelStyles.toolbarControls}>
                  {showFilters && (
                    <button
                      type="button"
                      className={filterPanelStyles.mobileTrigger}
                      onClick={() => setIsMobileFiltersOpen(true)}
                    >
                      <svg viewBox="0 0 20 20" aria-hidden="true">
                        <path d="M3 5h14M6 10h8M8.5 15h3" />
                      </svg>
                      Фильтры{activeChips.length > 0 ? ` · ${activeChips.length}` : ""}
                    </button>
                  )}

                  <label>
                    <span className={filterPanelStyles.sortCaption}>Сортировка</span>
                    <select
                      className={filterPanelStyles.sortSelect}
                      aria-label="Сортировка проектов"
                      value={ordering}
                      onChange={(event) =>
                        handleOrderingChange(event.target.value as Ordering)
                      }
                    >
                      {orderingOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
            </>
          )}
          {isLoading && <div className="catalogState">Загружаем проекты...</div>}

          {errorMessage && <div className="catalogError">{errorMessage}</div>}

          {!isLoading && !errorMessage && visibleProjects.length === 0 && (
            <div className="catalogState">
              По выбранным параметрам проекты не найдены. Попробуйте изменить
              фильтры.
            </div>
          )}

          {!isLoading &&
            (visibleProjects.length > 0 ||
              (showCustomProjectCard && currentPage === 1)) && (
            <div className="projectGrid">
              {showCustomProjectCard &&
                currentPage === 1 &&
                visibleProjects.length === 0 && <CustomProjectCard />}
              {visibleProjects.flatMap((project, index) => [
                <article
                  className={`projectCard ${peekStyles.peekable}`}
                  key={project.id}
                  {...bindCard(project.title)}
                  // Нажатие на карточку — событие для счётчика интереса
                  // (lib/projectInterest.ts). Считаем только переходы в
                  // проект, а не любое касание: точки галереи и свайп по
                  // фото интересом к проекту не считаются.
                  onClickCapture={(event) => {
                    if ((event.target as HTMLElement).closest("a")) {
                      trackProjectInterest(project.slug, "card_click");
                    }
                  }}
                >
                  <div className="projectCardSave">
                    <SaveProjectButton slug={project.slug} title={project.title} />
                  </div>

                  <ProjectCardMedia
                    href={`/projects/${project.slug}`}
                    title={project.title}
                    badge={project.category.title}
                    mainImage={project.main_image}
                    first={index === 0 && usesPagination}
                    planImages={project.plan_images}
                    // Ширина карточки ограничена контейнером (1160px): «33vw»
                    // на широком экране вдвое завышало её, и браузер брал фото
                    // 1920px вместо ~1080.
                    sizes={
                      showFilters
                        ? "(max-width: 680px) 68vw, (max-width: 1100px) 50vw, 300px"
                        : "(max-width: 680px) 68vw, (max-width: 1100px) 50vw, 380px"
                    }
                  />

                  <div className="projectBody">
                    <div className="projectTop">
                      <span>{project.size_text || "Размер уточняется"}</span>
                      {project.area && <span>{project.area} м²</span>}
                    </div>

                    <h3>{project.title}</h3>

                    <p>
                      {project.short_description ||
                        "Описание проекта скоро появится."}
                    </p>

                    <div className="projectSpecs">
                      {project.floor_label && <span>{project.floor_label}</span>}
                      {project.external_id && <span>{project.external_id}</span>}
                    </div>

                    <div className="projectFooter">
                      <strong>{formatPrice(project.price_from)}</strong>
                      <Link href={`/projects/${project.slug}`} prefetch={false} draggable={false}>
                        Подробнее
                      </Link>
                    </div>
                  </div>
                </article>,
                // «Свой проект» — после первых трёх проектов: первой в ленте
                // стояла карточка без фото, и настоящие дома и бани на
                // телефоне начинались только со второго экрана.
                ...(showCustomProjectCard &&
                currentPage === 1 &&
                index === Math.min(3, visibleProjects.length) - 1
                  ? [<CustomProjectCard key="custom-project" />]
                  : []),
              ])}
            </div>
          )}

          {activeLockedSize && !isLoading && !errorMessage && (
            <button type="button" className="catalogSizeEscape" onClick={unlockSize}>
              Смотреть весь каталог — проекты всех размеров
              <span aria-hidden="true">→</span>
            </button>
          )}

          {!isLoading && !errorMessage && totalPages > 1 && (
            <nav className="catalogPagination" aria-label="Страницы каталога">
              <button
                disabled={currentPage === 1}
                onClick={() => changePage(currentPage - 1)}
                type="button"
              >
                ← Назад
              </button>

              <div>
                {pageNumbers.map((pageNumber, index) => {
                  const previousNumber = pageNumbers[index - 1];
                  return (
                    <span key={pageNumber}>
                      {previousNumber && pageNumber - previousNumber > 1 && (
                        <i>…</i>
                      )}
                      <button
                        aria-current={pageNumber === currentPage ? "page" : undefined}
                        className={pageNumber === currentPage ? "isActive" : ""}
                        onClick={() => changePage(pageNumber)}
                        type="button"
                      >
                        {pageNumber}
                      </button>
                    </span>
                  );
                })}
              </div>

              <button
                disabled={currentPage === totalPages}
                onClick={() => changePage(currentPage + 1)}
                type="button"
              >
                Вперёд →
              </button>
            </nav>
          )}
        </div>
      </div>
      {moreHref && !isLoading && visibleProjects.length > 0 && (
        <div className="catalogMore">
            <Link className="buttonPrimary" href={moreHref}>
            {moreLabel}
            </Link>
        </div>
        )}
      <CardPeekPreview peek={peek} />
    </section>
  );
}
