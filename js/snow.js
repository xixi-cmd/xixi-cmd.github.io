/* ==========================================================
 * 雪花特效（canvas #Snow）
 * 仅在每年 12 月 ~ 次年 2 月启用（定时器每分钟检查一次月份）
 * ========================================================== */
(() => {
    'use strict';

    const canvas = document.getElementById('Snow');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const FLAKE_COUNT = 100;
    const flakes = [];
    const pointer = { x: -100, y: -100 };
    let rafId = 0;
    let running = false;

    // 暗色模式雪花纯白；亮色模式用淡蓝灰，否则在白底上看不见
    function flakeRgb() {
        return document.documentElement.getAttribute('data-theme') === 'dark'
            ? '255,255,255'
            : '140,170,215';
    }

    function isSnowSeason(now = new Date()) {
        const month = now.getMonth(); // 0 = 1 月 ... 11 = 12 月
        return month === 11 || month === 0 || month === 1;
    }

    function resizeCanvas() {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
    }

    function makeFlake(x, y) {
        const size = Math.random() * 3 + 2;
        const speed = Math.random() * 1 + 1;
        const opacity = Math.random() * 0.5 + 0.3;
        return {
            x,
            y,
            size,
            speed,
            velY: speed,
            velX: 0,
            opacity,
            stepSize: (Math.random() / 30) * 2,
            step: 0
        };
    }

    function resetFlake(flake) {
        flake.x = Math.floor(Math.random() * canvas.width);
        flake.y = 0;
        flake.size = Math.random() * 3 + 2;
        flake.speed = Math.random() * 1 + 1;
        flake.velY = flake.speed;
        flake.velX = 0;
        flake.opacity = Math.random() * 0.5 + 0.3;
    }

    function initFlakes() {
        flakes.length = 0;
        for (let i = 0; i < FLAKE_COUNT; i++) {
            flakes.push(
                makeFlake(
                    Math.floor(Math.random() * canvas.width),
                    Math.floor(Math.random() * canvas.height)
                )
            );
        }
    }

    function snow() {
        if (!running) return;

        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const rgb = flakeRgb();
        const minDist = 350;

        for (let i = 0; i < flakes.length; i++) {
            const flake = flakes[i];
            const dx = flake.x - pointer.x;
            const dy = flake.y - pointer.y;
            const dist = Math.sqrt(dx * dx + dy * dy) || 1;

            if (dist < minDist) {
                const force = minDist / (dist * dist);
                const xcomp = (pointer.x - flake.x) / dist;
                const ycomp = (pointer.y - flake.y) / dist;
                const deltaV = force / 2;
                flake.velX -= deltaV * xcomp;
                flake.velY -= deltaV * ycomp;
            } else {
                flake.velX *= 0.98;
                if (flake.velY <= flake.speed) flake.velY = flake.speed;
                flake.step += 0.05;
                flake.velX += Math.cos(flake.step) * flake.stepSize;
            }

            flake.x += flake.velX;
            flake.y += flake.velY;

            if (flake.y >= canvas.height || flake.y <= 0) resetFlake(flake);
            if (flake.x >= canvas.width || flake.x <= 0) resetFlake(flake);

            ctx.beginPath();
            ctx.arc(flake.x, flake.y, flake.size, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(' + rgb + ',' + flake.opacity + ')';
            ctx.fill();
        }

        rafId = requestAnimationFrame(snow);
    }

    function startSnow() {
        if (running) return;
        running = true;
        canvas.classList.remove('snow-off');
        resizeCanvas();
        initFlakes();
        rafId = requestAnimationFrame(snow);
    }

    function stopSnow() {
        running = false;
        if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
        }
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        canvas.classList.add('snow-off');
    }

    function applySeason() {
        const reduceMotion = window.matchMedia
            && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (isSnowSeason() && !reduceMotion) startSnow();
        else stopSnow();
    }

    window.addEventListener('mousemove', (e) => {
        pointer.x = e.clientX;
        pointer.y = e.clientY;
    });

    window.addEventListener('resize', () => {
        if (running) resizeCanvas();
    });

    applySeason();
    // 定时器：每分钟检查一次月份，进入 12 月自动开启，3 月自动关闭
    window.setInterval(applySeason, 60 * 1000);
})();
