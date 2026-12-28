import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEPS = process.env.COT_TEST_DEPS;
const require = DEPS ? createRequire(path.join(DEPS, 'noop.cjs')) : createRequire(import.meta.url);
const { JSDOM } = require('jsdom');
const jqueryFactory = require('jquery');

const MOD_JS = path.join(__dirname, '..', 'src', 'pregnancy-cheat.js');

const ZERO_FEEL_KEY = 'zero-feel™ condom';
const STEVE_SHOP = "Steve's Movie Center and Romantic Supermart";
const OTHER_SHOP = 'JT Ult Pharmacy';
const NATURE_CONDITION = '<<if $pc.equals(_doer) and $pc.has_inclination("Nature Prevails")>>';
const ZERO_FEEL_CONDITION = '<<if $pc.equals(_doer) and $pc.has_inclination("Nature Prevails") and (_doer.condom isnot "' + ZERO_FEEL_KEY + '")>>';

const DEFAULT_STEVE_ITEMS = [
	{ label: 'Dildos' },
	{ label: 'Slender Dildo', type: 'sextoys', item: 'slender dildo' },
	{ label: 'Erotic Books' },
	{ label: 'To Serve Man', type: 'books', item: 'To Serve Man' }
];

const DEFAULT_OTHER_SHOP_ITEMS = [
	{ label: 'Family Planning' },
	{ label: 'Basic Condoms', type: 'misc', item: 'cheap condom' },
	{ label: 'Ultra Thin Condoms', type: 'misc', item: 'ultra thin condom' }
];

// 取自游戏 EncounterActs 的阴道射精 + 避孕套分支（保留缩进与全部相关文本）。
const ENCOUNTER_ACTS_EN = [
	'<<if _doer.condom>>',
	'\t<<switch setup.rir(0, 3)>>',
	'\t<<case 0>><<encounternamec _doer>> <<conjname _doer groan>> and <<conj _doer push>> _spp2 cock deeper into _opp <<pussy _target>> as _sps <<conj _doer spurt>> <<cum _doer>> into _spp2 condom.',
	'\t<<case 1>><<encounternamec _doer>> <<conjname _doer shove>> _spp2 cock into _opp <<pussy _target>> one last time before pumping _spp2 condom full of <<cum _doer>>.',
	'\t<<default>><<encounternamec _doer>> <<conjname _doer thrust>> deep into _opp <<pussy _target>> as _spp2 cock spasms, then <<conj _doer pump>> _spp2 condom full of <<cum _doer>>.',
	'\t<</switch>>',
	'\t' + NATURE_CONDITION,
	'\t\tPutting a condom between you and <<po _target>> just feels wrong.',
	'\t\t<<dalterneed Composure -25 true>>',
	'\t<</if>>',
	'\t<<if _doer.condom_broke>>',
	'\t\tSomething doesn\'t feel right... Shit, <<highlight bad>>the condom broke!<</highlight>>',
	'\t\t<<run delete _doer.condom>>',
	'\t\t<<run delete _doer.condom_broke>>',
	'\t<</if>>',
	'<<elseif _doer.forced_cum_location_attempted>>',
	'\t<<switch setup.rir(0, 3)>>',
	'\t<<case 0>><<encounternamec _doer>> <<conjname _doer gasp>> as _spp2 <<dcock _doer>> spasms and <<conj _doer pump>> <<cum _doer>> deep inside _opo.',
	'\t<</switch>>',
	'<<else>>',
	'\tuncounted text',
	'<</if>>'
].join('\n');

// 模拟 ModI18N 汉化后的 EncounterActs（条件不变，块内句子与破套提示为中文）。
const ENCOUNTER_ACTS_ZH = [
	'<<if _doer.condom>>',
	'\t<<switch setup.rir(0, 3)>>',
	'\t<<case 0>>伴随着呻吟，<<encounternamec _doer>>挺腰将鸡巴推入_opp小穴深处把精液射进了避孕套。',
	'\t<<case 1>>伴随着最后一次摆腰，<<encounternamec _doer>>在_opp淫穴深处用精液填满了套子。',
	'\t<<default>><<encounternamec _doer>>的鸡巴狠狠地捅入_opp骚逼，在里面颤抖着，向套里吐出了大量的精液。',
	'\t<</switch>>',
	'\t' + NATURE_CONDITION,
	'\t\t在你和<<po _target>>之间隔着一层套感觉真是不妙。',
	'\t\t<<dalterneed Composure -25 true>>',
	'\t<</if>>',
	'\t<<if _doer.condom_broke>>',
	'\t\t有点不对劲……操，<<highlight bad>>套破了！<</highlight>>',
	'\t\t<<run delete _doer.condom>>',
	'\t\t<<run delete _doer.condom_broke>>',
	'\t<</if>>',
	'<<elseif _doer.forced_cum_location_attempted>>',
	'\t<<switch setup.rir(0, 3)>>',
	'\t<<case 0>><<encounternamec _doer>>抽了口气，_spp2的<<dcock _doer>>一阵痉挛，把<<cum _doer>>深深灌进_opo体内。',
	'\t<</switch>>',
	'<<else>>',
	'\tuncounted text',
	'<</if>>'
].join('\n');

function cloneItems(items) {
	return items.map((item) => Object.assign({}, item));
}

let failures = 0;
let checks = 0;
function assert(cond, msg) {
	checks++;
	if (cond) { console.log('  ok  ' + msg); }
	else { failures++; console.error('  FAIL ' + msg); }
}
function section(name) { console.log('\n== ' + name + ' =='); }

/* ------------------------------------------------------------------ */
/* 游戏对象模拟                                                        */
/* ------------------------------------------------------------------ */

function makePerson(name, opts = {}) {
	return {
		name,
		_parts: opts.parts || ['penis'],
		_age: opts.age == null ? 22 : opts.age,
		_fertility: opts.fertility == null ? 1 : opts.fertility,
		_pregnant: !!opts.pregnant,
		_onPill: !!opts.onPill,
		_iud: !!opts.iud,
		_vasectomy: !!opts.vasectomy,
		_inclinations: opts.inclinations ? opts.inclinations.slice() : [],
		condom: opts.condom,
		condom_broke: !!opts.condom_broke,
		pregnantInfo: opts.pregnantInfo || null,
		equals(other) {
			if (other == null) return false;
			if (typeof other === 'string') return this.name === other;
			return this.name === other.name;
		},
		has_part(part) { return this._parts.indexOf(part) !== -1; },
		has_inclination(name) { return this._inclinations.indexOf(name) !== -1; },
		using_condom() { return this.condom; }
	};
}

