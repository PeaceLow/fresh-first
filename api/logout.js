const H = require('./_hevy.js');
module.exports = H.route('POST', async (req, res) => { H.clearSession(req, res); H.json(res, 200, { ok: true }); });
