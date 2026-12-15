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
		condom: opts.condom,
		condom_broke: !!opts.condom_broke,
		pregnantInfo: opts.pregnantInfo || null,
		equals(other) {
			if (other == null) return false;
			if (typeof other === 'string') return this.name === other;
			return this.name === other.name;
		},
		has_part(part) { return this._parts.indexOf(part) !== -1; },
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
		miscitems: {
			'cheap condom': { fertilityMultiplier: 0.075, breakRate: 0.04 },
			'premium condom': { fertilityMultiplier: 0.05, breakRate: 0.02 },
			'spermicide condom': { fertilityMultiplier: 0.025, breakRate: 0.02 },
			'ultra thin condom': { fertilityMultiplier: 0.05, breakRate: 0.02 }
		},
		people: {
			get_name(p) {
				if (p === 'PC' || p == null) return 'PC';
				return typeof p === 'object' ? p.name : p;
			}
		}
	};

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
	sandbox.globalThis = sandbox;
	vm.createContext(sandbox);
	vm.runInContext(opts.modSource, sandbox, { filename: 'pregnancy-cheat.js' });

	return { window, document, jQuery, setup, State, V, Pregnancy, pc, calls, setRandom, randomCallCount, sandbox };
}

const modSource = await readFile(MOD_JS, 'utf8');

function passageEvent(jQuery, document, content) {
	jQuery(document).trigger({ type: ':passagerender', content, passage: {} });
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

	console.log('\n' + (failures === 0 ? 'ALL PASSED' : failures + ' FAILED') + ' (' + checks + ' checks)');
	if (failures > 0) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
