/* Envoie l'utilisateur sur la page d'autorisation de Hevy. */
const { randomBytes } = require('node:crypto'), H = require('./_hevy.js');
module.exports = (req, res) => {
  if (!H.ready()) return H.go(res, '/?hevy=off');
  const state = randomBytes(24).toString('base64url'); H.setCookie(req, res, 'ff_state', state, 600);
  H.go(res, `${H.OAUTH}/oauth/authorize?` + new URLSearchParams({ client_id: process.env.HEVY_CLIENT_ID, redirect_uri: H.origin(req) + '/api/callback', state }));
};
