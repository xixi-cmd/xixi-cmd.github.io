/* ==========================================================
 * 站点自定义脚本（本地文件）
 *   1. 在 <html> 上打一个 custom-js 标记，便于调试
 *   2. 字体加载完成后在控制台输出一条日志
 *   3. 站点标题下方：一言打字机（https://v1.hitokoto.cn/）
 *   4. 上吊猫猫回顶按钮
 * ========================================================== */
(() => {
    'use strict';

    document.documentElement.classList.add('custom-js');

    if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(() => {
            console.log('[custom.js] fonts ready');
        });
    }

    // 站点标题下方：一言打字机 —— 逐字打出「句子——人名」→ 停留 → 逐字删除 → 换下一句
    const siteTitle = document.querySelector('.site-title');
    const titleBlock = siteTitle
        ? (siteTitle.closest('.relative') || siteTitle.parentElement)
        : null;
    if (titleBlock && titleBlock.parentElement) {
        const tw = document.createElement('p');
        tw.className = 'site-typewriter';
        tw.setAttribute('aria-label', '一言');

        const twText = document.createElement('span');
        twText.className = 'site-typewriter-text';

        const twCaret = document.createElement('span');
        twCaret.className = 'site-typewriter-caret';
        twCaret.setAttribute('aria-hidden', 'true');

        tw.appendChild(twText);
        tw.appendChild(twCaret);
        titleBlock.insertAdjacentElement('afterend', tw);

        const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
        const TYPE_SPEED = 90;
        const ERASE_SPEED = 40;
        const HOLD_MS = 2200;

        let typingLine = '';
        let lastLine = '';

        async function fetchHitokoto() {
            const res = await fetch(
                'https://v1.hitokoto.cn/?encode=json&c=a&c=b&c=c&c=d&c=h&c=i&c=k&_=' + Date.now(),
                { cache: 'no-store' }
            );
            if (!res.ok) throw new Error('hitokoto http ' + res.status);
            const data = await res.json();
            const sentence = String(data.hitokoto || '').trim();
            if (!sentence) throw new Error('empty hitokoto');
            const author = String(data.from_who || data.from || '').trim() || '佚名';
            return sentence + '——' + author;
        }

        async function nextLine() {
            for (let i = 0; i < 5; i++) {
                try {
                    const line = await fetchHitokoto();
                    if (line && line !== lastLine) {
                        lastLine = line;
                        return line;
                    }
                } catch (err) {
                    // 网络失败，稍后重试
                }
            }
            return typingLine || '山高路远，道阻且长——ChenShang';
        }

        async function typeOut(line) {
            for (let i = 0; i < line.length; i++) {
                typingLine = line.slice(0, i + 1);
                twText.textContent = typingLine;
                await sleep(TYPE_SPEED + Math.random() * 70);
            }
        }

        async function eraseOut() {
            while (typingLine.length > 0) {
                typingLine = typingLine.slice(0, -1);
                twText.textContent = typingLine;
                await sleep(ERASE_SPEED);
            }
        }

        (async function runTypewriter() {
            if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
                twText.textContent = await nextLine();
                return;
            }
            while (true) {
                const line = await nextLine();
                await typeOut(line);
                await sleep(HOLD_MS);
                await eraseOut();
                await sleep(500);
            }
        })();
    }

    // 上吊猫猫回顶按钮：滚动超过 500px 时从顶部垂下，点击回到顶部
    const catToTop = document.createElement('div');
    catToTop.className = 'cat-to-top';
    catToTop.setAttribute('role', 'button');
    catToTop.setAttribute('aria-label', '回到顶部');
    catToTop.setAttribute('title', '回到顶部');
    document.body.appendChild(catToTop);

    const toggleCat = () => {
        catToTop.classList.toggle('is-visible', window.scrollY > 500);
    };
    window.addEventListener('scroll', toggleCat, { passive: true });
    toggleCat();

    catToTop.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    // 友链朋友圈：把构建时的日期改成「x 分钟前 / x 小时前 / x 天前」
    const fcTimes = document.querySelectorAll('.fc-time[data-time]');
    if (fcTimes.length) {
        const minute = 60 * 1000;
        const hour = 60 * minute;
        const day = 24 * hour;
        fcTimes.forEach((el) => {
            const t = new Date(el.getAttribute('data-time')).getTime();
            if (!t || Number.isNaN(t)) return;
            const diff = Date.now() - t;
            let text = '';
            if (diff >= 0 && diff < minute) text = '刚刚';
            else if (diff < hour) text = Math.floor(diff / minute) + ' 分钟前';
            else if (diff < day) text = Math.floor(diff / hour) + ' 小时前';
            else if (diff < 30 * day) text = Math.floor(diff / day) + ' 天前';
            if (text) el.textContent = text;
        });
    }
    // 友链朋友圈：未读标记（localStorage 记录已读，点开卡片后去掉「未读」）
    const fcCards = document.querySelectorAll('.fc-card[data-read-key]');
    if (fcCards.length) {
        const READ_PREFIX = 'fc-read:';
        let storage = null;
        try {
            storage = window.localStorage;
        } catch (err) {
            storage = null;
        }
        const isRead = (key) => {
            try {
                return !!storage && storage.getItem(READ_PREFIX + key) === '1';
            } catch (err) {
                return false;
            }
        };
        fcCards.forEach((card) => {
            const key = card.getAttribute('data-read-key');
            const badge = card.querySelector('.fc-unread');
            if (isRead(key) && badge) badge.remove();
            card.addEventListener('click', () => {
                try {
                    if (storage) storage.setItem(READ_PREFIX + key, '1');
                } catch (err) {
                    /* ignore */
                }
                if (badge && badge.parentNode) badge.remove();
            });
        });
    }
    // ------------------------------------------------------------
    // Volvelle 右键圆盘菜单（站点版）
    //   - 右键在鼠标位置打开，Esc / 点击空白关闭；输入框内保留浏览器原生菜单
    //   - 仅在桌面（有 hover 的精细指针）启用
    // ------------------------------------------------------------
    (function initVolvelle() {
        if (typeof window.Volvelle !== 'function') return;
        if (!window.matchMedia) return;
        if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

        const ICONS = {
            search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/>',
            theme: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" stroke="none"/>',
            index: '<path d="M12 6.8C9.9 5.2 7.5 4.4 4.8 4.4V18c2.7 0 5.1.8 7.2 2.4 2.1-1.6 4.5-2.4 7.2-2.4V4.4c-2.7 0-5.1.8-7.2 2.4z"/><path d="M12 6.8v13.6"/>',
            links: '<path d="M10.6 13.4a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.3 1.3"/><path d="M13.4 10.6a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.3-1.3"/>',
            mail: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M4 7l8 6 8-6"/>',
            about: '<circle cx="12" cy="8.2" r="3.6"/><path d="M4.5 20c.8-3.6 3.7-5.6 7.5-5.6s6.7 2 7.5 5.6"/>'
        };

        const a = (name, value, note) => ({ name, value, note });
        const THEME_LABELS = { light: '浅色', dark: '深色', system: '跟随系统' };

        function readThemeState() {
            try {
                const s = localStorage.getItem('theme');
                if (s === 'light' || s === 'dark' || s === 'system') return s;
            } catch (err) {
                /* ignore */
            }
            const s = document.documentElement.getAttribute('data-theme-state');
            if (s === 'light' || s === 'dark' || s === 'system') return s;
            const def = (window.__shiro && window.__shiro.themeDefault) || 'system';
            return def === 'light' || def === 'dark' ? def : 'system';
        }

        const items = [
            { id: 'search', name: '搜索', key: 'S', icon: ICONS.search, value: '搜索', note: '文章、标签、分类', actions: [] },
            {
                id: 'theme', name: '主题', key: 'T', icon: ICONS.theme, value: '跟随系统', note: '当前外观',
                actions: [
                    a('浅色', 'Light', '白昼模式'),
                    a('深色', 'Dark', '黑夜模式'),
                    a('跟随系统', 'Auto', '跟随系统')
                ]
            },
            {
                id: 'index', name: '目录', key: 'I', icon: ICONS.index, value: '目录', note: '归档 · 分类 · 标签',
                actions: [
                    a('归档', '全部', '按年归档'),
                    a('分类', '全部', '含子分类树'),
                    a('标签', '全部', '标签云')
                ]
            },
            {
                id: 'links', name: '友链', key: 'L', icon: ICONS.links, value: '友链', note: '友链与朋友圈',
                actions: [
                    a('朋友圈', '最新', '近 30 天动态'),
                    a('列表', '全部', '友链列表'),
                    a('申请', '申请', '留言申请')
                ]
            },
            { id: 'mail', name: '邮件', key: 'E', icon: ICONS.mail, value: '写信', note: '3225454747@qq.com', actions: [] },
            {
                id: 'about', name: '关于', key: 'O', icon: ICONS.about, value: 'ChenShang', note: '关于本站',
                actions: [
                    a('关于我', '关于', '个人介绍'),
                    a('RSS', '订阅', 'atom.xml'),
                    a('GitHub', '源码', 'github.com')
                ]
            }
        ];

        const themeItem = items.find((it) => it.id === 'theme');
        if (themeItem) themeItem.value = THEME_LABELS[readThemeState()] || '跟随系统';

        function applyTheme(state) {
            const html = document.documentElement;
            const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
            const dark = state === 'dark' || (state !== 'light' && prefersDark);
            try {
                localStorage.setItem('theme', state);
            } catch (err) {
                /* ignore */
            }
            html.setAttribute('data-theme', dark ? 'dark' : 'light');
            html.setAttribute('data-theme-state', state);
            if (window.__shiro && window.__shiro.searchEnabled) {
                if (dark) html.setAttribute('data-pf-theme', 'dark');
                else html.removeAttribute('data-pf-theme');
            }
            html.style.colorScheme = dark ? 'dark' : 'light';
            const btn = document.getElementById('themeToggle');
            if (btn) {
                const label = btn.dataset['label' + state.charAt(0).toUpperCase() + state.slice(1)];
                if (label) btn.setAttribute('aria-label', label);
            }
            if (themeItem) themeItem.value = THEME_LABELS[state] || '跟随系统';
            if (window.__siteVolvelle) window.__siteVolvelle.updateFace();
        }

        function openSearch() {
            const btn = document.getElementById('searchToggle');
            if (btn) btn.click();
        }

        function navigate(url) {
            window.location.href = url;
        }

        function openUrl(url) {
            window.open(url, '_blank', 'noopener,noreferrer');
        }

        const root = document.createElement('div');
        root.className = 'volvelle';
        root.id = 'site-volvelle';
        document.body.appendChild(root);

        window.__siteVolvelle = new window.Volvelle(root, {
            items,
            defaultValue: 'search',
            labels: {
                trigger: '{name}。打开圆盘菜单',
                question: '去哪里？',
                space: '空格',
                menu: '选择目的地',
                instructions: '左右切换工具，上下浏览动作。回车选择，Esc 取消。'
            },
            ignoreContextMenu(e) {
                const target = e.target instanceof Element ? e.target : null;
                if (!target) return false;
                return !!target.closest('input, textarea, select, [contenteditable="true"]');
            },
            onChoose(item, action) {
                const act = action ? action.name : null;
                switch (item.id) {
                    case 'search':
                        openSearch();
                        break;
                    case 'theme': {
                        const state =
                            act === '浅色' ? 'light' : act === '深色' ? 'dark' : act === '跟随系统' ? 'system' : readThemeState();
                        applyTheme(state);
                        break;
                    }
                    case 'index':
                        if (act === '分类') navigate('/categories/');
                        else if (act === '标签') navigate('/tags/');
                        else navigate('/archives/');
                        break;
                    case 'links':
                        if (act === '朋友圈') navigate('/circle/');
                        else if (act === '申请') navigate('/links/#addlink');
                        else navigate('/links/');
                        break;
                    case 'mail':
                        window.location.href = 'mailto:3225454747@qq.com';
                        break;
                    case 'about':
                        if (act === 'RSS') openUrl('/atom.xml');
                        else if (act === 'GitHub') openUrl('https://github.com/xixi-cmd');
                        else navigate('/about/');
                        break;
                }
            }
        });

        const toggleBtn = document.getElementById('themeToggle');
        if (toggleBtn) {
            toggleBtn.addEventListener('click', () => {
                setTimeout(() => {
                    if (themeItem) themeItem.value = THEME_LABELS[readThemeState()] || '跟随系统';
                }, 0);
            });
        }
    })();
    // ------------------------------------------------------------
    // 磁吸按钮（beUI MagneticButton 移植）
    //   - 指针移入时按钮按 (相对中心偏移 × strength) 被吸向指针
    //   - 离开后弹回原位；弹簧参数与 beUI 一致：stiffness 200 / damping 15 / mass 0.3
    //   - 仅桌面（hover + 精细指针）且未开启减少动态效果时启用
    // ------------------------------------------------------------
    (function initMagnetic() {
        if (!window.matchMedia) return;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

        const SPRING_MOUSE = { stiffness: 200, damping: 15, mass: 0.3 };
        const TARGETS = '.btn-ink, .header-pill-btn, .links-badge-link';

        class Spring {
            constructor(value = 0) {
                this.value = value;
                this.target = value;
                this.velocity = 0;
            }

            step(dt, config) {
                const force =
                    -config.stiffness * (this.value - this.target) - config.damping * this.velocity;
                this.velocity += (force / config.mass) * dt;
                this.value += this.velocity * dt;
                if (Math.abs(this.velocity) < 0.001 && Math.abs(this.value - this.target) < 0.001) {
                    this.value = this.target;
                    this.velocity = 0;
                    return false;
                }
                return true;
            }
        }

        const magnets = [];
        document.querySelectorAll(TARGETS).forEach((el) => {
            if (el.dataset.magnetic === 'on' || el.closest('.volvelle')) return;
            const wrapper = document.createElement('span');
            wrapper.className = 'magnetic-wrap';
            wrapper.style.display = 'inline-block';
            wrapper.style.willChange = 'transform';
            el.parentNode.insertBefore(wrapper, el);
            wrapper.appendChild(el);
            el.dataset.magnetic = 'on';

            const strength = el.classList.contains('header-pill-btn') ? 0.4 : 0.3;
            const x = new Spring(0);
            const y = new Spring(0);

            wrapper.addEventListener('pointermove', (e) => {
                const rect = wrapper.getBoundingClientRect();
                x.target = (e.clientX - rect.left - rect.width / 2) * strength;
                y.target = (e.clientY - rect.top - rect.height / 2) * strength;
            });
            wrapper.addEventListener('pointerleave', () => {
                x.target = 0;
                y.target = 0;
            });

            magnets.push({ wrapper, x, y });
        });

        if (!magnets.length) return;

        let last = performance.now();
        function frame(now) {
            const dt = Math.min((now - last) / 1000, 0.05);
            last = now;
            for (const m of magnets) {
                m.x.step(dt, SPRING_MOUSE);
                m.y.step(dt, SPRING_MOUSE);
                m.wrapper.style.transform = `translate3d(${m.x.value.toFixed(3)}px, ${m.y.value.toFixed(3)}px, 0)`;
            }
            requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
    })();
})();