function makeWorld(opts = {}) {
	const dom = new JSDOM('<!DOCTYPE html><html><body><div id="ui-dialog"><div id="ui-dialog-body"></div></div></body></html>', {
		runScripts: 'outside-only',
		pretendToBeVisual: true
	});
	const window = dom.window;
	const document = window.document;
	const jQuery = jqueryFactory(window);
	window.jQuery = jQuery;
	window.$ = jQuery;

	// 模拟 ModI18N：true 表示 window.modI18N 存在；'loader'/'zip' 分别模拟仅通过 ModLoader 可检测到。
	if (opts.modI18N === true) {
		window.modI18N = {};
	}
	else if (opts.modI18N === 'loader') {
		window.modSC2DataManager = {
			getModLoader() {
				return {
					getModByNameOne(name) { return name === 'ModI18N' ? {} : null; },
					getModZip() { return null; }
				};
			}
		};
	}
	else if (opts.modI18N === 'zip') {
		window.modSC2DataManager = {
			getModLoader() {
				return {
					getModByNameOne() { return null; },
					getModZip(name) { return name === 'ModI18N' ? {} : null; }
				};
			}
		};
	}

	// 模拟 SugarCube 2 的 Passage / Story：Passage.text 是只读 getter，
	// 实际正文存放在 passage.element.textContent 中（与真实引擎一致）。
	const passages = {};
	function addPassage(name, text) {
		const el = document.createElement('tw-passagedata');
		el.setAttribute('name', name);
		el.textContent = text;
		const passage = { title: name, tags: [], element: el };
		Object.defineProperty(passage, 'text', {
			get() { return el.textContent; },
			enumerable: true
		});
		passages[name] = passage;
		return passage;
	}
	if (opts.withStory !== false) {
		addPassage('EncounterActs', opts.encounterActsText != null ? opts.encounterActsText : ENCOUNTER_ACTS_EN);
		addPassage('OtherPassage', opts.otherPassageText != null ? opts.otherPassageText : 'Other passage text.');
	}
	const Story = opts.withStory !== false ? {
		get(name) { return Object.prototype.hasOwnProperty.call(passages, name) ? passages[name] : null; },
		has(name) { return Object.prototype.hasOwnProperty.call(passages, name); }
	} : undefined;

	// 模拟游戏暴露的 Person 类；act_name_for() 只负责动作按钮的显示文本。
	class PersonMock {
		act_name_for(actname) { return actname; }
	}

	const calls = { initiate: 0, will: 0 };

	const V = {
		cheatsenabled: true,
		gameday: opts.gameday == null ? 100 : opts.gameday,
		optfertility: 1,
		pc: null
	};

	const pc = opts.pc || makePerson('PC', { parts: ['vagina'], fertility: 0.3 });
	V.pc = pc;
	if (opts.cheatsenabled === false) V.cheatsenabled = false;
	if (opts.optpregrolldebug !== undefined) V.optpregrolldebug = opts.optpregrolldebug;

	const setup = {
		kinkcontent_has(tag) { return opts.kink === false ? false : tag === 'pregnancy'; },
		capitalize_each(string) {
			return string.replace(/(^\w{1})|(\s+\w{1})/g, (letter) => letter.toUpperCase());
		},
		miscitems: {
			'cheap condom': { price: 32, 'purchase quantity': 24, fertilityMultiplier: 0.075, breakRate: 0.04, pleasureMultiplier: 0.9 },
			'premium condom': { price: 24, 'purchase quantity': 12, fertilityMultiplier: 0.05, breakRate: 0.02, pleasureMultiplier: 0.9 },
			'spermicide condom': { price: 24, 'purchase quantity': 10, fertilityMultiplier: 0.025, breakRate: 0.02, pleasureMultiplier: 0.9 },
			'ultra thin condom': { price: 28, 'purchase quantity': 10, fertilityMultiplier: 0.05, breakRate: 0.02, pleasureMultiplier: 0.95 }
		},
		people: {
			get_name(p) {
				if (p === 'PC' || p == null) return 'PC';
				return typeof p === 'object' ? p.name : p;
			}
		}
	};
	if (opts.shops !== false) {
		setup.Shops = {
			db: {
				[STEVE_SHOP]: {
					description: 'There is an impressive selection and variety of brands on display here.',
					detailed: true,
					items: cloneItems(opts.shopItems || DEFAULT_STEVE_ITEMS)
				},
				[OTHER_SHOP]: {
					items: cloneItems(DEFAULT_OTHER_SHOP_ITEMS)
				}
			}
		};
	}

	function isPregnant(p) { return !!p._pregnant; }

	const Pregnancy = {
		mpreg: false,
		can_get_pregnant(p) { return p.has_part('vagina') || this.mpreg; },
		can_get_someone_pregnant(p) { return p.has_part('penis'); },
		is_fertile(p, raw = false) {
			if (opts.kink === false) return false;
			if (this.is_pregnant(p) && !raw) return 0;
			return p._age < 50 ? 1 : 0;
		},
		fertility_today(p) {
			if (opts.fertilityThrows) throw new Error('mock: no npc data');
			if (!this.is_fertile(p)) return 0;
			if (this.can_get_pregnant(p)) {
				if (this.has_iud(p)) return 0;
				return p._fertility;
			}
			if (this.has_vasectomy(p)) return 0;
			return this.is_fertile(p);
		},
		cycle_day() { return 12; },
		is_pregnant(p) { return isPregnant(p); },
		get_pregnancy_info(p) { return p.pregnantInfo; },
		trimester(p) { return p.pregnantInfo ? p.pregnantInfo.trimester : 0; },
		days_pregnant(p) { return p.pregnantInfo ? p.pregnantInfo.days : 0; },
		duration() { return 168; },
		on_birth_control(p) { return !!p._onPill; },
		pills_missed() { return 0; },
		has_iud(p) { return !!p._iud; },
		has_vasectomy(p) { return !!p._vasectomy; },
		has_implant() { return false; },
		will_become_pregnant: null,
		inseminated: null,
		initiate_pregnancy(donor, receiver) {
			calls.initiate++;
			receiver._pregnant = true;
			receiver.pregnantInfo = { start: V.gameday, days: 0, trimester: 1, donor: donor.name === 'PC' ? 'PC' : donor.name };
		}
	};

	if (opts.customWill) {
		Pregnancy.will_become_pregnant = opts.customWill;
	}
	else {
		Pregnancy.will_become_pregnant = function vanillaWill(donor, receiver) {
			let donorF = this.fertility_today(donor);
			let receiverF = this.fertility_today(receiver);

			if (!donorF || !receiverF) return;

			if (donor.using_condom() && !donor.condom_broke) {
				const condominfo = setup.miscitems[donor.condom];
				donorF *= condominfo.fertilityMultiplier;
			}

			return State.random() < donorF && State.random() < receiverF;
		};
	}

	Pregnancy.inseminated = function inseminated(donor, receiver) {
		if (this.will_become_pregnant(donor, receiver)) {
			calls.initiate++;
			this.initiate_pregnancy(donor, receiver);
		}
	};

	setup.Pregnancy = Pregnancy;

	let randomCalls = 0;
	let randomValues = [];
	let randomIndex = 0;
	const State = {
		random() {
			randomCalls++;
			const value = randomIndex < randomValues.length ? randomValues[randomIndex++] : 0.5;
			return value;
		},
		setVar(name, value) {
			const key = String(name).replace(/^\$/, '');
			V[key] = value;
		}
	};
	function setRandom(values) { randomValues = values; randomIndex = 0; randomCalls = 0; }
	function randomCallCount() { return randomCalls; }

	const sandbox = {
		window, document, jQuery, $: jQuery,
		setup, State, V,
		console: opts.quiet ? { log() {}, warn() {}, error() {} } : console, setTimeout: window.setTimeout.bind(window), clearTimeout: window.clearTimeout.bind(window),
		MutationObserver: window.MutationObserver,
		Date, Math, JSON, Object, Array, String, Number, Boolean, Error, RegExp,
		isFinite, isNaN, parseInt, parseFloat, Infinity, NaN, undefined
	};
	if (Story) {
		window.Story = Story;
		sandbox.Story = Story;
	}
	window.Person = PersonMock;
	sandbox.Person = PersonMock;
	sandbox.globalThis = sandbox;
	vm.createContext(sandbox);
	vm.runInContext(opts.modSource, sandbox, { filename: 'pregnancy-cheat.js' });

	return { window, document, jQuery, setup, State, V, Pregnancy, pc, calls, setRandom, randomCallCount, sandbox, passages, addPassage, Story };
}

const modSource = await readFile(MOD_JS, 'utf8');

function passageEvent(jQuery, document, content) {
	jQuery(document).trigger({ type: ':passagerender', content, passage: {} });
}

// 把 EncounterActs 中「自然至上」条件里的 TwineScript 表达式转成 JS 求值。
// 只用于测试条件是否会对特定角色/避孕套生效。
function evaluateTwineCondition(expr, pc, doer) {
	const js = expr
		.replace(/\$pc\b/g, 'pc')
		.replace(/_doer\b/g, 'doer')
		.replace(/\bisnot\b/g, '!==')
		.replace(/\band\b/g, '&&')
		.replace(/\bor\b/g, '||');
	return new Function('pc', 'doer', 'return (' + js + ');')(pc, doer);
}

// 从 EncounterActs 的已修补文本中取出「自然至上」惩罚块并模拟其执行结果。
// 返回 { active, composure, text }：active=false 时既不扣 Composure 也不输出惩罚文本。
function penaltyState(text, pc, doer) {
	const m = /<<if\b([^>]*has_inclination\("Nature Prevails"\)[^>]*)>>([\s\S]*?)<<\/if>>/.exec(text);
	if (!m) return null;
	const active = evaluateTwineCondition(m[1], pc, doer);
	const body = m[2];
	return {
		active,
		composure: active && /<<dalterneed Composure -25 true>>/.test(body) ? -25 : 0,
		text: active ? body.replace(/<<[^>]+>>/g, '').replace(/\s+/g, ' ').trim() : ''
	};
}

function findShopEntryItems(world, itemKey) {
	const shop = world.setup.Shops && world.setup.Shops.db && world.setup.Shops.db[STEVE_SHOP];
	return shop && Array.isArray(shop.items) ? shop.items : [];
}

function countEntries(items, predicate) {
	return items.filter(predicate).length;
}

// 复现原版 Person.do_act() 对避孕套动作名的解析循环：
//   for (let itemname of Object.keys(setup.miscitems))
//       if (actname.toLowerCase().match(itemname)) { pick_condom = itemname; break; }
function resolveCondomFromActName(world, actname) {
	for (const itemname of Object.keys(world.setup.miscitems)) {
		if (actname.toLowerCase().match(itemname)) return itemname;
	}
	return null;
}

/* ------------------------------------------------------------------ */

