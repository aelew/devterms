import { Agent, CredentialSession, RichText } from '@atproto/api';
import { TwitterApi } from 'twitter-api-v2';

import type { DefinitionHit } from '@/types';

type Word = Pick<DefinitionHit, 'term' | 'definition'>;

export function wordOfTheDayText(word: Word, url?: string) {
  const intro = `💡 Today's word of the day is ${word.term}!\n\n`;
  const tags = '#buildinpublic #developers';
  const footer = url
    ? `\n\n${url}\n\n${tags}`
    : '\n\n#coding #developers #buildinpublic';
  const segments = new Intl.Segmenter().segment(word.definition);

  // X counts a shortened URL as 23 characters. Reserve two units for non-ASCII characters.
  const length = (text: string) =>
    url
      ? Array.from(text).reduce(
          (n, char) => n + (char.charCodeAt(0) < 128 ? 1 : 2),
          0
        )
      : new RichText({ text }).graphemeLength;
  const budget = url
    ? 280 - 23 - length(intro + tags) - 4
    : 300 - length(intro + footer);

  if (length(word.definition) <= budget)
    return intro + word.definition + footer;

  let excerpt = '';
  let remaining = budget - length('…');

  for (const { segment } of segments) {
    remaining -= length(segment);
    if (remaining < 0) break;
    excerpt += segment;
  }

  return intro + excerpt + '…' + footer;
}

export async function postToX(
  word: Word,
  url: string,
  credentials: {
    appKey: string;
    appSecret: string;
    accessToken: string;
    accessSecret: string;
  }
) {
  const twitter = new TwitterApi(credentials);
  await twitter.v2.tweet(wordOfTheDayText(word, url));
}

async function uploadThumbnail(agent: Agent, imageUrl: string) {
  try {
    const response = await fetch(imageUrl, {
      signal: AbortSignal.timeout(5000)
    });

    if (!response.ok)
      throw new Error(`Preview returned HTTP ${response.status}`);

    const image = await response.blob();

    if (
      !image.type.startsWith('image/') ||
      !image.size ||
      image.size > 1_000_000
    ) {
      throw new Error('Invalid preview image');
    }

    const { data } = await agent.uploadBlob(
      new Uint8Array(await image.arrayBuffer()),
      { encoding: image.type }
    );

    return data.blob;
  } catch {
    console.warn('Bluesky preview unavailable. Posting without a thumbnail.');
  }
}

export async function postToBluesky(
  word: Word,
  url: string,
  imageUrl: string,
  credentials: { identifier: string; password: string }
) {
  const session = new CredentialSession(new URL('https://bsky.social'));
  await session.login(credentials);
  const agent = new Agent(session);

  const rt = new RichText({ text: wordOfTheDayText(word) });
  await rt.detectFacets(agent);
  const thumb = await uploadThumbnail(agent, imageUrl);

  await agent.post({
    text: rt.text,
    facets: rt.facets,
    embed: {
      $type: 'app.bsky.embed.external',
      external: {
        uri: url,
        title: `What is ${word.term}?`,
        description: word.definition,
        thumb
      }
    }
  });
}
