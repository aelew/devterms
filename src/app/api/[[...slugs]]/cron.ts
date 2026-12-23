import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import MeiliSearch from 'meilisearch';
import { revalidatePath, revalidateTag } from 'next/cache';

import { env } from '@/env';
import { getOpenGraphImageUrl, getRandomDefinition } from '@/lib/definitions';
import { postToBluesky, postToX } from '@/lib/social';
import { decodedTermSlug, termToSlug } from '@/lib/utils';
import { definitionsTag, homeFeedTag } from '@/server/cache-tags';
import { db } from '@/server/db';
import { definitions, wotds } from '@/server/db/schema';

export const cronRoutes = new Hono()
  .use(async (c, next) => {
    const authorizationHeader = c.req.header('Authorization');

    if (authorizationHeader !== `Bearer ${env.CRON_SECRET}`) {
      return c.json(
        {
          success: false,
          error: 'unauthorized'
        },
        401
      );
    }

    await next();
  })
  .get('/meilisearch', async (c) => {
    const meili = new MeiliSearch({
      host: env.NEXT_PUBLIC_MEILISEARCH_HOST,
      apiKey: env.MEILISEARCH_MASTER_KEY
    });

    const data = await db.query.definitions.findMany({
      where: eq(definitions.status, 'approved'),
      columns: {
        id: true,
        term: true,
        definition: true,
        example: true
      }
    });

    const index = meili.index('definitions');

    await index.updateSortableAttributes(['term']);
    await index.updateDocuments(data, { primaryKey: 'id' });

    return c.json({ success: true });
  })
  .get('/wotd', async (c) => {
    const definition = await getRandomDefinition();

    if (!definition) {
      return c.json(
        {
          success: false,
          error: 'no_definitions_available'
        },
        404
      );
    }

    await db.insert(wotds).values({ definitionId: definition.id });

    revalidateTag(definitionsTag(definition.term), { expire: 0 });
    revalidateTag(homeFeedTag, { expire: 0 });
    revalidatePath('/');

    const url = `${env.NEXT_PUBLIC_BASE_URL}/define/${termToSlug(definition.term)}`;
    const posts: Promise<void>[] = [];

    const reportFailure = (platform: string) => (error: unknown) => {
      console.error(
        `${platform} post failed`,
        error instanceof Error ? error.name : 'unknown error'
      );

      throw error;
    };

    if (
      env.TWITTER_CONSUMER_KEY &&
      env.TWITTER_CONSUMER_SECRET &&
      env.TWITTER_ACCESS_TOKEN &&
      env.TWITTER_ACCESS_TOKEN_SECRET
    ) {
      posts.push(
        postToX(definition, url, {
          appKey: env.TWITTER_CONSUMER_KEY,
          appSecret: env.TWITTER_CONSUMER_SECRET,
          accessToken: env.TWITTER_ACCESS_TOKEN,
          accessSecret: env.TWITTER_ACCESS_TOKEN_SECRET
        }).catch(reportFailure('X'))
      );
    }

    if (env.BLUESKY_USERNAME && env.BLUESKY_PASSWORD) {
      const imageUrl = getOpenGraphImageUrl(decodedTermSlug(definition.term));
      posts.push(
        postToBluesky(definition, url, imageUrl, {
          identifier: env.BLUESKY_USERNAME,
          password: env.BLUESKY_PASSWORD
        }).catch(reportFailure('Bluesky'))
      );
    }

    const results = await Promise.allSettled(posts);

    if (results.some((result) => result.status === 'rejected')) {
      return c.json({ success: false, error: 'internal_server_error' }, 500);
    }

    return c.json({ success: true });
  });
