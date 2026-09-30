"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import LeadFormModal from "./LeadFormModal";
import { reachGoal } from "../lib/metrika";
import { pluralizeProjects } from "../lib/plural";
import {
  clearSavedProjects,
  removeSavedProject,
  updateSavedProject,
  useSavedProjects,
  type SavedProject,
} from "../lib/savedProjects";
import { SITE_EMAIL, SITE_URL } from "../lib/site";
import { useSocialLinks } from "./SocialLinksProvider";
import styles from "./SavedProjectsList.module.css";

type PriceOption = {
  id: number;
  group_title: string;
  title: string;
  package_title: string;
  price: number | null;
};

type Addon = {
  id: number;
  group_title: string;
  title: string;
  price: number | null;
};

type ProjectDetail = {
  slug: string;
  title: string;
  external_id: string | null;
  size_text: string;
  area: string | null;
  floor_label: string;
  main_image: string | null;
  price_from: number | null;
  price_options: PriceOption[];
  addons: Addon[];
};

type DetailState = Record<string, ProjectDetail | "missing">;

// Комментарий у менеджера должен помещаться в поле заявки (1500 символов).
const LEAD_MESSAGE_LIMIT = 1500;

// Те же значки, что в шапке и подвале (SocialLinks.tsx), — человек уже знает,
// что за ними стоит.
const CHANNELS = [
  { method: "whatsapp", title: "Отправить подборку в WhatsApp", icon: "/social/whatsapp.svg" },
  { method: "telegram", title: "Отправить подборку в Telegram", icon: "/social/telegram.svg" },
  { method: "mail", title: "Отправить подборку почтой", icon: "/social/yandex-mail.svg" },
] as const;

function formatPrice(value: number | null | undefined) {
  if (!value) return "цена по запросу";
  return `${value.toLocaleString("ru-RU")} ₽`;
}

function isFoundation(groupTitle: string) {
  return groupTitle.toLowerCase().includes("фундамент");
}

function isRoof(groupTitle: string) {
  return groupTitle.toLowerCase().includes("кровля");
}

function optionLabel(option: PriceOption) {
  const parts = [option.title, option.package_title].filter(Boolean);
  return `${parts.join(", ")} — ${formatPrice(option.price)}`;
}

function addonLabel(addon: Addon) {
  return `${addon.title} — ${formatPrice(addon.price)}`;
}

function findOption(detail: ProjectDetail | undefined, id: number | null) {
  if (!detail || id === null) return undefined;
  return detail.price_options.find((option) => option.id === id);
}

function findAddon(detail: ProjectDetail | undefined, id: number | null) {
  if (!detail || id === null) return undefined;
  return detail.addons.find((addon) => addon.id === id);
}

function itemTotal(item: SavedProject, detail: ProjectDetail | undefined) {
  const parts = [
    findOption(detail, item.offerId)?.price,
    findAddon(detail, item.foundationId)?.price,
    findAddon(detail, item.roofId)?.price,
  ];
  return parts.reduce((sum: number, price) => sum + (price || 0), 0);
}

