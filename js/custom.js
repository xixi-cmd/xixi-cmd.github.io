/* ==========================================================
 * 站点自定义脚本（本地文件）
 *   1. 在 <html> 上打一个 custom-js 标记，便于调试
 *   2. 字体加载完成后在控制台输出一条日志
 *   3. 上吊猫猫回顶按钮
 * ========================================================== */
(() => {
    'use strict';

    document.documentElement.classList.add('custom-js');

    if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(() => {
            console.log('[custom.js] fonts ready');
        });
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
})();
