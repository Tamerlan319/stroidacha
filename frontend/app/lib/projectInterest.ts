// Свой счётчик интереса к проектам рядом с Метрикой. Метрика показывает
// трафик целиком, а этот счётчик отвечает на один вопрос: какие дома и бани
// разглядывают чаще. Числа копятся по дням в базе сайта
// (catalog.ProjectInterestDay) и видны в админке в списке проектов, чтобы
// востребованные проекты можно было поднять выше в каталоге.
//
// На сервер уходит только адрес проекта и вид события — ничего о посетителе
// не передаётся и не сохраняется. Повторы за один визит отсекает
// sessionStorage: так счётчик ближе к числу людей, чем к числу нажатий.

export type ProjectInterestEvent = "card_click" | "view";

const SESSION_PREFIX = "brusodel-interest:";

function wasSentThisVisit(key: string) {
  try {
    return window.sessionStorage.getItem(key) === "1";
  } catch {
    // Приватный режим или запрет хранилища — посчитаем событие ещё раз,
    // это не страшно.
    return false;
  }
}

function rememberSent(key: string) {
  try {
    window.sessionStorage.setItem(key, "1");
  } catch {
    // Не смогли запомнить — ничего не делаем.
  }
}

export function trackProjectInterest(slug: string, event: ProjectInterestEvent) {
  if (typeof window === "undefined" || !slug) {
    return;
  }

  const apiUrl = process.env.NEXT_PUBLIC_API_URL;
  if (!apiUrl) {
    return;
  }

  const key = `${SESSION_PREFIX}${event}:${slug}`;
  if (wasSentThisVisit(key)) {
    return;
  }
  rememberSent(key);

  const url = `${apiUrl}/projects/${encodeURIComponent(slug)}/interest/`;
  // FormData, а не JSON: так браузер не шлёт предварительный OPTIONS и
  // sendBeacon уходит без лишнего запроса.
  const body = new FormData();
  body.append("event", event);

  try {
    // sendBeacon переживает уход со страницы — нажатие на карточку как раз
    // уводит посетителя из каталога в проект.
    if (navigator.sendBeacon?.(url, body)) {
      return;
    }
  } catch {
    // Браузер отказал — пробуем обычным запросом ниже.
  }

  void fetch(url, { method: "POST", body, keepalive: true }).catch(() => {
    // Счётчик не должен ломать страницу, если сервер недоступен.
  });
}
