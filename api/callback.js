/* Retour de Hevy : échange le code contre des jetons, côté serveur. */
const H = require('./_hevy.js');
module.exports = async (req, res) => {
  const q = new URL(req.url, 'http://x').searchParams, want = H.cookies(req).ff_state; H.setCookie(req, res, 'ff_state', '', 0);
  if (!H.ready()) return H.go(res, '/?hevy=off');
  if (q.get('error')) return H.go(res, '/?hevy=refus');
  if (!want || q.get('state') !== want || !q.get('code')) return H.go(res, '/?hevy=erreur');
  try { H.saveSession(req, res, await H.token({ grant_type: 'authorization_code', code: q.get('code') })); H.go(res, '/'); } catch { H.go(res, '/?hevy=erreur'); }
};
