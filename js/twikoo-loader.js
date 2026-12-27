/* ==========================================================
 * Twikoo 评论区
 * 说明：由 scripts/inject.js 在 post / page 页面注入；文章页与友链页会动态创建
 *      评论区并加载自托管的 /js/twikoo.min.js（Twikoo 2.0.20），
 *      评论数据存于 Vercel 云函数。
 * ========================================================== */
(() => {
    'use strict';

    const ENV_ID = 'https://twikoo-pi-blond.vercel.app';

    function createSection() {
        if (document.getElementById('twikoo-comments')) {
            return document.getElementById('twikoo');
        }

        const article = document.querySelector('article');
        if (!article) return null;

        // 文章页有 post-copyright；友链页有 friend-tags / friend-group（或路径 /links/）。其他页面不显示评论
        const isPost = !!article.querySelector('.post-copyright');
        const isLinks = !!article.querySelector('.friend-tags')
            || !!article.querySelector('.friend-group')
            || /^\/links(\/|$)/.test(window.location.pathname);
        if (!isPost && !isLinks) return null;

        const section = document.createElement('section');
        section.id = 'twikoo-comments';
        section.className = 'twikoo-section';
        section.setAttribute('aria-label', '评论');
        section.setAttribute('data-pagefind-ignore', '');

        const title = document.createElement('h2');
        title.className = 'twikoo-heading';
        title.textContent = '评论';

        const mount = document.createElement('div');
        mount.id = 'twikoo';

        section.appendChild(title);
        section.appendChild(mount);
        article.appendChild(section);
        return mount;
    }

    function initTwikoo(mount) {
        if (window.__twikooInited) return;
        window.__twikooInited = true;
        try {
            window.twikoo.init({
                envId: ENV_ID,
                el: '#twikoo'
            });
        } catch (err) {
            window.__twikooInited = false;
            console.error('[twikoo] init failed', err);
        }
    }

    function loadTwikoo(mount) {
        if (window.twikoo && typeof window.twikoo.init === 'function') {
            initTwikoo(mount);
            return;
        }
        const script = document.createElement('script');
        script.src = '/js/twikoo.min.js';
        script.async = true;
        script.onload = () => initTwikoo(mount);
        script.onerror = () => {
            mount.innerHTML = '<p class="twikoo-error">评论加载失败，请稍后刷新重试。</p>';
        };
        document.body.appendChild(script);
    }

    const mount = createSection();
    if (!mount) return;

    // 评论区块接近视口时再加载 Twikoo 脚本，避免拖慢文章首次渲染
    if ('IntersectionObserver' in window) {
        const observer = new IntersectionObserver((entries) => {
            if (entries.some((entry) => entry.isIntersecting)) {
                observer.disconnect();
                loadTwikoo(mount);
            }
        }, { rootMargin: '300px' });
        observer.observe(mount);
    } else {
        loadTwikoo(mount);
    }
})();
