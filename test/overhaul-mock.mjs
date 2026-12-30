/*
 * 高保真 CoT-PregnancyOverhaul 模拟器（仅测试使用，不打包）。
 * 行为对齐 CoT-PregnancyOverhaul v1.0.0 的关键接口：
 *   - 包装 setup.Pregnancy.will_become_pregnant（恒 false）、inseminated（写精子池）、
 *     fertility_today（排卵周期 + 精子池模型期望）；
 *   - 暴露 window.CoTPregnancyOverhaul 只读/调试 API 与 V.cotPregOverhaul 持久化状态；
 *   - 独立作弊开关 $optpregoverhauldebug 与 .cot-pregov-* 面板/开关 DOM。
 * 用于测试 Cheat 在两种加载顺序下与 Overhaul 的兼容性；当兄弟仓库中的真实
 * CoT-PregnancyOverhaul 源码可用时，测试还会额外直接加载真实源码验证。
 */
export const OVERHAUL_MOCK_SRC = String.raw`
;(function () {
	'use strict';
	if (window.__cotPregnancyOverhaulLoaded) return;
	window.__cotPregnancyOverhaulLoaded = true;

	var MOD_VERSION = '1.0.0-mock';
	var LOG_PREFIX = '[CoT PregnancyOverhaul mock]';
	var ROOT_KEY = 'cotPregOverhaul';
	var BASE_SPERM = 100;
	var MAX_SPERM_AGE = 5;
	var DAILY_SURVIVAL = 0.55;
	var IUD_SURVIVAL = 0.25;
	var K_BASE = 0.0055;
	var MIN_SPERM = 0.05;
	var MAX_EGG_AGE = 1;
	var EGG_VIABILITY = [1.0, 0.20];
	var EC_SUPPRESS_DAYS = 4;
	var EC_HOSTILE_DAYS = 3;
	var EC_HOSTILE_FACTOR = 0.20;
	var PILL_SUPPRESS = [0.95, 0.40, 0];
	var PILL_FACTOR = [0.40, 0.667, 1];
	var LARC_SUPPRESS = 0.995;
	var LARC_FACTOR = 0.10;
	var IUD_FACTOR = 0.002;
	var SPERMICIDE_INITIAL_MULT = 0.5;
	var SPERMICIDE_DECAY_MULT = 0.5;
	var MAX_SETTLE_DAYS = 14;
	var DEFAULT_CONDOM_MULT = 0.05;
	var OVULATION_DIST = [[11, 0.03], [12, 0.12], [13, 0.26], [14, 0.33], [15, 0.18], [16, 0.06], [17, 0.02]];

	var S = { initialized: false, wrapsOk: false, hooksInstalled: false, observer: null, scanTimer: 0, orig: null };

	function logError(e) { try { console.error(LOG_PREFIX, e); } catch (ignore) {} }
	function safeCall(fn, fallback) { try { return fn(); } catch (e) { logError(e); return fallback; } }
	function getV() { try { return (typeof V !== 'undefined') ? V : null; } catch (e) { return null; } }
	function getP() { try { return (typeof setup !== 'undefined' && setup && setup.Pregnancy) ? setup.Pregnancy : null; } catch (e) { return null; } }
	function num(x, fb) { return (typeof x === 'number' && isFinite(x)) ? x : fb; }
	function setStoryVar(key, value) {
		try {
			if (typeof State !== 'undefined' && State && typeof State.setVar === 'function') {
				State.setVar('$' + key, value);
				var vv = getV();
				if (vv && vv[key] === undefined) vv[key] = value;
				return true;
			}
		} catch (e) {}
		var v = getV();
		if (!v) return false;
		v[key] = value;
		return true;
	}
	function rand01() {
		try {
			if (typeof State !== 'undefined' && State && typeof State.random === 'function') {
				var r = State.random();
				if (typeof r === 'number' && isFinite(r)) return r;
			}
		} catch (e) {}
		return Math.random();
	}
	function fmtPct(x) {
		if (typeof x !== 'number' || !isFinite(x)) return '—';
		var p = x * 100;
		if (p <= 0) return '0%';
		if (p < 0.01) return '<0.01%';
		if (p < 1) return p.toFixed(2) + '%';
		return p.toFixed(1) + '%';
	}
	function esc(s) {
		return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) {
			return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
		});
	}
	function hasModI18N() {
		try { if (window.modI18N) return true; } catch (ignore) {}
		try {
			var manager = window.modSC2DataManager;
			var loader = (manager && typeof manager.getModLoader === 'function') ? manager.getModLoader() : null;
			if (loader) {
				if (typeof loader.getModByNameOne === 'function' && loader.getModByNameOne('ModI18N')) return true;
				if (typeof loader.getModZip === 'function' && loader.getModZip('ModI18N')) return true;
			}
		} catch (ignore2) {}
		return false;
	}
	function isChinese() { return hasModI18N(); }
	function L(zh, en) { return isChinese() ? zh : en; }
	function cheatsOn() { var v = getV(); return !!(v && v.cheatsenabled === true); }
	function debugToggleOn() {
		var v = getV();
		if (!v) return false;
		var flag = v.optpregoverhauldebug;
		return (flag === undefined) ? true : !!flag;
	}
	function shouldShowDebug() { return cheatsOn() && debugToggleOn(); }
	function pregContentOn() {
		try {
			return (typeof setup !== 'undefined' && setup && typeof setup.kinkcontent_has === 'function')
				? !!setup.kinkcontent_has('pregnancy') : false;
		} catch (e) { return false; }
	}
	function canonicalName(npc) {
		if (npc == null) return null;
		var v = getV();
		try {
			if (v && v.pc && typeof v.pc.equals === 'function' && v.pc.equals(npc)) return 'PC';
		} catch (ignore) {}
		if (typeof npc === 'string') {
			if (npc === 'PC') return 'PC';
			var n = null;
			try {
				if (typeof setup !== 'undefined' && setup && setup.people && typeof setup.people.get_name === 'function') {
					n = setup.people.get_name(npc);
				}
			} catch (ignore2) {}
			return (typeof n === 'string' && n) ? n : npc;
		}
		var n2 = null;
		try {
			if (typeof setup !== 'undefined' && setup && setup.people && typeof setup.people.get_name === 'function') {
				n2 = setup.people.get_name(npc);
			}
		} catch (ignore3) {}
		if (typeof n2 === 'string' && n2) return n2;
		if (npc && npc.person) return String(npc.person);
		if (npc && npc.name) return String(npc.name);
		return null;
	}
	function refFor(key) {
		var v = getV();
		if (key === 'PC' && v && v.pc) return v.pc;
		return key;
	}
	function currentOpenDay(v) {
		v = v || getV();
		if (!v) return 0;
		var g = num(v.gameday, 1);
		var hour = num(v.hour, 12);
		return g - (hour < 6 ? 1 : 0);
	}
	function ensureRoot() {
		var v = getV();
		if (!v) return null;
		var existing = v[ROOT_KEY];
		if (existing && typeof existing === 'object' && !Array.isArray(existing)) {
			if (!existing.states || typeof existing.states !== 'object' || Array.isArray(existing.states)) existing.states = {};
			return existing;
		}
		var root = { version: 1, lastSettledDay: null, states: {}, lastSettlement: null };
		if (!setStoryVar(ROOT_KEY, root)) v[ROOT_KEY] = root;
		return v[ROOT_KEY] || root;
	}
	function createState(v) {
		return {
			cycleKey: null, cycleInitDay: null, plannedOvulationDay: null, ovulatedCycleKey: null,
			ovulationDay: null, cycleSuppressionKey: null, cycleSuppressed: null, ovulationPastCycleKey: null,
			spermPool: [], suppressUntil: 0, hostileUntil: 0, lastEcDay: null,
			lastSettledDay: currentOpenDay(v) - 1, lastSettle: null
		};
	}
	function normalizeState(st) {
		if (!st || typeof st !== 'object') return st;
		if (!Array.isArray(st.spermPool)) st.spermPool = [];
		var kept = [];
		for (var i = 0; i < st.spermPool.length; i++) {
			var e = st.spermPool[i];
			if (!e || typeof e !== 'object') continue;
			if (!e.donor || num(e.count, 0) < MIN_SPERM || num(e.ageDays, 0) > MAX_SPERM_AGE) continue;
			kept.push(e);
		}
		st.spermPool = kept;
		if (typeof st.suppressUntil !== 'number' || !isFinite(st.suppressUntil)) st.suppressUntil = 0;
		if (typeof st.hostileUntil !== 'number' || !isFinite(st.hostileUntil)) st.hostileUntil = 0;
		return st;
	}
	function ensureState(name) {
		var v = getV();
		if (!v) return null;
		var key = canonicalName(name);
		if (!key) return null;
		var root = ensureRoot();
		if (!root) return null;
		var st = root.states[key];
		if (!st || typeof st !== 'object' || Array.isArray(st)) {
			st = createState(v);
			root.states[key] = st;
		} else normalizeState(st);
		return st;
	}
	function peekState(name) {
		var v = getV();
		if (!v) return null;
		var key = canonicalName(name);
		if (!key) return null;
		var root = v[ROOT_KEY];
		if (!root || typeof root !== 'object' || !root.states || typeof root.states !== 'object') return null;
		var st = root.states[key];
		return (st && typeof st === 'object' && !Array.isArray(st)) ? st : null;
	}
	function cycleAnchorFor(name, day) {
		var P = getP();
		var d = num(day, num(getV() && getV().gameday, 1));
		var start = safeCall(function () { return P.cycle_start(name); }, 1);
		if (typeof start !== 'number' || !isFinite(start)) start = 1;
		var off = (((d - start) % 28) + 28) % 28;
		return d - off;
	}
	function cycleDayFor(name, day) {
		var P = getP();
		var d = num(day, num(getV() && getV().gameday, 1));
		var c = safeCall(function () { return P.cycle_day(name, d); }, null);
		if (typeof c === 'number' && isFinite(c)) return c;
		var start = safeCall(function () { return P.cycle_start(name); }, 1);
		return ((((d - start) % 28) + 28) % 28) + 1;
	}
	function samplePlannedOvulationDay() {
		var u = rand01();
		var acc = 0;
		for (var i = 0; i < OVULATION_DIST.length; i++) {
			acc += OVULATION_DIST[i][1];
			if (u < acc) return OVULATION_DIST[i][0];
		}
		return OVULATION_DIST[OVULATION_DIST.length - 1][0];
	}
	function ensureCycleForDay(name, st, day) {
		var anchor = cycleAnchorFor(name, day);
		if (st.cycleKey !== anchor) {
			st.cycleKey = anchor;
			st.cycleInitDay = Math.floor(day);
			st.plannedOvulationDay = samplePlannedOvulationDay();
			st.ovulatedCycleKey = null;
			st.cycleSuppressionKey = null;
			st.cycleSuppressed = null;
			st.ovulationPastCycleKey = null;
		} else if (typeof st.cycleInitDay !== 'number' || !isFinite(st.cycleInitDay)) {
			st.cycleInitDay = Math.floor(day);
		}
		return anchor;
	}
	function getContraception(name, day) {
		var res = { methods: [], pSuppress: 0, factor: 1, residual: 1, iudDecay: false };
		var P = getP();
		if (!P || !name) return res;
		var key = canonicalName(name);
		var isPC = (key === 'PC');
		var ref = refFor(key);
		var v = getV();
		var noSup = 1;
		var factor = 1;
		var onPill = safeCall(function () { return P.on_birth_control(ref); }, false);
		if (onPill) {
			var missed;
			if (isPC) missed = safeCall(function () { return P.pills_missed(); }, 2);
			else {
				var compliant = safeCall(function () { return P.remembered_birth_control(ref); }, false);
				missed = compliant ? 0 : 1;
			}
			missed = num(missed, 2);
			var idx = missed <= 0 ? 0 : (missed === 1 ? 1 : 2);
			res.methods.push({ type: 'pill', missed: missed, pSuppress: PILL_SUPPRESS[idx], factor: PILL_FACTOR[idx] });
			noSup *= (1 - PILL_SUPPRESS[idx]);
			factor *= PILL_FACTOR[idx];
		}
		if (isPC) {
			var implant = safeCall(function () { return P.has_implant(ref); }, false);
			if (implant) {
				res.methods.push({ type: 'implant', pSuppress: LARC_SUPPRESS, factor: LARC_FACTOR });
				noSup *= (1 - LARC_SUPPRESS);
				factor *= LARC_FACTOR;
			} else if (v && v.pc && v.pc.iud) {
				res.methods.push({ type: 'iud', pSuppress: 0, factor: IUD_FACTOR, decay: IUD_SURVIVAL });
				factor *= IUD_FACTOR;
				res.iudDecay = true;
			}
		} else {
			var hasIud = safeCall(function () { return P.has_iud(ref); }, false);
			if (hasIud) {
				res.methods.push({ type: 'larc', pSuppress: LARC_SUPPRESS, factor: LARC_FACTOR });
				noSup *= (1 - LARC_SUPPRESS);
				factor *= LARC_FACTOR;
			}
		}
		res.pSuppress = 1 - noSup;
		res.factor = factor;
		res.residual = (1 - res.pSuppress) * factor;
		return res;
	}
	function isHostileActive(name, day) {
		var st = peekState(name);
		return !!(st && typeof st.hostileUntil === 'number' && st.hostileUntil >= day);
	}
	function expectedCycleProbability(cycleDay, survival, efficiency) {
		var cday = num(cycleDay, 0);
		var surv = (typeof survival === 'number' && isFinite(survival)) ? survival : DAILY_SURVIVAL;
		var eff = (typeof efficiency === 'number' && isFinite(efficiency)) ? efficiency : 1;
		var total = 0;
		for (var i = 0; i < OVULATION_DIST.length; i++) {
			var O = OVULATION_DIST[i][0];
			var prob = OVULATION_DIST[i][1];
			var survNo = 1;
			for (var eggOffset = 0; eggOffset <= MAX_EGG_AGE; eggOffset++) {
				var eggDay = O + eggOffset;
				var age = eggDay - cday;
				if (age < 0 || age > MAX_SPERM_AGE) continue;
				var spermCount = BASE_SPERM * Math.pow(surv, age);
				if (spermCount < MIN_SPERM) continue;
				var viability = EGG_VIABILITY[eggOffset] || 0;
				survNo *= Math.exp(-K_BASE * viability * eff * spermCount);
			}
			total += prob * (1 - survNo);
		}
		return total;
	}
	function computeFertilityToday(npc, day, raw, origFertility) {
		var v = getV();
		if (!v) return 0;
		if (v.optfertility == undefined) v.optfertility = 1;
		var d = num(day, num(v.gameday, 1));
		var rw = !!raw;
		var P = getP();
		if (!P) return 0;
		var key = canonicalName(npc);
		var ref = refFor(key);
		if (!safeCall(function () { return P.is_fertile(ref, rw); }, false)) return 0;
		var canGet = !!safeCall(function () { return P.can_get_pregnant(ref); }, false);
		if (!canGet) {
			if (typeof origFertility === 'function') return origFertility.call(P, npc, d, rw);
			if (safeCall(function () { return P.has_vasectomy(ref); }, false)) return 0;
			return safeCall(function () { return P.is_fertile(ref); }, 0);
		}
		var cday = cycleDayFor(key, d);
		if (rw) return expectedCycleProbability(cday, DAILY_SURVIVAL, 1);
		var ageFert = safeCall(function () { return P.is_fertile(ref); }, 0);
		if (!ageFert) return 0;
		var contra = getContraception(key, d);
		var opt = num(v.optfertility, 1);
		var eff = ageFert * opt * contra.factor;
		var survival = contra.iudDecay ? IUD_SURVIVAL : DAILY_SURVIVAL;
		var base = expectedCycleProbability(cday, survival, eff);
		var hostile = isHostileActive(key, d) ? EC_HOSTILE_FACTOR : 1;
		return (1 - contra.pSuppress) * hostile * base;
	}
	function ejaculationMultiplier(orgasms) {
		var n = num(orgasms, 1);
		if (n <= 1) return 1;
		if (n === 2) return 0.75;
		return 0.55;
	}
	function isSpermicideCondom(key, info) {
		if (info && typeof info === 'object') {
			if (info.spermicide === true || info.spermicidal === true ||
				info.spermicideCoating === true || info.hasSpermicide === true ||
				info['spermicide coating'] === true) return true;
			if (typeof info.coating === 'string' && info.coating.toLowerCase().indexOf('spermicide') !== -1) return true;
		}
		return typeof key === 'string' && key.toLowerCase().indexOf('spermicide') !== -1;
	}
	function totalSperm(pool) {
		var total = 0;
		if (!Array.isArray(pool)) return 0;
		for (var i = 0; i < pool.length; i++) {
			var c = pool[i] && pool[i].count;
			if (typeof c === 'number' && isFinite(c) && c > 0) total += c;
		}
		return total;
	}
	function addSperm(donor, receiver, options) {
		var v = getV();
		if (!v) return { injected: false, amount: 0, reason: 'no-story-vars' };
		var P = getP();
		if (!P) return { injected: false, amount: 0, reason: 'no-pregnancy-module' };
		if (!pregContentOn()) return { injected: false, amount: 0, reason: 'pregnancy-content-off' };
		var receiverName = canonicalName(receiver);
		var donorName = canonicalName(donor);
		if (!receiverName || !donorName) return { injected: false, amount: 0, reason: 'unknown-person' };
		var receiverRef = (receiver && typeof receiver === 'object') ? receiver : receiverName;
		var donorRef = (donor && typeof donor === 'object') ? donor : donorName;
		if (!safeCall(function () { return P.can_get_pregnant(receiverRef); }, false)) return { injected: false, amount: 0, reason: 'receiver-cannot-get-pregnant' };
		if (safeCall(function () { return P.is_pregnant(receiverRef); }, false)) return { injected: false, amount: 0, reason: 'receiver-pregnant' };
		if (!safeCall(function () { return P.is_fertile(receiverRef); }, 0)) return { injected: false, amount: 0, reason: 'receiver-infertile' };
		var donorFert = safeCall(function () { return P.is_fertile(donorRef, true); }, 0);
		if (!donorFert) return { injected: false, amount: 0, reason: 'donor-infertile' };
		if (safeCall(function () { return P.has_vasectomy(donorRef); }, false)) return { injected: false, amount: 0, reason: 'donor-vasectomy' };
		var condomKey = null;
		var condomBroken = false;
		if (donor && typeof donor === 'object') {
			condomBroken = !!donor.condom_broke;
			if (typeof donor.condom === 'string' && donor.condom) condomKey = donor.condom;
		}
		var barrierMult = 1;
		var spermicide = false;
		if (condomKey) {
			var condomInfo = safeCall(function () {
				return (typeof setup !== 'undefined' && setup && setup.miscitems) ? setup.miscitems[condomKey] : null;
			}, null);
			spermicide = isSpermicideCondom(condomKey, condomInfo);
			if (!condomBroken) {
				if (condomInfo && typeof condomInfo.fertilityMultiplier === 'number' && isFinite(condomInfo.fertilityMultiplier) && condomInfo.fertilityMultiplier >= 0 && condomInfo.fertilityMultiplier <= 1) {
					barrierMult = condomInfo.fertilityMultiplier;
				} else barrierMult = DEFAULT_CONDOM_MULT;
			}
		}
		var ejacMult = 1;
		if (donor && typeof donor === 'object' && typeof donor.orgasms === 'number' && donor.orgasms > 0) {
			ejacMult = ejaculationMultiplier(donor.orgasms);
		}
		var amount = BASE_SPERM * donorFert * barrierMult * (spermicide ? SPERMICIDE_INITIAL_MULT : 1) * ejacMult;
		if (!(amount > 0)) return { injected: false, amount: 0, reason: 'zero-sperm' };
		if (amount < MIN_SPERM) return { injected: false, amount: amount, reason: 'below-threshold' };
		var st = ensureState(receiverName);
		if (!st) return { injected: false, amount: 0, reason: 'no-state' };
		var merged = false;
		for (var i = 0; i < st.spermPool.length; i++) {
			var e = st.spermPool[i];
			if (e.donor === donorName && e.ageDays === 0 && !!e.spermicide === !!spermicide) {
				e.count += amount;
				merged = true;
				break;
			}
		}
		if (!merged) st.spermPool.push({ donor: donorName, count: amount, ageDays: 0, spermicide: !!spermicide });
		st.lastInjection = {
			day: num(v.gameday, 0), donor: donorName, amount: amount, ejaculationMultiplier: ejacMult,
			barrierMultiplier: barrierMult, spermicide: !!spermicide, condom: condomKey || null, condomBroken: condomBroken
		};
		return { injected: true, amount: amount, donor: donorName, receiver: receiverName, merged: merged };
	}
	function safeCanGetPregnant(name) {
		var P = getP();
		if (!P) return false;
		try { return !!P.can_get_pregnant(refFor(canonicalName(name))); } catch (e) { return false; }
	}
	function safeIsPregnant(name) {
		var P = getP();
		if (!P) return false;
		try { return !!P.is_pregnant(refFor(canonicalName(name))); } catch (e) { return false; }
	}
	function pickWeightedDonor(pool) {
		if (!Array.isArray(pool) || pool.length === 0) return null;
		var weights = {};
		var order = [];
		for (var i = 0; i < pool.length; i++) {
			var e = pool[i];
			if (!e || !e.donor || !(e.count > 0)) continue;
			if (!Object.prototype.hasOwnProperty.call(weights, e.donor)) { weights[e.donor] = 0; order.push(e.donor); }
			weights[e.donor] += e.count;
		}
		if (!order.length) return null;
		var total = 0;
		for (var j = 0; j < order.length; j++) total += weights[order[j]];
		if (!(total > 0)) return order[0];
		var target = rand01() * total;
		var acc = 0;
		for (var k = 0; k < order.length; k++) {
			acc += weights[order[k]];
			if (target < acc) return order[k];
		}
		return order[order.length - 1];
	}
	function isOvulationSuppressed(name, st, anchor, contra, day) {
		if (typeof st.suppressUntil === 'number' && st.suppressUntil >= day) return true;
		if (st.cycleSuppressionKey === anchor && typeof st.cycleSuppressed === 'boolean') return st.cycleSuppressed;
		var p = contra && typeof contra.pSuppress === 'number' ? contra.pSuppress : 0;
		var suppressed;
		if (p <= 0) suppressed = false;
		else if (p >= 1) suppressed = true;
		else suppressed = rand01() < p;
		st.cycleSuppressionKey = anchor;
		st.cycleSuppressed = suppressed;
		return suppressed;
	}
	function decaySpermPool(name, st, day) {
		var contra = getContraception(name, day);
		var survival = contra.iudDecay ? IUD_SURVIVAL : DAILY_SURVIVAL;
		if (typeof st.hostileUntil === 'number' && st.hostileUntil >= day) survival *= EC_HOSTILE_FACTOR;
		var kept = [];
		for (var i = 0; i < st.spermPool.length; i++) {
			var e = st.spermPool[i];
		var s = survival * (e.spermicide ? SPERMICIDE_DECAY_MULT : 1);
			e.count = e.count * s;
			e.ageDays = (e.ageDays || 0) + 1;
			if (e.ageDays <= MAX_SPERM_AGE && e.count >= MIN_SPERM) kept.push(e);
		}
		st.spermPool = kept;
	}
	function callInitiatePregnancy(donorName, receiverName) {
		var v = getV();
		var P = getP();
		if (!v || !P) return null;
		var receiverArg = (receiverName === 'PC') ? v.pc : receiverName;
		var donorArg = (donorName === 'PC') ? 'PC' : donorName;
		return P.initiate_pregnancy(donorArg, receiverArg);
	}
	function settleOneDay(name, st, day, v) {
		var settle = {
			day: day, cycleDay: null, plannedOvulationDay: st.plannedOvulationDay, ovulation: false,
			eggActive: false, eggAge: null, eggViability: 0, pregnant: false, probability: 0,
			spermTotalBefore: totalSperm(st.spermPool), spermTotalAfter: null, conceived: false, donor: null
		};
		if (safeIsPregnant(name)) {
			settle.pregnant = true;
			settle.spermTotalAfter = totalSperm(st.spermPool);
			st.lastSettle = settle;
			return settle;
		}
		var anchor = ensureCycleForDay(name, st, day);
		var cday = cycleDayFor(name, day);
		settle.cycleDay = cday;
		settle.plannedOvulationDay = st.plannedOvulationDay;
		var alreadyOvulated = (st.ovulatedCycleKey === anchor);
		var eggActive = false;
		var eggAge = null;
		var eggViability = 0;
		if (!alreadyOvulated && st.plannedOvulationDay === cday) {
			var contra = getContraception(name, day);
			if (!isOvulationSuppressed(name, st, anchor, contra, day)) {
				st.ovulatedCycleKey = anchor;
				st.ovulationDay = day;
				eggActive = true;
				eggAge = 0;
				eggViability = EGG_VIABILITY[0];
				settle.ovulation = true;
			}
		}
		if (!eggActive && typeof st.ovulationDay === 'number' && isFinite(st.ovulationDay) &&
			day > st.ovulationDay && (day - st.ovulationDay) <= MAX_EGG_AGE) {
			eggActive = true;
			eggAge = Math.floor(day - st.ovulationDay);
			eggViability = EGG_VIABILITY[eggAge] || 0;
		}
		settle.eggActive = eggActive;
		settle.eggAge = eggAge;
		settle.eggViability = eggViability;
		if (eggActive && st.spermPool.length > 0) {
			var total = totalSperm(st.spermPool);
			if (total > 0) {
				var P = getP();
				var ref = refFor(name);
				var ageFert = safeCall(function () { return P.is_fertile(ref); }, 0);
				var opt = num(v.optfertility, 1);
				var contra2 = getContraception(name, day);
				var hostile = (typeof st.hostileUntil === 'number' && st.hostileUntil >= day);
				var kEff = K_BASE * eggViability * ageFert * opt * contra2.factor * (hostile ? EC_HOSTILE_FACTOR : 1);
				var prob = (kEff > 0) ? (1 - Math.exp(-kEff * total)) : 0;
				settle.probability = prob;
				if (prob > 0 && rand01() < prob) {
					var winner = pickWeightedDonor(st.spermPool);
					if (winner) {
						try { callInitiatePregnancy(winner, name); } catch (e) { logError(e); }
						st.spermPool = [];
						settle.conceived = true;
						settle.donor = winner;
						settle.spermTotalAfter = 0;
						st.lastSettle = settle;
						return settle;
					}
				}
			}
		}
		decaySpermPool(name, st, day);
		settle.spermTotalAfter = totalSperm(st.spermPool);
		st.lastSettle = settle;
		return settle;
	}
	function mark(fn, tag) {
		try { fn.__cotPregOverhaul = tag || true; } catch (ignore) {}
		return fn;
	}
	function installWraps() {
		var P = getP();
		if (!P) return false;
		if (P.__cotPregOverhaulWrapped) return true;
		if (typeof P.inseminated !== 'function' || typeof P.will_become_pregnant !== 'function') return false;
		S.orig = {
			will: P.will_become_pregnant,
			inseminated: P.inseminated,
			fertility: P.fertility_today,
			daily: P.daily_tick,
			simulate: P.simulate_npc_sex
		};
		if (typeof S.orig.daily === 'function') {
			P.daily_tick = mark(function () {
				var ret = S.orig.daily.apply(this, arguments);
				try { runDailySettlement(); } catch (e) { logError(e); }
				return ret;
			}, 'daily_tick');
		}
		P.will_become_pregnant = mark(function () { return false; }, 'will_become_pregnant');
		P.inseminated = mark(function (donor, receiver) {
			try { addSperm(donor, receiver, { source: 'inseminated' }); } catch (e) { logError(e); }
			return undefined;
		}, 'inseminated');
		P.simulate_npc_sex = mark(function (npc1, npc2) {
			try {
				var PN = this;
				var donor, receiver;
				if (PN.can_get_pregnant(npc1) && !PN.can_get_pregnant(npc2)) {
					donor = npc2; receiver = npc1;
				} else if (PN.can_get_pregnant(npc2) && !PN.can_get_pregnant(npc1)) {
					donor = npc1; receiver = npc2;
				} else if (PN.mpreg && setup.people && typeof setup.people.has_part === 'function' &&
					setup.people.has_part(npc1, 'penis') && PN.can_get_pregnant(npc2)) {
					donor = npc1; receiver = npc2;
				} else return;
				if (!PN.is_fertile(donor) || !PN.is_fertile(receiver)) return;
				var trying = PN.wants_pregnancy(donor, receiver) && PN.wants_pregnancy(receiver, donor);
				if (!trying) {
					var condomchance = (PN.carries_condom(donor) || PN.carries_condom(receiver)) ? 0.95 : 0.8;
					var condom = rand01() < condomchance;
					if (condom && rand01() > 0.02) return;
					else if (!condom && rand01() > 0.2) return;
				}
				if (typeof PN.register_creampie_given === 'function') PN.register_creampie_given(donor, receiver);
				if (typeof PN.register_creampie_taken === 'function') PN.register_creampie_taken(receiver, donor);
				addSperm(donor, receiver, { source: 'simulate_npc_sex', simulated: true });
			} catch (e) { logError(e); }
			return undefined;
		}, 'simulate_npc_sex');
		P.fertility_today = mark(function (npc, day, raw) {
			try { return computeFertilityToday(npc, day, !!raw, S.orig && S.orig.fertility); }
			catch (e) {
				logError(e);
				try { if (S.orig && typeof S.orig.fertility === 'function') return S.orig.fertility.call(this, npc, day, raw); }
				catch (e2) { logError(e2); }
				return 0;
			}
		}, 'fertility_today');
		P.__cotPregOverhaulWrapped = true;
		return true;
	}
	function buildPanelHtml(target, isNpc) {
		if (!shouldShowDebug()) return '';
		var key = canonicalName(target);
		if (!key) return '';
		var title = isNpc ? (L('生理状态 · ', 'Physiology · ') + esc(key)) : L('生理状态', 'Physiology');
		var html = '<div class="cot-pregov-panel' + (isNpc ? ' cot-pregov-npc-panel' : '') + '" id="' +
			(isNpc ? 'cot-pregov-npc-panel' : 'cot-pregov-panel') + '">';
		html += '<div class="cot-pregov-title">' + title + ' <span class="cot-pregov-badge">' + L('作弊', 'Cheat') + '</span></div>';
		html += '<div class="cot-pregov-row">' + L('模拟记录：', 'Simulation record: ') + esc(key) + '</div>';
		html += '<div class="cot-pregov-hint">' + L('仅作弊模式可见；展示本 Mod 的模拟状态，可能剧透隐藏的生理信息。',
			"Visible only in cheat mode; shows this mod's simulated state and may spoil hidden physiological info.") + '</div></div>';
		return html;
	}
	function appendHtml(container, html) {
		if (!container || !html || typeof document === 'undefined') return;
		var holder = document.createElement('div');
		holder.innerHTML = html;
		while (holder.firstChild) container.appendChild(holder.firstChild);
	}
	function removePanelsIn(container) {
		if (!container || typeof container.querySelectorAll !== 'function') return;
		var nodes = container.querySelectorAll('.cot-pregov-panel');
		for (var i = nodes.length - 1; i >= 0; i--) {
			if (nodes[i] && nodes[i].parentNode) nodes[i].parentNode.removeChild(nodes[i]);
		}
	}
	function injectCharacterPanel(root) {
		if (!root || typeof root.querySelector !== 'function') return;
		var host = root.querySelector('#character-dialog');
		if (!host) return;
		if (!shouldShowDebug()) { removePanelsIn(host); return; }
		if (host.querySelector('.cot-pregov-panel')) return;
		var html = buildPanelHtml('PC', false);
		if (!html) return;
		appendHtml(host, html);
	}
	function injectNpcPanel(root) {
		if (!root) return;
		var body = null;
		try { body = (typeof document !== 'undefined') ? document.getElementById('ui-dialog-body') : null; } catch (ignore) {}
		if (!body && typeof root.querySelector === 'function') body = root.querySelector('#ui-dialog-body');
		if (!body || !body.classList || !body.classList.contains('view-person')) return;
		if (!shouldShowDebug()) { removePanelsIn(body); return; }
		if (body.querySelector('.cot-pregov-npc-panel')) return;
		var v = getV();
		if (!v || v.npctodisplay == null) return;
		var html = buildPanelHtml(v.npctodisplay, true);
		if (!html) return;
		var container = body.querySelector('.npc-display-container') || body;
		appendHtml(container, html);
	}
	function onToggleChange(ev) {
		try {
			var checked = !!(ev && ev.target && ev.target.checked);
			if (typeof State !== 'undefined' && State && typeof State.setVar === 'function') State.setVar('$optpregoverhauldebug', checked);
			else { var v = getV(); if (v) v.optpregoverhauldebug = checked; }
		} catch (e) { logError(e); }
		try { scan(); } catch (e2) { logError(e2); }
	}
	function buildToggleRow() {
		if (typeof document === 'undefined') return null;
		var row = document.createElement('tr');
		row.className = 'cot-pregov-toggle-row';
		var labelCell = document.createElement('td');
		labelCell.className = 'options-col-label';
		labelCell.textContent = L('怀孕机制调试', 'Pregnancy Overhaul Debug');
		var contentCell = document.createElement('td');
		contentCell.className = 'options-col-content';
		contentCell.style.textAlign = 'left';
		var label = document.createElement('label');
		var input = document.createElement('input');
		input.type = 'checkbox';
		input.className = 'cot-pregov-toggle';
		input.checked = debugToggleOn();
		input.addEventListener('change', onToggleChange);
		label.appendChild(input);
		label.appendChild(document.createTextNode(L(' 显示怀孕机制状态面板（周期 / 精子池 / 避孕）', ' Show pregnancy mechanics panel (cycle / sperm pool / contraception)')));
		var br = document.createElement('br');
		var hint = document.createElement('span');
		hint.className = 'cot-pregov-hint';
		hint.textContent = L('默认开启；仅在开启作弊时显示，关闭后隐藏隐藏的生理状态。', 'Enabled by default; only effective while cheats are enabled, and hides hidden physiological state when off.');
		contentCell.appendChild(label);
		contentCell.appendChild(br);
		contentCell.appendChild(hint);
		row.appendChild(labelCell);
		row.appendChild(contentCell);
		return row;
	}
	function injectCheatToggle(root) {
		if (!root || typeof root.querySelectorAll !== 'function') return;
		var labels = root.querySelectorAll('.options-col-label');
		var anchor = null;
		for (var i = 0; i < labels.length; i++) {
			var text = (labels[i].textContent || '').trim();
			if (text === 'Cheat Toggles' || text === '作弊开关') { anchor = labels[i]; break; }
		}
		if (!anchor) return;
		var table = anchor.closest ? anchor.closest('table') : null;
		if (!table) return;
		if (table.querySelector('.cot-pregov-toggle-row')) return;
		var row = buildToggleRow();
		if (!row) return;
		var tr = anchor.closest ? anchor.closest('tr') : null;
		if (tr && tr.parentNode === table) table.insertBefore(row, tr.nextSibling);
		else table.appendChild(row);
	}
	function scan() {
		var doc = (typeof document !== 'undefined') ? document : null;
		if (!doc) return;
		var root = doc.getElementById('ui-dialog') || doc.body;
		if (!root) return;
		if (!cheatsOn()) { removePanelsIn(root); return; }
		safeCall(function () { injectCheatToggle(root); });
		if (!shouldShowDebug()) { removePanelsIn(root); return; }
		safeCall(function () { injectCharacterPanel(root); });
		safeCall(function () { injectNpcPanel(root); });
	}
	function scheduleScan() {
		if (S.scanTimer) return;
		S.scanTimer = setTimeout(function () {
			S.scanTimer = 0;
			safeCall(scan);
		}, 25);
	}
	function installObserver() {
		if (S.observer || typeof MutationObserver === 'undefined' || typeof document === 'undefined') return;
		var root = document.getElementById('ui-dialog') || document.body;
		if (!root) return;
		S.observer = new MutationObserver(scheduleScan);
		S.observer.observe(root, { childList: true, subtree: true });
	}
	function installUiHooks() {
		if (S.hooksInstalled) return;
		var jq = null;
		try { jq = window.jQuery; } catch (ignore) {}
		if (!jq || typeof document === 'undefined') return;
		S.hooksInstalled = true;
		try { jq(document).on(':passagerender', scheduleScan); } catch (e) { logError(e); }
		try { jq(document).on(':passagedisplay', scheduleScan); } catch (e2) { logError(e2); }
		try { jq(document).on(':storyready', function () { safeCall(scan); }); } catch (e3) { logError(e3); }
	}
	function init() {
		if (S.initialized) return true;
		if (typeof setup === 'undefined' || !setup || !setup.Pregnancy) return false;
		S.initialized = true;
		S.wrapsOk = safeCall(installWraps, false);
		safeCall(installObserver);
		safeCall(installUiHooks);
		safeCall(scan);
		return true;
	}
	function settleEntity(name, st, targetDay, v) {
		if (typeof st.lastSettledDay !== 'number') st.lastSettledDay = targetDay - 1;
		var gap = targetDay - st.lastSettledDay;
		if (gap <= 0) return;
		for (var day = st.lastSettledDay + 1; day <= targetDay; day++) {
			settleOneDay(name, st, day, v);
			st.lastSettledDay = day;
			if (safeIsPregnant(name)) { st.lastSettledDay = targetDay; break; }
		}
	}
	function runDailySettlement() {
		var v = getV();
		if (!v || !pregContentOn()) return;
		if (!getP()) return;
		if (typeof v.gameday !== 'number') return;
		var targetDay = v.gameday - 1;
		var root = ensureRoot();
		if (!root) return;
		var keys = Object.keys(root.states);
		for (var i = 0; i < keys.length; i++) {
			var key = keys[i];
			var st = root.states[key];
			if (!st || typeof st !== 'object') { delete root.states[key]; continue; }
			if (!safeCanGetPregnant(key)) { if (key !== 'PC') delete root.states[key]; continue; }
			try { settleEntity(key, st, targetDay, v); } catch (e) { logError(e); }
		}
		root.lastSettledDay = targetDay;
	}

	window.CoTPregnancyOverhaul = {
		version: MOD_VERSION,
		constants: {
			BASE_SPERM: BASE_SPERM, MAX_SPERM_AGE: MAX_SPERM_AGE, DAILY_SURVIVAL: DAILY_SURVIVAL, IUD_SURVIVAL: IUD_SURVIVAL,
			K_BASE: K_BASE, MIN_SPERM: MIN_SPERM, MAX_EGG_AGE: MAX_EGG_AGE, EGG_VIABILITY: EGG_VIABILITY.slice(),
			EGG_DAY1_VIABILITY: EGG_VIABILITY[1], MAX_SETTLE_DAYS: MAX_SETTLE_DAYS,
			SPERMICIDE_INITIAL_MULT: SPERMICIDE_INITIAL_MULT, EC_SUPPRESS_DAYS: EC_SUPPRESS_DAYS,
			SPERMICIDE_DECAY_MULT: SPERMICIDE_DECAY_MULT,
			EC_HOSTILE_DAYS: EC_HOSTILE_DAYS, EC_HOSTILE_FACTOR: EC_HOSTILE_FACTOR,
			LARC_SUPPRESS: LARC_SUPPRESS, LARC_FACTOR: LARC_FACTOR, IUD_FACTOR: IUD_FACTOR,
			PILL_SUPPRESS: PILL_SUPPRESS.slice(), PILL_FACTOR: PILL_FACTOR.slice(),
			OVULATION_DIST: OVULATION_DIST.map(function (x) { return [x[0], x[1]]; })
		},
		getRoot: function () { return ensureRoot(); },
		getState: function (npc) { return peekState(npc); },
		getOrCreateState: function (npc) { return ensureState(npc); },
		prepareCycle: function (npc, day) {
			var key = canonicalName(npc);
			var st = ensureState(key);
			if (!st) return null;
			ensureCycleForDay(key, st, num(day, num(getV() && getV().gameday, 1)));
			return st;
		},
		injectSperm: function (donor, receiver) { return addSperm(donor, receiver, { source: 'api' }); },
		addSperm: function (donor, receiver) { return addSperm(donor, receiver, { source: 'api' }); },
		settleDay: function (npc, day) {
			var key = canonicalName(npc);
			var st = ensureState(key);
			var v = getV();
			if (!st || !v) return null;
			return settleOneDay(key, st, num(day, v.gameday), v);
		},
		runDailySettlement: function () { return safeCall(runDailySettlement, undefined); },
		getContraception: function (npc, day) { return getContraception(canonicalName(npc), num(day, num(getV() && getV().gameday, 1))); },
		expectedCycleProbability: function (cycleDay, survival, efficiency) { return expectedCycleProbability(cycleDay, survival, efficiency); },
		fertilityToday: function (npc, day, raw) { var P = getP(); if (!P) return 0; return P.fertility_today(npc, day, raw); },
		sampleOvulationDay: function () { return samplePlannedOvulationDay(); },
		pickWeightedDonor: function (pool) { return pickWeightedDonor(pool); },
		totalSperm: function (pool) { return totalSperm(pool); },
		getCycleAnchor: function (npc, day) { return cycleAnchorFor(canonicalName(npc), day); },
		shouldShowDebug: function () { return shouldShowDebug(); },
		buildPanelHtml: function () { return safeCall(function () { return buildPanelHtml('PC', false); }, ''); },
		buildNpcPanelHtml: function (npc) { return safeCall(function () { return buildPanelHtml(npc, true); }, ''); },
		injectCharacterPanel: function (root) { safeCall(function () { injectCharacterPanel(root); }); },
		injectNpcPanel: function (root) { safeCall(function () { injectNpcPanel(root); }); },
		injectCheatToggle: function (root) { safeCall(function () { injectCheatToggle(root); }); },
		scan: function () { safeCall(scan); },
		isChinese: function () { return isChinese(); },
		init: function () { return safeCall(init, false); },
		_debug: {
			canonicalName: canonicalName,
			settleOneDay: settleOneDay,
			addSperm: addSperm,
			resetCycleState: function (npc) {
				var root = ensureRoot();
				var key = canonicalName(npc);
				if (root && key && root.states[key]) root.states[key] = createState(getV());
			},
			orig: function () { return S.orig; }
		}
	};

	try {
		if (!init()) {
			var jq = null;
			try { jq = window.jQuery; } catch (ignore) {}
			if (jq && typeof document !== 'undefined') {
				try {
					jq(document).one(':storyready', function () {
						try { init(); } catch (e) { logError(e); }
					});
				} catch (ignore2) {}
			}
			if (typeof setTimeout === 'function') {
				setTimeout(function () {
					try { init(); } catch (e) { logError(e); }
					safeCall(installUiHooks);
				}, 0);
			}
		}
	} catch (e) { logError(e); }
})();
`;
