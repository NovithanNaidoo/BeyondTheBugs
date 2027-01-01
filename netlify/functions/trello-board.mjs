// Fetches the Trello board for the testing tool, so the Trello key and token
// stay on Netlify and never reach the browser. They are read from the site's
// environment variables TRELLO_KEY and TRELLO_TOKEN.
//
// The board is fixed here and only names are returned, and only to someone
// signed in to the testing tool.
const BOARD_ID = 'qr3AcASr';

// The same public address and key as in BYB_TestingTool/index.html.
const SUPABASE = 'https://nnwfhtdujqagraafopjb.supabase.co';
const SUPABASE_KEY = 'sb_publishable_YhNaNXK1iID1_eQnV1Bo3Q_XuiuWyZz';

// Signed in, and allowed to see the tool's saved data. The second check is
// what keeps out an account that is not a member once the database is locked.
async function isSignedIn(req) {
  const auth = req.headers.get('authorization') || '';
  if (!/^Bearer \S+$/.test(auth)) return false;
  const ask = (path) => fetch(SUPABASE + path, {
    headers: { apikey: SUPABASE_KEY, Authorization: auth }, signal: AbortSignal.timeout(8000),
  });
  const [user, rows] = await Promise.all([
    ask('/auth/v1/user'), ask('/rest/v1/app_state?select=id&id=eq.btstore2'),
  ]);
  return user.ok && rows.ok && (await rows.json()).length === 1;
}

const reply = (status, body) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export default async (req) => {
  if (req.method !== 'GET') return reply(405, { error: 'Only GET is allowed' });

  try {
    if (!await isSignedIn(req)) return reply(401, { error: 'Sign in first' });
  } catch (e) {
    console.error('Sign-in check failed:', e.message);
    return reply(502, { error: 'Sign-in could not be checked' });
  }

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
    });
  } catch (e) {
    console.error('Trello request failed:', e.message);
    return reply(502, { error: 'Trello could not be reached' });
  }
};

export const config = { path: '/api/trello-board' };
