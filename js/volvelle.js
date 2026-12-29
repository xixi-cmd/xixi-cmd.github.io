/* Volvelle — 径向圆盘右键菜单（按 beUI 规格用原生 JS 实现）
 * 用法：window.Volvelle(rootEl, { items, value, defaultValue, onChoose, labels, ignoreContextMenu })
 * items: [{ id, name, key, icon(svg 内部标记), value, note, actions:[{name,value,note}] }]
 */
(() => {
    'use strict';

/* ================= 常量 ================= */
            const TAU = Math.PI * 2;
            const NS = 'http://www.w3.org/2000/svg';

            const GAP = 6;
            const HUB = 13 * GAP;
            const RING = 9 * GAP;
            const SWELL = 3 * GAP;
            const BAND = 7 * GAP;
            const CORNER = 2 * GAP;
            const PILL_H = 4 * GAP;
            const REACH = HUB + GAP + RING + SWELL + GAP + BAND + 5 * GAP;
            const FISH = 1.15;
            const GRIP = 0.16;
            const ICON = 28;
            const SLOP = 8;

            const DEFAULTS = {
                trigger: '{name}. Open the wheel',
                question: 'Where to?',
                space: 'Space',
                menu: 'Choose a destination',
                instructions:
                    'Left and right select items. Down and up browse actions. Enter chooses. Escape cancels.'
            };

            /* ================= 几何 ================= */
            const mix = (a, b, t) => a + (b - a) * t;
            const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
            const smooth = (a, b, v) => {
                const t = clamp((v - a) / (b - a));
                return t * t * (3 - 2 * t);
            };
            const wrap = (a) => ((((a + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
            const at = (r, a) => [r * Math.sin(a), -r * Math.cos(a)];
            const bell = (d, s) => Math.exp(-((d / s) ** 2));

            function fisheye(d, power) {
                const s = Math.sign(d);
                const x = Math.abs(d) / Math.PI;
                if (x > 1) return s * (TAU - fisheye(TAU - Math.abs(d), power));
                return (s * Math.PI * (power + 1) * x) / (power * x + 1);
            }

            const fmt = (n) => n.toFixed(2);
            const pt = ([x, y]) => `${fmt(x)} ${fmt(y)}`;
            const K = 0.56;

            function piece(a0, a1, inner, outer, gap, corner) {
                const mid = (a0 + a1) / 2;
                const ri = inner(mid);
                const ro = outer(mid);
                const tuck = (r) => Math.asin(Math.min(0.99, gap / 2 / Math.max(r, 1)));
                const wide = (a1 - a0 - 2 * tuck(ri)) * ri;
                if (wide < 1.5 || ro - ri < 1) return '';
                const c = Math.min(corner, wide / 2.05, (ro - ri) / 2.05);
                const arc = (r, from, to) => {
                    const count = Math.max(3, Math.ceil(Math.abs(to - from) / 0.045));
                    let s = '';
                    for (let i = 1; i <= count; i++) {
                        const a = mix(from, to, i / count);
                        s += `L${pt(at(r(a), a))}`;
                    }
                    return s;
                };
                const bend = (r0, t0, rc, tc, r1, t1) =>
                    `C${pt(at(mix(r0, rc, K), mix(t0, tc, K)))} ${pt(at(mix(r1, rc, K), mix(t1, tc, K)))} ${pt(at(r1, t1))}`;
                const [ol, or] = [a0 + tuck(ro), a1 - tuck(ro)];
                const [il, ir] = [a0 + tuck(ri), a1 - tuck(ri)];
                const [Ol, Or, Il, Ir] = [outer(ol), outer(or), inner(il), inner(ir)];
                const side = (r, left) => (left ? a0 + tuck(r) : a1 - tuck(r));
                return (
                    `M${pt(at(outer(ol + c / Ol), ol + c / Ol))}` +
                    arc(outer, ol + c / Ol, or - c / Or) +
                    bend(outer(or - c / Or), or - c / Or, Or, or, Or - c, side(Or - c, false)) +
                    `L${pt(at(Ir + c, side(Ir + c, false)))}` +
                    bend(Ir + c, side(Ir + c, false), Ir, ir, inner(ir - c / Ir), ir - c / Ir) +
                    arc(inner, ir - c / Ir, il + c / Il) +
                    bend(inner(il + c / Il), il + c / Il, Il, il, Il + c, side(Il + c, true)) +
                    `L${pt(at(Ol - c, side(Ol - c, true)))}` +
                    bend(Ol - c, side(Ol - c, true), Ol, ol, outer(ol + c / Ol), ol + c / Ol) +
                    'Z'
                );
            }

            function blob(r, count = 120) {
                let s = '';
                for (let i = 0; i < count; i++) {
                    s += `${i ? 'L' : 'M'}${pt(at(r((i / count) * TAU), (i / count) * TAU))}`;
                }
                return `${s}Z`;
            }

            /* ================= 弹簧 ================= */
            class Spring {
                constructor(x) {
                    this.x = x;
                    this.v = 0;
                    this.goal = x;
                    this.w = 20;
                    this.z = 1;
                    this.wait = 0;
                }

                to(goal, time = 0.3, damp = 1, wait = 0) {
                    this.goal = goal;
                    this.w = 5.2 / time;
                    this.z = damp;
                    this.wait = wait;
                }

                set(x) {
                    this.x = this.goal = x;
                    this.v = this.wait = 0;
                }

                step(dt, snap) {
                    const w = this.w;
                    const z = this.z;
                    const d = this.x - this.goal;
                    if (snap || (Math.abs(d) < 4e-4 && Math.abs(this.v) < 4e-3)) {
                        this.set(this.goal);
                        return false;
                    }
                    if (this.wait > 0) {
                        this.wait -= dt;
                        return true;
                    }
                    const e = Math.exp(-z * w * dt);
                    if (z >= 1) {
                        const c = this.v + w * d;
                        this.x = this.goal + (d + c * dt) * e;
                        this.v = (this.v - c * w * dt) * e;
                    } else {
                        const q = w * Math.sqrt(1 - z * z);
                        const c = (this.v + z * w * d) / q;
                        const [cos, sin] = [Math.cos(q * dt), Math.sin(q * dt)];
                        this.x = this.goal + e * (d * cos + c * sin);
                        this.v = e * ((c * q - z * w * d) * cos - (d * q + z * w * c) * sin);
                    }
                    return true;
                }
            }

            /* ================= 组件 ================= */
            const el = (tag, attrs, parent) => {
                const node = document.createElementNS(NS, tag);
                if (attrs) {
                    for (const k in attrs) node.setAttribute(k, String(attrs[k]));
                }
                if (parent) parent.appendChild(node);
                return node;
            };

            class Volvelle {
                constructor(root, opts) {
                    this.root = root;
                    this.opts = Object.assign({ labels: {} }, opts);
                    this.items = this.opts.items;
                    this.n = this.items.length;
                    this.controlled = this.opts.value !== undefined;
                    const wanted = this.controlled ? this.opts.value : this.opts.defaultValue;
                    const found = this.items.findIndex((it) => it.id === wanted);
                    this.value = found < 0 ? 0 : found;

                    this.open = false;
                    this.aim = { item: -1, action: -1 };
                    this.held = { by: '', moved: false, x: 0, y: 0 };
                    this.raf = 0;
                    this.last = 0;
                    this.unit = 1;
                    this.zoom = 1;
                    this.labelSize = 15;
                    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
                    this.hover = matchMedia('(hover: hover) and (pointer: fine)').matches;

                    this.s = {
                        fold: new Spring(0),
                        thick: new Spring(0),
                        power: new Spring(0),
                        focus: new Spring(0),
                        press: new Spring(0)
                    };
                    this.pieces = this.items.map(() => ({
                        lit: new Spring(0),
                        band: new Spring(0)
                    }));

                    this.measureCtx = document.createElement('canvas').getContext('2d');
                    this.pieceEls = [];
                    this.cellEls = [];
                    this.iconEls = [];
                    this.statusEl = document.getElementById('status');

                    this.build();
                    this.bind();
                    this.fit();
                    this.updateFace();
                    this.draw();
                }

                t(key, values) {
                    let s = (this.opts.labels && this.opts.labels[key]) || DEFAULTS[key];
                    if (values) {
                        s = s.replace(/\{(\w+)\}/g, (m, k) => (values[k] === undefined ? m : values[k]));
                    }
                    return s;
                }

                /* ---------- DOM ---------- */
                build() {
                    const root = this.root;
                    root.replaceChildren();

                    const svg = el('svg', {
                        viewBox: `${-REACH} ${-REACH} ${REACH * 2} ${REACH * 2}`,
                        'aria-hidden': 'true'
                    }, root);
                    this.ticks = el('path', { class: 'v-ticks' }, svg);
                    this.defs = el('defs', null, svg);
                    this.bands = el('g', null, svg);
                    this.ringG = el('g', null, svg);
                    this.hub = el('path', { class: 'v-hub' }, svg);

                    // 图标层（Font Awesome）
                    const icons = document.createElement('div');
                    icons.className = 'v-icons';
                    icons.setAttribute('aria-hidden', 'true');
                    root.appendChild(icons);

                    this.items.forEach((item, i) => {
                        const g = el('g', null, this.ringG);
                        const base = el('path', { class: 'v-piece' }, g);
                        const tone = el('path', { class: 'v-tone' }, g);
                        const label = el('text', { class: 'v-name' }, g);
                        label.textContent = item.name;
                        this.pieceEls.push({ g, base, tone, label });

                        const icon = document.createElement('span');
                        icon.className = 'v-icon';
                        icon.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + item.icon + '</svg>';
                        icons.appendChild(icon);
                        this.iconEls.push({ icon, iEl: icon.firstElementChild });
                    });

                    // 动作扇区
                    let clipIndex = 0;
                    this.items.forEach((item) => {
                        const cells = item.actions.map((action) => {
                            const clipId = 'vc-' + clipIndex++;
                            const clipPath = el('clipPath', { id: clipId }, this.defs);
                            const clipShape = el('path', null, clipPath);
                            const g = el('g', null, this.bands);
                            const base = el('path', { class: 'v-piece' }, g);
                            const tone = el('path', {
                                class: 'v-tone',
                                'clip-path': `url(#${clipId})`
                            }, g);
                            const label = el('text', { class: 'v-action-label' }, g);
                            label.textContent = action.name;
                            return {
                                g,
                                base,
                                tone,
                                label,
                                clipShape,
                                lo: new Spring(0),
                                hi: new Spring(0)
                            };
                        });
                        this.cellEls.push(cells);
                    });

                    // 中心窗内容
                    const face = document.createElement('div');
                    face.className = 'v-face';
                    this.askEl = document.createElement('div');
                    this.askEl.className = 'v-ask';
                    this.askEl.hidden = true;
                    this.valueEl = document.createElement('div');
                    this.valueEl.className = 'v-value';
                    this.valueEl.hidden = true;
                    this.noteEl = document.createElement('div');
                    this.noteEl.className = 'v-note';
                    this.noteEl.hidden = true;
                    face.append(this.askEl, this.valueEl, this.noteEl);
                    root.appendChild(face);
                    this.faceEl = face;

                    // 无障碍菜单
                    const menu = document.createElement('div');
                    menu.className = 'v-sr';
                    menu.setAttribute('role', 'menu');
                    menu.setAttribute('aria-label', this.t('menu'));
                    menu.tabIndex = -1;
                    this.menu = menu;

                    const instructions = document.createElement('span');
                    instructions.id = 'v-instr';
                    instructions.hidden = true;
                    instructions.textContent = this.t('instructions');
                    menu.setAttribute('aria-describedby', instructions.id);
                    menu.id = 'v-menu';

                    const optionId = (choice) =>
                        `v-opt-${choice.item}${choice.action < 0 ? '' : '-' + choice.action}`;
                    this.optionId = optionId;

                    const option = (parent, data, choice) => {
                        const o = document.createElement('div');
                        o.id = optionId(choice);
                        o.setAttribute('role', 'menuitem');
                        o.textContent = `${data.name}. ${data.value} ${data.note}`;
                        o.addEventListener('click', () => this.hide(choice));
                        parent.appendChild(o);
                    };

                    this.items.forEach((item, i) => {
                        option(menu, item, { item: i, action: -1 });
                        if (!item.actions.length) return;
                        const group = document.createElement('div');
                        group.setAttribute('role', 'group');
                        group.setAttribute('aria-label', item.name);
                        menu.appendChild(group);
                        item.actions.forEach((action, j) => {
                            option(group, action, { item: i, action: j });
                        });
                    });

                    root.append(instructions, menu);
                }

                measure(text, size, weight) {
                    if (!this.measureCtx) return text.length * size * 0.55;
                    this.measureCtx.font = `${weight} ${size * this.unit}px ${this.family()}`;
                    return this.measureCtx.measureText(text).width / this.unit;
                }

                family() {
                    return getComputedStyle(this.root).fontFamily || 'sans-serif';
                }

                fit() {
                    const k = this.root.clientWidth / (REACH * 2) || 1;
                    this.unit = k;
                    const zoom = clamp(Math.round(10 / k) / 10, 1, 1.5);
                    if (zoom !== this.zoom) {
                        this.zoom = zoom;
                        this.root.style.setProperty('--v-zoom', zoom);
                        this.labelSize = clamp(12 * zoom, 15, 18);
                        for (const pe of this.pieceEls) pe.label.style.fontSize = this.labelSize + 'px';
                        for (const cells of this.cellEls) {
                            for (const c of cells) c.label.style.fontSize = this.labelSize - 1 + 'px';
                        }
                    }
                }

                /* ---------- 状态 ---------- */
                middle(i) {
                    return ((i + 0.5) / this.n) * TAU;
                }

                view(goal = false) {
                    const { s } = this;
                    const get = (k) => (goal ? k.goal : k.x);
                    const focus = get(s.focus);
                    const power = get(s.power);
                    const press = Math.max(-0.6, get(s.press));
                    const fold = get(s.fold);
                    const thick = Math.max(0, get(s.thick));
                    const swell = power * (1 - 0.45 * Math.max(0, press));
                    const turn = (rest) => focus + fisheye(wrap(rest - focus), FISH * power);
                    const hub = (a) => HUB + 0.42 * SWELL * swell * bell(wrap(a - focus), 0.6);
                    const inner = (a) => hub(a) + GAP;
                    const outer = (a) =>
                        inner(a) + thick * (RING + 0.58 * SWELL * swell * bell(wrap(a - focus), 0.85));
                    const span = (i) => {
                        const half = (TAU / this.n / 2) * fold;
                        const mid = (i + 0.5) * 2 * half;
                        const d = wrap(mid - focus);
                        return [
                            focus + fisheye(d - half, FISH * power),
                            focus + fisheye(d + half, FISH * power)
                        ];
                    };
                    return { hub, inner, outer, span, turn, fold, thick };
                }

                fan(i, view) {
                    const [a0, a1] = view.span(i);
                    const mid = (a0 + a1) / 2;
                    const r = view.outer(mid) + GAP + BAND / 2;
                    const actions = this.items[i].actions;
                    const wide = actions.map(
                        (a) => (this.measure(a.name, this.labelSize - 1, 560) + 2 * 17 + GAP) / r
                    );
                    const half = wide.reduce((x, y) => x + y, 0) / 2;
                    const way = Math.cos(this.middle(i)) < 0 ? -1 : 1;
                    let a = mid - way * half;
                    const cells = wide.map((w) => {
                        const b = a + way * w;
                        const cell = { a0: Math.min(a, b), a1: Math.max(a, b) };
                        a = b;
                        return cell;
                    });
                    return { mid, half, cells };
                }

                openAt(x, y) {
                    if (this.open) this.hide(null);
                    const size = this.root.offsetWidth || 300;
                    const half = size / 2;
                    const left = clamp(x - half, 8, Math.max(8, window.innerWidth - size - 8));
                    const top = clamp(y - half, 8, Math.max(8, window.innerHeight - size - 8));
                    this.root.style.left = left + 'px';
                    this.root.style.top = top + 'px';
                    this.show();
                }

                show(keyboard = false) {
                    if (this.open) return;
                    this.open = true;
                    this.aim = { item: -1, action: -1 };
                    const { s } = this;
                    s.power.set(0);
                    s.fold.to(1, 0.46, 1);
                    s.thick.to(1, 0.3, 0.86);
                    this.describe();
                    if (keyboard) this.point({ item: this.value, action: -1 }, null);
                    this.updateFace();
                    this.menu.focus({ preventScroll: true });
                    this.wake();
                }

                hide(choice) {
                    if (!this.open) return;
                    this.open = false;
                    this.held.by = '';
                    if (document.activeElement && this.root.contains(document.activeElement)) {
                        document.activeElement.blur();
                    }
                    const { s } = this;
                    this.release();
                    this.aim = { item: -1, action: -1 };
                    if (choice && !this.controlled) this.value = choice.item;
                    s.press.to(0, 0.16);
                    s.power.to(0, 0.24);
                    s.fold.to(0, 0.34, 1);
                    s.thick.to(0, 0.26, 1, 0.1);
                    this.describe();
                    this.updateFace();
                    this.wake();
                    if (choice) {
                        const item = this.items[choice.item];
                        const action = choice.action < 0 ? null : item.actions[choice.action];
                        if (typeof this.opts.onChoose === 'function') this.opts.onChoose(item, action);
                    }
                }

                release(dir = 0) {
                    const idx = this.aim.item;
                    const p = this.pieces[idx];
                    if (!p) return;
                    p.band.to(0, 0.2);
                    p.lit.to(0, 0.2);
                    const cells = this.cellEls[idx] || [];
                    for (const cell of cells) this.washOut(cell, dir);
                }

                washIn(cell, dir) {
                    if (cell.hi.x - cell.lo.x < 0.02) {
                        const from = dir > 0 ? 0 : dir < 0 ? 1 : 0.5;
                        cell.lo.set(from);
                        cell.hi.set(from);
                    }
                    cell.lo.to(0, 0.24);
                    cell.hi.to(1, 0.24);
                }

                washOut(cell, dir) {
                    const to = dir > 0 ? 1 : dir < 0 ? 0 : 0.5;
                    cell.lo.to(to, 0.24);
                    cell.hi.to(to, 0.24);
                }

                point(next, angle) {
                    const was = this.aim;
                    if (was.item === next.item && was.action === next.action) {
                        this.aim = next;
                        if (next.item >= 0) {
                            const mid = this.middle(next.item);
                            const aim =
                                mid + (angle === null ? 0 : clamp(wrap(angle - mid), -0.7, 0.7) * 0.16);
                            const { s } = this;
                            if (s.power.x < 0.02) s.focus.set(aim);
                            s.focus.to(s.focus.x + wrap(aim - s.focus.x), 0.32, 0.88);
                        }
                        this.wake();
                        return;
                    }
                    const { s } = this;
                    const sideways = was.item >= 0 && next.item >= 0 && was.item !== next.item;
                    const dir = sideways
                        ? Math.sign(wrap(((next.item - was.item) * TAU) / this.n)) || 1
                        : next.action > was.action
                          ? 1
                          : next.item < 0
                            ? -1
                            : next.action < was.action
                              ? -1
                              : 1;
                    if (was.item !== next.item) this.release(sideways ? dir : 0);
                    this.aim = next;
                    if (next.item >= 0) {
                        const p = this.pieces[next.item];
                        p.lit.to(1, 0.17);
                        p.band.to(next.action >= 0 ? 1 : 0, next.action >= 0 ? 0.32 : 0.2, next.action >= 0 ? 0.84 : 1);
                        // 同一目的地内切换动作时，按左右方向做颜色扫过
                        const way = Math.cos(this.middle(next.item)) < 0 ? -1 : 1;
                        const along =
                            was.item === next.item && was.action >= 0 && next.action >= 0
                                ? Math.sign(next.action - was.action) * way
                                : 0;
                        const cells = this.cellEls[next.item] || [];
                        cells.forEach((cell, j) => {
                            if (j === next.action) this.washIn(cell, along);
                            else this.washOut(cell, along);
                        });
                    }
                    s.power.to(next.item >= 0 ? 1 : 0, 0.34, 0.9);
                    if (next.item >= 0) {
                        const mid = this.middle(next.item);
                        const aim =
                            mid + (angle === null ? 0 : clamp(wrap(angle - mid), -0.7, 0.7) * 0.16);
                        if (s.power.x < 0.02) s.focus.set(aim);
                        s.focus.to(s.focus.x + wrap(aim - s.focus.x), 0.32, 0.88);
                    }
                    this.describe();
                    this.updateFace();
                    this.wake();
                }

                describe() {
                    this.menu.hidden = !this.open;
                    this.root.toggleAttribute('data-open', this.open);
                    if (this.aim.item >= 0) {
                        this.menu.setAttribute('aria-activedescendant', this.optionId(this.aim));
                    } else {
                        this.menu.removeAttribute('aria-activedescendant');
                    }
                }

                fitText(text, base, weight, maxUnits) {
                    const zoomed = base * (this.zoom || 1);
                    const w = this.measure(String(text == null ? '' : text), zoomed, weight);
                    if (!w || w <= maxUnits) return zoomed;
                    return zoomed * (maxUnits / w);
                }

                updateFace() {
                    if (!this.open) {
                        this.askEl.hidden = true;
                        this.valueEl.hidden = true;
                        this.noteEl.hidden = true;
                        return;
                    }
                    if (this.aim.item < 0) {
                        this.askEl.textContent = this.t('question');
                        this.askEl.hidden = false;
                        this.valueEl.hidden = true;
                        this.noteEl.hidden = true;
                        this.askEl.style.fontSize = this.fitText(this.t('question'), 19, 560, 106) + 'em';
                        return;
                    }
                    const item = this.items[this.aim.item];
                    const data = this.aim.action < 0 ? item : item.actions[this.aim.action];
                    this.askEl.hidden = true;
                    this.valueEl.hidden = false;
                    this.noteEl.hidden = false;
                    this.valueEl.textContent = data.value;
                    this.noteEl.textContent = data.note;
                    this.valueEl.style.fontSize = this.fitText(data.value, 28, 620, 116) + 'em';
                    this.noteEl.style.fontSize = this.fitText(data.note, 12.5, 480, 124) + 'em';
                }

                /* ---------- 绘制 ---------- */
                wake() {
                    if (this.raf) return;
                    this.last = performance.now();
                    this.raf = requestAnimationFrame(this.frame);
                }

                frame = (now) => {
                    const dt = clamp((now - this.last) / 1000, 0, 0.05);
                    this.last = now;
                    const calm = this.reduced;
                    let busy = false;
                    for (const k of Object.values(this.s)) if (k.step(dt, calm)) busy = true;
                    for (const p of this.pieces) {
                        if (p.lit.step(dt, calm)) busy = true;
                        if (p.band.step(dt, calm)) busy = true;
                    }
                    for (const cells of this.cellEls) {
                        for (const cell of cells) {
                            if (cell.lo.step(dt, calm)) busy = true;
                            if (cell.hi.step(dt, calm)) busy = true;
                        }
                    }
                    this.draw();
                    this.raf = busy ? requestAnimationFrame(this.frame) : 0;
                };

                pct(v) {
                    return (((v + REACH) / (2 * REACH)) * 100).toFixed(3) + '%';
                }

                draw() {
                    const view = this.view(false);
                    const { inner, outer, span, fold, thick } = view;
                    const n = this.n;
                    const active = this.aim.item;
                    const focus = this.s.focus.x;
                    const power = this.s.power.x;
                    const pushes = [];
                    let fan = null;

                    if (active >= 0) {
                        fan = this.fan(active, view);
                        const band = Math.max(0, this.pieces[active].band.x);
                        if (band > 0.02) {
                            pushes.push({ mid: this.middle(active), half: fan.half, by: band * (BAND + GAP) });
                        }
                    }

                    // 外圈刻度
                    const bookTicks = this.ticks;
                    let dTicks = '';
                    const showTicks = smooth(0.3, 1, thick);
                    if (showTicks > 0.01) {
                        const marks = n * 9;
                        for (let k = 0; k <= marks; k++) {
                            const rest = (k / marks) * TAU * fold;
                            if (k === marks && fold > 0.999) continue;
                            const a = view.turn(rest);
                            const near = bell(wrap(a - focus), 0.5) * power;
                            let push = 0;
                            for (const q of pushes) {
                                push = Math.max(
                                    push,
                                    q.by *
                                        (1 -
                                            smooth(
                                                q.half - 0.02,
                                                q.half + 0.2,
                                                Math.abs(wrap(a - q.mid))
                                            ))
                                );
                            }
                            const r = outer(a) + 9 + push;
                            const long = (k % 9 ? 3.5 : 7) + 4 * near;
                            const [x0, y0] = at(r, a);
                            const [x1, y1] = at(r + long * showTicks, a);
                            dTicks += `M${x0.toFixed(1)} ${y0.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}`;
                        }
                    }
                    bookTicks.setAttribute('d', dTicks);
                    bookTicks.setAttribute('opacity', showTicks.toFixed(3));

                    // 工具扇区
                    const iconOpacity = smooth(0.35, 0.95, thick);
                    for (let i = 0; i < n; i++) {
                        const p = this.pieces[i];
                        const pe = this.pieceEls[i];
                        const [a0, a1] = span(i);
                        const mid = (a0 + a1) / 2;
                        const inR = inner(mid);
                        const outR = outer(mid);
                        const wide = (a1 - a0) * ((inR + outR) / 2);
                        const shown = thick > 0.04 && wide > GAP + 2;
                        const d = shown ? piece(a0, a1, inner, outer, GAP, CORNER) : '';
                        pe.base.setAttribute('d', d);
                        pe.tone.setAttribute('d', d);
                        const lit = clamp(p.lit.x);
                        pe.tone.setAttribute('opacity', lit.toFixed(3));

                        const lane = (inR + outR) / 2;
                        const spread = clamp((wide - 124) / 34) * smooth(0, 0.4, lit);
                        const way = Math.cos(this.middle(i)) < 0 ? -1 : 1;
                        const wordW = this.measure(this.items[i].name, this.labelSize - 1, 560);
                        const total = ICON + spread * (9 + wordW);

                        // 图标与名称排在同一条圆弧上：名称从图标背后滑出
                        const iconAngle = mid + (way * (ICON - total)) / 2 / lane;
                        const [ix, iy] = at(lane, iconAngle);
                        const icon = this.iconEls[i];
                        icon.icon.style.left = this.pct(ix);
                        icon.icon.style.top = this.pct(iy);
                        icon.icon.style.opacity = shown ? iconOpacity.toFixed(3) : '0';
                        icon.icon.style.color = lit > 0.35 ? 'var(--v-on-active)' : 'var(--v-text)';

                        const start = ICON / 2 + 9 * spread - (total - ICON) / 2;
                        const labelAngle = mid + (way * (start + (wordW / 2) * spread)) / lane;
                        const [lx, ly] = at(lane, labelAngle);
                        const under = way < 0;
                        pe.label.setAttribute('x', lx.toFixed(2));
                        pe.label.setAttribute('y', ly.toFixed(2));
                        pe.label.setAttribute(
                            'transform',
                            `rotate(${(((labelAngle + (under ? Math.PI : 0)) * 180) / Math.PI).toFixed(2)} ${lx.toFixed(2)} ${ly.toFixed(2)})`
                        );
                        pe.label.setAttribute('opacity', spread.toFixed(3));
                        pe.label.style.fill = lit > 0.35 ? 'var(--v-on-active)' : 'var(--v-text)';

                        // 动作扇区
                        const cells = this.cellEls[i];
                        const band = Math.max(0, p.band.x);
                        const showCells = active === i && fan && band > 0.02;
                        cells.forEach((cell, j) => {
                            if (!showCells || !fan.cells[j]) {
                                cell.base.setAttribute('d', '');
                                cell.tone.setAttribute('d', '');
                                cell.clipShape.setAttribute('d', '');
                                cell.label.setAttribute('opacity', '0');
                                return;
                            }
                            const target = fan.cells[j];
                            const open = mix(0.55, 1, Math.min(band, 1.04));
                            const b0 = mid + (target.a0 - mid) * open;
                            const b1 = mid + (target.a1 - mid) * open;
                            const from = (a) => outer(a) + GAP * Math.min(1, band * 2);
                            const to = (a) => from(a) + BAND * band;
                            const cd = piece(b0, b1, from, to, GAP, CORNER);
                            cell.base.setAttribute('d', cd);
                            cell.clipShape.setAttribute('d', cd);
                            // 高亮用「颜色扫过」的裁切带，而不是整个字块瞬间变色
                            const lo = clamp(cell.lo.x);
                            const hi = clamp(cell.hi.x);
                            if (hi - lo > 0.01) {
                                const td = piece(
                                    mix(b0, b1, lo) - 0.001,
                                    mix(b0, b1, hi) + 0.001,
                                    (a) => from(a) - 2,
                                    (a) => to(a) + 2,
                                    0,
                                    0
                                );
                                cell.tone.setAttribute('d', td);
                            } else {
                                cell.tone.setAttribute('d', '');
                            }
                            const m = (b0 + b1) / 2;
                            const rm = (from(m) + to(m)) / 2;
                            const [ax, ay] = at(rm, m);
                            const cUnder = under;
                            cell.label.setAttribute('x', ax.toFixed(2));
                            cell.label.setAttribute('y', ay.toFixed(2));
                            cell.label.setAttribute(
                                'transform',
                                `rotate(${(((m + (cUnder ? Math.PI : 0)) * 180) / Math.PI).toFixed(2)} ${ax.toFixed(2)} ${ay.toFixed(2)})`
                            );
                            cell.label.setAttribute('opacity', smooth(0.35, 0.9, band).toFixed(3));
                            const covered = hi - lo > 0.01 && lo < 0.5 && hi > 0.5;
                            cell.label.style.fill = covered ? 'var(--v-on-active)' : 'var(--v-text)';
                        });
                    }

                    // 中心窗
                    this.hub.setAttribute('d', blob((a) => inner(a) - GAP));
                    this.hub.setAttribute('opacity', clamp(thick * 1.4).toFixed(3));
                }

                /* ---------- 命中 ---------- */
                locate(e) {
                    const r = this.root.getBoundingClientRect();
                    const k = (REACH * 2) / r.width;
                    const x = (e.clientX - r.left - r.width / 2) * k;
                    const y = (e.clientY - r.top - r.height / 2) * k;
                    return { r: Math.hypot(x, y), a: (Math.atan2(x, -y) + TAU) % TAU };
                }

                pointAt(e) {
                    const { r, a } = this.locate(e);
                    if (r < HUB * 0.72) {
                        this.point({ item: -1, action: -1 }, null);
                        return r;
                    }
                    const view = this.view(true);
                    const cur = this.aim.item;
                    if (cur >= 0) {
                        const f = this.fan(cur, view);
                        const d = wrap(a - f.mid);
                        const edge = view.outer(a) + (this.aim.action >= 0 ? -GAP : GAP / 2);
                        if (f.cells.length && r > edge && Math.abs(d) < f.half + 0.12) {
                            const off = f.cells.map(
                                (c) => Math.abs(wrap(a - (c.a0 + c.a1) / 2)) - (c.a1 - c.a0) / 2
                            );
                            this.point({ item: cur, action: off.indexOf(Math.min(...off)) }, a);
                            return r;
                        }
                    }
                    let item = Math.floor((a / TAU) * this.n) % this.n;
                    if (cur >= 0 && Math.abs(wrap(a - this.middle(cur))) < TAU / this.n / 2 + GRIP) {
                        item = cur;
                    }
                    this.point({ item, action: -1 }, a);
                    return r;
                }

                commit() {
                    this.hide(this.aim.item < 0 ? null : { item: this.aim.item, action: this.aim.action });
                }

                /* ---------- 事件 ---------- */
                bind() {
                    const root = this.root;
                    const on = (target, type, fn) => target.addEventListener(type, fn);

                    on(root, 'pointerdown', (e) => {
                        if (!e.isPrimary || e.button !== 0 || !this.open) return;
                        e.preventDefault();
                        const { r } = this.locate(e);
                        if (r > REACH) return this.hide(null);
                        this.pointAt(e);
                        this.held = { by: 'pointer', moved: true, x: e.clientX, y: e.clientY };
                        try {
                            root.setPointerCapture(e.pointerId);
                        } catch (err) { /* ignore */ }
                    });

                    on(root, 'pointermove', (e) => {
                        if (!this.open || !e.isPrimary) return;
                        const { by, moved, x, y } = this.held;
                        if (by === 'pointer' && !moved && Math.hypot(e.clientX - x, e.clientY - y) < SLOP) {
                            return;
                        }
                        if (this.pointAt(e) > HUB * 0.72) this.held.moved = true;
                    });

                    on(root, 'pointerup', (e) => {
                        if (this.held.by !== 'pointer' || !e.isPrimary) return;
                        this.held.by = '';
                        if (this.open && this.held.moved) this.commit();
                    });

                    on(root, 'pointercancel', () => {
                        if (this.held.by === 'pointer') this.hide(null);
                        this.held.by = '';
                    });

                    on(root, 'keydown', (e) => {
                        if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
                        if (!this.open) return;
                        if (e.key === 'Tab') return this.hide(null);
                        if (e.key === 'Escape') {
                            e.preventDefault();
                            return this.hide(null);
                        }
                        const { item, action } = this.aim;
                        const go = (choice) => {
                            e.preventDefault();
                            this.held.moved = true;
                            this.point(choice, null);
                        };
                        const last = item < 0 ? -1 : this.items[item].actions.length - 1;
                        if (e.key === 'Enter' || e.code === 'Space') {
                            e.preventDefault();
                            if (!e.repeat) this.commit();
                            return;
                        }
                        if (e.key === 'ArrowRight') {
                            return go({ item: item < 0 ? this.value : (item + 1) % this.n, action: -1 });
                        }
                        if (e.key === 'ArrowLeft') {
                            return go({
                                item: item < 0 ? this.value : (item + this.n - 1) % this.n,
                                action: -1
                            });
                        }
                        if (e.key === 'ArrowDown') {
                            return go(
                                item < 0
                                    ? { item: this.value, action: -1 }
                                    : { item, action: Math.min(last, action + 1) }
                            );
                        }
                        if (e.key === 'ArrowUp') {
                            return go(
                                item < 0
                                    ? { item: this.value, action: -1 }
                                    : { item, action: Math.max(-1, action - 1) }
                            );
                        }
                        const idx = this.items.findIndex(
                            (x) => x.key.toLowerCase() === e.key.toLowerCase()
                        );
                        if (idx >= 0) {
                            e.preventDefault();
                            this.hide({ item: idx, action: -1 });
                        }
                    });

                    on(root, 'keyup', (e) => {
                        if (e.code !== 'Space' || this.held.by !== 'Space') return;
                        this.held.by = '';
                        if (this.open && this.held.moved) this.commit();
                    });

                    on(window, 'blur', () => {
                        if (this.held.by === 'Space') this.hide(null);
                        this.held.by = '';
                    });

                    on(document, 'pointerdown', (e) => {
                        if (!this.open) return;
                        if (this.root.contains(e.target)) return;
                        this.hide(null);
                    }, true);

                    // 右键菜单：在页面任意位置右键打开，Esc / 点击空白关闭
                    on(document, 'contextmenu', (e) => {
                        if (typeof this.opts.ignoreContextMenu === 'function' && this.opts.ignoreContextMenu(e)) return;
                        e.preventDefault();
                        this.openAt(e.clientX, e.clientY);
                    });
                    on(document, 'keydown', (e) => {
                        if (!this.open) {
                            if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
                                e.preventDefault();
                                this.openAt(window.innerWidth / 2, window.innerHeight / 2);
                            }
                            return;
                        }
                        if (e.key === 'Escape') {
                            e.preventDefault();
                            this.hide(null);
                        }
                    }, true);

                    if (window.ResizeObserver) {
                        this.ro = new ResizeObserver(() => {
                            this.fit();
                            this.draw();
                        });
                        this.ro.observe(root);
                    }
                    if (document.fonts && document.fonts.ready) {
                        document.fonts.ready.then(() => {
                            this.draw();
                        });
                    }
                    this.wake();
                }
            }

    window.Volvelle = Volvelle;
})();