// Текст подборки. Для заявки — без ссылок и покороче: поле комментария
// ограничено. Для мессенджеров и почты — со ссылками на проекты.
function buildMessage(
  items: SavedProject[],
  details: DetailState,
  { withLinks, limit }: { withLinks: boolean; limit?: number }
) {
  const blocks = items.map((item, index) => {
    const detail = details[item.slug];
    const known = detail && detail !== "missing" ? detail : undefined;
    const option = findOption(known, item.offerId);
    const foundation = findAddon(known, item.foundationId);
    const roof = findAddon(known, item.roofId);
    const code = known?.external_id ? `${known.external_id} ` : "";
    const size = known?.size_text ? `, ${known.size_text}` : "";

    const lines = [`${index + 1}. ${code}«${item.title}»${size}`];
    if (withLinks) {
      lines.push(`${SITE_URL}/projects/${item.slug}`);
    }
    if (option) {
      lines.push(`Комплектация: ${option.title}, ${option.package_title} — ${formatPrice(option.price)}`);
    }
    if (foundation) {
      lines.push(`Фундамент: ${foundation.title} — ${formatPrice(foundation.price)}`);
    }
    if (roof) {
      lines.push(`Кровля: ${roof.title} — ${formatPrice(roof.price)}`);
    }
    const total = itemTotal(item, known);
    if (total) {
      lines.push(`Итого по проекту: ${formatPrice(total)}`);
    }
    if (item.comment.trim()) {
      lines.push(`Комментарий: ${item.comment.trim()}`);
    }
    return lines.join("\n");
  });

  const sum = items.reduce((total, item) => {
    const detail = details[item.slug];
    return total + itemTotal(item, detail && detail !== "missing" ? detail : undefined);
  }, 0);

  const head = `Подборка отложенных проектов (${items.length} ${pluralizeProjects(items.length)}):`;
  const tail = items.length > 1 && sum ? `\n\nИтого по подборке: ${formatPrice(sum)}` : "";
  const full = `${head}\n\n${blocks.join("\n\n")}${tail}`;

  if (!limit || full.length <= limit) {
    return full;
  }

  // Не помещается — оставляем по строке на проект.
  const short = items
    .map((item, index) => {
      const detail = details[item.slug];
      const known = detail && detail !== "missing" ? detail : undefined;
      const option = findOption(known, item.offerId);
      const total = itemTotal(item, known);
      const config = [option?.title, findAddon(known, item.foundationId)?.title, findAddon(known, item.roofId)?.title]
        .filter(Boolean)
        .join(" + ");
      const comment = item.comment.trim() ? ` (${item.comment.trim()})` : "";
      return `${index + 1}. ${known?.external_id || item.slug} — ${config || "комплектация не выбрана"}${
        total ? `, ${formatPrice(total)}` : ""
      }${comment}`;
    })
    .join("\n");

  const compact = `${head}\n${short}${tail}`;
  return compact.length <= limit ? compact : `${compact.slice(0, limit - 1)}…`;
}

