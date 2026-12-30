/*!
 * SPDX-License-Identifier: LicenseRef-MITNC-1.1
 * Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE
 * CoT Pregnancy Cheat（CoT 怀孕概率作弊）v1.3.0
 *
 * 为 Course of Temptation（SugarCube 2）提供以下功能：
 *   1. 开启作弊时，在「人物面板」（Character 对话框）显示主角的怀孕概率明细；
 *   2. 开启作弊时，在「NPC 人物信息面板」（View Person 对话框）显示该 NPC 的
 *      怀孕概率明细（周期/受孕率/供体生育率/双方单次内射概率/避孕状态/怀孕状态）；
 *   3. 在成人商店「Steve's Movie Center and Romantic Supermart」（Sticky Steve's）
 *      上架新避孕套「无感™避孕套」（zero-feel™ condom）：主要指标与超薄避孕套相同，
 *      但破套率极高（85%）；使用它时不受「自然至上」（Nature Prevails）倾向的自控惩罚；
 *   4. 在「选项 → 作弊」页提供开关（默认开启）：每次阴道内射后，
 *      在正文末尾显示本次怀孕判定的双方生育率、避孕套修正、骰点与结果。
 *
 * 除新增物品与「自然至上」豁免外，本 Mod 不改变原版任何判定概率：
 *   - 重写 setup.Pregnancy.will_become_pregnant 时完全复刻原版逻辑与随机数消耗顺序；
 *   - 若检测到该函数已被其他 Mod 改写，则改为代理调用，只读取结果、不再复刻判定。
 *   - 与 CoT-PregnancyOverhaul（排卵周期 + 精子池 + 换日结算）同时加载时自动切换为
 *     只读集成模式：不再包装/复刻 will_become_pregnant，只在 Overhaul 的 inseminated
 *     外层记录精子注入结果，并监听 initiate_pregnancy 记录换日结算受孕；人物面板
 *     改用 Overhaul 的模型 API（fertility_today / getContraception /
 *     expectedCycleProbability）展示模型期望值。两种加载顺序（Cheat 在前 / Overhaul
 *     在前）最终都收敛到同一集成模式，不竞争判定权。
 *   - 对 EncounterActs 的修补只豁免「无感™避孕套」，其他避孕套保持原版惩罚；
 *     修补在运行时基于当前 Passage 文本进行，兼容 ModI18N 汉化后的文本。
 *
 * 依赖：sugarcube-2-ModLoader。无其他 Mod 依赖。
 */
/*
 * 防御性分号：ModLoader 会把所有 scriptFileList 脚本首尾拼接成一个 <script>。
 * 若前一个 Mod 的脚本文件末尾缺少分号（例如 WhoIsHere 1.0.0 的 wihscript.js
 * 以 `window.who_is_here = function(){...}` 结尾），而下一条语句以 `(` 开头，
 * 拼接后会被解析成对前一个函数表达式返回值的调用，抛出
 * "(intermediate value)(...) is not a function"，导致整段剧情脚本中断。
 * 这里以一个前置分号断开上一条语句，避免受其他 Mod 的 ASI 问题影响。
 */
