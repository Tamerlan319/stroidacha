"""Лимит на счётчик интереса к проектам.

Эндпоинт анонимный и пишет в базу, поэтому его надо прикрыть: без лимита
один скрипт мог бы накрутить любому проекту любое число просмотров и сделать
статистику бесполезной. Рамка щедрая — живой человек за час открывает десятки
карточек, а не сотни.
"""

from rest_framework.throttling import SimpleRateThrottle


class ProjectInterestThrottle(SimpleRateThrottle):
    """События интереса с одного адреса за час (PROJECT_INTEREST_THROTTLE_RATE)."""

    scope = "project_interest"

    def get_cache_key(self, request, view):
        # Анонимный эндпоинт: ключ только по адресу. get_ident учитывает
        # X-Forwarded-For от Caddy так же, как лимиты на заявки.
        return self.cache_format % {
            "scope": self.scope,
            "ident": self.get_ident(request),
        }
