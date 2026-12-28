// Fetches the Trello board for the testing tool, so the Trello key and token
// stay on Netlify and never reach the browser. They are read from the site's
// environment variables TRELLO_KEY and TRELLO_TOKEN.
//
// The board is fixed here and only names are returned: anyone can call this
// address, so it must not become a way to read the rest of the account.
const BOARD_ID = 'qr3AcASr';

const reply = (status, body, cache = 'no-store') =>
  Response.json(body, { status, headers: { 'Cache-Control': cache } });

export default async (req) => {
  if (req.method !== 'GET') return reply(405, { error: 'Only GET is allowed' });

  const { TRELLO_KEY, TRELLO_TOKEN } = process.env;
  if (!TRELLO_KEY || !TRELLO_TOKEN) return reply(500, { error: 'Trello is not set up on Netlify' });

  // Sent as a header, because addresses tend to end up in logs.
  const headers = {
    Authorization: `OAuth oauth_consumer_key="${TRELLO_KEY}", oauth_token="${TRELLO_TOKEN}"`,
  };
  const get = async (what) => {
    const r = await fetch(`https://api.trello.com/1/boards/${BOARD_ID}/${what}`,
      { headers, signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`Trello answered ${r.status}`);
    return r.json();
  };

  try {
    const [lists, cards] = await Promise.all([
      get('lists?fields=id,name'),
      get('cards?fields=id,name,idList'),
    ]);
    return reply(200, {
      lists: lists.map(({ id, name }) => ({ id, name })),
      cards: cards.map(({ id, name, idList }) => ({ id, name, idList })),
    }, 'public, max-age=30');
  } catch (e) {
    console.error('Trello request failed:', e.message);
    return reply(502, { error: 'Trello could not be reached' });
  }
};

export const config = { path: '/api/trello-board' };
