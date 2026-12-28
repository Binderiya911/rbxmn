// The steps a buyer goes through before «Энгийн цэнэглэлт» can deliver, one
// screen each. The long read of the same thing is public/game-guide.html.
export type Step = { title: string; text: string; image: string; alt: string; art?: boolean; link?: { href: string; label: string } };

const DASHBOARD = { href: 'https://create.roblox.com/dashboard/creations', label: 'create.roblox.com нээх' };

export const SELECT_STEPS: Step[] = [
	{ title: 'Тоглоомынхоо хажууд Select дарна', text: 'Доорх товчоор Roblox руу орж Continue дарна. Дараагийн хуудсыг доош гүйлгээд тоглоомынхоо хажуудах Select товчийг дарна.', image: 'select-game', alt: 'Тоглоомын хажуудах Select товч' },
	{ title: 'Хамгийн доор Continue дарна', text: 'Энэ хуудас руу өөрөө буцаж ирнэ. Дараа нь төлбөрөө үргэлжлүүлнэ.', image: 'select-continue', alt: 'Хуудасны доод хэсгийн Continue товч' }
];

export const CREATE_STEPS: Step[] = [
	{ title: 'Create in Studio дарна', text: 'Компьютер дээрээ энэ хуудсыг нээгээд өөрийн аккаунтаар нэвтэрнэ. Roblox Studio утсан дээр ажиллахгүй.', image: 'create-studio', alt: 'Create in Studio товч', link: DASHBOARD },
	{ title: 'Baseplate сонгоно', text: 'Studio нээгдэхэд яг тэр аккаунтаараа нэвтэрсэн эсэхээ шалгаад Baseplate дарна.', image: 'baseplate', alt: 'Загваруудаас эхний Baseplate' },
	{ title: 'File → Publish дарна', text: 'Зүүн дээд буланд File цэсийг нээгээд Publish дарна.', image: 'file-publish', alt: 'File цэсний Publish мөр' },
	{ title: 'Нэр өгөөд Next дарна', text: 'Name хэсэгт нэрээ англиар бичнэ. Data Sharing-ийг хүсвэл унтраагаад Next дарна.', image: 'publish-dialog', alt: 'Нэр, Data Sharing, Next товч' },
	{ title: 'Private дээр дарна', text: 'Сайт дээр тоглоомоо нээгээд Game access-ийн хажуудах Private дээр дарна.', image: 'open-audience', alt: 'Game access-ийн хажуудах Private холбоос', link: DASHBOARD },
	{ title: 'Improve game details дарна', text: 'Icon, thumbnail, төрөл, тайлбарыг эндээс бөглөнө.', image: 'audience', alt: 'Improve game details мөр' },
	{ title: 'Бүгдийг бөглөөд Save дарна', text: 'Add icon, Add thumbnail дээр зураг нэмж, Genre сонгоод, Description-д 1–2 өгүүлбэр бичнэ.', image: 'game-details', alt: 'Icon, thumbnail, genre, description, Save' },
	{ title: 'Зураггүй бол Roblox-оор үүсгүүлнэ', text: 'Зураг нэмэх хуудсан дээр Auto-generated image дараад Save Changes дарна.', image: 'auto-icon', alt: 'Auto-generated image ба Save Changes товч' },
	{ title: 'Release publicly → Continue', text: 'Manage audience хуудсан дээр Continue дарна. Roblox аккаунт тань 2 хоногоос дээш настай байх ёстой.', image: 'release', alt: 'Release publicly on Roblox-ийн Continue товч', link: DASHBOARD },
	{ title: 'Хоёр асуултад хариулна', text: 'Хоосон Baseplate тоглоом бол хоёуланд нь No сонгоод Publish дарна. Урт асуулга (Start questionnaire) бөглөх хэрэггүй.', image: 'age-questions', alt: 'Хоёр асуултын No сонголт ба Publish товч' },
	{ title: 'QR кодыг утсаараа уншуулна', text: 'Анх удаа бол Roblox насыг тань шалгана. Дэлгэц дээрх QR кодыг утасныхаа камераар уншуулна.', image: 'art-qr', alt: 'QR кодыг утсаараа уншуулж буй дүр', art: true },
	{ title: 'Нүүрээ бичүүлнэ', text: 'Утсаа нүдний түвшинд барьж, гэрэлтэй газар зааврыг дагана. Манай сайт энэ бичлэгийг харахгүй, хадгалахгүй.', image: 'art-face', alt: 'Утсаараа нүүрээ таниулж буй дүр', art: true },
	{ title: 'Тоглоом бэлэн боллоо', text: 'Public болсон бол одоо тоглоомоо манай сайтад сонгоход л болно.', image: 'art-public', alt: 'Public болсон тоглоомоо зааж буй дүр', art: true }
];

/** Where someone starts whose game exists but is not public yet. */
export const RELEASE_STEP = CREATE_STEPS.findIndex((step) => step.image === 'release');
