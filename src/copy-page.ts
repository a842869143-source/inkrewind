import type { Page } from './capture.ts';
import { Notes } from './marks.ts';

// The image bytes are immutable. Give the duplicate its own identity so the
// camera and demo lookups do not treat it as a second view of the same page.
export function copyPage(page: Page): Page {
  const notes = new Notes();
  notes.marks.push(...structuredClone(page.notes.marks));
  return {
    ...page,
    image: page.image.slice(0, page.image.size, page.image.type),
    kind: 'import',
    masks: page.masks.map((box) => ({ ...box })),
    notes,
  };
}
