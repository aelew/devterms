'use server';

import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import { updateTag } from 'next/cache';
import { headers } from 'next/headers';

import { protectedAction } from '@/lib/action';
import type { Direction, Vote } from '@/lib/votes';
import { definitionsTag, homeFeedTag } from '@/server/cache-tags';
import { db } from '@/server/db';
import { reports } from '@/server/db/schema';
import { recordVote } from '@/server/votes';
import { reportFormSchema } from './schema';

const getClientIP = async () => {
  const headersList = await headers();

  return (
    headersList.get('cf-connecting-ip') ??
    headersList.get('x-forwarded-for') ??
    '127.0.0.1'
  );
};

const enforceRateLimit = async () => {
  const ip = await getClientIP();
  const { success } = await ratelimit.limit(`${ip}:votes`);

  if (!success) {
    return { message: 'Whoa! Slow down a little, will ya?' };
  }
};

const ratelimit = new Ratelimit({
  redis: Redis.fromEnv(),
  limiter: Ratelimit.slidingWindow(10, '10s')
});

export async function vote(
  definitionId: string,
  previous: Vote,
  direction: Direction
) {
  const error = await enforceRateLimit();

  if (error) return error;

  if (
    typeof definitionId !== 'string' ||
    (previous !== null && previous !== 'up' && previous !== 'down') ||
    (direction !== 'up' && direction !== 'down')
  ) {
    return { message: 'Invalid vote' };
  }

  const result = await recordVote(db, definitionId, previous, direction);

  if (!result) return { message: 'Term not found' };

  updateTag(definitionsTag(result.term));

  if (result.inHomeFeed) updateTag(homeFeedTag);
}

// TODO: Implement CF Turnstile captcha
export const reportDefinition = protectedAction(
  reportFormSchema,
  async ({ definitionId, reason }, { user }) => {
    await db.insert(reports).values({ userId: user.id, definitionId, reason });

    return { message: 'Your report has been submitted!' };
  }
);