;(function () {
	'use strict';

	var MOD_VERSION = '1.3.0';
	var LOG_PREFIX = '[CoT PregnancyCheat]';
	var DEFAULT_SHOW_ROLL = true; // 作弊选项中该显示开关的默认值（未设置时）

	// 新避孕套「无感™避孕套」。key 必须包含 "condom"：原版 condom_types()、
	// has_condom()、total_condoms() 都靠 Object.keys(setup.miscitems).filter(
	// item => item.match("condom")) 识别避孕套。key 中保留 ™ 是为了让英文原版
	// 直接显示 key 的按钮/旁白也带有品牌标识；中文界面由 cn_name 提供名称。
	var ZERO_FEEL_CONDOM = {
		key: 'zero-feel™ condom',
		enName: 'Zero-Feel™ Condom',
		zhName: '无感™避孕套',
		enShopLabel: 'Zero-Feel™ Condoms',
		zhShopLabel: '无感™避孕套',
		enCategory: 'Condoms',
		zhCategory: '避孕套',
		price: 28,
		quantity: 10,
		breakRate: 0.85,
		fertilityMultiplier: 0.05,
		pleasureMultiplier: 0.95,
		enDescription: "Ultra-thin 'Zero-Feel™' condoms promise a barely-there sensation — and deliver, along with an 85% chance of tearing at the worst possible moment. Even Nature Prevails purists don't seem to mind wearing one.",
		zhDescription: '主打「无感™」体验的超薄避孕套，触感几乎为零。代价是破裂率高达 85%，总在最要命的时候掉链子。不过，就连「自然至上」的信徒戴上它也不会感到愧疚。'
	};
	// 成人商店在 setup.Shops.db 中唯一的 key（地图节点 StickySteve 也指向这里）。
	var ZERO_FEEL_SHOP_NAME = "Steve's Movie Center and Romantic Supermart";
	var ENCOUNTER_ACTS_PASSAGE = 'EncounterActs';

	if (window.__cotPregnancyCheatLoaded) return;
	window.__cotPregnancyCheatLoaded = true;

	var S = {
		initialized: false,
		wrapOk: false,
		mode: null, // 'vanilla' | 'overhaul'
		content: { item: false, shop: false, passage: false },
		contentReady: false,
		contentHooked: false,
		lastRoll: null,
		pending: [],
		lastTurns: undefined,
		lastGameday: undefined,
		overhaulSettlingDepth: 0,
		overhaulInseminatedDepth: 0,
		overhaulInitiateDepth: 0,
		overhaulLiveReceivers: {},
		overhaulLivePairs: {},
		saveHooked: false,
		scanTimer: 0,
		observer: null
	};

	/* ------------------------------------------------------------------ */
	/* 基础工具                                                            */
	/* ------------------------------------------------------------------ */

	function logError(e) {
		try { console.error(LOG_PREFIX, e); } catch (ignore) {}
	}

	function safeCall(fn, fallback) {
		try { return fn(); } catch (e) { logError(e); return fallback; }
	}

	// 检测 ModI18N 是否已加载：加载时界面用中文，未加载时（英文原版游戏）用英文。
	function hasModI18N() {
		try {
			if (window.modI18N) return true;
		} catch (ignore) {}
		try {
			var manager = window.modSC2DataManager;
			var loader = (manager && typeof manager.getModLoader === 'function') ? manager.getModLoader() : null;
			if (loader) {
				if (typeof loader.getModByNameOne === 'function' && loader.getModByNameOne('ModI18N')) return true;
				if (typeof loader.getModZip === 'function' && loader.getModZip('ModI18N')) return true;
			}
		} catch (ignore) {}
		return false;
	}

	function isChinese() {
		return hasModI18N();
	}

	// 根据 ModI18N 是否加载选择中文或英文字符串
	function L(zh, en) {
		return isChinese() ? zh : en;
	}

	function vars() {
		try { return (typeof V !== 'undefined') ? V : undefined; } catch (e) { return undefined; }
	}

	function getPregnancyModule() {
		return safeCall(function () {
			return (typeof setup !== 'undefined' && setup) ? setup.Pregnancy : null;
		}, null);
	}

	function cheatsOn() {
		var v = vars();
		return !!(v && v.cheatsenabled === true);
	}

	function pregContentOn() {
		return safeCall(function () { return setup.kinkcontent_has('pregnancy'); }, false);
	}

	// 作弊显示开关：未设置时按默认值（开启）
	function showRollSetting() {
		var v = vars();
		var flag = v ? v.optpregrolldebug : undefined;
		return (flag === undefined) ? DEFAULT_SHOW_ROLL : !!flag;
	}

	function shouldShowRoll() {
		return cheatsOn() && pregContentOn() && showRollSetting();
	}

	function fmtPct(x) {
		if (typeof x !== 'number' || !isFinite(x)) return '—';
		var p = x * 100;
		if (p <= 0) return '0%';
		if (p < 0.1) return '<0.1%';
		if (p < 1) return p.toFixed(2) + '%';
		return p.toFixed(1) + '%';
	}

	function fmtRoll(x) {
		return (typeof x === 'number' && isFinite(x)) ? x.toFixed(4) : '—';
	}

	function fmtAmount(x) {
		if (typeof x !== 'number' || !isFinite(x) || x <= 0) return '0';
		return x.toFixed(1);
	}

	function fmtMult(x) {
		if (typeof x !== 'number' || !isFinite(x)) return '0';
		return String(Math.round(x * 1000) / 1000);
	}

	function esc(s) {
		return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) {
			return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
		});
	}

	// 显示用名字：主角显示为「你」
	function nameOf(npc) {
		if (npc == null) return '?';
		var v = vars();
		if (v && v.pc && safeCall(function () { return v.pc.equals(npc); }, false)) return L('你', 'You');
		var n = safeCall(function () { return setup.people.get_name(npc); }, undefined);
		if (!n) {
			// 兜底：临时 NPC / 不在人物数据库中的对象
			n = (typeof npc === 'string') ? npc : (npc && (npc.person || npc.name)) || '?';
		}
		return (n === 'PC') ? L('你', 'You') : n;
	}

	// 游戏中所有避孕套的生育率系数范围（用于面板估算戴套后的概率区间）
	function condomMultiplierRange() {
		return safeCall(function () {
			var items = setup.miscitems || {};
			var min = Infinity, max = 0;
			Object.keys(items).forEach(function (k) {
				var m = items[k] && items[k].fertilityMultiplier;
				if (typeof m === 'number' && m > 0 && m < 1) {
					if (m < min) min = m;
					if (m > max) max = m;
				}
			});
			if (!isFinite(min) || max <= 0) return null;
			return { min: min, max: max };
		}, null);
	}

	function trimesterLabel(tri) {
		var labels = ['第一', '第二', '第三'];
		return labels[tri - 1] || String(tri);
	}

	function pregnantLine(days, tri, due, left) {
		if (isChinese()) {
			return '已怀孕：第 <b>' + days + '</b> 天（第' + trimesterLabel(tri) + '孕期），预产日：第 ' + due + ' 天（还有 ' + left + ' 天）';
		}
		return 'Pregnant: day <b>' + days + '</b> (trimester ' + tri + '), due on day ' + due + ' (' + left + ' days left)';
	}

	/* ------------------------------------------------------------------ */
	/* CoT-PregnancyOverhaul 兼容层（只读集成，不竞争判定权）               */
	/* ------------------------------------------------------------------ */

	function currentOpenDay(v) {
		var g = (v && typeof v.gameday === 'number' && isFinite(v.gameday)) ? v.gameday : 1;
		var hour = (v && typeof v.hour === 'number' && isFinite(v.hour)) ? v.hour : 12;
		return g - (hour < 6 ? 1 : 0);
	}

	function overhaulApi() {
		return safeCall(function () {
			var api = window.CoTPregnancyOverhaul;
			return (api && typeof api === 'object') ? api : null;
		}, null);
	}

	// 仅当 Overhaul 真正完成了包装后才视为接管；单纯脚本已定义 API 但尚未 init
	// （例如 setup.Pregnancy 尚未就绪）时不切换，避免误丢原版判定显示。
	function overhaulActive() {
		var P = getPregnancyModule();
		if (!P) return false;
		if (P.__cotPregOverhaulWrapped === true) return true;
		var w = P.will_become_pregnant;
		if (w && (w.__cotPregOverhaul || w.__cotPregOverhaulWrapped)) return true;
		return false;
	}

	// Overhaul 模型常量（优先读取其公开 constants，缺失时使用 v1.0.0 默认值）。
	function overhaulConstants() {
		var api = overhaulApi();
		var c = (api && api.constants && typeof api.constants === 'object') ? api.constants : {};
		var egg = (Array.isArray(c.EGG_VIABILITY) && c.EGG_VIABILITY.length)
			? c.EGG_VIABILITY.slice() : [1.0, 0.20];
		var maxEgg = (typeof c.MAX_EGG_AGE === 'number' && isFinite(c.MAX_EGG_AGE))
			? c.MAX_EGG_AGE : Math.max(0, egg.length - 1);
		var dist = Array.isArray(c.OVULATION_DIST) ? c.OVULATION_DIST : [
			[11, 0.03], [12, 0.12], [13, 0.26], [14, 0.33],
			[15, 0.18], [16, 0.06], [17, 0.02]
		];
		return {
			BASE_SPERM: (typeof c.BASE_SPERM === 'number' && isFinite(c.BASE_SPERM)) ? c.BASE_SPERM : 100,
			MIN_SPERM: (typeof c.MIN_SPERM === 'number' && isFinite(c.MIN_SPERM)) ? c.MIN_SPERM : 0.05,
			MAX_SPERM_AGE: (typeof c.MAX_SPERM_AGE === 'number' && isFinite(c.MAX_SPERM_AGE)) ? c.MAX_SPERM_AGE : 5,
			MAX_EGG_AGE: maxEgg,
			EGG_VIABILITY: egg,
			K_BASE: (typeof c.K_BASE === 'number' && isFinite(c.K_BASE)) ? c.K_BASE : 0.0055,
			DAILY_SURVIVAL: (typeof c.DAILY_SURVIVAL === 'number' && isFinite(c.DAILY_SURVIVAL)) ? c.DAILY_SURVIVAL : 0.55,
			IUD_SURVIVAL: (typeof c.IUD_SURVIVAL === 'number' && isFinite(c.IUD_SURVIVAL)) ? c.IUD_SURVIVAL : 0.25,
			SPERMICIDE_INITIAL_MULT: (typeof c.SPERMICIDE_INITIAL_MULT === 'number' && isFinite(c.SPERMICIDE_INITIAL_MULT))
				? c.SPERMICIDE_INITIAL_MULT : 0.5,
			SPERMICIDE_DECAY_MULT: (typeof c.SPERMICIDE_DECAY_MULT === 'number' && isFinite(c.SPERMICIDE_DECAY_MULT))
				? c.SPERMICIDE_DECAY_MULT : 0.5,
			EC_HOSTILE_FACTOR: (typeof c.EC_HOSTILE_FACTOR === 'number' && isFinite(c.EC_HOSTILE_FACTOR))
				? c.EC_HOSTILE_FACTOR : 0.20,
			OVULATION_DIST: dist
		};
	}

	// 按真实精子批次计算单次内射的周期期望：
	//   S_age = S_0 × (survival × 杀精衰减)^age，低于 MIN_SPERM 的批次跳过；
	//   卵子端 exp(-K_BASE × viability × eff × S_age)。
	// 当 S_0=BASE_SPERM、无杀精、无避孕套时与 Overhaul 的
	// expectedCycleProbability(cday, survival, eff) 完全一致。
	function overhaulBatchExpectation(cday, batch, survival, eff, cst) {
		var total = 0;
		for (var i = 0; i < cst.OVULATION_DIST.length; i++) {
			var row = cst.OVULATION_DIST[i];
			if (!row || row.length < 2) continue;
			var O = row[0];
			var prob = row[1];
			if (typeof O !== 'number' || !isFinite(O) || typeof prob !== 'number' || !isFinite(prob)) continue;
			var survNo = 1;
			for (var eggOffset = 0; eggOffset <= cst.MAX_EGG_AGE; eggOffset++) {
				var eggDay = O + eggOffset;
				var age = eggDay - cday;
				if (age < 0 || age > cst.MAX_SPERM_AGE) continue;
				var sperm = batch * Math.pow(survival, age);
				if (!(sperm >= cst.MIN_SPERM)) continue;
				var viability = (typeof cst.EGG_VIABILITY[eggOffset] === 'number') ? cst.EGG_VIABILITY[eggOffset] : 0;
				survNo *= Math.exp(-cst.K_BASE * viability * eff * sperm);
			}
			total += prob * (1 - survNo);
		}
		return total;
	}

	// 对齐 Overhaul 的 isSpermicideCondom 判定规则。
	function isSpermicideCondomItem(key, info) {
		if (info && typeof info === 'object') {
			if (info.spermicide === true || info.spermicidal === true ||
				info.spermicideCoating === true || info.hasSpermicide === true ||
				info['spermicide coating'] === true) return true;
			if (typeof info.coating === 'string' && info.coating.toLowerCase().indexOf('spermicide') !== -1) return true;
		}
		return typeof key === 'string' && key.toLowerCase().indexOf('spermicide') !== -1;
	}

	// 按 Overhaul 的真实批次模型计算单次期望受孕概率：
	//   P = (1 - pSuppress) × hostile × batchExpectation(
	//       cday, S0, survival×(杀精?SPERMICIDE_DECAY_MULT:1),
	//       ageFert × optfertility × contraception.factor, constants)
	//   S0 = BASE_SPERM × donorFactor × barrierMult × (杀精?SPERMICIDE_INITIAL_MULT:1)
	// 不能把避孕套阻隔简单并入 eff：杀精套的初始杀灭、每日衰减加倍与
	// MIN_SPERM 截断都作用在批次量上。API 缺失或异常时返回 undefined 由调用方回退。
	function overhaulChance(target, condomMult, donorFactor, spermicide) {
		var api = overhaulApi();
		if (!api || typeof api.expectedCycleProbability !== 'function' ||
			typeof api.getContraception !== 'function') return undefined;
		var P = getPregnancyModule();
		var v = vars();
		if (!P || !v) return undefined;
		var day = currentOpenDay(v);
		var cday = safeCall(function () { return P.cycle_day(target, day); }, undefined);
		if (typeof cday !== 'number' || !isFinite(cday)) return undefined;
		var contra = safeCall(function () { return api.getContraception(target, day); }, null);
		if (!contra) return undefined;
		var ageFert = safeCall(function () { return P.is_fertile(target, false); }, undefined);
		if (ageFert === false) return 0;
		if (ageFert === true) ageFert = 1;
		if (typeof ageFert !== 'number' || !isFinite(ageFert)) return undefined;
		var opt = (typeof v.optfertility === 'number' && isFinite(v.optfertility)) ? v.optfertility : 1;
		var b = (typeof condomMult === 'number' && isFinite(condomMult) && condomMult >= 0) ? condomMult : 1;
		var d = (typeof donorFactor === 'number' && isFinite(donorFactor) && donorFactor >= 0) ? donorFactor : 1;
		var sp = !!spermicide;
		var cst = overhaulConstants();
		var batch = cst.BASE_SPERM * d * b * (sp ? cst.SPERMICIDE_INITIAL_MULT : 1);
		if (!(batch > 0)) return 0;
		var factor = (typeof contra.factor === 'number' && isFinite(contra.factor)) ? contra.factor : 1;
		var eff = ageFert * opt * factor;
		var baseSurvival = contra.iudDecay ? cst.IUD_SURVIVAL : cst.DAILY_SURVIVAL;
		var survival = baseSurvival * (sp ? cst.SPERMICIDE_DECAY_MULT : 1);
		var st = safeCall(function () {
			return (typeof api.getState === 'function') ? api.getState(target) : null;
		}, null);
		var hostile = 1;
		if (st && typeof st.hostileUntil === 'number' && st.hostileUntil >= day) {
			hostile = cst.EC_HOSTILE_FACTOR;
		}
		var base = overhaulBatchExpectation(cday, batch, survival, eff, cst);
		if (typeof base !== 'number' || !isFinite(base)) return undefined;
		var pSup = (typeof contra.pSuppress === 'number' && isFinite(contra.pSuppress)) ? contra.pSuppress : 0;
		return (1 - pSup) * hostile * base;
	}

	// Overhaul 模式下遍历 setup.miscitems 中的避孕套，按各自阻隔/杀精特性
	// 计算单次期望后取 [min, max]。
	function overhaulCondomChanceRange(target, donorFactor) {
		var items = safeCall(function () {
			return (typeof setup !== 'undefined' && setup) ? setup.miscitems : null;
		}, null);
		if (!items || typeof items !== 'object') return null;
		var has = false;
		var min = Infinity;
		var max = -Infinity;
		var keys = Object.keys(items);
		for (var i = 0; i < keys.length; i++) {
			var key = keys[i];
			if (typeof key !== 'string' || key.toLowerCase().indexOf('condom') === -1) continue;
			var item = items[key];
			if (!item || typeof item !== 'object') continue;
			var mult = item.fertilityMultiplier;
			if (typeof mult !== 'number' || !isFinite(mult) || mult < 0 || mult > 1) continue;
			var p = overhaulChance(target, mult, donorFactor, isSpermicideCondomItem(key, item));
			if (typeof p !== 'number' || !isFinite(p)) continue;
			has = true;
			if (p < min) min = p;
			if (p > max) max = p;
		}
		return has ? { min: min, max: max } : null;
	}

	function canonicalPersonName(npc) {
		if (npc == null) return null;
		var v = vars();
		try {
			if (v && v.pc && typeof v.pc.equals === 'function' && v.pc.equals(npc)) return 'PC';
		} catch (ignore) {}
		if (typeof npc === 'string') {
			if (npc === 'PC') return 'PC';
			var n = null;
			try {
				if (typeof setup !== 'undefined' && setup && setup.people &&
					typeof setup.people.get_name === 'function') {
					n = setup.people.get_name(npc);
				}
			} catch (ignore2) {}
			return (typeof n === 'string' && n) ? n : npc;
		}
		var n2 = null;
		try {
			if (typeof setup !== 'undefined' && setup && setup.people &&
				typeof setup.people.get_name === 'function') {
				n2 = setup.people.get_name(npc);
			}
		} catch (ignore3) {}
		if (typeof n2 === 'string' && n2) return n2;
		if (npc && npc.person) return String(npc.person);
		if (npc && npc.name) return String(npc.name);
		return null;
	}

	// 判断调用前状态是否处于 Overhaul 的卵子有效窗口（排卵日或次日）。
	function overhaulEggActiveInState(st, v) {
		if (!st || typeof st.ovulationDay !== 'number' || !isFinite(st.ovulationDay)) return false;
		var cst = overhaulConstants();
		var openDay = currentOpenDay(v);
		var candidates = [openDay, openDay - 1];
		for (var i = 0; i < candidates.length; i++) {
			var diff = candidates[i] - st.ovulationDay;
			if (diff >= 0 && diff <= cst.MAX_EGG_AGE) return true;
		}
		return false;
	}

	function overhaulHasDonorSperm(st, donorKey) {
		if (!st || !Array.isArray(st.spermPool) || !donorKey) return false;
		var cst = overhaulConstants();
		for (var i = 0; i < st.spermPool.length; i++) {
			var e = st.spermPool[i];
			if (!e || e.donor !== donorKey) continue;
			if (!(typeof e.count === 'number' && isFinite(e.count) && e.count > 0)) continue;
			if (typeof e.ageDays === 'number' && e.ageDays > cst.MAX_SPERM_AGE) continue;
			return true;
		}
		return false;
	}

	// 记录本局发生过“现场 P.inseminated”的受体/配对，用于过滤纯后台 NPC 受孕。
	function markOverhaulLiveEncounter(donor, receiver) {
		var donorKey = canonicalPersonName(donor);
		var receiverKey = canonicalPersonName(receiver);
		if (receiverKey) S.overhaulLiveReceivers[receiverKey] = true;
		if (donorKey && receiverKey) S.overhaulLivePairs[donorKey + '|' + receiverKey] = true;
	}

	function shouldNotifyOverhaulConception(donorKey, receiverKey) {
		if (!donorKey && !receiverKey) return false;
		if (donorKey === 'PC' || receiverKey === 'PC') return true;
		if (receiverKey && S.overhaulLiveReceivers[receiverKey]) return true;
		if (donorKey && receiverKey && S.overhaulLivePairs[donorKey + '|' + receiverKey]) return true;
		return false;
	}

	// Overhaul 在 addSperm 中以 is_fertile(donor, raw=true) 作为供体生育因子，
	// 并单独排除输精管结扎。不能使用 fertility_today，因为对可受孕角色它返回
	// 的是受体周期模型概率而非供体因子。
	function overhaulDonorFactor(target) {
		var P = getPregnancyModule();
		if (!P) return undefined;
		var f = safeCall(function () { return P.is_fertile(target, true); }, undefined);
		if (f === false) return 0;
		if (f === true) f = 1;
		if (typeof f !== 'number' || !isFinite(f)) return undefined;
		if (safeCall(function () { return P.has_vasectomy(target); }, false)) return 0;
		return f;
	}

	function overhaulContraceptionLabels(target, v) {
		var out = [];
		var api = overhaulApi();
		if (!api || typeof api.getContraception !== 'function') return out;
		var day = currentOpenDay(v);
		var contra = safeCall(function () { return api.getContraception(target, day); }, null);
		if (contra && Array.isArray(contra.methods)) {
			for (var i = 0; i < contra.methods.length; i++) {
				var m = contra.methods[i];
				if (!m || !m.type) continue;
				if (m.type === 'pill') {
					if (m.missed >= 2) {
						out.push(L('口服避孕药（漏服 ' + m.missed + ' 天，已失效）',
							'Oral contraceptives (missed ' + m.missed + ' day(s), ineffective)'));
					} else {
						out.push(L('口服避孕药（漏服 ' + m.missed + ' 天；排卵抑制 ' + fmtPct(m.pSuppress) +
							'，黏液系数 ×' + fmtMult(m.factor) + '）',
							'Oral contraceptives (missed ' + m.missed + ' day(s); ovulation suppression ' +
							fmtPct(m.pSuppress) + ', mucus factor ×' + fmtMult(m.factor) + ')'));
					}
				} else if (m.type === 'implant') {
					out.push(L('皮下埋植（排卵抑制 99.5%，黏液系数 ×0.10）',
						'Subdermal implant (ovulation suppression 99.5%, mucus factor ×0.10)'));
				} else if (m.type === 'iud') {
					out.push(L('宫内节育器（不抑制排卵；精子每日存活率 ×0.25，受精系数 ×0.002）',
						'IUD (does not suppress ovulation; daily sperm survival ×0.25, fertilization factor ×0.002)'));
				} else if (m.type === 'larc') {
					out.push(L('长效避孕（IUD/埋植；排卵抑制 99.5%，黏液系数 ×0.10）',
						'Long-acting contraception (IUD/implant; ovulation suppression 99.5%, mucus factor ×0.10)'));
				}
			}
		}
		var st = safeCall(function () {
			return (typeof api.getState === 'function') ? api.getState(target) : null;
		}, null);
		if (st) {
			if (typeof st.suppressUntil === 'number' && st.suppressUntil >= day) {
				out.push(L('紧急避孕：排卵抑制至第 ' + st.suppressUntil + ' 天',
					'Emergency contraception: ovulation suppressed through day ' + st.suppressUntil));
			}
			if (typeof st.hostileUntil === 'number' && st.hostileUntil >= day) {
				out.push(L('紧急避孕：不利环境至第 ' + st.hostileUntil + ' 天（×0.20）',
					'Emergency contraception: hostile environment through day ' + st.hostileUntil + ' (×0.20)'));
			}
		}
		return out;
	}

	/* ------------------------------------------------------------------ */
	/* 人物面板：怀孕概率                                                   */
	/* ------------------------------------------------------------------ */

	function wrapPanelHtml(rows, hint, titleText, panelKind) {
		var isNpc = panelKind === 'npc';
		var id = isNpc ? 'cot-pregcheat-npc-panel' : 'cot-pregcheat-panel';
		var cls = 'cot-pregcheat-panel' + (isNpc ? ' cot-pregcheat-npc-panel' : '');
		var title = titleText || L('怀孕概率', 'Pregnancy Chance');
		var html = '<div class="' + cls + '" id="' + id + '">';
		html += '<div class="cot-pregcheat-title">' + title + ' <span class="cot-pregcheat-badge">' + L('作弊', 'Cheat') + '</span></div>';
		for (var i = 0; i < rows.length; i++) {
			html += '<div class="cot-pregcheat-row">' + rows[i] + '</div>';
		}
		if (hint) html += '<div class="cot-pregcheat-hint">' + esc(hint) + '</div>';
		return html + '</div>';
	}

	function buildPanelHtml() {
		if (!cheatsOn()) return '';
		var v = vars();
		if (!v || !v.pc) return '';
		var P = getPregnancyModule();
		if (!P) return '';

		var model = overhaulActive();
		var openDay = model ? currentOpenDay(v) : null;

		if (!pregContentOn()) {
			return wrapPanelHtml([L('怀孕内容已在「内容选项」中关闭。', 'Pregnancy content is disabled in Content Options.')], null);
		}

		var pc = v.pc;
		var rows = [];
		var canGet = safeCall(function () { return P.can_get_pregnant(pc); }, false);
		var canGive = safeCall(function () { return P.can_get_someone_pregnant(pc); }, false);
		var pregnant = safeCall(function () { return P.is_pregnant(pc); }, false);

		if (!canGet && !canGive) {
			rows.push(L('你没有可以让自己或他人怀孕的生理条件。', 'You are not physically able to get yourself or anyone else pregnant.'));
		}

		if (pregnant) {
			var info = safeCall(function () { return P.get_pregnancy_info(pc); }, null);
			var tri = safeCall(function () { return P.trimester(pc); }, 0);
			var days = safeCall(function () { return P.days_pregnant(pc); }, 0);
			var dur = safeCall(function () { return P.duration(); }, 0);
			var due = info ? (info.start + dur) : 0;
			var left = due ? Math.max(0, due - v.gameday) : 0;
			rows.push(pregnantLine(days, tri, due, left));
			if (info && info.donor) {
				rows.push(L('记录中的供体：<b>', 'Recorded donor: <b>') + esc(info.donor === 'PC' ? L('你', 'You') : info.donor) + '</b>');
			}
			rows.push(L('受孕率：<b>0%</b>（已怀孕）', 'Conception chance: <b>0%</b> (already pregnant)'));
		}

		if (canGet && !pregnant) {
			var cyc = safeCall(function () {
				return model ? P.cycle_day(pc, openDay) : P.cycle_day(pc);
			}, 0);
			var windowLabel = (!model && cyc >= 8 && cyc <= 15) ? L('（易孕窗口）', ' (fertile window)') : '';
			rows.push(L('周期：第 <b>', 'Cycle: day <b>') + cyc + L('</b> / 28 天', '</b> / 28') + windowLabel);
			var fert = safeCall(function () {
				return model ? P.fertility_today(pc, openDay, false) : P.fertility_today(pc);
			}, 0);
			var cm = condomMultiplierRange();
			if (model) {
				rows.push(L('模型期望单次无套受孕率：<b>', 'Model expected single unprotected conception chance: <b>') + fmtPct(fert) + '</b>');
				var range = safeCall(function () { return overhaulCondomChanceRange(pc, 1); }, null);
				if (range && fert > 0) {
					rows.push(L('对方戴避孕套时（模型估算）：<b>', 'If the other wears a condom (model estimate): <b>') +
						fmtPct(range.min) + ' ~ ' + fmtPct(range.max) + '</b>');
				} else if (cm && fert > 0) {
					rows.push(L('对方戴避孕套时：<b>', 'If the other wears a condom: <b>') +
						fmtPct(fert * cm.min) + ' ~ ' + fmtPct(fert * cm.max) + '</b>');
				}
			} else {
				rows.push(L('今日受孕率：<b>', "Today's conception chance: <b>") + fmtPct(fert) + '</b>');
				rows.push(L('单次无套内射（对方可生育）：<b>', 'Single unprotected insemination (if the other can conceive): <b>') + fmtPct(fert) + '</b>');
				if (cm && fert > 0) {
					rows.push(L('对方戴避孕套时：<b>', 'If the other wears a condom: <b>') +
						fmtPct(fert * cm.min) + ' ~ ' + fmtPct(fert * cm.max) + '</b>');
				}
			}
		}

		if (canGive) {
			var donorF;
			if (model) {
				donorF = safeCall(function () { return overhaulDonorFactor(pc); }, undefined);
				if (typeof donorF !== 'number' || !isFinite(donorF)) {
					donorF = safeCall(function () { return P.fertility_today(pc, openDay, false); }, 0);
				}
			} else {
				donorF = safeCall(function () { return P.fertility_today(pc); }, 0);
			}
			rows.push(L('供体今日生育率：<b>', "Today's donor fertility: <b>") + fmtPct(donorF) + '</b>');
			if (model) {
				rows.push(L('单次内射使对方怀孕：<b>', 'Single insemination chance to impregnate the other: <b>') +
					fmtPct(donorF) + L('</b> × 对方当前周期模型受孕率', '</b> × their current-cycle model conception chance'));
			} else {
				rows.push(L('单次内射使对方怀孕：<b>', 'Single insemination chance to impregnate the other: <b>') +
					fmtPct(donorF) + L('</b> × 对方受孕率', '</b> × their conception chance'));
			}
			if (!canGet && safeCall(function () { return P.has_vasectomy(pc); }, false)) {
				rows.push(L('已做输精管结扎手术。', 'Has had a vasectomy.'));
			}
		}

		// 避孕状态
		if (canGet) {
			if (model) {
				var labels = overhaulContraceptionLabels(pc, v);
				rows.push(L('避孕：', 'Contraception: ') + (labels.length ? labels.join(L('；', '; ')) : L('无', 'None')));
			} else {
				var contraceptives = [];
				if (safeCall(function () { return P.on_birth_control(pc); }, false)) {
					var missed = safeCall(function () { return P.pills_missed(); }, 0);
					contraceptives.push(L('口服避孕药（近三天漏服 ' + missed + ' 天）', 'Oral contraceptives (missed ' + missed + ' day(s) in the last three days)'));
				}
				if (safeCall(function () { return P.has_iud(pc); }, false)) {
					contraceptives.push(L('宫内节育器 / 皮下埋植', 'IUD / implant'));
				}
				rows.push(L('避孕：', 'Contraception: ') + (contraceptives.length ? contraceptives.join(L('、', ', ')) : L('无', 'None')));
			}
		}

		var mult = v.optfertility;
		if (typeof mult === 'number' && Math.abs(mult - 1) > 1e-9) {
			rows.push(L('生育率倍率：×', 'Fertility multiplier: ×') + mult + L('（难度选项）', ' (difficulty option)'));
		}

		if (model) {
			rows.push('<span class="cot-pregcheat-compat-note">' +
				L('怀孕判定由 CoT-PregnancyOverhaul 接管（排卵周期 + 精子池，睡眠换日后结算）；上方为模型期望值。',
					'Pregnancy checks are handled by CoT-PregnancyOverhaul (ovulation cycle + sperm pool, settled after sleep); values above are model expectations.') +
				'</span>');
		}

		var hint = model
			? L('由 CoT-PregnancyOverhaul 接管：内射只写入精子池，受孕在排卵日/次日与换日后按模型结算；避孕套阻隔与供体生育因子在注入时生效。',
				'Handled by CoT-PregnancyOverhaul: insemination only fills the sperm pool and conception is settled after sleep around ovulation; condom barriers and donor fertility apply at injection time.')
			: L('按当前周期、避孕状态与生育率设置实时计算。实际判定 = 供体生育率 × 受体受孕率（再乘避孕套系数），两者需分别通过骰点。',
				'Calculated live from the current cycle, contraception, and fertility settings. Actual check = donor fertility × receiver conception chance (then multiplied by the condom factor); both must pass separate rolls.');
		return wrapPanelHtml(rows, hint);
	}

	/* ------------------------------------------------------------------ */
	/* NPC 面板（View Person 对话框）：怀孕概率                             */
	/* ------------------------------------------------------------------ */

	// 解析 $npctodisplay：遭遇中的临时 NPC 优先取遭遇对象，其余保留名字（原版
	// Pregnancy 函数大多也接受人物名字）
	function resolveNpcObject(npc) {
		if (typeof npc !== 'string') return npc;
		var v = vars();
		var obj = safeCall(function () {
			if (v && v.encounter && typeof v.encounter.pobj === 'function') {
				return v.encounter.pobj(npc);
			}
			return undefined;
		}, undefined);
		return obj || npc;
	}

	function displayNpcName(npc) {
		var n = safeCall(function () { return setup.people.get_name(npc); }, undefined);
		if (!n) n = (typeof npc === 'string') ? npc : (npc && (npc.person || npc.name)) || '?';
		return n;
	}

	function buildNpcPanelHtml(npc) {
		if (!cheatsOn()) return '';
		if (npc == null) return '';
		var v = vars();
		if (!v) return '';
		var P = getPregnancyModule();
		if (!P) return '';
		var model = overhaulActive();
		var openDay = model ? currentOpenDay(v) : null;

		var obj = resolveNpcObject(npc);
		var name = displayNpcName(obj);
		if (v.pc && safeCall(function () { return v.pc.equals(obj); }, false)) return '';

		var title = L('怀孕概率 · ', 'Pregnancy Chance · ') + esc(name);
		if (!pregContentOn()) {
			return wrapPanelHtml([L('怀孕内容已在「内容选项」中关闭。', 'Pregnancy content is disabled in Content Options.')], null, title, 'npc');
		}

		var canGet = safeCall(function () { return P.can_get_pregnant(obj); }, false);
		var canGive = safeCall(function () { return P.can_get_someone_pregnant(obj); }, false);
		var pregnant = safeCall(function () { return P.is_pregnant(obj); }, false);
		var fert = safeCall(function () {
			return model ? P.fertility_today(obj, openDay, false) : P.fertility_today(obj);
		}, undefined);
		if (fert === undefined) {
			return wrapPanelHtml(
				[L('无法读取该 NPC 的怀孕数据（临时 NPC 或人物数据缺失）。', 'Unable to read this NPC\'s pregnancy data (temporary NPC or missing character data).')],
				null, title, 'npc'
			);
		}

		var rows = [];
		if (!canGet && !canGive) {
			rows.push(L('该 NPC 没有可以让自己或他人怀孕的生理条件。', 'This NPC cannot get themselves or anyone else pregnant.'));
		}

		if (pregnant) {
			var info = safeCall(function () { return P.get_pregnancy_info(obj); }, null);
			var tri = safeCall(function () { return P.trimester(obj); }, 0);
			var days = safeCall(function () { return P.days_pregnant(obj); }, 0);
			var dur = safeCall(function () { return P.duration(); }, 0);
			var due = info ? (info.start + dur) : 0;
			var left = due ? Math.max(0, due - v.gameday) : 0;
			rows.push(pregnantLine(days, tri, due, left));
			if (info && info.donor) {
				rows.push(L('记录中的供体：<b>', 'Recorded donor: <b>') + esc(info.donor === 'PC' ? L('你', 'You') : info.donor) + '</b>');
			}
			rows.push(L('受孕率：<b>0%</b>（已怀孕）', 'Conception chance: <b>0%</b> (already pregnant)'));
		}

		var pcCanGet = safeCall(function () { return v.pc ? P.can_get_pregnant(v.pc) : false; }, false);
		var pcCanGive = safeCall(function () { return v.pc ? P.can_get_someone_pregnant(v.pc) : false; }, false);
		var pcFert = safeCall(function () {
			if (!v.pc) return undefined;
			return model ? P.fertility_today(v.pc, openDay, false) : P.fertility_today(v.pc);
		}, undefined);
		var pcDonorF;
		if (model) {
			pcDonorF = v.pc ? safeCall(function () { return overhaulDonorFactor(v.pc); }, undefined) : undefined;
			if (typeof pcDonorF !== 'number' || !isFinite(pcDonorF)) pcDonorF = pcFert;
		} else {
			pcDonorF = pcFert;
		}
		var cm = condomMultiplierRange();

		if (canGet && !pregnant) {
			var cyc = safeCall(function () {
				return model ? P.cycle_day(obj, openDay) : P.cycle_day(obj);
			}, 0);
			var windowLabel = (!model && cyc >= 8 && cyc <= 15) ? L('（易孕窗口）', ' (fertile window)') : '';
			rows.push(L('周期：第 <b>', 'Cycle: day <b>') + cyc + L('</b> / 28 天', '</b> / 28') + windowLabel);
			if (model) {
				rows.push(L('今日模型期望受孕率（作为受体）：<b>', "Today's model expected conception chance (as receiver): <b>") + fmtPct(fert) + '</b>');
			} else {
				rows.push(L('今日受孕率（作为受体）：<b>', "Today's conception chance (as receiver): <b>") + fmtPct(fert) + '</b>');
			}
			if (pcCanGive && typeof pcFert === 'number') {
				var pcToNpc, pcRange = null;
				if (model) {
					var pcDon = (typeof pcDonorF === 'number' && isFinite(pcDonorF)) ? pcDonorF : 1;
					pcToNpc = safeCall(function () { return overhaulChance(obj, 1, pcDon); }, undefined);
					if (typeof pcToNpc !== 'number' || !isFinite(pcToNpc)) pcToNpc = pcDon * fert;
					pcRange = safeCall(function () { return overhaulCondomChanceRange(obj, pcDon); }, null);
				} else {
					pcToNpc = pcFert * fert;
				}
				rows.push(L('你内射 ', 'You inseminate ') + esc(name) + L('（无套）：<b>', ' (unprotected): <b>') + fmtPct(pcToNpc) + '</b>');
				if (pcToNpc > 0) {
					if (model && pcRange) {
						rows.push(L('你戴避孕套时（模型估算）：<b>', 'When you wear a condom (model estimate): <b>') +
							fmtPct(pcRange.min) + ' ~ ' + fmtPct(pcRange.max) + '</b>');
					} else if (cm) {
						rows.push(L('你戴避孕套时：<b>', 'When you wear a condom: <b>') +
							fmtPct(pcToNpc * cm.min) + ' ~ ' + fmtPct(pcToNpc * cm.max) + '</b>');
					}
				}
			}
			if (model) {
				var npcLabels = overhaulContraceptionLabels(obj, v);
				rows.push(L('避孕：', 'Contraception: ') + (npcLabels.length ? npcLabels.join(L('；', '; ')) : L('无', 'None')));
			} else {
				var contraceptives = [];
				if (safeCall(function () { return P.on_birth_control(obj); }, false)) contraceptives.push(L('口服避孕药', 'Oral contraceptives'));
				if (safeCall(function () { return P.has_iud(obj); }, false)) contraceptives.push(L('宫内节育器 / 皮下埋植', 'IUD / implant'));
				rows.push(L('避孕：', 'Contraception: ') + (contraceptives.length ? contraceptives.join(L('、', ', ')) : L('无', 'None')));
			}
		}

		if (canGive && !pregnant) {
			var npcDonorF = model ? safeCall(function () { return overhaulDonorFactor(obj); }, undefined) : fert;
			if (typeof npcDonorF !== 'number' || !isFinite(npcDonorF)) npcDonorF = fert;
			rows.push(L('今日供体生育率：<b>', "Today's donor fertility: <b>") + fmtPct(npcDonorF) + '</b>');
			if (pcCanGet && typeof pcFert === 'number') {
				var npcToPc, npcRange = null;
				if (model) {
					var npcDon = (typeof npcDonorF === 'number' && isFinite(npcDonorF)) ? npcDonorF : 1;
					npcToPc = safeCall(function () { return overhaulChance(v.pc, 1, npcDon); }, undefined);
					if (typeof npcToPc !== 'number' || !isFinite(npcToPc)) npcToPc = npcDon * pcFert;
					npcRange = safeCall(function () { return overhaulCondomChanceRange(v.pc, npcDon); }, null);
				} else {
					npcToPc = npcDonorF * pcFert;
				}
				var yourChanceLabel = model
					? L('</b>（你当前周期模型受孕率 ', '</b> (your model expected conception chance: ')
					: L('</b>（你今日受孕率 ', '</b> (your conception chance today: ');
				rows.push(esc(name) + L(' 内射你（无套）：<b>', ' inseminates you (unprotected): <b>') +
					fmtPct(npcToPc) + yourChanceLabel + fmtPct(pcFert) + L('）', ')'));
				if (npcToPc > 0) {
					if (model && npcRange) {
						rows.push(L('戴避孕套时（模型估算）：<b>', 'When a condom is worn (model estimate): <b>') +
							fmtPct(npcRange.min) + ' ~ ' + fmtPct(npcRange.max) + '</b>');
					} else if (cm) {
						rows.push(L('戴避孕套时：<b>', 'When a condom is worn: <b>') +
							fmtPct(npcToPc * cm.min) + ' ~ ' + fmtPct(npcToPc * cm.max) + '</b>');
					}
				}
			}
			if (!canGet && safeCall(function () { return P.has_vasectomy(obj); }, false)) {
				rows.push(L('该 NPC 已做输精管结扎。', 'This NPC has had a vasectomy.'));
			}
		}

		var mult = v.optfertility;
		if (typeof mult === 'number' && Math.abs(mult - 1) > 1e-9) {
			rows.push(L('生育率倍率：×', 'Fertility multiplier: ×') + mult + L('（难度选项）', ' (difficulty option)'));
		}

		if (model) {
			rows.push('<span class="cot-pregcheat-compat-note">' +
				L('怀孕判定由 CoT-PregnancyOverhaul 接管（排卵周期 + 精子池，睡眠换日后结算）；上方为模型期望值。',
					'Pregnancy checks are handled by CoT-PregnancyOverhaul (ovulation cycle + sperm pool, settled after sleep); values above are model expectations.') +
				'</span>');
		}

		var hint = model
			? L('由 CoT-PregnancyOverhaul 接管：内射只写入精子池，受孕在排卵日/次日与换日后按模型结算；避孕套阻隔与供体生育因子在注入时生效。作弊显示可能剧透 NPC 的隐藏状态。',
				'Handled by CoT-PregnancyOverhaul: insemination only fills the sperm pool and conception is settled after sleep around ovulation; condom barriers and donor fertility apply at injection time. Cheat display may spoil hidden NPC state.')
			: L('基于当前周期、避孕状态与生育率设置计算。实际判定 = 供体生育率 × 受体受孕率（再乘避孕套系数），两者需分别通过骰点。作弊显示可能剧透 NPC 的隐藏状态。',
				'Calculated from the current cycle, contraception, and fertility settings. Actual check = donor fertility × receiver conception chance (then multiplied by the condom factor); both must pass separate rolls. Cheat display may spoil hidden NPC state.');
		return wrapPanelHtml(rows, hint, title, 'npc');
	}

	function injectNpcPanel(root) {
		var body = document.getElementById('ui-dialog-body');
		if (!body || !body.classList || !body.classList.contains('view-person')) return;
		if (body.querySelector('.cot-pregcheat-npc-panel')) return;
		var v = vars();
		if (!v || v.npctodisplay == null) return;
		var html = buildNpcPanelHtml(v.npctodisplay);
		if (!html) return;
		var container = body.querySelector('.npc-display-container') || body;
		var holder = document.createElement('div');
		holder.innerHTML = html;
		while (holder.firstChild) container.appendChild(holder.firstChild);
	}

	/* ------------------------------------------------------------------ */
	/* 怀孕判定包装（显示用，不改变概率）                                    */
	/* ------------------------------------------------------------------ */

	function makeRollInfo(donor, receiver) {
		return {
			donor: donor,
			receiver: receiver,
			donorName: nameOf(donor),
			receiverName: nameOf(receiver),
			donorF: undefined,
			receiverF: undefined,
			donorFEffective: undefined,
			donorRoll: undefined,
			receiverRoll: undefined,
			donorPassed: undefined,
			receiverPassed: undefined,
			condomMultiplier: undefined,
			condomItem: undefined,
			shortCircuit: false,
			delegated: false,
			overhaul: false,
			overhaulConception: false,
			injection: null,
			spermTotalBefore: undefined,
			spermTotalAfter: undefined,
			result: undefined,
			reasons: [],
			at: Date.now()
		};
	}

	function collectReasons(info) {
		var out = [];
		safeCall(function () {
			var P = setup.Pregnancy;
			if (!pregContentOn()) out.push(L('怀孕内容未开启', 'Pregnancy content is disabled'));
			var recv = info.receiver, donor = info.donor;
			if (recv) {
				if (P.is_pregnant(recv)) out.push(L('受体已怀孕', 'Receiver is already pregnant'));
				else if (!P.can_get_pregnant(recv)) out.push(L('受体不能怀孕', 'Receiver cannot get pregnant'));
				else if (!P.is_fertile(recv)) out.push(L('受体生育率为 0（年龄）', 'Receiver fertility is 0 (age)'));
				else if (P.has_iud(recv)) out.push(L('受体有宫内节育器/皮下埋植', 'Receiver has an IUD/implant'));
			}
			if (donor) {
				if (!P.is_fertile(donor)) out.push(L('供体生育率为 0（年龄）', 'Donor fertility is 0 (age)'));
				else if (P.has_vasectomy(donor)) out.push(L('供体已结扎', 'Donor has had a vasectomy'));
			}
		});
		return out;
	}

	function enqueueRoll(info) {
		try {
			info.donorName = nameOf(info.donor);
			info.receiverName = nameOf(info.receiver);
			info.reasons = info.overhaul ? [] : collectReasons(info);
			if (info.pcInvolved == null) {
				var dk = canonicalPersonName(info.donor);
				var rk = canonicalPersonName(info.receiver);
				info.pcInvolved = (dk === 'PC' || rk === 'PC');
			}
			S.pending.push(info);
			// 超出上限时优先丢弃非 PC 相关记录，保证 PC 自身的受孕/注入通知不被
			// 同批后台 NPC 挤掉。
			while (S.pending.length > 8) {
				var dropIdx = 0;
				for (var i = 0; i < S.pending.length; i++) {
					if (!S.pending[i] || !S.pending[i].pcInvolved) { dropIdx = i; break; }
				}
				S.pending.splice(dropIdx, 1);
			}
		} catch (e) {
			logError(e);
		}
	}

	function readOverhaulSpermTotal(api, target) {
		if (!api || typeof api.getState !== 'function' || typeof api.totalSperm !== 'function') return 0;
		var st = safeCall(function () { return api.getState(target); }, null);
		if (!st) return 0;
		var total = safeCall(function () { return api.totalSperm(st.spermPool); }, 0);
		return (typeof total === 'number' && isFinite(total)) ? total : 0;
	}

	function readOverhaulInjectionSnapshot(api, target) {
		if (!api || typeof api.getState !== 'function') return null;
		var st = safeCall(function () { return api.getState(target); }, null);
		if (!st || !st.lastInjection || typeof st.lastInjection !== 'object') return null;
		return safeCall(function () { return JSON.stringify(st.lastInjection); }, null);
	}

	// Overhaul 接管判定后，在其 inseminated 外层做一次只读代理：
	// 调用前读取受体精子池/上次注入，调用后对比，记录本次注入的有效精子量、
	// 避孕套与破套/杀精/多次射精系数。绝不改变返回值和调用参数。
	function installOverhaulInseminatedObserver() {
		var P = getPregnancyModule();
		if (!P || typeof P.inseminated !== 'function') return false;
		var current = P.inseminated;
		if (current.__cotPregCheatOverhaulObserver) return true;
		var wrapped = function (donor, receiver) {
			// 第三方 Mod 可能在本观察包装外再包一层；同一调用链只由最外层记录一次。
			if (S.overhaulInseminatedDepth > 0) {
				return current.apply(this, arguments);
			}
			S.overhaulInseminatedDepth++;
			try {
				var liveApi = overhaulApi();
				var beforeTotal = readOverhaulSpermTotal(liveApi, receiver);
				var beforeSnap = readOverhaulInjectionSnapshot(liveApi, receiver);
				var result = current.apply(this, arguments);
				try {
					var afterTotal = readOverhaulSpermTotal(liveApi, receiver);
					var afterSnap = readOverhaulInjectionSnapshot(liveApi, receiver);
					var changed = (afterTotal > beforeTotal) || (afterSnap !== beforeSnap);
					var info = makeRollInfo(donor, receiver);
					info.overhaul = true;
					info.result = false; // Overhaul 不在内射时即时判定
					info.spermTotalBefore = beforeTotal;
					info.spermTotalAfter = afterTotal;
					info.donorKey = canonicalPersonName(donor);
					info.receiverKey = canonicalPersonName(receiver);
					info.pcInvolved = (info.donorKey === 'PC' || info.receiverKey === 'PC');
					if (changed) {
						var st = safeCall(function () {
							return (liveApi && typeof liveApi.getState === 'function') ? liveApi.getState(receiver) : null;
						}, null);
						var inj = (st && st.lastInjection && typeof st.lastInjection === 'object') ? st.lastInjection : null;
						info.injection = {
							injected: true,
							amount: inj ? inj.amount : undefined,
							condom: (inj && inj.condom) || null,
							condomBroken: !!(inj && inj.condomBroken),
							barrierMultiplier: inj ? inj.barrierMultiplier : undefined,
							ejaculationMultiplier: inj ? inj.ejaculationMultiplier : undefined,
							spermicide: !!(inj && inj.spermicide)
						};
						markOverhaulLiveEncounter(donor, receiver);
					} else {
						info.injection = { injected: false };
					}
					enqueueRoll(info);
				} catch (e) {
					logError(e);
				}
				return result;
			} finally {
				S.overhaulInseminatedDepth = Math.max(0, S.overhaulInseminatedDepth - 1);
			}
		};
		wrapped.__cotPregCheatOverhaulObserver = true;
		P.inseminated = wrapped;
		return true;
	}

	// 标记 daily_tick 的换日结算期间，辅助识别来自 Overhaul 结算的受孕调用。
	function installOverhaulSettlementMarker() {
		var P = getPregnancyModule();
		if (!P || typeof P.daily_tick !== 'function') return false;
		var current = P.daily_tick;
		if (current.__cotPregCheatOverhaulSettlingMarker) return true;
		var wrapped = function () {
			S.overhaulSettlingDepth++;
			try {
				return current.apply(this, arguments);
			} finally {
				S.overhaulSettlingDepth = Math.max(0, S.overhaulSettlingDepth - 1);
			}
		};
		wrapped.__cotPregCheatOverhaulSettlingMarker = true;
		P.daily_tick = wrapped;
		return true;
	}

	// 仅监听真正来自 Overhaul 结算的真实受孕（wasPregnant=false → nowPregnant=true，
	// 且调用前状态存在匹配供体的存活精子与有效卵子窗口），并过滤纯后台 NPC。
	function installOverhaulInitiateObserver() {
		var P = getPregnancyModule();
		if (!P || typeof P.initiate_pregnancy !== 'function') return false;
		var current = P.initiate_pregnancy;
		if (current.__cotPregCheatOverhaulConceptionObserver) return true;
		var wrapped = function (donor, receiver) {
			if (S.overhaulInitiateDepth > 0) {
				return current.apply(this, arguments);
			}
			S.overhaulInitiateDepth++;
			try {
				var liveApi = overhaulApi();
				var Pmod = getPregnancyModule();
				var v = vars();
				var wasPregnant = safeCall(function () {
					return !!(Pmod && Pmod.is_pregnant(receiver));
				}, false);
				var donorKey = canonicalPersonName(donor);
				var receiverKey = canonicalPersonName(receiver);
				var preSt = safeCall(function () {
					return (liveApi && typeof liveApi.getState === 'function') ? liveApi.getState(receiver) : null;
				}, null);
				var spermMatch = !wasPregnant && overhaulHasDonorSperm(preSt, donorKey);
				var eggActive = spermMatch && overhaulEggActiveInState(preSt, v);
				var inSettlement = S.overhaulSettlingDepth > 0;
				var qualifying = spermMatch &&
					(eggActive || (inSettlement && preSt && typeof preSt.ovulationDay === 'number'));
				var result = current.apply(this, arguments);
				try {
					if (!wasPregnant && qualifying) {
						var nowPregnant = safeCall(function () {
							return !!(Pmod && Pmod.is_pregnant(receiver));
						}, false);
						if (nowPregnant && shouldNotifyOverhaulConception(donorKey, receiverKey)) {
							var info = makeRollInfo(donor, receiver);
							info.overhaul = true;
							info.overhaulConception = true;
							info.result = true;
							info.donorKey = donorKey;
							info.receiverKey = receiverKey;
							info.pcInvolved = (donorKey === 'PC' || receiverKey === 'PC');
							enqueueRoll(info);
						}
					}
				} catch (e) {
					logError(e);
				}
				return result;
			} finally {
				S.overhaulInitiateDepth = Math.max(0, S.overhaulInitiateDepth - 1);
			}
		};
		wrapped.__cotPregCheatOverhaulConceptionObserver = true;
		P.initiate_pregnancy = wrapped;
		return true;
	}

	function clearPendingState() {
		S.pending.length = 0;
		S.lastRoll = null;
		S.overhaulLiveReceivers = {};
		S.overhaulLivePairs = {};
	}

	// SugarCube 2 的 Engine.play 每次都会深拷贝 State.variables（V 引用变化），
	// 不能仅凭 V !== 上次引用清空判定框。切档/回档优先依靠 Save.onLoad、
	// :storyinit/:enginerestart 与 State.turns / gameday 回退来识别；正常前进段落
	// 的 turns 只会增加、gameday 不会倒退，因此不会误清链接回调中刚入队的记录。
	function syncSaveState() {
		var turns = safeCall(function () {
			if (typeof State !== 'undefined' && State &&
				typeof State.turns === 'number' && isFinite(State.turns)) return State.turns;
			return undefined;
		}, undefined);
		if (typeof turns === 'number' && isFinite(turns)) {
			if (typeof S.lastTurns === 'number' && isFinite(S.lastTurns) && turns < S.lastTurns) {
				clearPendingState();
			}
			S.lastTurns = turns;
		}
		var v = vars();
		if (!v) return;
		if (typeof v.gameday === 'number' && isFinite(v.gameday)) {
			if (typeof S.lastGameday === 'number' && isFinite(S.lastGameday) &&
				v.gameday < S.lastGameday) {
				clearPendingState();
			}
			S.lastGameday = v.gameday;
		}
	}

	function installSaveHooks() {
		if (S.saveHooked) return true;
		var saveObj = safeCall(function () {
			return (typeof Save !== 'undefined') ? Save : ((window && window.Save) ? window.Save : null);
		}, null);
		if (!saveObj || !saveObj.onLoad || typeof saveObj.onLoad.add !== 'function') return false;
		try {
			saveObj.onLoad.add(function () { clearPendingState(); });
			S.saveHooked = true;
			return true;
		} catch (e) {
			logError(e);
			return false;
		}
	}

	function wrapVanillaPregnancy() {
		var P = getPregnancyModule();
		if (!P || typeof P.will_become_pregnant !== 'function' || typeof P.inseminated !== 'function') {
			return false;
		}
		if (P.__cotPregnancyCheatWrapped) { S.wrapOk = true; return true; }
		P.__cotPregnancyCheatWrapped = true;

		var origWill = P.will_become_pregnant;
		var origInseminated = P.inseminated;

		// 原版 will_become_pregnant 的判定行；若被其他 Mod 改写则不再复刻
		var vanillaWill = false;
		try {
			vanillaWill = origWill.toString().indexOf('return State.random() < donorF && State.random() < receiverF;') !== -1;
		} catch (e) {
			vanillaWill = false;
		}
		if (!vanillaWill) {
			try {
				console.warn(LOG_PREFIX, L('will_become_pregnant 似乎已被其他 Mod 修改，将只读取结果、不再复刻骰点。', 'will_become_pregnant appears to have been modified by another mod; only the result will be read and rolls will no longer be reproduced.'));
			} catch (ignore) {}
		}

		function simulate(Pctx, info) {
			// 完全复刻原版 setup.Pregnancy.will_become_pregnant 的判定逻辑
			var donorF = Pctx.fertility_today(info.donor);
			var receiverF = Pctx.fertility_today(info.receiver);
			info.donorF = donorF;
			info.receiverF = receiverF;

			if (!donorF || !receiverF) {
				info.shortCircuit = true;
				return undefined; // 原版此处返回 undefined
			}

			if (info.donor && typeof info.donor.using_condom === 'function' &&
				info.donor.using_condom() && !info.donor.condom_broke) {
				var condominfo = setup.miscitems[info.donor.condom];
				if (condominfo && typeof condominfo.fertilityMultiplier === 'number') {
					donorF *= condominfo.fertilityMultiplier;
					info.condomMultiplier = condominfo.fertilityMultiplier;
					info.condomItem = info.donor.condom;
				}
			}
			info.donorFEffective = donorF;

			var r1 = State.random();
			info.donorRoll = r1;
			if (!(r1 < donorF)) {
				info.donorPassed = false;
				info.result = false;
				return false;
			}
			info.donorPassed = true;

			var r2 = State.random();
			info.receiverRoll = r2;
			info.receiverPassed = r2 < receiverF;
			info.result = info.receiverPassed;
			return info.result;
		}

		function cheatWillWrapper(donor, receiver) {
			// 若 Overhaul 之后接管了 will_become_pregnant，而外部仍持有本包装的旧引用，
			// 不再按原版逻辑掷骰，直接把调用交给当前接管者。
			if (overhaulActive() && P.will_become_pregnant !== cheatWillWrapper) {
				return P.will_become_pregnant.apply(this, arguments);
			}
			var info = makeRollInfo(donor, receiver);
			S.lastRoll = info;

			if (!vanillaWill) {
				// 其他 Mod 接管了判定：代理调用，只记录结果
				info.delegated = true;
				var delegatedResult = origWill.apply(this, arguments);
				info.result = !!delegatedResult;
				return delegatedResult;
			}

			return simulate(this, info);
		}
		P.will_become_pregnant = cheatWillWrapper;

		function cheatInseminatedWrapper(donor, receiver) {
			if (overhaulActive() && P.inseminated !== cheatInseminatedWrapper) {
				// 旧引用：交给当前 Overhaul 链路（其中包含本 Mod 的观察包装）。
				return P.inseminated.apply(this, arguments);
			}
			S.lastRoll = null;
			var result;
			try {
				result = origInseminated.apply(this, arguments);
			} finally {
				var info = S.lastRoll;
				S.lastRoll = null;
				if (info) {
					info.donor = info.donor || donor;
					info.receiver = info.receiver || receiver;
					enqueueRoll(info);
				}
			}
			return result;
		}
		P.inseminated = cheatInseminatedWrapper;

		S.mode = 'vanilla';
		S.wrapOk = true;
		return true;
	}

	function ensurePregnancyIntegration() {
		var P = getPregnancyModule();
		if (!P || typeof P.will_become_pregnant !== 'function' || typeof P.inseminated !== 'function') {
			return false;
		}
		if (overhaulActive()) {
			S.mode = 'overhaul';
			installOverhaulSettlementMarker();
			installOverhaulInseminatedObserver();
			installOverhaulInitiateObserver();
			S.wrapOk = true;
			return true;
		}
		if (S.mode === 'overhaul') S.mode = 'vanilla';
		return wrapVanillaPregnancy();
	}

	function wrapPregnancy() {
		return ensurePregnancyIntegration();
	}

	/* ------------------------------------------------------------------ */
	/* 判定结果显示                                                        */
	/* ------------------------------------------------------------------ */

	// 判定框中显示的避孕套名称：中文优先 cn_name，英文优先 name；
	// 新避孕套在字段缺失时回退到品牌名，其余情况回退到原始 key（保持旧测试/旧数据兼容）。
	function condomDisplayName(condomKey) {
		if (condomKey == null) return L('避孕套', 'condom');
		var key = String(condomKey);
		var item = safeCall(function () {
			return (typeof setup !== 'undefined' && setup && setup.miscitems) ? setup.miscitems[key] : null;
		}, null);
		if (isChinese()) {
			if (item && item.cn_name) return String(item.cn_name);
			if (key === ZERO_FEEL_CONDOM.key) return ZERO_FEEL_CONDOM.zhName;
			return key;
		}
		if (item && item.name) return String(item.name);
		if (key === ZERO_FEEL_CONDOM.key) return ZERO_FEEL_CONDOM.enName;
		return key;
	}

	function buildOverhaulEntryHtml(info) {
		var html = '<div class="cot-pregcheat-roll-entry cot-pregcheat-overhaul-entry">';
		html += '<div class="cot-pregcheat-roll-line">' + L('供体：', 'Donor: ') + '<b>' + esc(info.donorName) + '</b> · ' +
			L('受体：', 'Receiver: ') + '<b>' + esc(info.receiverName) + '</b></div>';

		if (info.overhaulConception) {
			html += '<div class="cot-pregcheat-roll-line">' +
				L('换日结算：已受孕（供体 ', 'Overnight settlement: conceived (donor ') +
				'<b>' + esc(info.donorName) + '</b>' + L(' → 受体 ', ' → receiver ') +
				'<b>' + esc(info.receiverName) + '</b>' + L('）。', ').') + '</div>';
			html += '<div class="cot-pregcheat-roll-line">' + L('结果：', 'Result: ') +
				'<b class="cot-pregcheat-pass">' + L('怀孕', 'Pregnant') + '</b></div>';
			return html + '</div>';
		}

		html += '<div class="cot-pregcheat-roll-line">' +
			L('怀孕判定由 CoT-PregnancyOverhaul 接管（排卵周期 + 精子池，睡眠换日后结算）。',
				'Pregnancy checks are handled by CoT-PregnancyOverhaul (ovulation cycle + sperm pool, settled overnight).') + '</div>';

		var inj = info.injection || {};
		if (inj.injected) {
			var detail = L('已注入有效精子量：<b>', 'Effective sperm injected: <b>') + fmtAmount(inj.amount) + '</b>';
			var notes = [];
			if (inj.condom) {
				var cname = esc(condomDisplayName(inj.condom));
				if (inj.condomBroken) {
					notes.push(cname + L('（已破裂，不套用阻隔）', ' (broken, barrier not applied)'));
				} else {
					notes.push(cname + ' ×' + fmtMult(inj.barrierMultiplier));
				}
			}
			if (inj.spermicide) notes.push(L('含杀精剂', 'spermicide'));
			if (typeof inj.ejaculationMultiplier === 'number' &&
				Math.abs(inj.ejaculationMultiplier - 1) > 1e-9) {
				notes.push(L('多次射精 ×', 'multiple ejaculation ×') + fmtMult(inj.ejaculationMultiplier));
			}
			if (notes.length) detail += L('（', ' (') + notes.join(L('；', '; ')) + L('）', ')');
			html += '<div class="cot-pregcheat-roll-line">' + detail + '</div>';
		} else {
			html += '<div class="cot-pregcheat-roll-line">' +
				L('本次未注入有效精子（可能因已怀孕、不孕、结扎、怀孕内容关闭或避孕套系数为 0）。',
					'No effective sperm was injected (possible reasons: already pregnant, infertile, vasectomy, pregnancy content off, or a zero condom multiplier).') + '</div>';
		}
		if (typeof info.spermTotalAfter === 'number' && isFinite(info.spermTotalAfter)) {
			html += '<div class="cot-pregcheat-roll-line">' +
				L('受体精子池总量：<b>', 'Receiver sperm pool total: <b>') + fmtAmount(info.spermTotalAfter) + '</b></div>';
		}
		html += '<div class="cot-pregcheat-roll-line">' +
			L('结果：本次不即时判定，由换日结算决定。', 'Result: no immediate check; conception is decided by the overnight settlement.') + '</div>';
		return html + '</div>';
	}

	function buildRollEntryHtml(info) {
		if (info.overhaul) return buildOverhaulEntryHtml(info);
		var html = '<div class="cot-pregcheat-roll-entry">';
		html += '<div class="cot-pregcheat-roll-line">' + L('供体：', 'Donor: ') + '<b>' + esc(info.donorName) + '</b> · ' + L('受体：', 'Receiver: ') + '<b>' + esc(info.receiverName) + '</b></div>';

		if (info.delegated) {
			html += '<div class="cot-pregcheat-roll-line">' + L('判定逻辑由其他 Mod 接管，本 Mod 只能读取结果。', 'Pregnancy logic is handled by another mod; this mod can only read the result.') + '</div>';
			html += '<div class="cot-pregcheat-roll-line">' + L('结果：', 'Result: ') + (info.result ? '<b class="cot-pregcheat-pass">' + L('怀孕', 'Pregnant') + '</b>' : '<b class="cot-pregcheat-fail">' + L('未怀孕', 'Not pregnant') + '</b>') + '</div>';
			return html + '</div>';
		}

		if (info.shortCircuit) {
			html += '<div class="cot-pregcheat-roll-line">' + L('本次未进行判定（供体或受体受孕率为 0）。', 'No check was performed (donor or receiver fertility is 0).') + '</div>';
			if (info.reasons && info.reasons.length) {
				html += '<div class="cot-pregcheat-roll-line">' + L('原因：', 'Reason: ') + info.reasons.map(esc).join(L('；', '; ')) + '</div>';
			}
			html += '<div class="cot-pregcheat-roll-line">' + L('结果：', 'Result: ') + '<b class="cot-pregcheat-fail">' + L('未怀孕', 'Not pregnant') + '</b></div>';
			return html + '</div>';
		}

		var condomNote = '';
		if (info.condomMultiplier != null) {
			condomNote = L('（', ' (') + esc(condomDisplayName(info.condomItem || L('避孕套', 'condom'))) + ' ×' + info.condomMultiplier + L('）', ')');
		}
		html += '<div class="cot-pregcheat-roll-line">' + L('供体生育率：<b>', 'Donor fertility: <b>') + fmtPct(info.donorFEffective) + '</b>' + condomNote +
			L(' · 受体受孕率：<b>', ' · Receiver conception chance: <b>') + fmtPct(info.receiverF) + '</b></div>';

		var passText = L('通过', 'Pass');
		var failText = L('失败', 'Fail');
		var dice = L('骰点：供体 ', 'Rolls: donor ') + fmtRoll(info.donorRoll) + ' &lt; ' + fmtPct(info.donorFEffective) + ' → ' +
			(info.donorPassed ? '<span class="cot-pregcheat-pass">' + passText + '</span>' : '<span class="cot-pregcheat-fail">' + failText + '</span>');
		if (info.donorPassed) {
			dice += L('；受体 ', '; receiver ') + fmtRoll(info.receiverRoll) + ' &lt; ' + fmtPct(info.receiverF) + ' → ' +
				(info.receiverPassed ? '<span class="cot-pregcheat-pass">' + passText + '</span>' : '<span class="cot-pregcheat-fail">' + failText + '</span>');
		}
		html += '<div class="cot-pregcheat-roll-line">' + dice + '</div>';
		html += '<div class="cot-pregcheat-roll-line">' + L('结果：', 'Result: ') + (info.result ? '<b class="cot-pregcheat-pass">' + L('怀孕', 'Pregnant') + '</b>' : '<b class="cot-pregcheat-fail">' + L('未怀孕', 'Not pregnant') + '</b>') + '</div>';
		return html + '</div>';
	}

	function buildRollBoxHtml(infos) {
		var hasOverhaul = false;
		for (var k = 0; k < infos.length; k++) {
			if (infos[k] && infos[k].overhaul) { hasOverhaul = true; break; }
		}
		var html = '<div class="cot-pregcheat-roll" id="cot-pregcheat-roll">';
		html += '<div class="cot-pregcheat-roll-title">' + L('怀孕判定', 'Pregnancy Check') + ' <span class="cot-pregcheat-badge">' + L('作弊', 'Cheat') + '</span></div>';
		for (var i = 0; i < infos.length; i++) {
			html += buildRollEntryHtml(infos[i]);
		}
		html += '<div class="cot-pregcheat-hint">' +
			(hasOverhaul
				? L('CoT-PregnancyOverhaul 已接管判定：内射只写入精子池，受孕在排卵窗口内由换日结算实现；本框仅显示注入与结算结果。仅在开启作弊、开启怀孕内容且作弊选项开启时显示。',
					'CoT-PregnancyOverhaul has taken over checks: insemination only fills the sperm pool and conception is decided by overnight settlement within the ovulation window; this box only displays injection and settlement outcomes. Shown only when cheats, pregnancy content, and the cheat option are all enabled.')
				: L('每个内射事件触发一次怀孕判定。仅在开启作弊、开启怀孕内容且作弊选项开启时显示。',
					'Each insemination event triggers one pregnancy check. Shown only when cheats, pregnancy content, and the cheat option are all enabled.')) +
			'</div>';
		return html + '</div>';
	}

	/* ------------------------------------------------------------------ */
	/* DOM 注入：人物面板 / 作弊选项                                       */
	/* ------------------------------------------------------------------ */

	function injectPanel(root) {
		var host = root.querySelector('#character-dialog');
		if (!host) return;
		if (host.querySelector('.cot-pregcheat-panel')) return;
		var html = buildPanelHtml();
		if (!html) return;
		var holder = document.createElement('div');
		holder.innerHTML = html;
		while (holder.firstChild) host.appendChild(holder.firstChild);
	}

	function removeCheatPanelsIn(container) {
		if (!container || typeof container.querySelectorAll !== 'function') return;
		var nodes = container.querySelectorAll('.cot-pregcheat-panel');
		for (var i = nodes.length - 1; i >= 0; i--) {
			if (nodes[i] && nodes[i].parentNode) nodes[i].parentNode.removeChild(nodes[i]);
		}
	}

	function onToggleChange(ev) {
		try {
			State.setVar('$optpregrolldebug', !!(ev && ev.target && ev.target.checked));
		} catch (e) {
			logError(e);
		}
	}

	function buildToggleRow() {
		var row = document.createElement('tr');
		row.className = 'cot-pregcheat-toggle-row';

		var labelCell = document.createElement('td');
		labelCell.className = 'options-col-label';
		labelCell.textContent = L('怀孕调试', 'Pregnancy Debug');

		var contentCell = document.createElement('td');
		contentCell.className = 'options-col-content';
		contentCell.style.textAlign = 'left';

		var label = document.createElement('label');
		var input = document.createElement('input');
		input.type = 'checkbox';
		input.className = 'cot-pregcheat-toggle';
		input.checked = showRollSetting();
		input.addEventListener('change', onToggleChange);
		label.appendChild(input);
		label.appendChild(document.createTextNode(L(' 每次内射后显示怀孕判定（骰点）', ' Show pregnancy check (rolls) after each insemination')));

		var br = document.createElement('br');
		var hint = document.createElement('span');
		hint.className = 'cot-pregcheat-hint';
		hint.textContent = L('显示供体/受体生育率、避孕套修正、骰点与判定结果；默认开启，仅在开启作弊时生效。', 'Shows donor/receiver fertility, condom modifier, rolls, and the result; enabled by default and only effective while cheats are enabled.');

		contentCell.appendChild(label);
		contentCell.appendChild(br);
		contentCell.appendChild(hint);
		row.appendChild(labelCell);
		row.appendChild(contentCell);
		return row;
	}

	function injectCheatToggle(root) {
		var labels = root.querySelectorAll('.options-col-label');
		var anchor = null;
		for (var i = 0; i < labels.length; i++) {
			var labelText = (labels[i].textContent || '').trim();
			// ModI18N 会把原版选项标签翻译成中文，这里同时匹配中英文锚点。
			if (labelText === 'Cheat Toggles' || labelText === '作弊开关') { anchor = labels[i]; break; }
		}
		if (!anchor) return;
		var table = anchor.closest ? anchor.closest('table') : null;
		if (!table) return;
		if (table.querySelector('.cot-pregcheat-toggle-row')) return;
		var row = buildToggleRow();
		var tr = anchor.closest ? anchor.closest('tr') : null;
		if (tr && tr.parentNode === table) {
			table.insertBefore(row, tr.nextSibling);
		} else {
			table.appendChild(row);
		}
	}

	function scan() {
		syncSaveState();
		safeCall(ensurePregnancyIntegration);
		var root = document.getElementById('ui-dialog');
		if (!root) return;
		if (!cheatsOn()) {
			removeCheatPanelsIn(root);
			return;
		}
		injectPanel(root);
		injectCheatToggle(root);
		injectNpcPanel(root);
	}

	function scheduleScan() {
		if (S.scanTimer) return;
		S.scanTimer = setTimeout(function () {
			S.scanTimer = 0;
			safeCall(scan);
		}, 25);
	}

	function installObserver() {
		if (S.observer) return;
		if (typeof MutationObserver === 'undefined') return;
		var root = document.getElementById('ui-dialog') || document.body;
		if (!root) return;
		S.observer = new MutationObserver(scheduleScan);
		S.observer.observe(root, { childList: true, subtree: true });
	}

	/* ------------------------------------------------------------------ */
	/* 新避孕套：无感™避孕套 / Zero-Feel™ condom                           */
	/* ------------------------------------------------------------------ */

	function zeroFeelDescription() {
		return isChinese() ? ZERO_FEEL_CONDOM.zhDescription : ZERO_FEEL_CONDOM.enDescription;
	}

	function zeroFeelShopLabel() {
		return isChinese() ? ZERO_FEEL_CONDOM.zhShopLabel : ZERO_FEEL_CONDOM.enShopLabel;
	}

	function zeroFeelCategoryLabel() {
		return isChinese() ? ZERO_FEEL_CONDOM.zhCategory : ZERO_FEEL_CONDOM.enCategory;
	}

	function escapeRegExpString(s) {
		return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	}

	// 原版 EncounterActs 中唯一的避孕套自控惩罚条件：
	//   <<if $pc.equals(_doer) and $pc.has_inclination("Nature Prevails")>>
	// ModI18N 只翻译块内句子，不翻译该条件，因此中英文版都能匹配。
	var NATURE_PREVAILS_IF_RE = /<<if\b(?=[^>]*\$pc\.equals\(\s*_doer\s*\))(?=[^>]*has_inclination\(\s*(["'])Nature Prevails\1\s*\))[^>]*>>/;
	var ZERO_FEEL_EXEMPTION_RE = new RegExp(
		'_doer\\.condom\\s*(?:isnot|!=|!==)\\s*["\']' +
		escapeRegExpString(ZERO_FEEL_CONDOM.key) + '["\']'
	);

	// 给 EncounterActs 的「自然至上」条件追加无感™避孕套豁免。
	// 只做一次（重复调用不会叠加），其余文本、破套提示和怀孕判定逻辑保持原样。
	function patchEncounterActsSource(text) {
		if (typeof text !== 'string') return text;
		if (ZERO_FEEL_EXEMPTION_RE.test(text)) return text;
		if (!NATURE_PREVAILS_IF_RE.test(text)) return text;
		return text.replace(NATURE_PREVAILS_IF_RE, function (match) {
			return match.slice(0, -2) + ' and (_doer.condom isnot "' + ZERO_FEEL_CONDOM.key + '")>>';
		});
	}

	function findStory() {
		var story = safeCall(function () { return (typeof Story !== 'undefined') ? Story : undefined; }, undefined);
		if (!story || typeof story.get !== 'function') {
			story = safeCall(function () { return window.Story; }, undefined);
		}
		return (story && typeof story.get === 'function') ? story : null;
	}

	function readPassageText(passage) {
		if (!passage) return null;
		var el = passage.element;
		if (el && typeof el.textContent === 'string') return el.textContent;
		// 兜底：测试桩等实现可能把正文放在可读的 text 属性上。
		// 注意 SugarCube 2 的 Passage.text 是只读 getter，实际内容来自 element.textContent。
		if (typeof passage.text === 'string') return passage.text;
		return null;
	}

	function writePassageText(passage, text) {
		if (!passage) return false;
		var el = passage.element;
		if (el) {
			try {
				el.textContent = text;
				return true;
			} catch (e) {
				logError(e);
			}
		}
		// 不能直接赋值 passage.text（SugarCube 2 中它是只读 getter，严格模式下会抛错）；
		// 仅当 text 是可写数据属性时兜底（例如测试桩）。
		try {
			var desc = Object.getOwnPropertyDescriptor(passage, 'text');
			if (desc && desc.writable) {
				passage.text = text;
				return true;
			}
		} catch (ignore) {}
		return false;
	}

	function patchNaturePrevailsExemption(passage) {
		var target = passage;
		if (!target) {
			var story = findStory();
			if (!story) return false;
			target = safeCall(function () { return story.get(ENCOUNTER_ACTS_PASSAGE); }, null);
			if (!target) return false;
		}
		var text = readPassageText(target);
		if (typeof text !== 'string') return false;
		var patched = patchEncounterActsSource(text);
		if (patched === text) {
			// 已经修补过，或 Passage 结构/条件已变化而没有可修补的目标。
			return ZERO_FEEL_EXEMPTION_RE.test(text) && NATURE_PREVAILS_IF_RE.test(text);
		}
		return writePassageText(target, patched);
	}

	// 注册新避孕套到 setup.miscitems（幂等）。
	// 主要指标与 "ultra thin condom" 一致，仅 breakRate 改为极高概率。
	function ensureZeroFeelCondom() {
		var items = safeCall(function () {
			return (typeof setup !== 'undefined' && setup) ? setup.miscitems : null;
		}, null);
		if (!items || typeof items !== 'object') return false;
		var item = items[ZERO_FEEL_CONDOM.key];
		if (!item || typeof item !== 'object') {
			item = {};
			items[ZERO_FEEL_CONDOM.key] = item;
		}
		item.price = ZERO_FEEL_CONDOM.price;
		item['purchase quantity'] = ZERO_FEEL_CONDOM.quantity;
		item.fertilityMultiplier = ZERO_FEEL_CONDOM.fertilityMultiplier;
		item.pleasureMultiplier = ZERO_FEEL_CONDOM.pleasureMultiplier;
		item.breakRate = ZERO_FEEL_CONDOM.breakRate;
		item.name = ZERO_FEEL_CONDOM.enName;
		// ModI18N 汉化后的 EncounterRound / EncounterActs 会用 cn_name 显示中文名。
		item.cn_name = ZERO_FEEL_CONDOM.zhName;
		item.description = zeroFeelDescription();
		return true;
	}

	function isCategoryEntry(entry) {
		return !!(entry && typeof entry === 'object' && !entry.type);
	}

	function findZeroFeelCategoryIndex(items) {
		for (var i = 0; i < items.length; i++) {
			var entry = items[i];
			if (isCategoryEntry(entry) &&
				(entry.label === ZERO_FEEL_CONDOM.enCategory || entry.label === ZERO_FEEL_CONDOM.zhCategory)) {
				return i;
			}
		}
		return -1;
	}

	// 在 Sticky Steve's 成人商店上架无感™避孕套（幂等）。
	function ensureZeroFeelShopEntry() {
		var shop = safeCall(function () {
			if (typeof setup === 'undefined' || !setup || !setup.Shops || !setup.Shops.db) return null;
			return setup.Shops.db[ZERO_FEEL_SHOP_NAME];
		}, null);
		if (!shop || !Array.isArray(shop.items)) return false;
		var items = shop.items;
		var label = zeroFeelShopLabel();
		var category = zeroFeelCategoryLabel();
		var idx = -1;
		for (var i = 0; i < items.length; i++) {
			if (items[i] && typeof items[i] === 'object' && items[i].item === ZERO_FEEL_CONDOM.key) {
				idx = i;
				break;
			}
		}
		if (idx !== -1) {
			// 已上架：只同步标签（便于语言检测变化后重新调用），不重复插入。
			items[idx].label = label;
			if (!items[idx].type) items[idx].type = 'misc';
			var before = idx > 0 ? items[idx - 1] : null;
			if (isCategoryEntry(before) &&
				(before.label === ZERO_FEEL_CONDOM.enCategory || before.label === ZERO_FEEL_CONDOM.zhCategory)) {
				before.label = category;
			} else if (findZeroFeelCategoryIndex(items) === -1) {
				items.splice(idx, 0, { label: category });
			}
			return true;
		}
		var entry = { label: label, type: 'misc', item: ZERO_FEEL_CONDOM.key };
		var catIndex = findZeroFeelCategoryIndex(items);
		if (catIndex !== -1) {
			// 已有 Condoms 分类（例如其他 Mod 添加）：并入该分类末尾。
			items[catIndex].label = category;
			var insertAt = items.length;
			for (var j = catIndex + 1; j < items.length; j++) {
				if (isCategoryEntry(items[j])) {
					insertAt = j;
					break;
				}
			}
			items.splice(insertAt, 0, entry);
		} else {
			items.push({ label: category });
			items.push(entry);
		}
		return true;
	}

	function ensureZeroFeelContent() {
		var itemOk = safeCall(ensureZeroFeelCondom, false);
		var shopOk = safeCall(ensureZeroFeelShopEntry, false);
		var passageOk = safeCall(function () { return patchNaturePrevailsExemption(); }, false);
		safeCall(installZeroFeelActLabelHook);
		S.content.item = !!itemOk;
		S.content.shop = !!shopOk;
		S.content.passage = !!passageOk;
		S.contentReady = !!(itemOk && shopOk && passageOk);
		return S.contentReady;
	}

	// ModI18N 翻译后的 available_acts() 仍会把原始 key 拼进动作名
	// （例如中文 "戴上Zero-feel™ Condom" / 英文 "Wear Zero-feel™ Condom"）。
	// 这里只改写 act_name_for() 的显示文本（不改变动作名本身，避免影响 do_act 的解析），
	// 让按钮在中文下显示为「戴上无感™避孕套」，英文下显示为 "Wear Zero-Feel™ Condom"。
	function localizeZeroFeelActLabel(label) {
		if (typeof label !== 'string' || label.toLowerCase().indexOf('zero-feel') === -1) return label;
		var target = isChinese() ? ZERO_FEEL_CONDOM.zhName : ZERO_FEEL_CONDOM.enName;
		var capitalized = ZERO_FEEL_CONDOM.key.replace(/(^\w{1})|(\s+\w{1})/g, function (letter) {
			return letter.toUpperCase();
		});
		return label.split(capitalized).join(target).split(ZERO_FEEL_CONDOM.key).join(target);
	}

	function installZeroFeelActLabelHook() {
		var PersonCtor = safeCall(function () {
			return (typeof Person !== 'undefined') ? Person : window.Person;
		}, null);
		if (!PersonCtor || !PersonCtor.prototype || typeof PersonCtor.prototype.act_name_for !== 'function') return false;
		var orig = PersonCtor.prototype.act_name_for;
		if (orig.__cotPregCheatZeroFeelActLabel) return true;
		var wrapped = function (actname, target) {
			var label = orig.apply(this, arguments);
			return localizeZeroFeelActLabel(label);
		};
		wrapped.__cotPregCheatZeroFeelActLabel = true;
		PersonCtor.prototype.act_name_for = wrapped;
		return true;
	}

	// 安装注入钩子：init 时、:storyready 时以及每次进入 EncounterActs 前都尝试
	// 完成注册/修补，以兼容 ModI18N 替换 passage 或脚本加载时机不同。
	function installContentHooks() {
		if (S.contentHooked) return;
		var jq = window.jQuery;
		if (!jq) return;
		S.contentHooked = true;
		jq(document).on(':storyinit', function () {
			clearPendingState();
		});
		jq(document).on(':enginerestart', function () {
			clearPendingState();
		});
		jq(document).on(':storyready', function () {
			syncSaveState();
			safeCall(ensurePregnancyIntegration);
			safeCall(ensureZeroFeelContent);
		});
		jq(document).on(':passageinit', function (ev) {
			syncSaveState();
			safeCall(ensurePregnancyIntegration);
			safeCall(function () {
				var p = ev && ev.passage;
				if (p && p.title === ENCOUNTER_ACTS_PASSAGE) patchNaturePrevailsExemption(p);
				if (!S.content.item || !S.content.shop) ensureZeroFeelContent();
			});
		});
		jq(document).on(':passagestart', function (ev) {
			syncSaveState();
			safeCall(ensurePregnancyIntegration);
			safeCall(function () {
				var p = ev && ev.passage;
				if (p && p.title === ENCOUNTER_ACTS_PASSAGE) patchNaturePrevailsExemption(p);
			});
		});
	}

	/* ------------------------------------------------------------------ */
	/* 初始化与事件                                                        */
	/* ------------------------------------------------------------------ */

	function installPassageHook() {
		var jq = window.jQuery;
		if (!jq) return;
		jq(document).on(':passagerender', function (ev) {
			try {
				syncSaveState();
				safeCall(ensurePregnancyIntegration);
				if (!S.pending.length) return;
				var infos = S.pending.splice(0);
				if (!shouldShowRoll()) return;
				var content = ev && ev.content;
				if (!content) return;
				jq(content).append(buildRollBoxHtml(infos));
			} catch (e) {
				logError(e);
				S.pending.length = 0;
			}
		});
	}

	function init() {
		if (S.initialized) return true;
		if (typeof setup === 'undefined' || !setup || !setup.Pregnancy) return false;
		S.initialized = true;
		syncSaveState();
		safeCall(installSaveHooks);
		S.wrapOk = wrapPregnancy();
		installObserver();
		safeCall(installContentHooks);
		safeCall(ensureZeroFeelContent);
		safeCall(scan);
		return true;
	}

	// 暴露少量调试/测试接口
	window.COTPregCheat = {
		version: MOD_VERSION,
		state: S,
		shouldShowRoll: shouldShowRoll,
		buildPanelHtml: function () { return safeCall(buildPanelHtml, ''); },
		buildNpcPanelHtml: function (npc) { return safeCall(function () { return buildNpcPanelHtml(npc); }, ''); },
		buildRollBoxHtml: buildRollBoxHtml,
		scan: function () { safeCall(scan); },
		injectPanel: function (root) { safeCall(function () { injectPanel(root); }); },
		injectCheatToggle: function (root) { safeCall(function () { injectCheatToggle(root); }); },
		wrapPregnancy: function () { return safeCall(wrapPregnancy, false); },
		isOverhaulActive: function () { return safeCall(overhaulActive, false); },
		zeroFeelCondomKey: ZERO_FEEL_CONDOM.key,
		ensureContent: function () { return safeCall(ensureZeroFeelContent, false); },
		patchNaturePrevailsExemption: function (passage) {
			return safeCall(function () { return patchNaturePrevailsExemption(passage); }, false);
		},
		init: function () { return safeCall(init, false); }
	};

	try {
		installPassageHook();
	} catch (e) {
		logError(e);
	}

	try {
		installContentHooks();
	} catch (e) {
		logError(e);
	}

	try {
		if (!init()) {
			var jq = window.jQuery;
			if (jq) {
				jq(document).one(':storyready', function () {
					try { init(); } catch (e) { logError(e); }
				});
			}
			setTimeout(function () {
				try { init(); } catch (e) { logError(e); }
				safeCall(installContentHooks);
			}, 0);
			installObserver();
		}
	} catch (e) {
		logError(e);
	}

	// 脚本拼接顺序或 init 时机不同（如 Overhaul 在 setup.Pregnancy 就绪后才完成包装），
	// 在启动后补几次轻量对账，确保最终收敛到 Overhaul 只读集成模式。
	function scheduleIntegrationRetries() {
		var delays = [0, 100, 400];
		for (var i = 0; i < delays.length; i++) {
			(function (delay) {
				try {
					setTimeout(function () {
						safeCall(function () {
							syncSaveState();
							installSaveHooks();
							ensurePregnancyIntegration();
						});
					}, delay);
				} catch (ignore) {}
			})(delays[i]);
		}
	}
	safeCall(scheduleIntegrationRetries);
})();
