import type { Vote } from '@/lib/votes';

export function subscribe(onChange: () => void) {
  window.addEventListener('storage', onChange);
  window.addEventListener('votesChanged', onChange);

  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener('votesChanged', onChange);
  };
}

function readIds(key: 'upvotes' | 'downvotes'): string[] {
  const ids: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');

  return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : [];
}

export function readVote(id: string): Vote {
  try {
    if (readIds('upvotes').includes(id)) return 'up';
    if (readIds('downvotes').includes(id)) return 'down';
  } catch {
    return null;
  }

  return null;
}

export function saveVote(id: string, vote: Vote) {
  for (const direction of ['up', 'down'] as const) {
    const key = `${direction}votes` as const;
    const ids = new Set(readIds(key));

    if (ids.has(id) === (vote === direction)) continue;

    if (vote === direction) ids.add(id);
    else ids.delete(id);

    localStorage.setItem(key, JSON.stringify([...ids]));
  }

  window.dispatchEvent(new Event('votesChanged'));
}
