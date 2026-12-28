// What a buyer's own Roblox game still lacks before «Энгийн цэнэглэлт» can
// deliver on it, in words that say what to press.
//
// Two ways to be ready. A public game rated 16+ is open to everyone, the bot
// included. A private one works too when the bot may enter it, which it can as
// an early tester — and only a friend can be invited as one (bought a pass that
// way on 2026-12-28).
const RobloxGroup = require('./roblox-group');
const robuxSend = require('./robux-send');

const botInfo = (bot) => (bot?.roblox_id ? {
  username: bot.username || 'bot',
  profileUrl: `https://www.roblox.com/users/${bot.roblox_id}/profile`
} : null);

/** @returns 'yes' | 'no' | 'failed' (the bot could not accept) | null (cannot tell) */
async function friendship(bot, robloxId) {
  try {
    return await robuxSend.ensureFriendship(bot, robloxId) === 'friends' ? 'yes' : 'no';
  } catch (error) {
    console.error('Game setup friend check failed:', error.response?.status || error.message);
    // Asking is a GET, accepting is a POST: only the second means they did send it.
    return String(error.config?.method).toLowerCase() === 'post' ? 'failed' : null;
  }
}

/** Whether the bot may open this game: true, false, or null for no answer. */
async function botAccess(bot, universeId) {
  if (!bot?.cookie) return { canOpen: null, status: 'no_bot' };
  try {
    const game = await RobloxGroup.getPlayability(universeId, bot.cookie);
    return { canOpen: game ? game.playable : null, status: game?.status || null };
  } catch (error) {
    console.error(`Playability of universe ${universeId} failed:`, error.response?.status || error.message);
    return { canOpen: null, status: null };
  }
}

const PROBLEMS = {
  select: () => ({
    title: 'Тоглоомоо сонгоогүй байна',
    text: 'Манай сайт таны тоглоомыг харахгүй байна. Тоглоомоо үүсгэсэн бол доорх товчоор Roblox руу орж, тоглоомынхоо хажуудах Select товчийг дараад Continue дарна уу.'
  }),
  gone: () => ({
    title: 'Сонгосон тоглоом олдсонгүй',
    text: 'Тоглоом устсан эсвэл манай сайтад өгсөн зөвшөөрөл цуцлагдсан байна. Доорх товчоор тоглоомоо дахин сонгоно уу.'
  }),
  expired: () => ({
    title: 'Roblox зөвшөөрлийн хугацаа дууссан',
    text: 'Доорх товчоор Roblox руу орж тоглоомоо дахин сонгоно уу.'
  }),
  friend: ({ bot }) => ({
    title: `${bot}-тэй найз болоогүй байна`,
    text: `${bot}-ийн профайл дээр Add Friend дарж найзын хүсэлт илгээнэ үү. Bot хүсэлтийг шууд зөвшөөрнө.`
  }),
  friend_failed: ({ bot }) => ({
    title: 'Bot найзын хүсэлтийг зөвшөөрч чадсангүй',
    text: `Таны хүсэлт ${bot}-д ирсэн ч Roblox зөвшөөрүүлсэнгүй. Хэдэн минутын дараа дахин шалгана уу. Болохгүй бол админаар хийлгээрэй.`
  }),
  tester: ({ bot, game }) => ({
    title: `${bot} tester болоогүй байна`,
    text: `${game} Private тул bot орж чадахгүй байна. Manage audience хуудсан дээр Invite early testers-ийн Invite дараад, ${bot}-г сонгож, доорх Invite товчийг дарна уу.`
  }),
  age: ({ game, readiness }) => ({
    title: `Насны ангилал ${readiness.requiredAge}+ биш байна`,
    text: `${game} ${readiness.rated
      ? `${readiness.minimumAge ? `${readiness.minimumAge}+` : 'бүх насны'} ангилалтай байна.`
      : 'насны ангилалгүй байна.'} Урт асуулга (Start questionnaire) бөглөсөн бол ингэж өөрчлөгддөг. Шинэ Baseplate тоглоом үүсгээд, асуулга бөглөлгүй түүнийгээ сонгоно уу.`
  }),
  blocked: ({ bot, game, status }) => ({
    title: `${bot} тоглоомд тань орж чадахгүй байна`,
    text: `${game} Public боловч Roblox bot-ыг оруулсангүй (${status || 'шалтгаан хэлээгүй'}). ${
      /purchase/i.test(status || '') ? 'Тоглоомоо үнэгүй болгоно уу.'
        : /review/i.test(status || '') ? 'Roblox тоглоомыг шалгаж байна. Дуусахыг хүлээнэ үү.'
          : 'Тоглоомынхоо Access тохиргоог шалгана уу.'}`
  })
};

const problem = (id, facts = {}) => ({ id, ...PROBLEMS[id](facts) });

/** What a refused lookup of their game means, or null when Roblox just failed. */
function lookupProblem(error) {
  const status = error.response?.status;
  if (status === 404 || status === 403) return problem('gone');
  return status === 401 ? problem('expired') : null;
}

/** Everything still missing for one game, in the order it has to be done. */
function gameProblems({ readiness, access, friend, bot }) {
  const facts = {
    readiness,
    status: access.status,
    bot: bot?.username || 'Bot',
    game: readiness.displayName ? `«${readiness.displayName}» тоглоом` : 'Таны тоглоом'
  };
  const ids = [];
  if (readiness.missing.includes('age')) ids.push('age');
  if (readiness.missing.includes('access')) {
    if (friend === 'no') ids.push('friend');
    if (friend === 'failed') ids.push('friend_failed');
    ids.push('tester');
  } else if (readiness.isPublic && access.canOpen === false) ids.push('blocked');
  return ids.map((id) => problem(id, facts));
}

module.exports = { botInfo, friendship, botAccess, gameProblems, lookupProblem, problem };
