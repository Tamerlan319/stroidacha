"use client";

import { useEffect } from "react";

import { trackProjectInterest } from "../lib/projectInterest";

// Отмечает, что страницу проекта открыли. Ставится на страницу проекта;
// считает один раз за визит, см. lib/projectInterest.ts.
export default function ProjectInterestTracker({ slug }: { slug: string }) {
  useEffect(() => {
    trackProjectInterest(slug, "view");
  }, [slug]);

  return null;
}
