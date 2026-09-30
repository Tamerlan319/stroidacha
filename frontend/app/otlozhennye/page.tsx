import type { Metadata } from "next";

import Breadcrumbs from "../components/Breadcrumbs";
import SavedProjectsList from "../components/SavedProjectsList";

export const metadata: Metadata = {
  title: "Отложенные проекты",
  description:
    "Подборка отложенных проектов домов и бань из бруса: выберите комплектацию, фундамент и кровлю, добавьте пожелания и отправьте подборку одним нажатием.",
  // Подборка у каждого своя и живёт в браузере — в поиске этой странице
  // делать нечего.
  robots: { index: false, follow: true },
};

export default function SavedProjectsPage() {
  return (
    <main>
      <Breadcrumbs
        items={[
          { name: "Главная", href: "/" },
          { name: "Отложенные проекты" },
        ]}
      />

      <section className="container section">
        <div className="sectionHeader">
          <p className="eyebrow">Подборка</p>
          <h1>Отложенные проекты</h1>
        </div>

        <SavedProjectsList />
      </section>
    </main>
  );
}