async function main() {
	section('RNG 行为与原版一致');
	{
		const donor = makePerson('Donor', { parts: ['penis'] });
		const cases = [
			{ donor: donor, recv: makePerson('Girl', { parts: ['vagina'], fertility: 0.3 }), seq: [0.99] },
			{ donor: donor, recv: makePerson('Girl', { parts: ['vagina'], fertility: 0.3 }), seq: [0.5, 0.2] },
			{ donor: donor, recv: makePerson('Girl', { parts: ['vagina'], fertility: 0.3 }), seq: [0.5, 0.9] },
			{ donor: donor, recv: makePerson('Girl', { parts: ['vagina'], fertility: 0 }), seq: [0.5] },
			{ donor: makePerson('Sterile', { parts: ['penis'], vasectomy: true }), recv: makePerson('Girl2', { parts: ['vagina'], fertility: 0.3 }), seq: [0.5] },
			{ donor: makePerson('Condom', { parts: ['penis'], condom: 'cheap condom' }), recv: makePerson('Girl3', { parts: ['vagina'], fertility: 0.3 }), seq: [0.5, 0.01] }
		];

		for (let i = 0; i < cases.length; i++) {
			const c = cases[i];
			const worldA = makeWorld({ modSource: '/* noop */' });
			const { State, Pregnancy } = worldA;
			const originalWill = Pregnancy.will_become_pregnant;
			// original
			worldA.setRandom(c.seq);
			const origResult = originalWill.call(Pregnancy, c.donor, c.recv);
			const origCalls = worldA.randomCallCount();

			const world = makeWorld({ modSource, modI18N: true });
			world.setRandom(c.seq);
			const wrappedResult = world.Pregnancy.will_become_pregnant(c.donor, c.recv);
			const wrappedCalls = world.randomCallCount();

			assert(origResult === wrappedResult, 'case ' + i + ': 结果一致 (' + origResult + ')');
			assert(origCalls === wrappedCalls, 'case ' + i + ': 随机数消耗一致 (' + origCalls + ')');
		}
	}

	section('未加载 ModI18N 时默认使用英文');
	{
		const world = makeWorld({ modSource });
		const { document, jQuery, Pregnancy } = world;
		const donor = makePerson('Donor', { parts: ['penis'] });
		world.setRandom([0.5, 0.2]);
		Pregnancy.inseminated(donor, world.pc);
		const el = document.createElement('div');
		passageEvent(jQuery, document, el);
		const text = el.querySelector('.cot-pregcheat-roll').textContent;
		assert(text.indexOf('Pregnancy Check') !== -1, '英文标题');
		assert(text.indexOf('Donor fertility') !== -1 && text.indexOf('100.0%') !== -1, '英文供体生育率');
		assert(text.indexOf('Receiver conception chance') !== -1 && text.indexOf('30.0%') !== -1, '英文受体受孕率');
		assert(text.indexOf('Rolls: donor') !== -1, '英文骰点');
		assert(text.indexOf('Result: Pregnant') !== -1, '英文结果');
		assert(text.indexOf('怀孕') === -1, '英文判定框不含中文');
	}
	{
		const world = makeWorld({ modSource });
		const html = world.sandbox.window.COTPregCheat.buildPanelHtml();
		assert(html.indexOf('Pregnancy Chance') !== -1, '英文面板标题');
		assert(html.indexOf('Cycle: day <b>12</b> / 28 (fertile window)') !== -1, '英文周期与易孕窗口');
		assert(html.indexOf("Today's conception chance: <b>30.0%</b>") !== -1, '英文今日受孕率');
		assert(html.indexOf('Single unprotected insemination (if the other can conceive): <b>30.0%</b>') !== -1, '英文单次无套概率');
		assert(html.indexOf('If the other wears a condom: <b>0.75% ~ 2.3%</b>') !== -1, '英文戴套概率区间');
		assert(html.indexOf('Contraception: None') !== -1, '英文避孕状态');
		assert(html.indexOf('怀孕') === -1, '英文人物面板不含中文');
	}
	{
		const world = makeWorld({ modSource, pc: makePerson('PC', { parts: ['vagina', 'penis'], fertility: 0.3 }) });
		const html = world.sandbox.window.COTPregCheat.buildPanelHtml();
		assert(html.indexOf("Today's donor fertility: <b>30.0%</b>") !== -1, '英文供体生育率');
		assert(html.indexOf('Single insemination chance to impregnate the other: <b>30.0%</b> × their conception chance') !== -1, '英文使对方怀孕说明');
	}
	{
		const world = makeWorld({ modSource, kink: false });
		const html = world.sandbox.window.COTPregCheat.buildPanelHtml();
		assert(html.indexOf('Pregnancy content is disabled in Content Options.') !== -1, '英文怀孕内容关闭提示');
	}
	{
		const world = makeWorld({ modSource, pc: makePerson('PC', { parts: ['vagina', 'penis'], fertility: 0.3 }) });
		const alice = makePerson('Alice', { parts: ['vagina'], fertility: 0.3 });
		const html = world.sandbox.window.COTPregCheat.buildNpcPanelHtml(alice);
		assert(html.indexOf('Pregnancy Chance · Alice') !== -1, '英文 NPC 面板标题');
		assert(html.indexOf("Today's conception chance (as receiver): <b>30.0%</b>") !== -1, '英文 NPC 受体受孕率');
		assert(html.indexOf('You inseminate Alice (unprotected): <b>9.0%</b>') !== -1, '英文 PC 使 NPC 怀孕概率');
		assert(html.indexOf('When you wear a condom: <b>0.22% ~ 0.68%</b>') !== -1, '英文 PC 戴套概率区间');
		assert(html.indexOf('Contraception: None') !== -1, '英文 NPC 避孕状态');
	}
	{
		const world = makeWorld({ modSource });
		const bob = makePerson('Bob', { parts: ['penis'], age: 23 });
		const html = world.sandbox.window.COTPregCheat.buildNpcPanelHtml(bob);
		assert(html.indexOf("Today's donor fertility: <b>100.0%</b>") !== -1, '英文 NPC 供体生育率');
		assert(html.indexOf('Bob inseminates you (unprotected): <b>30.0%</b> (your conception chance today: 30.0%)') !== -1, '英文 NPC 使 PC 怀孕概率');
	}
	{
		const world = makeWorld({ modSource });
		const eve = makePerson('Eve', { parts: ['vagina'], fertility: 0.3, pregnant: true, pregnantInfo: { start: 90, days: 10, trimester: 1, donor: 'Bob' } });
		const html = world.sandbox.window.COTPregCheat.buildNpcPanelHtml(eve);
		assert(html.indexOf('Pregnant: day <b>10</b> (trimester 1)') !== -1, '英文 NPC 怀孕天数');
		assert(html.indexOf('Recorded donor: <b>Bob</b>') !== -1, '英文 NPC 怀孕供体');
	}
	{
		const world = makeWorld({ modSource });
		const nobody = makePerson('Nobody', { parts: [] });
		const html = world.sandbox.window.COTPregCheat.buildNpcPanelHtml(nobody);
		assert(html.indexOf('cannot get themselves or anyone else pregnant') !== -1, '英文无生殖条件提示');
	}
	{
		const world = makeWorld({ modSource });
		const { document, jQuery, Pregnancy } = world;
		const recv = makePerson('Pregnant', { parts: ['vagina'], fertility: 0.3, pregnant: true });
		world.setRandom([0.5]);
		Pregnancy.inseminated(makePerson('D', { parts: ['penis'] }), recv);
		const el = document.createElement('div');
		passageEvent(jQuery, document, el);
		const text = el.querySelector('.cot-pregcheat-roll').textContent;
		assert(text.indexOf('No check was performed') !== -1, '英文未判定提示');
		assert(text.indexOf('Receiver is already pregnant') !== -1, '英文原因');
		assert(text.indexOf('Result: Not pregnant') !== -1, '英文未怀孕结果');
	}
	{
		const world = makeWorld({ modSource, customWill: function () { return true; } });
		world.setRandom([]);
		world.Pregnancy.inseminated(makePerson('D', { parts: ['penis'] }), world.pc);
		const el = world.document.createElement('div');
		passageEvent(world.jQuery, world.document, el);
		const text = el.querySelector('.cot-pregcheat-roll').textContent;
		assert(text.indexOf('handled by another mod') !== -1, '英文代理判定提示');
		assert(text.indexOf('Result: Pregnant') !== -1, '英文代理判定结果');
	}
	{
		const world = makeWorld({ modSource });
		const body = world.document.getElementById('ui-dialog-body');
		body.innerHTML = '<table class="options-table"><tr><td class="options-col-label">Cheat Toggles</td><td class="options-col-content">Freeze</td></tr></table>';
		world.sandbox.window.COTPregCheat.scan();
		const row = body.querySelector('.cot-pregcheat-toggle-row');
		assert(!!row, '英文作弊开关标签可定位并注入');
		assert(row && row.textContent.indexOf('Pregnancy Debug') !== -1, '英文选项行标签');
		assert(row && row.textContent.indexOf('Show pregnancy check (rolls) after each insemination') !== -1, '英文选项说明');
	}

	section('ModI18N 加载检测');
	{
		const variants = [
			['window.modI18N', true],
			['ModLoader.getModByNameOne', 'loader'],
			['ModLoader.getModZip', 'zip']
		];
		for (const [label, value] of variants) {
			const world = makeWorld({ modSource, modI18N: value });
			const html = world.sandbox.window.COTPregCheat.buildPanelHtml();
			assert(html.indexOf('怀孕概率') !== -1 && html.indexOf('Pregnancy Chance') === -1, label + ' 可检测到 ModI18N 并使用中文');
		}
		const plain = makeWorld({ modSource });
		const html = plain.sandbox.window.COTPregCheat.buildPanelHtml();
		assert(html.indexOf('Pregnancy Chance') !== -1 && html.indexOf('怀孕概率') === -1, '未加载 ModI18N 时使用英文');
	}
	{
		const world = makeWorld({ modSource, modI18N: true });
		const body = world.document.getElementById('ui-dialog-body');
		body.innerHTML = '<table class="options-table"><tr><td class="options-col-label">作弊开关</td><td class="options-col-content">Freeze</td></tr></table>';
		world.sandbox.window.COTPregCheat.scan();
		const row = body.querySelector('.cot-pregcheat-toggle-row');
		assert(!!row, 'ModI18N 翻译后的中文作弊开关标签可定位并注入');
		assert(row && row.textContent.indexOf('怀孕调试') !== -1, '注入行使用中文标签');
	}

	section('怀孕判定显示');
	{
		const world = makeWorld({ modSource, modI18N: true });
		const { V, document, jQuery, Pregnancy } = world;
		const donor = makePerson('Donor', { parts: ['penis'] });
		const recv = world.pc; // PC，受孕率 0.3
		world.setRandom([0.5, 0.2]);
		Pregnancy.inseminated(donor, recv);
		assert(recv._pregnant === true, '判定成功时怀孕被触发');

		const el = document.createElement('div');
		passageEvent(jQuery, document, el);
		const box = el.querySelector('.cot-pregcheat-roll');
		assert(!!box, '正文末尾插入判定框');
		const text = box ? box.textContent : '';
		assert(text.indexOf('怀孕判定') !== -1, '包含标题');
		assert(text.indexOf('供体生育率') !== -1 && text.indexOf('100.0%') !== -1, '包含供体生育率');
		assert(text.indexOf('受体受孕率') !== -1 && text.indexOf('30.0%') !== -1, '包含受体受孕率');
		assert(text.indexOf('骰点') !== -1, '包含骰点');
		assert(text.indexOf('结果：怀孕') !== -1, '包含结果');
		assert(world.Pregnancy.__cotPregnancyCheatWrapped === true, '包装标记存在');
	}

	section('避孕套修正与未怀孕');
	{
		const world = makeWorld({ modSource, modI18N: true });
		const { document, jQuery, Pregnancy } = world;
		const donor = makePerson('Condom', { parts: ['penis'], condom: 'cheap condom' });
		const recv = world.pc;
		world.setRandom([0.08, 0.2]);
		Pregnancy.inseminated(donor, recv);
		assert(recv._pregnant === false, '避孕套系数下未怀孕');
		const el = document.createElement('div');
		passageEvent(jQuery, document, el);
		const text = el.querySelector('.cot-pregcheat-roll').textContent;
		assert(text.indexOf('cheap condom ×0.075') !== -1, '显示避孕套系数');
		assert(text.indexOf('结果：未怀孕') !== -1, '显示未怀孕');
	}

	section('开关与作弊状态门控');
	{
		const world = makeWorld({ modSource, optpregrolldebug: false, modI18N: true });
		const { document, jQuery, Pregnancy } = world;
		world.setRandom([0.5, 0.2]);
		Pregnancy.inseminated(makePerson('D', { parts: ['penis'] }), world.pc);
		const el = document.createElement('div');
		passageEvent(jQuery, document, el);
		assert(!el.querySelector('.cot-pregcheat-roll'), '关闭开关后不显示');

		const world2 = makeWorld({ modSource, cheatsenabled: false, modI18N: true });
		world2.setRandom([0.5, 0.2]);
		world2.Pregnancy.inseminated(makePerson('D2', { parts: ['penis'] }), world2.pc);
		const el2 = world2.document.createElement('div');
		world2.jQuery(world2.document).trigger({ type: ':passagerender', content: el2, passage: {} });
		assert(!el2.querySelector('.cot-pregcheat-roll'), '未开启作弊时不显示');
	}

	section('无需判定的原因');
	{
		const world = makeWorld({ modSource, modI18N: true });
		const { document, jQuery, Pregnancy } = world;
		const recv = makePerson('Pregnant', { parts: ['vagina'], fertility: 0.3, pregnant: true });
		world.setRandom([0.5]);
		Pregnancy.inseminated(makePerson('D', { parts: ['penis'] }), recv);
		const el = document.createElement('div');
		passageEvent(jQuery, document, el);
		const text = el.querySelector('.cot-pregcheat-roll').textContent;
		assert(text.indexOf('本次未进行判定') !== -1, '显示未判定');
		assert(text.indexOf('受体已怀孕') !== -1, '显示原因');
	}

	section('人物面板内容');
	{
		const world = makeWorld({ modSource, modI18N: true });
		const html = world.sandbox.window.COTPregCheat.buildPanelHtml();
		assert(html.indexOf('怀孕概率') !== -1, '面板标题');
		assert(html.indexOf('周期：第 <b>12</b> / 28 天（易孕窗口）') !== -1, '周期与易孕窗口');
		assert(html.indexOf('今日受孕率：<b>30.0%</b>') !== -1, '今日受孕率');
		assert(html.indexOf('单次无套内射（对方可生育）：<b>30.0%</b>') !== -1, '单次无套概率');
		assert(html.indexOf('对方戴避孕套时：<b>0.75% ~ 2.3%</b>') !== -1, '戴套概率区间');
		assert(html.indexOf('避孕：无') !== -1, '避孕状态');
	}
	{
		const world = makeWorld({ modSource, modI18N: true, pc: makePerson('PC', { parts: ['vagina'], fertility: 0.3, onPill: true }) });
		const html = world.sandbox.window.COTPregCheat.buildPanelHtml();
		assert(html.indexOf('口服避孕药（近三天漏服 0 天）') !== -1, '口服避孕药');
	}
	{
		const world = makeWorld({ modSource, modI18N: true, pc: makePerson('PC', { parts: ['vagina', 'penis'], fertility: 0.3 }) });
		const html = world.sandbox.window.COTPregCheat.buildPanelHtml();
		assert(html.indexOf('供体今日生育率：<b>30.0%</b>') !== -1, '供体生育率');
		assert(html.indexOf('单次内射使对方怀孕') !== -1, '使对方怀孕说明');
	}
	{
		const world = makeWorld({ modSource, cheatsenabled: false, modI18N: true });
		assert(world.sandbox.window.COTPregCheat.buildPanelHtml() === '', '未开作弊时面板为空');
	}
	{
		const world = makeWorld({ modSource, kink: false, modI18N: true });
		const html = world.sandbox.window.COTPregCheat.buildPanelHtml();
		assert(html.indexOf('怀孕内容已在') !== -1, '怀孕内容关闭提示');
	}

	{
		const world = makeWorld({ modSource, modI18N: true, pc: makePerson('PC', { parts: ['penis'], vasectomy: true }) });
		const html = world.sandbox.window.COTPregCheat.buildPanelHtml();
		assert(html.indexOf('供体今日生育率：<b>0%</b>') !== -1, '结扎供体生育率为 0');
		assert(html.indexOf('已做输精管结扎手术') !== -1, '结扎提示');
	}

	section('NPC 面板内容（View Person）');
	{
		// PC 可攻可守；NPC 为可受孕女性
		const world = makeWorld({ modSource, modI18N: true, pc: makePerson('PC', { parts: ['vagina', 'penis'], fertility: 0.3 }) });
		const alice = makePerson('Alice', { parts: ['vagina'], fertility: 0.3 });
		const html = world.sandbox.window.COTPregCheat.buildNpcPanelHtml(alice);
		assert(html.indexOf('怀孕概率 · Alice') !== -1, 'NPC 面板标题');
		assert(html.indexOf('今日受孕率（作为受体）：<b>30.0%</b>') !== -1, 'NPC 受体受孕率');
		assert(html.indexOf('你内射 Alice（无套）：<b>9.0%</b>') !== -1, 'PC 使 NPC 怀孕概率');
		assert(html.indexOf('你戴避孕套时：<b>0.22% ~ 0.68%</b>') !== -1, 'PC 戴套概率区间');
		assert(html.indexOf('避孕：无') !== -1, 'NPC 避孕状态');
	}
	{
		// NPC 为男性；PC 为可受孕女性
		const world = makeWorld({ modSource, modI18N: true });
		const bob = makePerson('Bob', { parts: ['penis'], age: 23 });
		const html = world.sandbox.window.COTPregCheat.buildNpcPanelHtml(bob);
		assert(html.indexOf('今日供体生育率：<b>100.0%</b>') !== -1, 'NPC 供体生育率');
		assert(html.indexOf('Bob 内射你（无套）：<b>30.0%</b>') !== -1, 'NPC 使 PC 怀孕概率');
		assert(html.indexOf('你今日受孕率 30.0%') !== -1, '显示 PC 受孕率参考');
	}
	{
		// NPC 口服避孕药 / IUD
		const world = makeWorld({ modSource, modI18N: true });
		const alice = makePerson('Alice', { parts: ['vagina'], fertility: 0.3, onPill: true });
		const html = world.sandbox.window.COTPregCheat.buildNpcPanelHtml(alice);
		assert(html.indexOf('口服避孕药') !== -1, 'NPC 口服避孕药');
		const carol = makePerson('Carol', { parts: ['vagina'], fertility: 0.3, iud: true });
		const html2 = world.sandbox.window.COTPregCheat.buildNpcPanelHtml(carol);
		assert(html2.indexOf('宫内节育器 / 皮下埋植') !== -1, 'NPC IUD');
		assert(html2.indexOf('今日受孕率（作为受体）：<b>0%</b>') !== -1, 'IUD 时受孕率为 0');
	}
	{
		// 结扎男性
		const world = makeWorld({ modSource, modI18N: true });
		const dave = makePerson('Dave', { parts: ['penis'], vasectomy: true });
		const html = world.sandbox.window.COTPregCheat.buildNpcPanelHtml(dave);
		assert(html.indexOf('今日供体生育率：<b>0%</b>') !== -1, '结扎供体生育率为 0');
		assert(html.indexOf('已做输精管结扎') !== -1, '结扎提示');
	}
	{
		// 已怀孕 NPC
		const world = makeWorld({ modSource, modI18N: true });
		const eve = makePerson('Eve', { parts: ['vagina'], fertility: 0.3, pregnant: true, pregnantInfo: { start: 90, days: 10, trimester: 1, donor: 'Bob' } });
		const html = world.sandbox.window.COTPregCheat.buildNpcPanelHtml(eve);
		assert(html.indexOf('已怀孕：第 <b>10</b> 天') !== -1, 'NPC 怀孕天数');
		assert(html.indexOf('记录中的供体：<b>Bob</b>') !== -1, 'NPC 怀孕供体');
	}
	{
		// 没有生殖条件
		const world = makeWorld({ modSource, modI18N: true });
		const nobody = makePerson('Nobody', { parts: [] });
		const html = world.sandbox.window.COTPregCheat.buildNpcPanelHtml(nobody);
		assert(html.indexOf('没有可以让自己或他人怀孕的生理条件') !== -1, '无生殖条件提示');
	}
	{
		// 门控与降级
		const off = makeWorld({ modSource, cheatsenabled: false, modI18N: true });
		assert(off.sandbox.window.COTPregCheat.buildNpcPanelHtml(makePerson('Alice', { parts: ['vagina'] })) === '', '未开作弊时 NPC 面板为空');
		const koff = makeWorld({ modSource, kink: false, modI18N: true });
		assert(koff.sandbox.window.COTPregCheat.buildNpcPanelHtml(makePerson('Alice', { parts: ['vagina'] })).indexOf('怀孕内容已在') !== -1, '怀孕内容关闭提示');
		const broken = makeWorld({ modSource, fertilityThrows: true, quiet: true, modI18N: true });
		assert(broken.sandbox.window.COTPregCheat.buildNpcPanelHtml(makePerson('Alice', { parts: ['vagina'] })).indexOf('无法读取该 NPC 的怀孕数据') !== -1, '数据缺失时降级');
	}
	{
		// 字符串 NPC 名 + 遭遇对象解析
		const world = makeWorld({ modSource, modI18N: true });
		const npc = makePerson('Alice', { parts: ['vagina'], fertility: 0.3 });
		world.V.encounter = { pobj: function () { return npc; } };
		const html = world.sandbox.window.COTPregCheat.buildNpcPanelHtml('Alice');
		assert(html.indexOf('怀孕概率 · Alice') !== -1 && html.indexOf('今日受孕率（作为受体）') !== -1, '遭遇中的临时 NPC 字符串解析');
	}

	section('NPC 面板 DOM 注入');
	{
		const world = makeWorld({ modSource, modI18N: true });
		const { document } = world;
		const body = document.getElementById('ui-dialog-body');
		body.className = 'view-person';
		body.innerHTML = '<div class="npc-display-container"><div class="npc-display-header">Alice</div></div>';
		world.V.npctodisplay = makePerson('Alice', { parts: ['vagina'], fertility: 0.3 });
		world.sandbox.window.COTPregCheat.scan();
		const panel = body.querySelector('.cot-pregcheat-npc-panel');
		assert(!!panel, 'NPC 面板注入 View Person 对话框');
		assert(panel && panel.parentNode.className === 'npc-display-container', '注入到 npc-display-container');
		world.sandbox.window.COTPregCheat.scan();
		assert(body.querySelectorAll('.cot-pregcheat-npc-panel').length === 1, '重复扫描不重复注入');
		body.innerHTML = '<div class="npc-display-container">regenerated</div>';
		world.sandbox.window.COTPregCheat.scan();
		assert(!!body.querySelector('.cot-pregcheat-npc-panel'), '重渲染后重新注入');
		const other = makeWorld({ modSource });
		const otherBody = other.document.getElementById('ui-dialog-body');
		otherBody.className = 'customize';
		otherBody.innerHTML = '<div class="npc-display-container"></div>';
		other.V.npctodisplay = makePerson('Alice', { parts: ['vagina'], fertility: 0.3 });
		other.sandbox.window.COTPregCheat.scan();
		assert(!otherBody.querySelector('.cot-pregcheat-npc-panel'), '非 View Person 对话框不注入 NPC 面板');
	}

	section('人物面板 DOM 注入与重渲染');
	{
		const world = makeWorld({ modSource, modI18N: true });
		const { document } = world;
		const body = document.getElementById('ui-dialog-body');
		const host = document.createElement('div');
		host.id = 'character-dialog';
		host.textContent = 'essentials';
		body.appendChild(host);

		world.sandbox.window.COTPregCheat.scan();
		assert(!!host.querySelector('.cot-pregcheat-panel'), '面板注入到 #character-dialog');
		world.sandbox.window.COTPregCheat.scan();
		assert(host.querySelectorAll('.cot-pregcheat-panel').length === 1, '重复扫描不会重复注入');

		host.innerHTML = 'regenerated';
		world.sandbox.window.COTPregCheat.scan();
		assert(!!host.querySelector('.cot-pregcheat-panel'), '标签页重渲染后重新注入');
	}

	section('作弊选项注入与写回');
	{
		const world = makeWorld({ modSource, modI18N: true });
		const { document } = world;
		const body = document.getElementById('ui-dialog-body');
		body.innerHTML = '<table class="options-table"><tr><td class="options-col-label">Cheat Toggles</td><td class="options-col-content">Freeze</td></tr></table>';
		world.sandbox.window.COTPregCheat.scan();
		const row = body.querySelector('.cot-pregcheat-toggle-row');
		assert(!!row, '作弊选项行已注入');
		const input = row.querySelector('input.cot-pregcheat-toggle');
		assert(!!input, '包含复选框');
		assert(input.checked === true, '默认开启（未设置变量）');
		input.checked = false;
		input.dispatchEvent(new world.window.Event('change', { bubbles: true }));
		assert(world.V.optpregrolldebug === false, '取消勾选写回 $optpregrolldebug=false');
		input.checked = true;
		input.dispatchEvent(new world.window.Event('change', { bubbles: true }));
		assert(world.V.optpregrolldebug === true, '勾选写回 $optpregrolldebug=true');
	}

	section('其他 Mod 改写判定时退化为只读结果');
	{
		const customWill = function (donor, receiver) {
			return true; // 强制怀孕的其他 Mod
		};
		const world = makeWorld({ modSource, customWill, modI18N: true });
		assert(world.Pregnancy.__cotPregnancyCheatWrapped === true, '包装完成');
		const donor = makePerson('D', { parts: ['penis'] });
		const recv = world.pc;
		world.setRandom([]);
		world.Pregnancy.inseminated(donor, recv);
		const el = world.document.createElement('div');
		passageEvent(world.jQuery, world.document, el);
		const text = el.querySelector('.cot-pregcheat-roll').textContent;
		assert(text.indexOf('其他 Mod 接管') !== -1, '显示代理判定提示');
		assert(text.indexOf('结果：怀孕') !== -1, '显示结果');
	}

	section('重复初始化不会叠加包装');
	{
		const world = makeWorld({ modSource, modI18N: true });
		const first = world.Pregnancy.inseminated;
		world.sandbox.window.COTPregCheat.init();
		assert(world.Pregnancy.inseminated === first, '重复 init 不重复包装');
	}

	section('无感™避孕套物品注册');
	{
		const world = makeWorld({ modSource });
		const api = world.sandbox.window.COTPregCheat;
		const key = api.zeroFeelCondomKey;
		assert(key === ZERO_FEEL_KEY, '暴露的 key 与实现一致');
		assert(typeof key === 'string' && key.match('condom'), 'key 含 condom，可被原版识别为避孕套');
		const item = world.setup.miscitems[key];
		const ultra = world.setup.miscitems['ultra thin condom'];
		assert(!!item, '已注册到 setup.miscitems');
		assert(item.price === ultra.price && item.price === 28, '价格与超薄避孕套一致（28）');
		assert(item['purchase quantity'] === ultra['purchase quantity'] && item['purchase quantity'] === 10, '每包数量与超薄避孕套一致（10）');
		assert(item.fertilityMultiplier === ultra.fertilityMultiplier && item.fertilityMultiplier === 0.05, 'fertilityMultiplier 与超薄一致（0.05）');
		assert(item.pleasureMultiplier === ultra.pleasureMultiplier && item.pleasureMultiplier === 0.95, 'pleasureMultiplier 与超薄一致（0.95）');
		assert(item.breakRate === 0.85, 'breakRate 为极高概率 0.85');
		assert(item.breakRate > 0.8 && item.breakRate < 1, '破套率极高但非 100%');
		assert(item.breakRate > ultra.breakRate, '破套率远高于超薄避孕套');
		for (const other of ['cheap condom', 'premium condom', 'spermicide condom']) {
			assert(item.breakRate > world.setup.miscitems[other].breakRate, '破套率高于 ' + other);
		}
		const condomKeys = Object.keys(world.setup.miscitems).filter((k) => k.match('condom'));
		assert(condomKeys.includes(key), 'condom_types/has_condom 的筛选会包含新避孕套');
		// 模拟游戏破套判定：State.random() < breakRate
		world.setRandom([0.84]);
		assert(world.State.random() < item.breakRate, '随机数 0.84 时判定破套');
		world.setRandom([0.86]);
		assert(!(world.State.random() < item.breakRate), '随机数 0.86 时判定不破套');
	}

	section('无感™避孕套中英文名称与描述');
	{
		const en = makeWorld({ modSource });
		const itemEn = en.setup.miscitems[ZERO_FEEL_KEY];
		assert(itemEn.name === 'Zero-Feel™ Condom', '英文 name 带 ™');
		assert(itemEn.cn_name === '无感™避孕套', '始终提供 ModI18N 使用的 cn_name');
		assert(itemEn.description.indexOf('Zero-Feel™') !== -1 && itemEn.description.indexOf('85%') !== -1, '英文描述含品牌名与破套率');
		assert(itemEn.description.indexOf('Nature Prevails') !== -1, '英文描述说明自然至上豁免');
		assert(itemEn.description.indexOf('无感') === -1, '英文描述不含中文名');

		const zh = makeWorld({ modSource, modI18N: true });
		const itemZh = zh.setup.miscitems[ZERO_FEEL_KEY];
		assert(itemZh.name === 'Zero-Feel™ Condom', '中文环境下 name 仍保留英文名（供非 cn_name 路径兜底）');
		assert(itemZh.cn_name === '无感™避孕套', '中文 cn_name 为 无感™避孕套');
		assert(itemZh.description.indexOf('无感™') !== -1 && itemZh.description.indexOf('85%') !== -1, '中文描述含中文品牌名与破套率');
		assert(itemZh.description.indexOf('自然至上') !== -1, '中文描述说明自然至上豁免');
		assert(itemZh.description.indexOf('Zero-Feel') === -1, '中文描述不含英文品牌名');

		for (const variant of ['loader', 'zip']) {
			const world = makeWorld({ modSource, modI18N: variant });
			assert(world.setup.miscitems[ZERO_FEEL_KEY].cn_name === '无感™避孕套', 'ModI18N 检测（' + variant + '）下仍提供中文名');
			assert(world.setup.miscitems[ZERO_FEEL_KEY].description.indexOf('无感™') !== -1, 'ModI18N 检测（' + variant + '）下使用中文描述');
		}
	}

	section('动作菜单中的避孕套名称显示（act_name_for）');
	{
		const en = makeWorld({ modSource });
		const enPerson = new en.window.Person();
		assert(enPerson.act_name_for('Wear Zero-feel™ Condom') === 'Wear Zero-Feel™ Condom', '英文「Wear」按钮使用完整品牌名');
		assert(enPerson.act_name_for('Offer to Lend Zero-feel™ Condom') === 'Offer to Lend Zero-Feel™ Condom', '英文「Offer to Lend」按钮使用完整品牌名');
		assert(enPerson.act_name_for('Wear ultra thin condom') === 'Wear ultra thin condom', '英文不修改其他避孕套动作名');

		const zh = makeWorld({ modSource, modI18N: true });
		const zhPerson = new zh.window.Person();
		assert(zhPerson.act_name_for('戴上Zero-feel™ Condom') === '戴上无感™避孕套', '中文「戴上」按钮显示 无感™避孕套');
		assert(zhPerson.act_name_for('借出Zero-feel™ Condom') === '借出无感™避孕套', '中文「借出」按钮显示 无感™避孕套');
		assert(zhPerson.act_name_for('戴上Ultra thin condom') === '戴上Ultra thin condom', '中文不修改其他避孕套动作名');
		assert(zhPerson.act_name_for('Continue') === 'Continue', '不修改普通动作名');

		const wrapped = zh.window.Person.prototype.act_name_for;
		zh.sandbox.window.COTPregCheat.ensureContent();
		zh.sandbox.window.COTPregCheat.ensureContent();
		assert(zh.window.Person.prototype.act_name_for === wrapped, '重复 ensure 不重复包装 act_name_for');

		// available_acts() 生成原始动作名 → act_name_for() 只改显示 → do_act() 仍拿原始动作名解析。
		// 复现 ModI18N 译文 "戴上"/"借出" + capitalize_each(condom) 与原版解析循环。
		const enCaps = en.setup.capitalize_each(ZERO_FEEL_KEY);
		const enWearRaw = 'Wear ' + enCaps;
		const enLendRaw = 'Offer to Lend ' + enCaps;
		assert(enCaps === 'Zero-feel™ Condom' && enWearRaw === 'Wear Zero-feel™ Condom', '复现英文 available_acts 原始动作名');
		assert(enPerson.act_name_for(enWearRaw, {}) === 'Wear Zero-Feel™ Condom', '英文按钮文案本地化');
		assert(enPerson.act_name_for(enLendRaw, {}) === 'Offer to Lend Zero-Feel™ Condom', '英文借出按钮文案本地化');
		assert(resolveCondomFromActName(en, enWearRaw) === ZERO_FEEL_KEY, '英文原始「Wear」动作名仍解析回 zero-feel™ condom');
		assert(resolveCondomFromActName(en, enLendRaw) === ZERO_FEEL_KEY, '英文原始「Offer to Lend」动作名仍解析回 zero-feel™ condom');

		const zhCaps = zh.setup.capitalize_each(ZERO_FEEL_KEY);
		const zhWearRaw = '戴上' + zhCaps;
		const zhLendRaw = '借出' + zhCaps;
		assert(zhCaps === 'Zero-feel™ Condom' && zhWearRaw === '戴上Zero-feel™ Condom', '复现中文 available_acts 原始动作名');
		assert(/Condom/.test(zhWearRaw), '中文原始动作名包含 Condom，满足 do_act 分支判定');
		const zhWearDisplay = zhPerson.act_name_for(zhWearRaw, {});
		assert(zhWearDisplay === '戴上无感™避孕套', '中文按钮文案本地化（戴上）');
		assert(zhWearRaw === '戴上Zero-feel™ Condom', 'act_name_for 不修改原始动作名');
		assert(zhWearRaw !== zhWearDisplay, '按钮显示文案与原始动作名分离');
		assert(resolveCondomFromActName(zh, zhWearRaw) === ZERO_FEEL_KEY, '中文原始「戴上」动作名仍解析回 zero-feel™ condom');
		assert(resolveCondomFromActName(zh, zhLendRaw) === ZERO_FEEL_KEY, '中文原始「借出」动作名仍解析回 zero-feel™ condom');
	}

	section('Sticky Steve 成人商店上架');
	{
		const world = makeWorld({ modSource });
		const items = findShopEntryItems(world, ZERO_FEEL_KEY);
		assert(items.length === DEFAULT_STEVE_ITEMS.length + 2, '新增分类标题 + 商品条目');
		assert(JSON.stringify(items.slice(0, DEFAULT_STEVE_ITEMS.length)) === JSON.stringify(DEFAULT_STEVE_ITEMS), '原有商品与顺序保持不变');
		const idx = items.findIndex((e) => e && e.item === ZERO_FEEL_KEY);
		assert(idx === items.length - 1, '新避孕套追加在成人商店列表末尾');
		assert(idx > 0 && !items[idx - 1].type && items[idx - 1].label === 'Condoms', '其前为 Condoms 分类标题');
		assert(items[idx].type === 'misc', '条目类型为 misc');
		assert(items[idx].label === 'Zero-Feel™ Condoms', '英文商品标签');
		assert(JSON.stringify(world.setup.Shops.db[OTHER_SHOP].items) === JSON.stringify(DEFAULT_OTHER_SHOP_ITEMS), '其他商店不受影响');
		assert(world.sandbox.window.COTPregCheat.ensureContent() === true, 'ensureContent 返回成功');

		// 幂等：重复 ensureContent / init 不重复上架、不重复分类标题
		world.sandbox.window.COTPregCheat.ensureContent();
		world.sandbox.window.COTPregCheat.ensureContent();
		world.sandbox.window.COTPregCheat.init();
		const again = findShopEntryItems(world, ZERO_FEEL_KEY);
		assert(again.length === items.length, '重复 ensure/init 不改变列表长度');
		assert(countEntries(again, (e) => e && e.item === ZERO_FEEL_KEY) === 1, '新避孕套只上架一次');
		assert(countEntries(again, (e) => e && !e.type && e.label === 'Condoms') === 1, '分类标题只出现一次');
		assert(JSON.stringify(again) === JSON.stringify(items), '重复调用后商店内容完全一致');

		const zh = makeWorld({ modSource, modI18N: true });
		const zhItems = findShopEntryItems(zh, ZERO_FEEL_KEY);
		const zhIdx = zhItems.findIndex((e) => e && e.item === ZERO_FEEL_KEY);
		assert(zhItems[zhIdx].label === '无感™避孕套', '中文商品标签为 无感™避孕套');
		assert(zhItems[zhIdx - 1].label === '避孕套' && !zhItems[zhIdx - 1].type, '中文分类标题为 避孕套');
	}
	{
		// 若其他 Mod 已创建 "Condoms" 分类：并入该分类末尾而不是新建重复分类。
		const shopItems = [
			{ label: 'Condoms' },
			{ label: 'Basic Condoms', type: 'misc', item: 'cheap condom' },
			{ label: 'Other' },
			{ label: 'Rock', type: 'misc', item: 'rock' }
		];
		const world = makeWorld({ modSource, shopItems });
		const items = findShopEntryItems(world, ZERO_FEEL_KEY);
		const idx = items.findIndex((e) => e && e.item === ZERO_FEEL_KEY);
		assert(idx === 2, '并入已有 Condoms 分类末尾（位于 Other 之前）');
		assert(items[0].label === 'Condoms' && !items[0].type, '沿用已有分类标题');
		assert(items[1].item === 'cheap condom', '原有分类内商品保持在前');
		assert(items[3].label === 'Other' && !items[3].type, '后续分类不受影响');
		assert(countEntries(items, (e) => e && !e.type && e.label === 'Condoms') === 1, '不重复创建分类标题');
	}
	{
		// 兼容不同加载时机：物品先注册；商店/Story 稍后补齐时再上架与修补。
		const world = makeWorld({ modSource, shops: false, withStory: false });
		const api = world.sandbox.window.COTPregCheat;
		assert(!!world.setup.miscitems[ZERO_FEEL_KEY], '缺少商店/Story 时仍先注册物品');
		assert(api.ensureContent() === false, '缺少商店/Story 时 ensureContent 返回 false 且不抛错');
		world.setup.Shops = {
			db: {
				[STEVE_SHOP]: { items: cloneItems(DEFAULT_STEVE_ITEMS) }
			}
		};
		const passage = world.addPassage('EncounterActs', ENCOUNTER_ACTS_EN);
		const story = { get(name) { return name === 'EncounterActs' ? passage : null; } };
		world.sandbox.Story = story;
		world.window.Story = story;
		assert(api.ensureContent() === true, '补齐商店与 Story 后注册/修补成功');
		assert(findShopEntryItems(world, ZERO_FEEL_KEY).some((e) => e.item === ZERO_FEEL_KEY), '补齐后商店已上架');
		assert(passage.text.indexOf('condom isnot') !== -1, '补齐后 EncounterActs 已修补');
	}

	section('无感™避孕套豁免「自然至上」自控惩罚（英文原版）');
	{
		const world = makeWorld({ modSource });
		const api = world.sandbox.window.COTPregCheat;
		const passage = world.passages.EncounterActs;
		const text = passage.text;
		assert(ENCOUNTER_ACTS_EN.indexOf(NATURE_CONDITION) !== -1, '测试夹具包含原版条件');
		assert(text.indexOf('_doer.condom isnot "' + ZERO_FEEL_KEY + '"') !== -1, '原版条件已追加无感™避孕套豁免');
		const expected = ENCOUNTER_ACTS_EN.replace(NATURE_CONDITION, ZERO_FEEL_CONDITION);
		assert(text === expected, '只修改 Nature Prevails 条件，其余文本完全不变');
		assert(text.indexOf('Putting a condom between you and <<po _target>> just feels wrong.') !== -1, '原版惩罚文本仍在（供其他避孕套使用）');
		assert(text.indexOf('<<dalterneed Composure -25 true>>') !== -1, '原版 Composure -25 扣减仍在');
		assert(text.indexOf('_doer.condom isnot') < text.indexOf('_doer.condom_broke'), '豁免判断位于破套处理之前（破套时 condom 尚未被 delete）');
		assert(text.indexOf('the condom broke!') !== -1 && text.indexOf('<<run delete _doer.condom>>') !== -1 && text.indexOf('<<run delete _doer.condom_broke>>') !== -1, '破套提示与清理逻辑保持原样');

		const natPC = makePerson('PC', { parts: ['penis', 'vagina'], inclinations: ['Nature Prevails'] });
		const check = (condom, broke) => {
			natPC.condom = condom;
			natPC.condom_broke = broke;
			return penaltyState(text, natPC, natPC);
		};
		for (const broke of [false, true]) {
			const st = check(ZERO_FEEL_KEY, broke);
			assert(st && st.active === false, '无感™避孕套' + (broke ? '破套' : '未破套') + '：不触发惩罚');
			assert(st && st.composure === 0 && st.text === '', '无感™避孕套' + (broke ? '破套' : '未破套') + '：不扣 Composure 且不显示惩罚文本');
		}
		for (const condom of ['cheap condom', 'premium condom', 'spermicide condom', 'ultra thin condom']) {
			for (const broke of [false, true]) {
				const st = check(condom, broke);
				assert(st && st.active === true, condom + (broke ? '破套' : '未破套') + '：仍触发原版惩罚');
				assert(st && st.composure === -25 && /Putting a condom between you/.test(st.text), condom + '：仍扣 Composure -25 并显示原版文本');
			}
		}

		const plainPC = makePerson('PC', { parts: ['penis'] });
		plainPC.condom = 'cheap condom';
		const stPlain = penaltyState(text, plainPC, plainPC);
		assert(stPlain && stPlain.active === false, '无「自然至上」倾向时不触发（原版行为）');

		const pcNat = makePerson('PC', { parts: ['vagina'], inclinations: ['Nature Prevails'] });
		const npc = makePerson('Bob', { parts: ['penis'], condom: 'cheap condom' });
		const stNpc = penaltyState(text, pcNat, npc);
		assert(stNpc && stNpc.active === false, 'NPC 作为 doer 时不影响 PC');

		assert(api.patchNaturePrevailsExemption() === true, '再次调用修补返回 true');
		assert(api.patchNaturePrevailsExemption() === true, '第三次调用修补返回 true');
		assert(passage.text === expected, '重复修补不叠加条件');
		assert(world.passages.OtherPassage.text === 'Other passage text.', '不修改其他 passage');
	}

	section('ModI18N 汉化版 EncounterActs 兼容与延迟覆盖');
	{
		const world = makeWorld({ modSource, modI18N: true, encounterActsText: ENCOUNTER_ACTS_ZH });
		const passage = world.passages.EncounterActs;
		const expectedZh = ENCOUNTER_ACTS_ZH.replace(NATURE_CONDITION, ZERO_FEEL_CONDITION);
		assert(passage.text === expectedZh, '对汉化版 passage 完成相同的条件修补');
		assert(passage.text.indexOf('在你和<<po _target>>之间隔着一层套感觉真是不妙。') !== -1, '中文惩罚文本保留');
		assert(passage.text.indexOf('有点不对劲……操，<<highlight bad>>套破了！<</highlight>>') !== -1, '中文破套提示保留');

		const natPC = makePerson('PC', { parts: ['penis'], inclinations: ['Nature Prevails'] });
		natPC.condom = ZERO_FEEL_KEY;
		natPC.condom_broke = false;
		let st = penaltyState(passage.text, natPC, natPC);
		assert(st && st.active === false && st.composure === 0 && st.text === '', '汉化版无感™避孕套豁免');
		natPC.condom = 'cheap condom';
		natPC.condom_broke = true;
		st = penaltyState(passage.text, natPC, natPC);
		assert(st && st.active === true && st.composure === -25 && st.text.indexOf('隔着一层套感觉真是不妙') !== -1, '汉化版其他避孕套仍受惩罚');

		// 模拟 ModI18N/其他 Mod 在我们初次修补后才覆盖 passage：各个钩子都应重新修补。
		passage.element.textContent = ENCOUNTER_ACTS_ZH;
		world.jQuery(world.document).trigger({ type: ':passageinit', passage });
		assert(passage.text === expectedZh, ':passageinit 时若发现被覆盖会重新修补');
		passage.element.textContent = ENCOUNTER_ACTS_ZH;
		world.jQuery(world.document).trigger({ type: ':passagestart', passage });
		assert(passage.text === expectedZh, ':passagestart 时重新修补');
		passage.element.textContent = ENCOUNTER_ACTS_ZH;
		world.jQuery(world.document).trigger({ type: ':storyready' });
		assert(passage.text === expectedZh, ':storyready 时重新修补');
		world.jQuery(world.document).trigger({ type: ':passageinit', passage });
		world.jQuery(world.document).trigger({ type: ':passagestart', passage });
		assert(passage.text === expectedZh, '多次事件触发不重复追加条件');
	}

	section('原版结构变化时的防御');
	{
		const custom = [
			'<<if $pc.has_inclination("Nature Prevails")>>',
			'\tCustom penalty.',
			'\t<<dalterneed Composure -25 true>>',
			'<</if>>'
		].join('\n');
		const world = makeWorld({ modSource, encounterActsText: custom });
		assert(world.passages.EncounterActs.text === custom, '找不到原版条件时不改动 passage');
		assert(world.sandbox.window.COTPregCheat.patchNaturePrevailsExemption() === false, '找不到目标条件时返回 false');
		assert(!!world.setup.miscitems[ZERO_FEEL_KEY] && findShopEntryItems(world, ZERO_FEEL_KEY).some((e) => e.item === ZERO_FEEL_KEY), '其他注册功能仍正常');
	}

	section('无感™避孕套的怀孕判定一致性与面板/判定框回归');
	{
		const donor = makePerson('ZeroDonor', { parts: ['penis'], fertility: 1, condom: ZERO_FEEL_KEY });
		const cases = [
			{ donor, recv: makePerson('Girl', { parts: ['vagina'], fertility: 0.3 }), seq: [0.04, 0.2] },
			{ donor, recv: makePerson('Girl', { parts: ['vagina'], fertility: 0.3 }), seq: [0.06, 0.2] },
			{ donor: makePerson('BrokenDonor', { parts: ['penis'], fertility: 1, condom: ZERO_FEEL_KEY, condom_broke: true }), recv: makePerson('Girl2', { parts: ['vagina'], fertility: 0.3 }), seq: [0.5, 0.2] },
			{ donor: makePerson('BrokenFail', { parts: ['penis'], fertility: 1, condom: ZERO_FEEL_KEY, condom_broke: true }), recv: makePerson('Girl3', { parts: ['vagina'], fertility: 0.3 }), seq: [0.5, 0.4] }
		];
		for (let i = 0; i < cases.length; i++) {
			const c = cases[i];
			const worldA = makeWorld({ modSource: '/* noop */' });
			worldA.setup.miscitems[ZERO_FEEL_KEY] = { fertilityMultiplier: 0.05, breakRate: 0.85 };
			const originalWill = worldA.Pregnancy.will_become_pregnant;
			worldA.setRandom(c.seq);
			const origResult = originalWill.call(worldA.Pregnancy, c.donor, c.recv);
			const origCalls = worldA.randomCallCount();

			const world = makeWorld({ modSource });
			world.setRandom(c.seq);
			const wrappedResult = world.Pregnancy.will_become_pregnant(c.donor, c.recv);
			const wrappedCalls = world.randomCallCount();
			assert(origResult === wrappedResult, '无感™避孕套 case ' + i + '：结果一致 (' + origResult + ')');
			assert(origCalls === wrappedCalls, '无感™避孕套 case ' + i + '：随机数消耗一致 (' + origCalls + ')');
		}

		const w = makeWorld({ modSource });
		const d = makePerson('CondomDonor', { parts: ['penis'], condom: ZERO_FEEL_KEY });
		w.setRandom([0.04, 0.2]);
		w.Pregnancy.inseminated(d, w.pc);
		assert(w.pc._pregnant === true, '无感™避孕套（未破）判定生效');
		const el = w.document.createElement('div');
		passageEvent(w.jQuery, w.document, el);
		const text = el.querySelector('.cot-pregcheat-roll').textContent;
		assert(text.indexOf('Zero-Feel™ Condom ×0.05') !== -1, '英文判定框显示新避孕套品牌名及其系数');
		assert(text.indexOf('zero-feel™ condom') === -1, '英文判定框不再显示内部 key');

		const w2 = makeWorld({ modSource });
		const d2 = makePerson('BrokenCondomDonor', { parts: ['penis'], condom: ZERO_FEEL_KEY, condom_broke: true });
		w2.setRandom([0.5, 0.2]);
		w2.Pregnancy.inseminated(d2, w2.pc);
		assert(w2.pc._pregnant === true, '破套时按原版不套用避孕套系数');
		const el2 = w2.document.createElement('div');
		passageEvent(w2.jQuery, w2.document, el2);
		const text2 = el2.querySelector('.cot-pregcheat-roll').textContent;
		assert(text2.indexOf('Zero-Feel™ Condom') === -1 && text2.indexOf('zero-feel') === -1, '破套时判定框不显示避孕套系数');

		const w3 = makeWorld({ modSource, modI18N: true });
		const html = w3.sandbox.window.COTPregCheat.buildPanelHtml();
		assert(html.indexOf('对方戴避孕套时：<b>0.75% ~ 2.3%</b>') !== -1, '新避孕套不改变面板的避孕套概率区间');

		const w4 = makeWorld({ modSource, modI18N: true });
		const d4 = makePerson('CondomDonorZh', { parts: ['penis'], condom: ZERO_FEEL_KEY });
		w4.setRandom([0.04, 0.2]);
		w4.Pregnancy.inseminated(d4, w4.pc);
		const el4 = w4.document.createElement('div');
		passageEvent(w4.jQuery, w4.document, el4);
		const text4 = el4.querySelector('.cot-pregcheat-roll').textContent;
		assert(text4.indexOf('无感™避孕套 ×0.05') !== -1, '中文判定框显示无感™避孕套及其系数');
		assert(text4.indexOf('zero-feel') === -1, '中文判定框不含内部 key');

		// 真实 ModI18N 会为原版避孕套提供 cn_name；判定框应显示中文名而不是原始 key。
		const w5 = makeWorld({ modSource, modI18N: true });
		w5.setup.miscitems['cheap condom'].cn_name = '廉价避孕套';
		const d5 = makePerson('CheapCondomDonor', { parts: ['penis'], condom: 'cheap condom' });
		w5.setRandom([0.07, 0.2]);
		w5.Pregnancy.inseminated(d5, w5.pc);
		const el5 = w5.document.createElement('div');
		passageEvent(w5.jQuery, w5.document, el5);
		const text5 = el5.querySelector('.cot-pregcheat-roll').textContent;
		assert(text5.indexOf('廉价避孕套 ×0.075') !== -1, '原版避孕套有 cn_name 时判定框显示中文名');
		assert(text5.indexOf('cheap condom') === -1, '有 cn_name 时不再显示原版内部 key');

		// 英文环境下原版避孕套没有 name 字段时回退到原始 key（不改变既有行为）。
		const w6 = makeWorld({ modSource });
		const d6 = makePerson('CheapCondomDonorEn', { parts: ['penis'], condom: 'cheap condom' });
		w6.setRandom([0.07, 0.2]);
		w6.Pregnancy.inseminated(d6, w6.pc);
		const el6 = w6.document.createElement('div');
		passageEvent(w6.jQuery, w6.document, el6);
		const text6 = el6.querySelector('.cot-pregcheat-roll').textContent;
		assert(text6.indexOf('cheap condom ×0.075') !== -1, '英文无 name 字段时仍回退原始 key');
	}

	console.log('\n' + (failures === 0 ? 'ALL PASSED' : failures + ' FAILED') + ' (' + checks + ' checks)');
	if (failures > 0) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
