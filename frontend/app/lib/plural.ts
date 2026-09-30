// «1 проект», «2 проекта», «5 проектов» — нужно и в панели фильтров, и в
// подборке отложенных, поэтому правило живёт в одном месте.
export function pluralizeProjects(count: number) {
  const mod10 = count % 10;
  const mod100 = count % 100;

  if (mod10 === 1 && mod100 !== 11) return "проект";
  if ([2, 3, 4].includes(mod10) && ![12, 13, 14].includes(mod100)) return "проекта";
  return "проектов";
}
