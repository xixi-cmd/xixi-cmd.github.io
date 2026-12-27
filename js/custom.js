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
})();