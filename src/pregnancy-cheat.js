/*!
 * SPDX-License-Identifier: MIT
 * CoT Pregnancy Cheat（CoT 怀孕概率作弊）v1.1.1
 *
 * 为 Course of Temptation（SugarCube 2）提供两个作弊相关功能：
 *   1. 开启作弊时，在「人物面板」（Character 对话框）显示主角的怀孕概率明细；
 *   2. 开启作弊时，在「NPC 人物信息面板」（View Person 对话框）显示该 NPC 的
 *      怀孕概率明细（周期/受孕率/供体生育率/双方单次内射概率/避孕状态/怀孕状态）；
 *   3. 在「选项 → 作弊」页提供开关（默认开启）：每次阴道内射后，
 *      在正文末尾显示本次怀孕判定的双方生育率、避孕套修正、骰点与结果。
 *
 * 本 Mod 只做「显示」，不改变原版任何判定概率：
 *   - 重写 setup.Pregnancy.will_become_pregnant 时完全复刻原版逻辑与随机数消耗顺序；
 *   - 若检测到该函数已被其他 Mod 改写，则改为代理调用，只读取结果、不再复刻判定。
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

	var MOD_VERSION = '1.1.1';
	var LOG_PREFIX = '[CoT PregnancyCheat]';
	var DEFAULT_SHOW_ROLL = true; // 作弊选项中该显示开关的默认值（未设置时）

	if (window.__cotPregnancyCheatLoaded) return;
	window.__cotPregnancyCheatLoaded = true;

	var S = {
		initialized: false,
		wrapOk: false,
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
		if (v && v.pc && safeCall(function () { return v.pc.equals(npc); }, false)) return '你';
		var n = safeCall(function () { return setup.people.get_name(npc); }, undefined);
		if (!n) {
			// 兜底：临时 NPC / 不在人物数据库中的对象
			n = (typeof npc === 'string') ? npc : (npc && (npc.person || npc.name)) || '?';
		}
		return (n === 'PC') ? '你' : n;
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

	/* ------------------------------------------------------------------ */
	/* 人物面板：怀孕概率                                                   */
	/* ------------------------------------------------------------------ */

	function wrapPanelHtml(rows, hint, titleText, panelKind) {
		var isNpc = panelKind === 'npc';
		var id = isNpc ? 'cot-pregcheat-npc-panel' : 'cot-pregcheat-panel';
		var cls = 'cot-pregcheat-panel' + (isNpc ? ' cot-pregcheat-npc-panel' : '');
		var title = titleText || '怀孕概率';
		var html = '<div class="' + cls + '" id="' + id + '">';
		html += '<div class="cot-pregcheat-title">' + title + ' <span class="cot-pregcheat-badge">作弊</span></div>';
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
			return wrapPanelHtml(['怀孕内容已在「内容选项」中关闭。'], null);
		}

		var pc = v.pc;
		var rows = [];
		var canGet = safeCall(function () { return P.can_get_pregnant(pc); }, false);
		var canGive = safeCall(function () { return P.can_get_someone_pregnant(pc); }, false);
		var pregnant = safeCall(function () { return P.is_pregnant(pc); }, false);

		if (!canGet && !canGive) {
			rows.push('你没有可以让自己或他人怀孕的生理条件。');
		}

		if (pregnant) {
			var info = safeCall(function () { return P.get_pregnancy_info(pc); }, null);
			var tri = safeCall(function () { return P.trimester(pc); }, 0);
			var days = safeCall(function () { return P.days_pregnant(pc); }, 0);
			var dur = safeCall(function () { return P.duration(); }, 0);
			var due = info ? (info.start + dur) : 0;
			var left = due ? Math.max(0, due - v.gameday) : 0;
			rows.push('已怀孕：第 <b>' + days + '</b> 天（第' + trimesterLabel(tri) + '孕期），预产日：第 ' + due + ' 天（还有 ' + left + ' 天）');
			if (info && info.donor) {
				rows.push('记录中的供体：<b>' + esc(info.donor === 'PC' ? '你' : info.donor) + '</b>');
			}
			rows.push('受孕率：<b>0%</b>（已怀孕）');
		}

		if (canGet && !pregnant) {
			var cyc = safeCall(function () { return P.cycle_day(pc); }, 0);
			var fert = safeCall(function () { return P.fertility_today(pc); }, 0);
			var windowLabel = (cyc >= 8 && cyc <= 15) ? '（易孕窗口）' : '';
			rows.push('周期：第 <b>' + cyc + '</b> / 28 天' + windowLabel);
			rows.push('今日受孕率：<b>' + fmtPct(fert) + '</b>');
			rows.push('单次无套内射（对方可生育）：<b>' + fmtPct(fert) + '</b>');
			var cm = condomMultiplierRange();
			if (cm && fert > 0) {
				rows.push('对方戴避孕套时：<b>' + fmtPct(fert * cm.min) + ' ~ ' + fmtPct(fert * cm.max) + '</b>');
			}
		}

		if (canGive) {
			var donorF = safeCall(function () { return P.fertility_today(pc); }, 0);
			rows.push('供体今日生育率：<b>' + fmtPct(donorF) + '</b>');
			rows.push('单次内射使对方怀孕：<b>' + fmtPct(donorF) + '</b> × 对方受孕率');
			if (!canGet && safeCall(function () { return P.has_vasectomy(pc); }, false)) {
				rows.push('已做输精管结扎手术。');
			}
		}

		// 避孕状态
		if (canGet) {
			var contraceptives = [];
			if (safeCall(function () { return P.on_birth_control(pc); }, false)) {
				var missed = safeCall(function () { return P.pills_missed(); }, 0);
				contraceptives.push('口服避孕药（近三天漏服 ' + missed + ' 天）');
			}
			if (safeCall(function () { return P.has_iud(pc); }, false)) {
				contraceptives.push('宫内节育器 / 皮下埋植');
			}
			rows.push('避孕：' + (contraceptives.length ? contraceptives.join('、') : '无'));
		}

		var mult = v.optfertility;
		if (typeof mult === 'number' && Math.abs(mult - 1) > 1e-9) {
			rows.push('生育率倍率：×' + mult + '（难度选项）');
		}

		var hint = '按当前周期、避孕状态与生育率设置实时计算。实际判定 = 供体生育率 × 受体受孕率（再乘避孕套系数），两者需分别通过骰点。';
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

		var title = '怀孕概率 · ' + esc(name);
		if (!pregContentOn()) {
			return wrapPanelHtml(['怀孕内容已在「内容选项」中关闭。'], null, title, 'npc');
		}

		var canGet = safeCall(function () { return P.can_get_pregnant(obj); }, false);
		var canGive = safeCall(function () { return P.can_get_someone_pregnant(obj); }, false);
		var pregnant = safeCall(function () { return P.is_pregnant(obj); }, false);
		var fert = safeCall(function () { return P.fertility_today(obj); }, undefined);
		if (fert === undefined) {
			return wrapPanelHtml(
				['无法读取该 NPC 的怀孕数据（临时 NPC 或人物数据缺失）。'],
				null, title, 'npc'
			);
		}

		var rows = [];
		if (!canGet && !canGive) {
			rows.push('该 NPC 没有可以让自己或他人怀孕的生理条件。');
		}

		if (pregnant) {
			var info = safeCall(function () { return P.get_pregnancy_info(obj); }, null);
			var tri = safeCall(function () { return P.trimester(obj); }, 0);
			var days = safeCall(function () { return P.days_pregnant(obj); }, 0);
			var dur = safeCall(function () { return P.duration(); }, 0);
			var due = info ? (info.start + dur) : 0;
			var left = due ? Math.max(0, due - v.gameday) : 0;
			rows.push('已怀孕：第 <b>' + days + '</b> 天（第' + trimesterLabel(tri) + '孕期），预产日：第 ' + due + ' 天（还有 ' + left + ' 天）');
			if (info && info.donor) {
				rows.push('记录中的供体：<b>' + esc(info.donor === 'PC' ? '你' : info.donor) + '</b>');
			}
			rows.push('受孕率：<b>0%</b>（已怀孕）');
		}

		var pcCanGet = safeCall(function () { return v.pc ? P.can_get_pregnant(v.pc) : false; }, false);
		var pcCanGive = safeCall(function () { return v.pc ? P.can_get_someone_pregnant(v.pc) : false; }, false);
		var pcFert = safeCall(function () { return v.pc ? P.fertility_today(v.pc) : undefined; }, undefined);
		var cm = condomMultiplierRange();

		if (canGet && !pregnant) {
			var cyc = safeCall(function () { return P.cycle_day(obj); }, 0);
			var windowLabel = (cyc >= 8 && cyc <= 15) ? '（易孕窗口）' : '';
			rows.push('周期：第 <b>' + cyc + '</b> / 28 天' + windowLabel);
			rows.push('今日受孕率（作为受体）：<b>' + fmtPct(fert) + '</b>');
			if (pcCanGive && typeof pcFert === 'number') {
				var pcToNpc = pcFert * fert;
				rows.push('你内射 ' + esc(name) + '（无套）：<b>' + fmtPct(pcToNpc) + '</b>');
				if (cm && pcToNpc > 0) {
					rows.push('你戴避孕套时：<b>' + fmtPct(pcToNpc * cm.min) + ' ~ ' + fmtPct(pcToNpc * cm.max) + '</b>');
				}
			}
			var contraceptives = [];
			if (safeCall(function () { return P.on_birth_control(obj); }, false)) contraceptives.push('口服避孕药');
			if (safeCall(function () { return P.has_iud(obj); }, false)) contraceptives.push('宫内节育器 / 皮下埋植');
			rows.push('避孕：' + (contraceptives.length ? contraceptives.join('、') : '无'));
		}

		if (canGive && !pregnant) {
			rows.push('今日供体生育率：<b>' + fmtPct(fert) + '</b>');
			if (pcCanGet && typeof pcFert === 'number') {
				var npcToPc = fert * pcFert;
				rows.push(esc(name) + ' 内射你（无套）：<b>' + fmtPct(npcToPc) + '</b>（你今日受孕率 ' + fmtPct(pcFert) + '）');
				if (cm && npcToPc > 0) {
					rows.push('戴避孕套时：<b>' + fmtPct(npcToPc * cm.min) + ' ~ ' + fmtPct(npcToPc * cm.max) + '</b>');
				}
			}
			if (!canGet && safeCall(function () { return P.has_vasectomy(obj); }, false)) {
				rows.push('该 NPC 已做输精管结扎。');
			}
		}

		var mult = v.optfertility;
		if (typeof mult === 'number' && Math.abs(mult - 1) > 1e-9) {
			rows.push('生育率倍率：×' + mult + '（难度选项）');
		}

		var hint = '基于当前周期、避孕状态与生育率设置计算。实际判定 = 供体生育率 × 受体受孕率（再乘避孕套系数），两者需分别通过骰点。作弊显示可能剧透 NPC 的隐藏状态。';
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
			if (!pregContentOn()) out.push('怀孕内容未开启');
			var recv = info.receiver, donor = info.donor;
			if (recv) {
				if (P.is_pregnant(recv)) out.push('受体已怀孕');
				else if (!P.can_get_pregnant(recv)) out.push('受体不能怀孕');
				else if (!P.is_fertile(recv)) out.push('受体生育率为 0（年龄）');
				else if (P.has_iud(recv)) out.push('受体有宫内节育器/皮下埋植');
			}
			if (donor) {
				if (!P.is_fertile(donor)) out.push('供体生育率为 0（年龄）');
				else if (P.has_vasectomy(donor)) out.push('供体已结扎');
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
				console.warn(LOG_PREFIX, 'will_become_pregnant 似乎已被其他 Mod 修改，将只读取结果、不再复刻骰点。');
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

	function buildRollEntryHtml(info) {
		var html = '<div class="cot-pregcheat-roll-entry">';
		html += '<div class="cot-pregcheat-roll-line">供体：<b>' + esc(info.donorName) + '</b> · 受体：<b>' + esc(info.receiverName) + '</b></div>';

		if (info.delegated) {
			html += '<div class="cot-pregcheat-roll-line">判定逻辑由其他 Mod 接管，本 Mod 只能读取结果。</div>';
			html += '<div class="cot-pregcheat-roll-line">结果：' + (info.result ? '<b class="cot-pregcheat-pass">怀孕</b>' : '<b class="cot-pregcheat-fail">未怀孕</b>') + '</div>';
			return html + '</div>';
		}

		if (info.shortCircuit) {
			html += '<div class="cot-pregcheat-roll-line">本次未进行判定（供体或受体受孕率为 0）。</div>';
			if (info.reasons && info.reasons.length) {
				html += '<div class="cot-pregcheat-roll-line">原因：' + info.reasons.map(esc).join('；') + '</div>';
			}
			html += '<div class="cot-pregcheat-roll-line">结果：<b class="cot-pregcheat-fail">未怀孕</b></div>';
			return html + '</div>';
		}

		var condomNote = '';
		if (info.condomMultiplier != null) {
			condomNote = '（' + esc(info.condomItem || '避孕套') + ' ×' + info.condomMultiplier + '）';
		}
		html += '<div class="cot-pregcheat-roll-line">供体生育率：<b>' + fmtPct(info.donorFEffective) + '</b>' + condomNote +
			' · 受体受孕率：<b>' + fmtPct(info.receiverF) + '</b></div>';

		var dice = '骰点：供体 ' + fmtRoll(info.donorRoll) + ' &lt; ' + fmtPct(info.donorFEffective) + ' → ' +
			(info.donorPassed ? '<span class="cot-pregcheat-pass">通过</span>' : '<span class="cot-pregcheat-fail">失败</span>');
		if (info.donorPassed) {
			dice += '；受体 ' + fmtRoll(info.receiverRoll) + ' &lt; ' + fmtPct(info.receiverF) + ' → ' +
				(info.receiverPassed ? '<span class="cot-pregcheat-pass">通过</span>' : '<span class="cot-pregcheat-fail">失败</span>');
		}
		html += '<div class="cot-pregcheat-roll-line">' + dice + '</div>';
		html += '<div class="cot-pregcheat-roll-line">结果：' + (info.result ? '<b class="cot-pregcheat-pass">怀孕</b>' : '<b class="cot-pregcheat-fail">未怀孕</b>') + '</div>';
		return html + '</div>';
	}

	function buildRollBoxHtml(infos) {
		var html = '<div class="cot-pregcheat-roll" id="cot-pregcheat-roll">';
		html += '<div class="cot-pregcheat-roll-title">怀孕判定 <span class="cot-pregcheat-badge">作弊</span></div>';
		for (var i = 0; i < infos.length; i++) {
			html += buildRollEntryHtml(infos[i]);
		}
		html += '<div class="cot-pregcheat-hint">每个内射事件触发一次怀孕判定。仅在开启作弊、开启怀孕内容且作弊选项开启时显示。</div>';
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
		labelCell.textContent = 'Pregnancy Debug';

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
		label.appendChild(document.createTextNode(' 每次内射后显示怀孕判定（骰点）'));

		var br = document.createElement('br');
		var hint = document.createElement('span');
		hint.className = 'cot-pregcheat-hint';
		hint.textContent = '显示供体/受体生育率、避孕套修正、骰点与判定结果；默认开启，仅在开启作弊时生效。';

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
			if ((labels[i].textContent || '').trim() === 'Cheat Toggles') { anchor = labels[i]; break; }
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
		init: function () { return safeCall(init, false); }
	};

	try {
		installPassageHook();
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
			}, 0);
			installObserver();
		}
	} catch (e) {
		logError(e);
	}
})();
