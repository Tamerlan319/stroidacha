"""Счётчик интереса к проектам: /api/projects/<slug>/interest/."""

from django.test import TestCase
from django.urls import reverse
from django.utils import timezone

from .models import Project, ProjectCategory, ProjectInterestDay


class ProjectInterestAPITests(TestCase):
    def setUp(self):
        self.category = ProjectCategory.objects.create(title="Дома", slug="houses")
        self.project = Project.objects.create(
            title="Проект дома из бруса ДБ-01",
            slug="dom-db-01",
            category=self.category,
        )
        self.url = reverse("project-interest", kwargs={"slug": self.project.slug})

    def test_view_event_counts_today(self):
        response = self.client.post(self.url, {"event": "view"})

        self.assertEqual(response.status_code, 204)
        day = ProjectInterestDay.objects.get(project=self.project, date=timezone.localdate())
        self.assertEqual(day.detail_views, 1)
        self.assertEqual(day.card_clicks, 0)

    def test_repeated_events_add_up_in_one_row(self):
        for _ in range(3):
            self.client.post(self.url, {"event": "card_click"})
        self.client.post(self.url, {"event": "view"})

        self.assertEqual(ProjectInterestDay.objects.count(), 1)
        day = ProjectInterestDay.objects.get()
        self.assertEqual(day.card_clicks, 3)
        self.assertEqual(day.detail_views, 1)

    def test_unknown_event_is_rejected(self):
        response = self.client.post(self.url, {"event": "звонок"})

        self.assertEqual(response.status_code, 400)
        self.assertFalse(ProjectInterestDay.objects.exists())

    def test_hidden_project_is_not_counted(self):
        self.project.is_active = False
        self.project.save(update_fields=["is_active"])

        response = self.client.post(self.url, {"event": "view"})

        self.assertEqual(response.status_code, 404)
        self.assertFalse(ProjectInterestDay.objects.exists())

    def test_unknown_project_is_not_counted(self):
        response = self.client.post(
            reverse("project-interest", kwargs={"slug": "net-takogo-proekta"}),
            {"event": "view"},
        )

        self.assertEqual(response.status_code, 404)
        self.assertFalse(ProjectInterestDay.objects.exists())
