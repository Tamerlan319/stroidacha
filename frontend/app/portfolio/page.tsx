import type { Metadata } from "next";

import FestiveGarland from "../components/FestiveGarland";
import LeadForm from "../components/LeadForm";
import PortfolioList, { type PortfolioItem } from "../components/PortfolioList";

const description =
  "Примеры построенных домов и бань из бруса: фото объектов, характеристики, материалы и стоимость строительства.";

export const metadata: Metadata = {
  title: "Портфолио построенных домов и бань",
  description,
  alternates: {
    canonical: "/portfolio",
  },
  openGraph: {
    title: "Портфолио построенных домов и бань | Брусодел",
    description,
    url: "/portfolio",
    type: "website",
    locale: "ru_RU",
    siteName: "Брусодел",
    images: ["/images/banners/home-hero.jpg"],
  },
  twitter: {
    card: "summary_large_image",
    title: "Портфолио построенных домов и бань | Брусодел",
    description,
    images: ["/images/banners/home-hero.jpg"],
  },
};

type PortfolioApiImage = {
  id: number;
  image: string | null;
  caption: string;
  alt_text: string;
  sort_order: number;
};

type PortfolioApiProject = {
  id: number;
  title: string;
  slug: string;
  location: string;
  area: string;
  size_text: string;
  material: string;
  price: string | number | null;
  short_description: string;
  description: string;
  main_image: string | null;
  images: PortfolioApiImage[];
  sort_order: number;
  created_at: string;
};

async function getPortfolioProjects(): Promise<PortfolioApiProject[]> {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;

  const response = await fetch(`${apiUrl}/portfolio/`, {
    cache: "no-store",
  });

  if (!response.ok) {
    return [];
  }

  return response.json();
}

function formatPrice(price: string | number | null) {
  const numericPrice = Number(price);
  return Number.isFinite(numericPrice) && numericPrice > 0
    ? `${numericPrice.toLocaleString("ru-RU")} ₽`
    : "";
}

function mapPortfolioProject(project: PortfolioApiProject): PortfolioItem {
  const images: PortfolioItem["images"] = [];
  const seen = new Set<string>();

  if (project.main_image) {
    images.push({ id: `${project.id}-main`, src: project.main_image, alt: project.title });
    seen.add(project.main_image);
  }

  for (const photo of project.images || []) {
    if (!photo.image || seen.has(photo.image)) continue;
    images.push({
      id: photo.id,
      src: photo.image,
      alt: photo.alt_text || photo.caption || project.title,
      caption: photo.caption,
    });
    seen.add(photo.image);
  }

  return {
    id: project.id,
    title: project.title,
    location: project.location?.trim() || "",
    description: project.short_description?.trim() || project.description?.trim() || "",
    area: project.area?.trim() || "",
    size: project.size_text?.trim() || "",
    material: project.material?.trim() || "",
    price: formatPrice(project.price),
    images,
  };
}

export default async function PortfolioPage() {
  const portfolioProjects = await getPortfolioProjects();
  const items = portfolioProjects.map(mapPortfolioProject);

  return (
    <main className="portfolioPage">
      <section className="portfolioHero">
        <div className="container">
          <p className="eyebrow">Портфолио</p>

          <h1>Построенные дома и бани из бруса</h1>

          <p className="heroText">
            Примеры реализованных объектов с фотографиями, характеристиками,
            материалами и ориентировочной стоимостью строительства.
          </p>
        </div>
      </section>

      <FestiveGarland afterBanner />

      {items.length > 0 && (
        <section className="container section portfolioSection" id="raboty">
          <div className="sectionHeader">
            <h2>Реализованные объекты</h2>
          </div>
          <PortfolioList items={items} />
        </section>
      )}

      <section className="container section" id="lead-form">
        <LeadForm
          title="Хотите похожий объект?"
          source="contact_form"
          projectSlug=""
        />
      </section>
    </main>
  );
}
