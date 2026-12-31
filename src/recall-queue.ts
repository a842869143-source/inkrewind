import type { Box, Page } from './capture.ts';

interface Card {
  page: number;
  box: number;
  order: number;
}

// A round has one visit per box. "Again" reserves a card for the next round,
// never for an endless queue. Ratings live only as long as the dialog.
export class RecallQueue {
  private readonly original: Card[] = [];
  private cards: Card[];
  private misses: Card[] = [];
  private index = 0;
  private revealed = false;
  private random = false;

  constructor(counts: readonly number[], current = -1) {
    const start = current >= 0 && current < counts.length ? current : 0;
    for (let offset = 0; offset < counts.length; offset++) {
      const page = (start + offset) % counts.length;
      for (let box = 0; box < counts[page]; box++)
        this.original.push({ page, box, order: this.original.length });
    }
    this.cards = this.original.slice();
  }
  get card(): Readonly<Card> | undefined {
    return this.cards[this.index];
  }
  get completed() {
    return this.index;
  }
  get total() {
    return this.cards.length;
  }
  get missed() {
    return this.misses.length;
  }
  get shown() {
    return this.revealed;
  }
  get shuffled() {
    return this.random;
  }
  // The export dialog and summary use original page numbers, never quiz order.
  byPage() {
    const pages = new Map<number, number[]>();
    const missed = this.misses.slice().sort((a, b) => a.page - b.page || a.box - b.box);
    for (const { page, box } of missed) {
      if (!pages.has(page)) pages.set(page, []);
      pages.get(page)!.push(box);
    }
    return pages;
  }
  reveal() {
    if (!this.card || this.revealed) return false;
    this.revealed = true;
    return true;
  }
  grade(known: boolean) {
    if (!this.card || !this.revealed) return false;
    if (!known) this.misses.push(this.card);
    this.revealed = false;
    this.index++;
    return true;
  }
  private arrange(random: () => number) {
    // Keep the completed prefix and any revealed question in place.
    const from = this.index + Number(this.revealed);
    const tail = this.cards.slice(from);
    if (this.random) {
      for (let i = tail.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [tail[i], tail[j]] = [tail[j], tail[i]];
      }
    } else tail.sort((a, b) => a.order - b.order);
    this.cards = this.cards.slice(0, from).concat(tail);
  }
  toggleShuffle(random = Math.random) {
    this.random = !this.random;
    this.arrange(random);
  }
  restart(onlyMissed: boolean) {
    if (onlyMissed && !this.misses.length) return;
    this.cards = onlyMissed ? this.misses : this.original.slice();
    this.index = 0;
    this.misses = [];
    this.revealed = false;
    this.arrange(Math.random);
  }
}

// Keep a little context around the question on small screens. The crop is
// taken from the already masked view, never from the underlying photograph.
export function focusArea({ width, height }: Pick<Page, 'width' | 'height'>, b: Box): Box {
  const w = Math.min(width, Math.ceil(Math.max(width / 3, b.w * 1.45, b.h * 1.8)));
  const h = Math.min(height, Math.ceil(Math.max(height / 3, b.h * 2, b.w * 0.82)));
  return {
    x: Math.max(0, Math.min(width - w, Math.round(b.x + (b.w - w) / 2))),
    y: Math.max(0, Math.min(height - h, Math.round(b.y + (b.h - h) / 2))),
    w,
    h,
  };
}
