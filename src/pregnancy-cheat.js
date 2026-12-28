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
		content: { item: false, shop: false, passage: false },
		contentReady: false,
		contentHooked: false,
		lastRoll: null,
		pending: [],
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
		var P;
		try { P = setup.Pregnancy; } catch (e) { return ''; }
		if (!P) return '';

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
			var cyc = safeCall(function () { return P.cycle_day(pc); }, 0);
			var fert = safeCall(function () { return P.fertility_today(pc); }, 0);
			var windowLabel = (cyc >= 8 && cyc <= 15) ? L('（易孕窗口）', ' (fertile window)') : '';
			rows.push(L('周期：第 <b>', 'Cycle: day <b>') + cyc + L('</b> / 28 天', '</b> / 28') + windowLabel);
			rows.push(L('今日受孕率：<b>', "Today's conception chance: <b>") + fmtPct(fert) + '</b>');
			rows.push(L('单次无套内射（对方可生育）：<b>', 'Single unprotected insemination (if the other can conceive): <b>') + fmtPct(fert) + '</b>');
			var cm = condomMultiplierRange();
			if (cm && fert > 0) {
				rows.push(L('对方戴避孕套时：<b>', 'If the other wears a condom: <b>') + fmtPct(fert * cm.min) + ' ~ ' + fmtPct(fert * cm.max) + '</b>');
			}
		}

		if (canGive) {
			var donorF = safeCall(function () { return P.fertility_today(pc); }, 0);
			rows.push(L('供体今日生育率：<b>', "Today's donor fertility: <b>") + fmtPct(donorF) + '</b>');
			rows.push(L('单次内射使对方怀孕：<b>', 'Single insemination chance to impregnate the other: <b>') + fmtPct(donorF) + L('</b> × 对方受孕率', '</b> × their conception chance'));
			if (!canGet && safeCall(function () { return P.has_vasectomy(pc); }, false)) {
				rows.push(L('已做输精管结扎手术。', 'Has had a vasectomy.'));
			}
		}

		// 避孕状态
		if (canGet) {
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

		var mult = v.optfertility;
		if (typeof mult === 'number' && Math.abs(mult - 1) > 1e-9) {
			rows.push(L('生育率倍率：×', 'Fertility multiplier: ×') + mult + L('（难度选项）', ' (difficulty option)'));
		}

		var hint = L('按当前周期、避孕状态与生育率设置实时计算。实际判定 = 供体生育率 × 受体受孕率（再乘避孕套系数），两者需分别通过骰点。', 'Calculated live from the current cycle, contraception, and fertility settings. Actual check = donor fertility × receiver conception chance (then multiplied by the condom factor); both must pass separate rolls.');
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
		var P;
		try { P = setup.Pregnancy; } catch (e) { return ''; }
		if (!P) return '';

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
		var fert = safeCall(function () { return P.fertility_today(obj); }, undefined);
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
		var pcFert = safeCall(function () { return v.pc ? P.fertility_today(v.pc) : undefined; }, undefined);
		var cm = condomMultiplierRange();

		if (canGet && !pregnant) {
			var cyc = safeCall(function () { return P.cycle_day(obj); }, 0);
			var windowLabel = (cyc >= 8 && cyc <= 15) ? L('（易孕窗口）', ' (fertile window)') : '';
			rows.push(L('周期：第 <b>', 'Cycle: day <b>') + cyc + L('</b> / 28 天', '</b> / 28') + windowLabel);
			rows.push(L('今日受孕率（作为受体）：<b>', "Today's conception chance (as receiver): <b>") + fmtPct(fert) + '</b>');
			if (pcCanGive && typeof pcFert === 'number') {
				var pcToNpc = pcFert * fert;
				rows.push(L('你内射 ', 'You inseminate ') + esc(name) + L('（无套）：<b>', ' (unprotected): <b>') + fmtPct(pcToNpc) + '</b>');
				if (cm && pcToNpc > 0) {
					rows.push(L('你戴避孕套时：<b>', 'When you wear a condom: <b>') + fmtPct(pcToNpc * cm.min) + ' ~ ' + fmtPct(pcToNpc * cm.max) + '</b>');
				}
			}
			var contraceptives = [];
			if (safeCall(function () { return P.on_birth_control(obj); }, false)) contraceptives.push(L('口服避孕药', 'Oral contraceptives'));
			if (safeCall(function () { return P.has_iud(obj); }, false)) contraceptives.push(L('宫内节育器 / 皮下埋植', 'IUD / implant'));
			rows.push(L('避孕：', 'Contraception: ') + (contraceptives.length ? contraceptives.join(L('、', ', ')) : L('无', 'None')));
		}

		if (canGive && !pregnant) {
			rows.push(L('今日供体生育率：<b>', "Today's donor fertility: <b>") + fmtPct(fert) + '</b>');
			if (pcCanGet && typeof pcFert === 'number') {
				var npcToPc = fert * pcFert;
				rows.push(esc(name) + L(' 内射你（无套）：<b>', ' inseminates you (unprotected): <b>') + fmtPct(npcToPc) + L('</b>（你今日受孕率 ', '</b> (your conception chance today: ') + fmtPct(pcFert) + L('）', ')'));
				if (cm && npcToPc > 0) {
					rows.push(L('戴避孕套时：<b>', 'When a condom is worn: <b>') + fmtPct(npcToPc * cm.min) + ' ~ ' + fmtPct(npcToPc * cm.max) + '</b>');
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

		var hint = L('基于当前周期、避孕状态与生育率设置计算。实际判定 = 供体生育率 × 受体受孕率（再乘避孕套系数），两者需分别通过骰点。作弊显示可能剧透 NPC 的隐藏状态。', 'Calculated from the current cycle, contraception, and fertility settings. Actual check = donor fertility × receiver conception chance (then multiplied by the condom factor); both must pass separate rolls. Cheat display may spoil hidden NPC state.');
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
			info.reasons = collectReasons(info);
			S.pending.push(info);
			if (S.pending.length > 8) S.pending.splice(0, S.pending.length - 8);
		} catch (e) {
			logError(e);
		}
	}

	function wrapPregnancy() {
		if (S.wrapOk) return true;
		var P;
		try { P = setup.Pregnancy; } catch (e) { P = null; }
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

		P.will_become_pregnant = function (donor, receiver) {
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
		};

		P.inseminated = function (donor, receiver) {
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
		};

		S.wrapOk = true;
		return true;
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

	function buildRollEntryHtml(info) {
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
		var html = '<div class="cot-pregcheat-roll" id="cot-pregcheat-roll">';
		html += '<div class="cot-pregcheat-roll-title">' + L('怀孕判定', 'Pregnancy Check') + ' <span class="cot-pregcheat-badge">' + L('作弊', 'Cheat') + '</span></div>';
		for (var i = 0; i < infos.length; i++) {
			html += buildRollEntryHtml(infos[i]);
		}
		html += '<div class="cot-pregcheat-hint">' + L('每个内射事件触发一次怀孕判定。仅在开启作弊、开启怀孕内容且作弊选项开启时显示。', 'Each insemination event triggers one pregnancy check. Shown only when cheats, pregnancy content, and the cheat option are all enabled.') + '</div>';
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
		if (!cheatsOn()) return;
		var root = document.getElementById('ui-dialog');
		if (!root) return;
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
		jq(document).on(':storyready', function () {
			safeCall(ensureZeroFeelContent);
		});
		jq(document).on(':passageinit', function (ev) {
			safeCall(function () {
				var p = ev && ev.passage;
				if (p && p.title === ENCOUNTER_ACTS_PASSAGE) patchNaturePrevailsExemption(p);
				if (!S.content.item || !S.content.shop) ensureZeroFeelContent();
			});
		});
		jq(document).on(':passagestart', function (ev) {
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
})();
