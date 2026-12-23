export type Direction = 'up' | 'down';
export type Vote = Direction | null;

export function toggleVote(previous: Vote, direction: Direction) {
  const next = previous === direction ? null : direction;

  return {
    next,
    upvotes: Number(next === 'up') - Number(previous === 'up'),
    downvotes: Number(next === 'down') - Number(previous === 'down')
  };
}
