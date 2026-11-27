"use client";

import Image from "next/image";
import { useState } from "react";
import LightboxViewer, { type LightboxImage } from "./LightboxViewer";
import styles from "./PortfolioList.module.css";

export type PortfolioItem = {
  id: number;
  title: string;
  location: string;
  description: string;
  area: string;
  size: string;
  material: string;
  price: string;
  images: LightboxImage[];
};

function PortfolioCard({ item, featured }: { item: PortfolioItem; featured: boolean }) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const previews = featured && item.images.length >= 3
    ? [0, item.images.length - 2, item.images.length - 1]
    : item.images.length ? [0] : [];
  const specs = [
    { label: "Размер", value: item.size },
    { label: "Площадь", value: item.area },
    { label: "Материал", value: item.material },
    { label: "Стоимость", value: item.price },
  ].filter(({ value }) => value);

  return (
    <article className={featured ? `${styles.card} ${styles.featured}` : styles.card}>
      {previews.length > 0 && (
        <div className={previews.length > 1 ? `${styles.media} ${styles.mosaic}` : styles.media}>
          {previews.map((index) => {
            const photo = item.images[index];
            return (
              <button
                className={styles.photo}
                key={photo.id}
                type="button"
                onClick={() => setActiveIndex(index)}
                aria-label={index === 0 ? `Смотреть фото: ${item.title}` : `Открыть фото ${index + 1}: ${item.title}`}
              >
                <Image
                  src={photo.src}
                  alt={photo.alt}
                  fill
                  sizes={index === 0 && featured
                    ? "(max-width: 700px) calc(100vw - 32px), (max-width: 1250px) 68vw, 830px"
                    : "(max-width: 700px) calc(100vw - 32px), (max-width: 1250px) 48vw, 600px"}
                />
                {index === 0 && (
                  <span className={styles.photoAction}>
                    Смотреть фото{item.images.length > 1 && <span>{item.images.length}</span>}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      <div className={styles.content}>
        <div>
          {item.location && <p className={styles.location}>{item.location}</p>}
          <h3 className={styles.title}>{item.title}</h3>
          {item.description && <p className={styles.description}>{item.description}</p>}
        </div>
        {specs.length > 0 && (
          <dl className={styles.specs}>
            {specs.map(({ label, value }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>

      {activeIndex !== null && (
        <LightboxViewer
          images={item.images}
          activeIndex={activeIndex}
          onActiveIndexChange={setActiveIndex}
          onClose={() => setActiveIndex(null)}
        />
      )}
    </article>
  );
}

export default function PortfolioList({ items }: { items: PortfolioItem[] }) {
  return (
    <div className={styles.list}>
      {items.map((item, index) => (
        <PortfolioCard key={item.id} item={item} featured={index === 0} />
      ))}
    </div>
  );
}
