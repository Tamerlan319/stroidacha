import type { Filters, ProjectCategory } from "../components/CatalogFilterPanel";

export type Project = {
  id: number;
  external_id: string | null;
  title: string;
  slug: string;
  category: ProjectCategory;
  area: string | number | null;
  floor_label: string;
  size_text: string;
  price_from: string | number | null;
  short_description: string;
  main_image: string | null;
  // Необязательное: старый бэкенд поле не отдаёт — тогда в карточке просто
  // одна обложка, как раньше.
  plan_images?: string[];
};

export type Ordering =
  | "default"
  | "newest"
  | "price_asc"
  | "price_desc"
  | "area_asc"
  | "area_desc"
  | "title";

export type PaginatedProjects = {
  count: number;
  next: string | null;
  previous: string | null;
  results: Project[];
};

export type LockedSize = { width?: number; length?: number };

export type CatalogView = {
  projects: Project[];
  totalProjects: number;
  currentPage: number;
  filters: Filters;
  ordering: Ordering;
};

export const PAGE_SIZE = 20;

export const orderingOptions: { value: Ordering; label: string }[] = [
  { value: "default", label: "По популярности" },
  { value: "newest", label: "Сначала новые" },
  { value: "price_asc", label: "Сначала дешевле" },
  { value: "price_desc", label: "Сначала дороже" },
  { value: "area_asc", label: "Площадь: по возрастанию" },
  { value: "area_desc", label: "Площадь: по убыванию" },
  { value: "title", label: "По названию" },
];

// Параметры отбора — общие для списка проектов и для счётчиков в панели
// фильтров (/projects/facets/), чтобы цифра на кнопке совпадала с выдачей.
function buildFilterParams(filters: Filters, lockedSize?: LockedSize) {
  const params = new URLSearchParams();

  if (filters.category) params.set("category", filters.category);
  if (filters.construction_types.length) {
    params.set("construction_type", filters.construction_types.join(","));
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

  if (lockedSize?.width) {
    params.set("width", String(lockedSize.width));
  }
  if (lockedSize?.length) {
    params.set("length", String(lockedSize.length));
  }

  return params;
}

function withQuery(path: string, params: URLSearchParams) {
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

export function buildProjectsUrl(
  filters: Filters,
  page = 1,
  ordering: Ordering = "default",
  paginate = true,
  lockedSize?: LockedSize,
) {
  const params = buildFilterParams(filters, lockedSize);

  if (ordering !== "default") {
    params.set("ordering", ordering);
  }
  if (paginate) {
    params.set("page", String(page));
    params.set("page_size", String(PAGE_SIZE));
  }

  return withQuery(`${process.env.NEXT_PUBLIC_API_URL}/projects/`, params);
}

export function buildFacetsUrl(filters: Filters, lockedSize?: LockedSize) {
  return withQuery(
    `${process.env.NEXT_PUBLIC_API_URL}/projects/facets/`,
    buildFilterParams(filters, lockedSize),
  );
}

// Раньше материал в адресе был типом бруса (profiled и т. п.), теперь это
// группа материалов из базы (catalog/filters.py → material_group_value).
// Старые ссылки переводим на новые значения.
const LEGACY_MATERIAL_VALUES: Record<string, string> = {
  regular: "obychnyy-brus",
  profiled: "profilirovannyy-brus",
  dry: "brus-kamernoy-sushki",
};

function filtersFromSearchParams(search: string, initialCategory: string) {
  const params = new URLSearchParams(search);
  const readList = (key: string) =>
    params
      .getAll(key)
      .flatMap((value) => value.split(","))
      .map((value) => value.trim())
      .filter(Boolean);

  const filters: Filters = {
    category: params.get("category") || initialCategory,
    // Значения, которых нет среди проектов (например, ?type=frame по старой
    // ссылке), бэкенд всё равно вернёт в вариантах панели — галочку можно
    // снять, пустой каталог не «застревает».
    construction_types: readList("type"),
    floors_list: readList("floors"),
    materials: Array.from(
      new Set(
        readList("material").map(
          (value) => LEGACY_MATERIAL_VALUES[value] ?? value,
        ),
      ),
    ),
    size_min: params.get("size_min") || "",
    size_max: params.get("size_max") || "",
    area_min: params.get("area_min") || "",
    area_max: params.get("area_max") || "",
    price_min: params.get("price_min") || "",
    price_max: params.get("price_max") || "",
  };

  const orderingParam = params.get("ordering") || "";
  const ordering: Ordering = orderingOptions.some(
    (option) => option.value === orderingParam,
  )
    ? (orderingParam as Ordering)
    : "default";

  return {
    filters,
    ordering,
    page: Math.max(1, Number(params.get("page")) || 1),
  };
}

export function getCatalogStart(search: string, category: string, lockedSize?: LockedSize) {
  const start = filtersFromSearchParams(search, category);
  if (!lockedSize) return start;

  return {
    ...filtersFromSearchParams("", category),
    page: start.page,
  };
}
