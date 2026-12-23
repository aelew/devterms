import { eq, sql } from 'drizzle-orm';

import { toggleVote, type Direction, type Vote } from '@/lib/votes';
import type { db } from './db';
import { definitions, wotds } from './db/schema';

export async function recordVote(
  database: typeof db,
  definitionId: string,
  previous: Vote,
  direction: Direction
) {
  const delta = toggleVote(previous, direction);

  const [result] = await database
    .update(definitions)
    .set({
      upvotes: sql`max(0, ${definitions.upvotes} + ${delta.upvotes})`,
      downvotes: sql`max(0, ${definitions.downvotes} + ${delta.downvotes})`
    })
    .where(eq(definitions.id, definitionId))
    .returning({
      term: definitions.term,
      inHomeFeed:
        sql`exists(select 1 from ${wotds} where ${wotds.definitionId} = ${definitionId})`.mapWith(
          Boolean
        )
    });

  return result;
}
