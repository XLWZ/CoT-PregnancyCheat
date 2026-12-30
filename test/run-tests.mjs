import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { OVERHAUL_MOCK_SRC } from './overhaul-mock.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEPS = process.env.COT_TEST_DEPS;
const require = DEPS ? createRequire(path.join(DEPS, 'noop.cjs')) : createRequire(import.meta.url);
const { JSDOM } = require('jsdom');
const jqueryFactory = require('jquery');

const MOD_JS = path.join(__dirname, '..', 'src', 'pregnancy-cheat.js');
const OVERHAUL_JS = path.join(__dirname, '..', '..', 'CoT-PregnancyOverhaul', 'src', 'pregnancy-overhaul.js');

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
		hour: opts.hour == null ? 12 : opts.hour,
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

	const fallbackPeople = {};
	function fallbackPerson(name) {
		if (!fallbackPeople[name]) {
			fallbackPeople[name] = makePerson(name, { parts: ['penis', 'vagina'], fertility: 0.3 });
		}
		return fallbackPeople[name];
	}
	// 原版 Pregnancy 的多数函数接受人物对象或人物名字；测试夹具没有完整的人物数据库，
	// 名字非 PC 时用中性可受孕/可生育对象兜底，避免 string.has_part 等抛错。
	function resolvePerson(p) {
		if (p === 'PC' && V.pc) return V.pc;
		if (typeof p === 'string') return fallbackPerson(p);
		return p;
	}

	const Pregnancy = {
		mpreg: false,
		can_get_pregnant(p) { p = resolvePerson(p); return p.has_part('vagina') || this.mpreg; },
		can_get_someone_pregnant(p) { p = resolvePerson(p); return p.has_part('penis'); },
		is_fertile(p, raw = false) {
			p = resolvePerson(p);
			if (opts.kink === false) return false;
			if (this.is_pregnant(p) && !raw) return 0;
			return p._age < 50 ? 1 : 0;
		},
		fertility_today(p) {
			p = resolvePerson(p);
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
		is_pregnant(p) { return isPregnant(resolvePerson(p)); },
		get_pregnancy_info(p) { p = resolvePerson(p); return p.pregnantInfo; },
		trimester(p) { p = resolvePerson(p); return p.pregnantInfo ? p.pregnantInfo.trimester : 0; },
		days_pregnant(p) { p = resolvePerson(p); return p.pregnantInfo ? p.pregnantInfo.days : 0; },
		duration() { return 168; },
		daily_tick() {},
		wants_pregnancy() { return false; },
		carries_condom() { return false; },
		register_creampie_given() {},
		register_creampie_taken() {},
		on_birth_control(p) { return !!resolvePerson(p)._onPill; },
		pills_missed() { return 0; },
		has_iud(p) { return !!resolvePerson(p)._iud; },
		has_vasectomy(p) { return !!resolvePerson(p)._vasectomy; },
		has_implant() { return false; },
		remembered_birth_control() { return true; },
		cycle_start() { return 1; },
		will_become_pregnant: null,
		inseminated: null,
		initiate_pregnancy(donor, receiver) {
			calls.initiate++;
			let recv = resolvePerson(receiver);
			if (!recv) return;
			recv._pregnant = true;
			const donorName = (typeof donor === 'string')
				? donor
				: (donor && (donor.name === 'PC' ? 'PC' : donor.name));
			recv.pregnantInfo = { start: V.gameday, days: 0, trimester: 1, donor: donorName === 'PC' ? 'PC' : donorName };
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

	if (opts.withoutPregnancy !== true) setup.Pregnancy = Pregnancy;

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
	if (opts.withTurns !== false) State.turns = 0;
	function setRandom(values) { randomValues = values; randomIndex = 0; randomCalls = 0; }
	function randomCallCount() { return randomCalls; }

	const saveOnLoadHandlers = [];
	const SaveMock = opts.withSave === false ? null : {
		onLoad: {
			add(handler) {
				if (typeof handler === 'function' && saveOnLoadHandlers.indexOf(handler) === -1) {
					saveOnLoadHandlers.push(handler);
				}
			},
			remove(handler) {
				const idx = saveOnLoadHandlers.indexOf(handler);
				if (idx !== -1) saveOnLoadHandlers.splice(idx, 1);
			},
			clear() { saveOnLoadHandlers.length = 0; }
		}
	};

	const errorLog = opts.errorLog || null;
	const vmConsole = (function () {
		if (!opts.quiet && !errorLog) return console;
		return {
			log: opts.quiet ? function () {} : function () { console.log.apply(console, arguments); },
			warn: function () {
				if (errorLog) errorLog.push(Array.prototype.slice.call(arguments));
				if (!opts.quiet) console.warn.apply(console, arguments);
			},
			error: function () {
				if (errorLog) errorLog.push(Array.prototype.slice.call(arguments));
				if (!opts.quiet) console.error.apply(console, arguments);
			}
		};
	})();

	const sandbox = {
		window, document, jQuery, $: jQuery,
		setup, State, V,
		console: vmConsole, setTimeout: window.setTimeout.bind(window), clearTimeout: window.clearTimeout.bind(window),
		MutationObserver: window.MutationObserver,
		Date, Math, JSON, Object, Array, String, Number, Boolean, Error, RegExp,
		isFinite, isNaN, parseInt, parseFloat, Infinity, NaN, undefined
	};
	if (Story) {
		window.Story = Story;
		sandbox.Story = Story;
	}
	if (SaveMock) {
		window.Save = SaveMock;
		sandbox.Save = SaveMock;
	}
	window.Person = PersonMock;
	sandbox.Person = PersonMock;
	sandbox.globalThis = sandbox;
	vm.createContext(sandbox);
	const sources = [];
	if (typeof opts.modSource === 'string') {
		sources.push({ source: opts.modSource, filename: opts.modFilename || 'pregnancy-cheat.js' });
	}
	if (Array.isArray(opts.extraSources)) {
		opts.extraSources.forEach(function (entry, index) {
			if (typeof entry === 'string') {
				sources.push({ source: entry, filename: 'extra-' + (index + 1) + '.js' });
			} else if (entry && typeof entry.source === 'string') {
				sources.push({ source: entry.source, filename: entry.filename || ('extra-' + (index + 1) + '.js') });
			}
		});
	}
	for (const entry of sources) {
		vm.runInContext(entry.source, sandbox, { filename: entry.filename });
	}

	function runSource(source, filename) {
		vm.runInContext(source, sandbox, { filename: filename || 'extra.js' });
	}

	function fireSaveOnLoad(newVars, options = {}) {
		const handlers = saveOnLoadHandlers.slice();
		for (const handler of handlers) {
			try { handler({}); } catch (e) { console.error(e); }
		}
		if (newVars) sandbox.V = newVars;
		if (typeof options.turns === 'number') State.turns = options.turns;
		return sandbox.V;
	}

	// 模拟 SugarCube 2 的 Engine.play：:passageinit 在历史克隆前触发，
	// State.create 将当前 V 克隆成新 moment，随后 :passagestart/:passagerender
	// 看到的是引用已变化但内容相同的新 V 对象。
	function enginePlay(passageTitle) {
		const title = (typeof passageTitle === 'string') ? passageTitle : 'NextPassage';
		const passage = { title, tags: [] };
		jQuery(document).trigger({ type: ':passageinit', passage });
		const newVars = Object.assign({}, sandbox.V);
		sandbox.V = newVars;
		if (typeof State.turns === 'number') State.turns += 1;
		const content = document.createElement('div');
		jQuery(document).trigger({ type: ':passagestart', content, passage });
		jQuery(document).trigger({ type: ':passagerender', content, passage });
		jQuery(document).trigger({ type: ':passagedisplay', content, passage });
		return { content, V: newVars, passage };
	}

	return {
		window, document, jQuery, setup, State, V, Pregnancy, pc, calls, setRandom, randomCallCount,
		sandbox, passages, addPassage, Story, errorLog: errorLog || [], runSource,
		Save: SaveMock, fireSaveOnLoad, enginePlay, saveOnLoadHandlers
	};
}

const modSource = await readFile(MOD_JS, 'utf8');
let overhaulSource = null;
try {
	overhaulSource = await readFile(OVERHAUL_JS, 'utf8');
}
catch (e) {
	overhaulSource = null;
}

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

/* ------------------------------------------------------------------ */
/* CoT-PregnancyOverhaul 兼容测试                                      */
/* ------------------------------------------------------------------ */

function fmtPctTest(x) {
	if (typeof x !== 'number' || !isFinite(x)) return '—';
	const p = x * 100;
	if (p <= 0) return '0%';
	if (p < 0.1) return '<0.1%';
	if (p < 1) return p.toFixed(2) + '%';
	return p.toFixed(1) + '%';
}

// 独立复算 Overhaul 的真实批次模型期望（用于验证面板与源模块实现一致）。
function batchExpectationForTest(cst, cday, batch, survival, eff) {
	let total = 0;
	for (const [O, prob] of cst.OVULATION_DIST) {
		let survNo = 1;
		for (let eggOffset = 0; eggOffset <= cst.MAX_EGG_AGE; eggOffset++) {
			const age = O + eggOffset - cday;
			if (age < 0 || age > cst.MAX_SPERM_AGE) continue;
			const sperm = batch * Math.pow(survival, age);
			if (!(sperm >= cst.MIN_SPERM)) continue;
			const viability = cst.EGG_VIABILITY[eggOffset] || 0;
			survNo *= Math.exp(-cst.K_BASE * viability * eff * sperm);
		}
		total += prob * (1 - survNo);
	}
	return total;
}

function flush(ms) {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

function makeCombinedWorld(overhaulScript, order, opts = {}) {
	const base = Object.assign({
		modI18N: true,
		pc: makePerson('PC', { parts: ['vagina', 'penis'], fertility: 0.3 }),
		errorLog: []
	}, opts);
	if (order === 'cheat-first') {
		return makeWorld(Object.assign({}, base, {
			modSource,
			modFilename: 'pregnancy-cheat.js',
			extraSources: [{ source: overhaulScript, filename: 'pregnancy-overhaul.js' }]
		}));
	}
	return makeWorld(Object.assign({}, base, {
		modSource: overhaulScript,
		modFilename: 'pregnancy-overhaul.js',
		extraSources: [{ source: modSource, filename: 'pregnancy-cheat.js' }]
	}));
}

async function settleCombinedWorld(world) {
	// 等待 Cheat 的 0ms 对账定时器与 DOM 扫描定时器；再模拟 SugarCube 启动完成事件。
	await flush(45);
	world.jQuery(world.document).trigger({ type: ':storyready' });
	await flush(15);
}

async function runOverhaulCompatSuite(label, overhaulScript) {
	section('CoT-PregnancyOverhaul 兼容：' + label);
	for (const order of ['cheat-first', 'overhaul-first']) {
		const world = makeCombinedWorld(overhaulScript, order, { modI18N: true });
		await settleCombinedWorld(world);
		const tag = label + ' / ' + order + '：';
		const api = world.window.CoTPregnancyOverhaul;
		const cheat = world.window.COTPregCheat;
		const P = world.Pregnancy;

		assert(!!api && typeof api.expectedCycleProbability === 'function', tag + 'Overhaul API 可用');
		assert(!!cheat && typeof cheat.buildPanelHtml === 'function', tag + 'Cheat API 可用');
		assert(cheat.state.mode === 'overhaul', tag + 'Cheat 收敛到 overhaul 集成模式');
		assert(P.__cotPregOverhaulWrapped === true, tag + 'Overhaul 包装已安装');
		if (world.errorLog.length) console.error(tag + ' errorLog:', world.errorLog);
		assert(world.errorLog.length === 0, tag + '加载与初始化无 console.error/warn');
		assert(P.will_become_pregnant(makePerson('D', { parts: ['penis'] }), world.pc) === false,
			tag + 'will_become_pregnant 保持 Overhaul 恒 false');
		assert(P.inseminated.__cotPregCheatOverhaulObserver === true,
			tag + 'inseminated 外层安装 Cheat 观察包装');
		assert(P.initiate_pregnancy.__cotPregCheatOverhaulConceptionObserver === true,
			tag + 'initiate_pregnancy 安装受孕观察包装');
		const willBefore = P.will_become_pregnant;
		const inseminatedBefore = P.inseminated;
		assert(cheat.wrapPregnancy() === true, tag + '集成模式下 wrapPregnancy 返回成功');
		assert(P.will_become_pregnant === willBefore && P.inseminated === inseminatedBefore,
			tag + '集成模式重复 wrapPregnancy 不改变 Overhaul 链路');

		// 模型感知面板：值来自 Overhaul 的 expectedCycleProbability/fertility_today。
		const consts = api.constants;
		const expBase = api.expectedCycleProbability(12, consts.DAILY_SURVIVAL, 1);
		const html = cheat.buildPanelHtml();
		assert(html.indexOf('模型期望单次无套受孕率') !== -1, tag + '人物面板使用模型期望标签');
		assert(html.indexOf(fmtPctTest(expBase)) !== -1,
			tag + '人物面板受孕率与 Overhaul 模型一致（' + fmtPctTest(expBase) + '）');
		assert(html.indexOf('今日受孕率：') === -1, tag + '人物面板不再显示原版即时受孕率标签');
		assert(html.indexOf('CoT-PregnancyOverhaul') !== -1, tag + '人物面板标注 Overhaul 接管');
		assert(html.indexOf('供体今日生育率：<b>100.0%</b>') !== -1,
			tag + '模型下供体使用 is_fertile 因子');
		assert(html.indexOf('对方当前周期模型受孕率') !== -1, tag + '供体使对方怀孕说明使用模型语义');
		// 杀精套：阻隔 0.025 × 初始杀精 0.5，且每日存活率再 ×0.5；周期第 12 天约 0.16%。
		const expLow = batchExpectationForTest(
			consts, 12,
			consts.BASE_SPERM * 0.025 * consts.SPERMICIDE_INITIAL_MULT,
			consts.DAILY_SURVIVAL * consts.SPERMICIDE_DECAY_MULT,
			1
		);
		const expHigh = batchExpectationForTest(
			consts, 12,
			consts.BASE_SPERM * 0.075,
			consts.DAILY_SURVIVAL,
			1
		);
		assert(html.indexOf(fmtPctTest(expLow) + ' ~ ' + fmtPctTest(expHigh)) !== -1,
			tag + '戴套区间按真实批次模型计算（' + fmtPctTest(expLow) + ' ~ ' + fmtPctTest(expHigh) + '）');
		assert(fmtPctTest(expLow) === '0.16%' && fmtPctTest(expHigh) === '1.8%',
			tag + '杀精套下界 0.16% 与最高上界 1.8% 符合 Overhaul 批次模型');

		// 无感™避孕套：Cheat 注册，Overhaul 动态读取其 fertilityMultiplier。
		const zf = world.setup.miscitems[ZERO_FEEL_KEY];
		assert(zf && zf.fertilityMultiplier === 0.05, tag + '无感™避孕套仍注册且可被 Overhaul 读取');
		const donor = makePerson('ZeroDonor', { parts: ['penis'], condom: ZERO_FEEL_KEY });
		world.setRandom([]);
		P.inseminated(donor, world.pc);
		assert(world.pc._pregnant === false, tag + '内射不再即时怀孕');
		const st = api.getState(world.pc);
		const total = st ? api.totalSperm(st.spermPool) : -1;
		assert(!!st && Math.abs(total - 5) < 1e-6,
			tag + 'Overhaul 精子池按无感套 ×0.05 注入 5（实际 ' + total + '）');
		assert(st && st.lastInjection && st.lastInjection.condom === ZERO_FEEL_KEY &&
			st.lastInjection.barrierMultiplier === 0.05, tag + 'Overhaul 记录无感套阻隔系数');

		const el = world.document.createElement('div');
		passageEvent(world.jQuery, world.document, el);
		const box = el.querySelector('.cot-pregcheat-roll');
		const txt = box ? box.textContent : '';
		assert(!!box, tag + '内射后显示 Cheat 兼容判定框');
		assert(txt.indexOf('CoT-PregnancyOverhaul') !== -1 && txt.indexOf('不即时判定') !== -1,
			tag + '判定框说明 Overhaul 延迟结算');
		assert(txt.indexOf('无感™避孕套') !== -1 && txt.indexOf('5.0') !== -1,
			tag + '判定框显示注入量与无感套');
		assert(txt.indexOf('骰点') === -1, tag + 'Overhaul 模式下不伪造原版骰点');

		assert(world.passages.EncounterActs.text.indexOf('_doer.condom isnot "' + ZERO_FEEL_KEY + '"') !== -1,
			tag + 'EncounterActs 的 Nature Prevails 豁免仍然生效');

		// 换日结算受孕：由 Overhaul settleDay 触发 initiate_pregnancy，Cheat 只读显示。
		P.cycle_start = function () { return 100; };
		world.V.gameday = 100;
		world.setRandom([0.05, 0.001, 0.5]);
		const prep = api.prepareCycle('PC', 100);
		assert(!!prep && prep.plannedOvulationDay === 12, tag + '准备周期：计划排卵日第 12 天');
		const settle = api.settleDay('PC', 100);
		assert(!!settle && settle.conceived === true, tag + '换日结算触发受孕');
		assert(world.pc._pregnant === true, tag + '结算后 PC 怀孕');
		const el2 = world.document.createElement('div');
		passageEvent(world.jQuery, world.document, el2);
		const txt2 = (el2.querySelector('.cot-pregcheat-roll') || { textContent: '' }).textContent;
		assert(txt2.indexOf('换日结算') !== -1 && txt2.indexOf('已受孕') !== -1,
			tag + '判定框显示换日结算受孕');
		assert(txt2.indexOf('ZeroDonor') !== -1 && txt2.indexOf('怀孕') !== -1,
			tag + '判定框显示结算供体与结果');

		// UI 共存：人物面板、NPC 面板、作弊开关各自独立、互不重复、互不覆盖。
		const body = world.document.getElementById('ui-dialog-body');
		body.innerHTML = '<div id="character-dialog">essentials</div>' +
			'<table class="options-table"><tr><td class="options-col-label">作弊开关</td><td class="options-col-content">x</td></tr></table>';
		cheat.scan();
		api.scan();
		assert(body.querySelectorAll('.cot-pregcheat-panel').length === 1, tag + 'Cheat 人物面板注入');
		assert(body.querySelectorAll('.cot-pregov-panel').length === 1, tag + 'Overhaul 人物面板注入');
		assert(body.querySelectorAll('.cot-pregcheat-toggle-row').length === 1, tag + 'Cheat 作弊开关行注入');
		assert(body.querySelectorAll('.cot-pregov-toggle-row').length === 1, tag + 'Overhaul 作弊开关行注入');
		cheat.scan(); api.scan(); cheat.scan(); api.scan();
		assert(body.querySelectorAll('.cot-pregcheat-panel').length === 1 &&
			body.querySelectorAll('.cot-pregov-panel').length === 1, tag + '重复扫描不产生重复面板');
		assert(body.querySelectorAll('.cot-pregcheat-toggle-row').length === 1 &&
			body.querySelectorAll('.cot-pregov-toggle-row').length === 1, tag + '重复扫描不产生重复开关行');

		const cheatToggle = body.querySelector('input.cot-pregcheat-toggle');
		const ovToggle = body.querySelector('input.cot-pregov-toggle');
		assert(!!cheatToggle && !!ovToggle, tag + '两套开关输入并存');
		cheatToggle.checked = false;
		cheatToggle.dispatchEvent(new world.window.Event('change', { bubbles: true }));
		assert(world.sandbox.V.optpregrolldebug === false &&
			world.sandbox.V.optpregoverhauldebug === undefined, tag + 'Cheat 开关只写自己的存档变量');
		ovToggle.checked = false;
		ovToggle.dispatchEvent(new world.window.Event('change', { bubbles: true }));
		assert(world.sandbox.V.optpregoverhauldebug === false, tag + 'Overhaul 开关写自己的存档变量');
		assert(world.sandbox.V.optpregrolldebug === false, tag + 'Overhaul 开关不覆盖 Cheat 开关变量');
		assert(body.querySelectorAll('.cot-pregcheat-panel').length === 1,
			tag + 'Overhaul 调试关闭不删除 Cheat 面板');
		assert(body.querySelectorAll('.cot-pregov-panel').length === 0,
			tag + 'Overhaul 调试关闭仅隐藏自己的面板');
		ovToggle.checked = true;
		ovToggle.dispatchEvent(new world.window.Event('change', { bubbles: true }));
		api.scan();
		assert(body.querySelectorAll('.cot-pregov-panel').length === 1 &&
			body.querySelectorAll('.cot-pregcheat-panel').length === 1, tag + 'Overhaul 调试恢复后两面板共存');

		body.className = 'view-person';
		body.innerHTML = '<div class="npc-display-container"><div class="npc-display-header">Alice</div></div>';
		world.sandbox.V.npctodisplay = makePerson('Alice', { parts: ['vagina'], fertility: 0.3 });
		cheat.scan();
		api.scan();
		assert(body.querySelectorAll('.cot-pregcheat-npc-panel').length === 1, tag + 'Cheat NPC 面板注入');
		assert(body.querySelectorAll('.cot-pregov-npc-panel').length === 1, tag + 'Overhaul NPC 面板注入');

		world.sandbox.V.cheatsenabled = false;
		cheat.scan();
		api.scan();
		assert(body.querySelectorAll('.cot-pregcheat-panel').length === 0, tag + '关闭作弊后 Cheat 面板被清理');
		assert(body.querySelectorAll('.cot-pregov-panel').length === 0, tag + '关闭作弊后 Overhaul 面板被清理');
		world.sandbox.V.cheatsenabled = true;
		cheat.scan();
		api.scan();
		assert(body.querySelectorAll('.cot-pregcheat-npc-panel').length === 1 &&
			body.querySelectorAll('.cot-pregov-npc-panel').length === 1, tag + '重新开启作弊后两套 NPC 面板恢复');

		// 切档：V 引用变化后，Overhaul 状态随 V 切换，Cheat 面板仍工作且无报错。
		const newPc = makePerson('PC', { parts: ['vagina', 'penis'], fertility: 0.3 });
		const newV = { cheatsenabled: true, gameday: 120, hour: 12, optfertility: 1, pc: newPc };
		world.fireSaveOnLoad(newV);
		world.jQuery(world.document).trigger({ type: ':passageinit', passage: { title: 'Start', tags: [] } });
		assert(api.getState('PC') == null, tag + '切档后 Overhaul 状态随 V 切换为空');
		assert(Object.keys(cheat.state.overhaulLiveReceivers).length === 0 &&
			Object.keys(cheat.state.overhaulLivePairs).length === 0,
			tag + 'Save.onLoad 切档后清空现场内射观测记录');
		const html2 = cheat.buildPanelHtml();
		assert(html2.indexOf('模型期望单次无套受孕率') !== -1, tag + '切档后 Cheat 面板读取新存档仍为模型模式');
		if (world.errorLog.length) console.error(tag + ' errorLog:', world.errorLog);
		assert(world.errorLog.length === 0, tag + '全部交互后仍无 console.error/warn');
	}

	// 英文原版（未加载 ModI18N）下的兼容界面与判定框。
	{
		const world = makeCombinedWorld(overhaulScript, 'cheat-first', { modI18N: false });
		await settleCombinedWorld(world);
		const tag = label + ' / 英文界面：';
		const api = world.window.CoTPregnancyOverhaul;
		const cheat = world.window.COTPregCheat;
		assert(cheat.state.mode === 'overhaul', tag + '仍进入 overhaul 集成模式');
		const html = cheat.buildPanelHtml();
		assert(html.indexOf('Model expected single unprotected conception chance') !== -1,
			tag + '英文人物面板使用模型标签');
		assert(html.indexOf('CoT-PregnancyOverhaul') !== -1, tag + '英文人物面板标注 Overhaul 接管');
		assert(html.indexOf('模型期望') === -1, tag + '英文人物面板不含中文模型标签');
		const donor = makePerson('ZeroDonor', { parts: ['penis'], condom: ZERO_FEEL_KEY });
		world.setRandom([]);
		world.Pregnancy.inseminated(donor, world.pc);
		const el = world.document.createElement('div');
		passageEvent(world.jQuery, world.document, el);
		const txt = (el.querySelector('.cot-pregcheat-roll') || { textContent: '' }).textContent;
		assert(txt.indexOf('Effective sperm injected') !== -1, tag + '英文判定框显示注入量');
		assert(txt.indexOf('Zero-Feel™ Condom') !== -1, tag + '英文判定框显示 Zero-Feel™ Condom');
		assert(txt.indexOf('无感') === -1, tag + '英文判定框不含中文名');
		assert(world.errorLog.length === 0, tag + '英文界面无 console.error/warn');
	}
}

/* ------------------------------------------------------------------ */
/* CoT-PregnancyOverhaul 边界回归测试                                  */
/* ------------------------------------------------------------------ */

function boxTextOf(el) {
	const box = el.querySelector('.cot-pregcheat-roll');
	return box ? box.textContent : '';
}

function seedOverhaulSettlementState(api, receiver, donorName, day) {
	const st = api.getOrCreateState(receiver);
	if (!st) return null;
	st.cycleKey = day;
	st.cycleInitDay = day;
	st.plannedOvulationDay = 12;
	st.ovulatedCycleKey = null;
	st.ovulationDay = null;
	st.cycleSuppressionKey = null;
	st.cycleSuppressed = null;
	st.ovulationPastCycleKey = null;
	st.suppressUntil = 0;
	st.hostileUntil = 0;
	st.lastSettledDay = day - 1;
	st.spermPool = [{ donor: donorName, count: 100, ageDays: 0, spermicide: false }];
	return st;
}

async function runOverhaulBoundarySuite(label, overhaulScript) {
	section('CoT-PregnancyOverhaul 边界回归：' + label);
	for (const order of ['cheat-first', 'overhaul-first']) {
		const tag = label + ' / ' + order + '：';

		/* -------- A. NPC 面板数值 / N1 文案 / 避孕标签 / m2 布尔与回退 -------- */
		{
			const world = makeCombinedWorld(overhaulScript, order, { modI18N: true });
			await settleCombinedWorld(world);
			const api = world.window.CoTPregnancyOverhaul;
			const cheat = world.window.COTPregCheat;
			const P = world.Pregnancy;

			const alice = makePerson('Alice', { parts: ['vagina'], fertility: 0.3 });
			let html = cheat.buildNpcPanelHtml(alice);
			assert(html.indexOf('今日模型期望受孕率（作为受体）：<b>20.9%</b>') !== -1,
				tag + 'NPC 面板模型受体受孕率正确');
			assert(html.indexOf('你内射 Alice（无套）：<b>20.9%</b>') !== -1,
				tag + 'NPC 面板 PC→NPC 模型概率正确');
			assert(html.indexOf('你戴避孕套时（模型估算）：<b>0.16% ~ 1.8%</b>') !== -1,
				tag + 'NPC 面板 PC 戴套区间按批次模型');
			const bob = makePerson('Bob', { parts: ['penis'], age: 23 });
			html = cheat.buildNpcPanelHtml(bob);
			assert(html.indexOf('Bob 内射你（无套）：<b>20.9%</b>（你当前周期模型受孕率 20.9%）') !== -1,
				tag + 'N1：NPC 供体文案使用当前周期模型语义');
			assert(html.indexOf('你今日受孕率') === -1, tag + 'N1：模型模式下不再出现旧“今日受孕率”文案');
			assert(html.indexOf('戴避孕套时（模型估算）：<b>0.16% ~ 1.8%</b>') !== -1,
				tag + 'NPC 供体戴套区间按批次模型');

			// 避孕标签：PC 口服药漏服 0/1/2+。
			const origPillsMissed = P.pills_missed;
			const origHasImplant = P.has_implant;
			const origHasIud = P.has_iud;
			world.pc._onPill = true;
			P.pills_missed = function () { return 0; };
			html = cheat.buildPanelHtml();
			assert(html.indexOf('口服避孕药（漏服 0 天；排卵抑制 95.0%，黏液系数 ×0.4）') !== -1,
				tag + 'PC 口服药漏服 0 天标签');
			P.pills_missed = function () { return 1; };
			html = cheat.buildPanelHtml();
			assert(html.indexOf('口服避孕药（漏服 1 天；排卵抑制 40.0%，黏液系数 ×0.667）') !== -1,
				tag + 'PC 口服药漏服 1 天标签');
			P.pills_missed = function () { return 2; };
			html = cheat.buildPanelHtml();
			assert(html.indexOf('口服避孕药（漏服 2 天，已失效）') !== -1, tag + 'PC 口服药漏服 ≥2 天失效标签');
			P.pills_missed = origPillsMissed;
			world.pc._onPill = false;

			P.has_implant = function () { return true; };
			html = cheat.buildPanelHtml();
			assert(html.indexOf('皮下埋植（排卵抑制 99.5%，黏液系数 ×0.10）') !== -1,
				tag + 'PC 皮下埋植标签');
			P.has_implant = origHasImplant;
			world.pc.iud = true;
			world.pc._iud = true;
			html = cheat.buildPanelHtml();
			assert(html.indexOf('宫内节育器（不抑制排卵；精子每日存活率 ×0.25，受精系数 ×0.002）') !== -1,
				tag + 'PC IUD 标签');
			world.pc.iud = false;
			world.pc._iud = false;

			// NPC LARC：让模拟/真实逻辑看到该 NPC 有 IUD。
			P.has_iud = function (p) {
				const nm = (typeof p === 'string') ? p : (p && p.name);
				if (nm === 'Alice') return true;
				return origHasIud.call(this, p);
			};
			html = cheat.buildNpcPanelHtml(alice);
			assert(html.indexOf('长效避孕（IUD/埋植；排卵抑制 99.5%，黏液系数 ×0.10）') !== -1,
				tag + 'NPC 长效避孕标签');
			P.has_iud = origHasIud;

			// 紧急避孕窗口。
			const st = api.getOrCreateState('PC');
			st.suppressUntil = 100;
			st.hostileUntil = 100;
			html = cheat.buildPanelHtml();
			assert(html.indexOf('紧急避孕：排卵抑制至第 100 天') !== -1, tag + '紧急避孕 suppressUntil 标签');
			assert(html.indexOf('紧急避孕：不利环境至第 100 天（×0.20）') !== -1,
				tag + '紧急避孕 hostileUntil 标签');
			st.suppressUntil = 0;
			st.hostileUntil = 0;

			// m2：is_fertile 返回布尔 false 时因子为 0 而不是 undefined。
			const origIsFertile = P.is_fertile;
			P.is_fertile = function (p, raw) {
				if (raw === true) return false;
				return origIsFertile.call(this, p, raw);
			};
			html = cheat.buildPanelHtml();
			assert(html.indexOf('供体今日生育率：<b>0%</b>') !== -1,
				tag + 'is_fertile(donor,true) 返回 false 时供体因子显示 0%');
			html = cheat.buildNpcPanelHtml(alice);
			assert(html.indexOf('你内射 Alice（无套）：<b>0%</b>') !== -1,
				tag + 'is_fertile raw 为 false 时 PC→NPC 概率为 0%');
			P.is_fertile = origIsFertile;

			// m2：Overhaul API getContraception 不可用时 pcToNpc 回退使用 pcDon × fert。
			const origGetContraception = api.getContraception;
			api.getContraception = function () { return null; };
			html = cheat.buildNpcPanelHtml(alice);
			assert(html.indexOf('你内射 Alice（无套）：<b>20.9%</b>') !== -1,
				tag + '回退公式使用 pcDon × fert（非 pcFert × fert）');
			api.getContraception = origGetContraception;
			assert(world.errorLog.length === 0, tag + '边界 A 无 console.error/warn');
		}

		/* -------- B. 判定框边界：注入失败 / 破套 / 杀精 / 多次射精 / 合并 / 多供体 -------- */
		{
			const world = makeCombinedWorld(overhaulScript, order, { modI18N: true });
			await settleCombinedWorld(world);
			const api = world.window.CoTPregnancyOverhaul;
			const cheat = world.window.COTPregCheat;
			const P = world.Pregnancy;
			P.cycle_start = function () { return 100; };
			world.V.gameday = 100;
			const render = () => {
				const el = world.document.createElement('div');
				passageEvent(world.jQuery, world.document, el);
				return el;
			};

			let donor = makePerson('Vasc', { parts: ['penis'], vasectomy: true });
			world.setRandom([]);
			P.inseminated(donor, world.pc);
			let text = boxTextOf(render());
			assert(text.indexOf('本次未注入有效精子') !== -1, tag + '注入失败（结扎）显示未注入有效精子');

			donor = makePerson('BrokenNormal', { parts: ['penis'], condom: 'cheap condom', condom_broke: true });
			P.inseminated(donor, world.pc);
			text = boxTextOf(render());
			assert(text.indexOf('已注入有效精子量：100.0（cheap condom（已破裂，不套用阻隔））') !== -1 &&
				text.indexOf('cheap condom（已破裂，不套用阻隔）') !== -1 &&
				text.indexOf('含杀精剂') === -1, tag + '普通套破套：全量进入、不套用阻隔、不标杀精');

			donor = makePerson('BrokenSperm', { parts: ['penis'], condom: 'spermicide condom', condom_broke: true });
			P.inseminated(donor, world.pc);
			text = boxTextOf(render());
			assert(text.indexOf('已注入有效精子量：50.0（spermicide condom（已破裂，不套用阻隔）；含杀精剂）') !== -1 &&
				text.indexOf('spermicide condom（已破裂，不套用阻隔）') !== -1 &&
				text.indexOf('含杀精剂') !== -1, tag + '杀精套破套：仍套用初始 ×0.5 并标含杀精剂');

			donor = makePerson('Org2', { parts: ['penis'] });
			donor.orgasms = 2;
			P.inseminated(donor, world.pc);
			text = boxTextOf(render());
			assert(text.indexOf('已注入有效精子量：75.0（多次射精 ×0.75）') !== -1 &&
				text.indexOf('多次射精 ×0.75') !== -1, tag + 'orgasms=2 衰减 ×0.75');

			donor = makePerson('Org3', { parts: ['penis'] });
			donor.orgasms = 3;
			P.inseminated(donor, world.pc);
			text = boxTextOf(render());
			assert(text.indexOf('已注入有效精子量：55.0（多次射精 ×0.55）') !== -1 &&
				text.indexOf('多次射精 ×0.55') !== -1, tag + 'orgasms=3 衰减 ×0.55');

			// 同日同供体合并。
			api._debug.resetCycleState('PC');
			const mergeDonor = makePerson('MergeDonor', { parts: ['penis'] });
			P.inseminated(mergeDonor, world.pc);
			P.inseminated(mergeDonor, world.pc);
			let st = api.getState(world.pc);
			assert(!!st && st.spermPool.length === 1 && Math.abs(api.totalSperm(st.spermPool) - 200) < 1e-6,
				tag + '同日同供体注入合并为一条（总量 200）');
			text = boxTextOf(render());
			assert(text.indexOf('受体精子池总量：200.0') !== -1, tag + '合并后判定框显示总量 200');

			// 多供体注入。
			api._debug.resetCycleState('PC');
			P.inseminated(makePerson('MultiA', { parts: ['penis'] }), world.pc);
			P.inseminated(makePerson('MultiB', { parts: ['penis'] }), world.pc);
			st = api.getState(world.pc);
			assert(!!st && st.spermPool.length === 2 && Math.abs(api.totalSperm(st.spermPool) - 200) < 1e-6,
				tag + '多供体注入保留两条精子批次（总量 200）');
			text = boxTextOf(render());
			assert(text.indexOf('已注入有效精子量：100.0') !== -1, tag + '多供体判定框渲染正常');
			assert(world.errorLog.length === 0, tag + '边界 B 无 console.error/warn');
		}

		/* -------- C. initiate_pregnancy 识别、后台过滤、PC 记录不被挤掉 -------- */
		{
			const world = makeCombinedWorld(overhaulScript, order, { modI18N: true });
			await settleCombinedWorld(world);
			const api = world.window.CoTPregnancyOverhaul;
			const cheat = world.window.COTPregCheat;
			const P = world.Pregnancy;
			P.cycle_start = function () { return 100; };
			world.V.gameday = 100;

			// 非 Overhaul 结算：直接调用 initiate_pregnancy（受体无状态/精子/卵子）→ 不误报。
			const randomWoman = makePerson('RandomWoman', { parts: ['vagina'], fertility: 0.3 });
			P.initiate_pregnancy(makePerson('RandomDonor', { parts: ['penis'] }), randomWoman);
			assert(cheat.state.pending.length === 0, tag + '非 Overhaul 结算直接 initiate_pregnancy 不误报');

			// 已怀孕调用：即使有卵子+精子状态也不误报。
			const already = makePerson('Already', { parts: ['vagina'], fertility: 0.3, pregnant: true });
			seedOverhaulSettlementState(api, already, 'ADonor', 100);
			P.initiate_pregnancy(makePerson('ADonor', { parts: ['penis'] }), already);
			assert(cheat.state.pending.length === 0, tag + '已怀孕 initiate_pregnancy 调用不误报');

			// 纯后台 NPC 换日受孕（9 名，含 API 路径）。
			for (let i = 0; i < 9; i++) {
				const bg = makePerson('BGnpc' + i, { parts: ['vagina'], fertility: 0.3 });
				seedOverhaulSettlementState(api, bg, 'BGDonor', 100);
				world.setRandom([0.001, 0.5]);
				const settled = api.settleDay(bg, 100);
				assert(settled && settled.conceived === true, tag + '后台 NPC' + i + ' 确实受孕');
			}
			assert(cheat.state.pending.length === 0, tag + '后台 NPC 换日受孕不刷判定框');

			// simulate_npc_sex 路径的后台 NPC 受孕同样过滤。
			const simNpc = makePerson('SimNpc', { parts: ['vagina'], fertility: 0.3 });
			const simDonor = makePerson('SimDonor', { parts: ['penis'] });
			world.setRandom([0.9, 0.1]);
			P.simulate_npc_sex(simNpc, simDonor);
			const simSt = api.getState(simNpc);
			assert(!!simSt && Math.abs(api.totalSperm(simSt.spermPool) - 100) < 1e-6,
				tag + 'simulate_npc_sex 写入后台 NPC 精子池');
			simSt.cycleKey = 100;
			simSt.cycleInitDay = 100;
			simSt.plannedOvulationDay = 12;
			simSt.ovulatedCycleKey = null;
			simSt.ovulationDay = null;
			simSt.cycleSuppressionKey = null;
			simSt.cycleSuppressed = null;
			simSt.ovulationPastCycleKey = null;
			simSt.suppressUntil = 0;
			simSt.hostileUntil = 0;
			simSt.lastSettledDay = 99;
			world.setRandom([0.001, 0.5]);
			const simSettled = api.settleDay(simNpc, 100);
			assert(simSettled && simSettled.conceived === true, tag + 'simulate_npc_sex 后台 NPC 换日受孕');
			assert(cheat.state.pending.length === 0, tag + 'simulate_npc_sex 后台 NPC 受孕不刷判定框');

			// 8 条现场 NPC 注入记录占满队列后，PC 自身受孕记录仍保留。
			for (let i = 0; i < 8; i++) {
				const liveNpc = makePerson('LiveNpc' + i, { parts: ['vagina'], fertility: 0.3 });
				P.inseminated(makePerson('LiveDonor' + i, { parts: ['penis'] }), liveNpc);
			}
			assert(cheat.state.pending.length === 8, tag + '8 条现场 NPC 注入记录占满队列');
			seedOverhaulSettlementState(api, world.pc, 'PCDonor', 100);
			world.setRandom([0.001, 0.5]);
			const pcSettled = api.settleDay(world.pc, 100);
			assert(pcSettled && pcSettled.conceived === true, tag + 'PC 换日结算受孕');
			assert(cheat.state.pending.length === 8, tag + '队列仍为 8，优先保留 PC 受孕记录');
			const el = world.document.createElement('div');
			passageEvent(world.jQuery, world.document, el);
			const text = boxTextOf(el);
			assert(text.indexOf('换日结算：已受孕') !== -1 && text.indexOf('PCDonor') !== -1,
				tag + 'PC 自身受孕记录未被 8 条 NPC 记录挤掉');
			assert(world.errorLog.length === 0, tag + '边界 C 无 console.error/warn');
		}

		/* -------- D. 第三方外层包装：重入守卫与避免持续套壳 -------- */
		{
			const world = makeCombinedWorld(overhaulScript, order, { modI18N: true });
			await settleCombinedWorld(world);
			const api = world.window.CoTPregnancyOverhaul;
			const cheat = world.window.COTPregCheat;
			const P = world.Pregnancy;
			P.cycle_start = function () { return 100; };
			world.V.gameday = 100;

			const innerInseminated = P.inseminated;
			const thirdInseminated = function (donor, receiver) {
				return innerInseminated.apply(this, arguments);
			};
			P.inseminated = thirdInseminated;
			assert(cheat.wrapPregnancy() === true, tag + '第三方外层包装后可重新对账');
			const wrappedInseminated = P.inseminated;
			assert(wrappedInseminated !== thirdInseminated &&
				wrappedInseminated.__cotPregCheatOverhaulObserver === true,
				tag + '外层重新套观察包装');
			cheat.scan();
			cheat.scan();
			assert(P.inseminated === wrappedInseminated, tag + '重复 scan 不会继续套壳');
			P.inseminated(makePerson('ThirdDonor', { parts: ['penis'] }), world.pc);
			assert(cheat.state.pending.length === 1, tag + '第三方外层包装下只入队一次注入');
			assert(boxTextOf((() => {
				const el = world.document.createElement('div');
				passageEvent(world.jQuery, world.document, el);
				return el;
			})()).indexOf('已注入有效精子量') !== -1, tag + '外层包装注入判定框正常');

			const innerInitiate = P.initiate_pregnancy;
			const thirdInitiate = function (donor, receiver) {
				return innerInitiate.apply(this, arguments);
			};
			P.initiate_pregnancy = thirdInitiate;
			cheat.wrapPregnancy();
			const wrappedInitiate = P.initiate_pregnancy;
			assert(wrappedInitiate !== thirdInitiate &&
				wrappedInitiate.__cotPregCheatOverhaulConceptionObserver === true,
				tag + '外层重新套 initiate 观察包装');
			cheat.scan();
			assert(P.initiate_pregnancy === wrappedInitiate, tag + '重复 scan 不继续套 initiate 壳');
			seedOverhaulSettlementState(api, world.pc, 'ThirdDonor', 100);
			world.setRandom([0.001, 0.5]);
			api.settleDay(world.pc, 100);
			assert(cheat.state.pending.length === 1, tag + '第三方外层 initiate 包装下只入队一次结算');
			const el2 = world.document.createElement('div');
			passageEvent(world.jQuery, world.document, el2);
			const rollBox = el2.querySelector('.cot-pregcheat-roll');
			assert(rollBox && rollBox.querySelectorAll('.cot-pregcheat-roll-entry').length === 1,
				tag + '第三方外层包装下只有一个受孕条目');
			assert(world.errorLog.length === 0, tag + '边界 D 无 console.error/warn');
		}

		/* -------- E. setup.Pregnancy 延迟初始化对账 -------- */
		{
			const world = makeCombinedWorld(overhaulScript, order, {
				modI18N: true,
				withoutPregnancy: true
			});
			await flush(30);
			assert(world.setup.Pregnancy === undefined, tag + 'setup.Pregnancy 初始未就绪');
			world.setup.Pregnancy = world.Pregnancy;
			world.jQuery(world.document).trigger({ type: ':storyready' });
			await flush(20);
			world.jQuery(world.document).trigger({
				type: ':passageinit',
				passage: { title: 'Start', tags: [] }
			});
			await flush(20);
			const cheat = world.window.COTPregCheat;
			const P = world.Pregnancy;
			assert(cheat.state.mode === 'overhaul', tag + '延迟就绪后收敛到 overhaul 模式');
			assert(P.__cotPregOverhaulWrapped === true, tag + '延迟就绪后 Overhaul 包装完成');
			assert(P.inseminated.__cotPregCheatOverhaulObserver === true &&
				P.initiate_pregnancy.__cotPregCheatOverhaulConceptionObserver === true,
				tag + '延迟就绪后 Cheat 观察包装完成');
			world.setRandom([]);
			P.inseminated(makePerson('DelayDonor', { parts: ['penis'] }), world.pc);
			assert(world.pc._pregnant === false && cheat.state.pending.length === 1,
				tag + '延迟就绪后内射仍走 Overhaul 延迟模型');
			assert(world.errorLog.length === 0, tag + '边界 E 无 console.error/warn');
		}
	}
}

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

	section('无 Overhaul 时保持原版模式');
	{
		const world = makeWorld({ modSource, modI18N: true });
		const cheat = world.window.COTPregCheat;
		assert(cheat.state.mode === 'vanilla', '未安装 Overhaul 时使用原版模式');
		assert(cheat.isOverhaulActive() === false, '未安装 Overhaul 时 isOverhaulActive 为 false');
	}

	section('SugarCube Engine.play 克隆 V / Save.onLoad 切档 / 回退兜底');
	{
		const world = makeWorld({ modSource, modI18N: true });
		const cheat = world.window.COTPregCheat;
		const oldV = world.sandbox.V;
		assert(world.saveOnLoadHandlers.length >= 1, 'Save.onLoad 钩子已挂载');
		world.setRandom([0.5, 0.2]);
		world.Pregnancy.inseminated(makePerson('D', { parts: ['penis'] }), world.pc);
		assert(cheat.state.pending.length === 1, '链接回调中入队判定');
		const play = world.enginePlay('AfterEncounter');
		assert(play.V !== oldV, 'Engine.play 每次克隆 V（引用变化）');
		assert(cheat.state.pending.length === 0, '判定框已在新段落渲染并消费');
		assert(!!play.content.querySelector('.cot-pregcheat-roll'), '克隆 V 跳转新段落仍渲染判定框');

		world.setRandom([0.5, 0.2]);
		world.Pregnancy.inseminated(makePerson('D2', { parts: ['penis'] }), play.V.pc);
		assert(cheat.state.pending.length === 1, 'Save 切档前存在 pending');
		const newPc = makePerson('PC', { parts: ['vagina'], fertility: 0.3 });
		const newV = { cheatsenabled: true, gameday: 150, hour: 12, optfertility: 1, pc: newPc };
		world.fireSaveOnLoad(newV);
		assert(cheat.state.pending.length === 0, 'Save.onLoad 切档清空 pending');
		const el = world.document.createElement('div');
		passageEvent(world.jQuery, world.document, el);
		assert(!el.querySelector('.cot-pregcheat-roll'), '切档后旧存档待显示判定不出现');
		world.setRandom([0.5, 0.2]);
		world.Pregnancy.inseminated(makePerson('DE1', { parts: ['penis'] }), newPc);
		world.jQuery(world.document).trigger({ type: ':storyinit' });
		assert(cheat.state.pending.length === 0, ':storyinit 清空 pending');
		world.setRandom([0.5, 0.2]);
		world.Pregnancy.inseminated(makePerson('DE2', { parts: ['penis'] }), newPc);
		world.jQuery(world.document).trigger({ type: ':enginerestart' });
		assert(cheat.state.pending.length === 0, ':enginerestart 清空 pending');
		world.setRandom([0.5, 0.2]);
		world.Pregnancy.inseminated(makePerson('D3', { parts: ['penis'] }), newPc);
		const play2 = world.enginePlay('NewSaveNext');
		assert(!!play2.content.querySelector('.cot-pregcheat-roll'), '新存档内射判定框正常显示');
		assert(cheat.state.pending.length === 0, '新存档判定框消费后 pending 为空');
	}
	{
		// 极简沙盒：没有 Save.onLoad 也没有 State.turns，普通 Engine.play 克隆 V 不应误清。
		const world = makeWorld({ modSource, modI18N: true, withSave: false, withTurns: false });
		assert(world.Save === null && world.State.turns === undefined, '极简沙盒无 Save/State.turns');
		world.setRandom([0.5, 0.2]);
		world.Pregnancy.inseminated(makePerson('D', { parts: ['penis'] }), world.pc);
		const play = world.enginePlay('NextPassage');
		assert(!!play.content.querySelector('.cot-pregcheat-roll'), '无 Save/State.turns 时克隆 V 不误清判定框');
	}
	{
		// State.turns 倒退（回档）回退：无 Save 但有 turns。
		const world = makeWorld({ modSource, modI18N: true, withSave: false, withTurns: true });
		world.enginePlay('Turn1');
		world.setRandom([0.5, 0.2]);
		world.Pregnancy.inseminated(makePerson('D', { parts: ['penis'] }), world.pc);
		assert(world.window.COTPregCheat.state.pending.length === 1, 'turns 回档前存在 pending');
		world.State.turns = 0;
		const el = world.document.createElement('div');
		passageEvent(world.jQuery, world.document, el);
		assert(world.window.COTPregCheat.state.pending.length === 0, 'State.turns 倒退时清空 pending');
	}
	{
		// 极简沙盒无 turns：gameday 倒退作为回档兜底。
		const world = makeWorld({ modSource, modI18N: true, withSave: false, withTurns: false });
		world.setRandom([0.5, 0.2]);
		world.Pregnancy.inseminated(makePerson('D', { parts: ['penis'] }), world.pc);
		world.sandbox.V = Object.assign({}, world.sandbox.V, { gameday: 90 });
		const el = world.document.createElement('div');
		passageEvent(world.jQuery, world.document, el);
		assert(world.window.COTPregCheat.state.pending.length === 0, '无 Save/turns 时 gameday 倒退清空 pending');
	}

	await runOverhaulCompatSuite('高保真模拟 Overhaul v1.0.0', OVERHAUL_MOCK_SRC);
	if (overhaulSource) {
		await runOverhaulCompatSuite('真实 Overhaul v1.0.0 源码', overhaulSource);
	}
	else {
		section('CoT-PregnancyOverhaul 兼容：真实源码');
		console.log('  skip 兄弟仓库 CoT-PregnancyOverhaul 源码不可用，已由高保真模拟器覆盖');
	}
	await runOverhaulBoundarySuite('高保真模拟 Overhaul v1.0.0', OVERHAUL_MOCK_SRC);
	if (overhaulSource) {
		await runOverhaulBoundarySuite('真实 Overhaul v1.0.0 源码', overhaulSource);
	}
	else {
		section('CoT-PregnancyOverhaul 边界回归：真实源码');
		console.log('  skip 兄弟仓库 CoT-PregnancyOverhaul 源码不可用，已由高保真模拟器覆盖');
	}

	console.log('\n' + (failures === 0 ? 'ALL PASSED' : failures + ' FAILED') + ' (' + checks + ' checks)');
	if (failures > 0) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