export default function SavedProjectsList() {
  const saved = useSavedProjects();
  const socialLinks = useSocialLinks();
  const [details, setDetails] = useState<DetailState>({});
  const [leadItems, setLeadItems] = useState<SavedProject[] | null>(null);
  const [note, setNote] = useState("");
  // «Очистить подборку» стирает всё разом, поэтому спрашиваем второй раз.
  const [confirmClear, setConfirmClear] = useState(false);

  const slugs = saved.map((item) => item.slug).join(",");

  // Данные проектов (цены, комплектации, фундаменты, кровля) приходят из API
  // — в подборке хранятся только выбранные варианты.
  useEffect(() => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL;
    const list = slugs ? slugs.split(",") : [];
    let cancelled = false;

    Promise.all(
      list.map(async (slug) => {
        if (!apiUrl) return [slug, "missing"] as const;
        try {
          const response = await fetch(`${apiUrl}/projects/${slug}/`);
          if (!response.ok) return [slug, "missing"] as const;
          return [slug, (await response.json()) as ProjectDetail] as const;
        } catch {
          return [slug, "missing"] as const;
        }
      })
    ).then((pairs) => {
      if (cancelled) return;
      setDetails(Object.fromEntries(pairs));
    });

    return () => {
      cancelled = true;
    };
  }, [slugs]);

  // Цель «открыли подборку» — чтобы в Метрике было видно, доходят ли до неё.
  useEffect(() => {
    reachGoal("saved_open");
  }, []);

  // Пока комплектация не выбрана, показывать нечего — подставляем самую
  // доступную, как в карточке каталога («от …»). Дальше человек меняет сам.
  useEffect(() => {
    saved.forEach((item) => {
      if (item.offerId !== null) return;
      const detail = details[item.slug];
      if (!detail || detail === "missing" || !detail.price_options.length) return;

      const cheapest = detail.price_options.reduce((best, option) =>
        (option.price || Infinity) < (best.price || Infinity) ? option : best
      );
      updateSavedProject(item.slug, { offerId: cheapest.id });
    });
  }, [saved, details]);

  // Пока данные проекта не пришли, показываем «загружаем» — отдельное
  // состояние для этого не нужно.
  const isLoading = saved.some((item) => !(item.slug in details));

  const total = useMemo(
    () =>
      saved.reduce((sum, item) => {
        const detail = details[item.slug];
        return sum + itemTotal(item, detail && detail !== "missing" ? detail : undefined);
      }, 0),
    [saved, details]
  );

  const send = useCallback(
    (method: "whatsapp" | "telegram" | "mail", items: SavedProject[]) => {
      const text = buildMessage(items, details, { withLinks: true });
      reachGoal("saved_send", { method, count: items.length });

      if (method === "mail") {
        const url = `https://mail.yandex.ru/compose?mailto=${SITE_EMAIL}&subject=${encodeURIComponent(
          "Подборка проектов с сайта"
        )}&body=${encodeURIComponent(text)}`;
        window.open(url, "_blank", "noopener");
        return;
      }

      const link = socialLinks.find((item) => item.platform === method);
      if (!link) {
        setNote("Не удалось открыть мессенджер — напишите нам через форму заявки.");
        return;
      }

      if (method === "whatsapp") {
        const separator = link.url.includes("?") ? "&" : "?";
        window.open(`${link.url}${separator}text=${encodeURIComponent(text)}`, "_blank", "noopener");
        return;
      }

      // Telegram не умеет подставлять текст в чат, поэтому кладём подборку в
      // буфер обмена и открываем диалог.
      navigator.clipboard
        ?.writeText(text)
        .then(() => setNote("Подборка скопирована — вставьте её в чат Telegram."))
        .catch(() => setNote("Скопируйте текст подборки вручную и вставьте в чат."));
      window.open(link.url, "_blank", "noopener");
    },
    [details, socialLinks]
  );

  if (!saved.length) {
    return (
      <div className={styles.empty}>
        <h2>В отложенных пока пусто</h2>
        <p>
          Нажимайте на сердечко в карточке проекта — он попадёт сюда. Потом
          можно выбрать комплектацию, фундамент и кровлю, добавить свои
          пожелания и одним нажатием отправить всю подборку нам.
        </p>
        <div className={styles.emptyActions}>
          <Link className="buttonPrimary" href="/doma-iz-brusa">
            Дома из бруса
          </Link>
          <Link className="buttonGhost" href="/bani-iz-brusa">
            Бани из бруса
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.items}>
        {saved.map((item) => {
          const detail = details[item.slug];
          const known = detail && detail !== "missing" ? detail : undefined;
          const foundations = known?.addons.filter((addon) => isFoundation(addon.group_title)) || [];
          const roofs = known?.addons.filter((addon) => isRoof(addon.group_title)) || [];
          const sum = itemTotal(item, known);

          return (
            <article className={styles.card} key={item.slug}>
              <div className={styles.media}>
                {known?.main_image ? (
                  <Image
                    src={known.main_image}
                    alt={item.title}
                    fill
                    sizes="(max-width: 680px) 100vw, 220px"
                    className={styles.image}
                  />
                ) : (
                  <span className={styles.imagePlaceholder} aria-hidden="true" />
                )}
              </div>

              <div className={styles.body}>
                <div className={styles.head}>
                  <div>
                    <Link className={styles.title} href={`/projects/${item.slug}`}>
                      {item.title}
                    </Link>
                    <p className={styles.meta}>
                      {[known?.external_id, known?.size_text, known?.area ? `${known.area} м²` : "", known?.floor_label]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>

                  <button
                    type="button"
                    className={styles.remove}
                    onClick={() => removeSavedProject(item.slug)}
                    aria-label={`Убрать «${item.title}» из отложенных`}
                  >
                    Убрать
                  </button>
                </div>

                {detail === "missing" ? (
                  <p className={styles.missing}>
                    Проект больше не опубликован на сайте. Уберите его из подборки
                    или напишите нам — подскажем похожий.
                  </p>
                ) : (
                  <>
                    <div className={styles.options}>
                      <label className={styles.field}>
                        <span>Комплектация</span>
                        <select
                          value={item.offerId ?? ""}
                          disabled={!known}
                          onChange={(event) =>
                            updateSavedProject(item.slug, {
                              offerId: event.target.value ? Number(event.target.value) : null,
                            })
                          }
                        >
                          <option value="">Не выбрана</option>
                          {known?.price_options.map((option) => (
                            <option key={option.id} value={option.id}>
                              {optionLabel(option)}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className={styles.field}>
                        <span>Фундамент</span>
                        <select
                          value={item.foundationId ?? ""}
                          disabled={!foundations.length}
                          onChange={(event) =>
                            updateSavedProject(item.slug, {
                              foundationId: event.target.value ? Number(event.target.value) : null,
                            })
                          }
                        >
                          <option value="">Не нужен</option>
                          {foundations.map((addon) => (
                            <option key={addon.id} value={addon.id}>
                              {addonLabel(addon)}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className={styles.field}>
                        <span>Кровля</span>
                        <select
                          value={item.roofId ?? ""}
                          disabled={!roofs.length}
                          onChange={(event) =>
                            updateSavedProject(item.slug, {
                              roofId: event.target.value ? Number(event.target.value) : null,
                            })
                          }
                        >
                          <option value="">Не нужна</option>
                          {roofs.map((addon) => (
                            <option key={addon.id} value={addon.id}>
                              {addonLabel(addon)}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <CommentField item={item} />

                    <div className={styles.cardFooter}>
                      <strong className={styles.total}>
                        {sum ? formatPrice(sum) : "Выберите комплектацию"}
                      </strong>
                      <button
                        type="button"
                        className="buttonGhost"
                        onClick={() => setLeadItems([item])}
                      >
                        Отправить этот проект
                      </button>
                    </div>
                  </>
                )}
              </div>
            </article>
          );
        })}
      </div>

      <aside className={styles.summary}>
        <p className={styles.summaryCount}>
          {saved.length} {pluralizeProjects(saved.length)} в подборке
        </p>
        <p className={styles.summaryTotal}>{total ? formatPrice(total) : "—"}</p>
        <p className={styles.summaryHint}>
          Цена ориентировочная: считается по выбранным комплектации, фундаменту
          и кровле. Точную смету посчитаем после разговора.
        </p>

        <button type="button" className="buttonPrimary" onClick={() => setLeadItems(saved)}>
          Отправить заявку с подборкой
        </button>

        <p className={styles.or}>или отправьте сами</p>

        <div className={styles.channels}>
          {CHANNELS.map((channel) => (
            <button
              type="button"
              key={channel.method}
              className={styles.channel}
              title={channel.title}
              aria-label={channel.title}
              onClick={() => send(channel.method, saved)}
            >
              <Image alt="" aria-hidden="true" height={26} src={channel.icon} width={26} />
            </button>
          ))}
        </div>

        {note && <p className={styles.note}>{note}</p>}

        {isLoading && <p className={styles.note}>Загружаем цены…</p>}

        <button
          type="button"
          className={styles.clear}
          onClick={() => {
            if (confirmClear) {
              clearSavedProjects();
              setConfirmClear(false);
              return;
            }
            setConfirmClear(true);
          }}
        >
          {confirmClear ? "Точно очистить? Нажмите ещё раз" : "Очистить подборку"}
        </button>
      </aside>

      <LeadFormModal
        key={leadItems ? leadItems.map((item) => item.slug).join(",") : "closed"}
        open={leadItems !== null}
        onClose={() => setLeadItems(null)}
        title={
          leadItems && leadItems.length === 1
            ? "Расчёт по выбранному проекту"
            : "Расчёт по подборке проектов"
        }
        source="saved_list"
        projectSlug={leadItems && leadItems.length === 1 ? leadItems[0].slug : ""}
        initialMessage={
          leadItems
            ? buildMessage(leadItems, details, { withLinks: false, limit: LEAD_MESSAGE_LIMIT })
            : ""
        }
      />
    </div>
  );
}

// Комментарий пишется в поле, а в подборку уходит, когда человек
// переключился дальше: иначе список перерисовывался бы на каждую букву.
function CommentField({ item }: { item: SavedProject }) {
  const [value, setValue] = useState(item.comment);

  return (
    <label className={styles.comment}>
      <span>Пожелания к проекту</span>
      <textarea
        rows={2}
        value={value}
        maxLength={400}
        placeholder="Например: сдвинуть окно в спальне, нужна терраса больше"
        onChange={(event) => setValue(event.target.value)}
        onBlur={() => {
          if (value !== item.comment) {
            updateSavedProject(item.slug, { comment: value });
          }
        }}
      />
    </label>
  );
}
