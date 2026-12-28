const { db } = require('../src/models/db');
const authPath = require.resolve('../src/routes/auth');
const registerAuth = require(authPath);
require.cache[authPath].exports = (router,...args) => {
  registerAuth(router,...args);
  router.get('/test-session', async (req,res) => {
    const {rows:[user]} = await db.client.query("INSERT INTO users(username,roblox_id) VALUES ('DevTester',999000001) RETURNING id,username");
    Object.assign(req.session,{userId:user.id,username:user.username});
    res.sendStatus(200);
  });
};
