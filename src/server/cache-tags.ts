import { termToSlug } from '@/lib/utils';

export const homeFeedTag = 'home_feed';

export function definitionsTag(term: string) {
  return `definitions:${termToSlug(term)}`;
}
