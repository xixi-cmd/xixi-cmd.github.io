(function () {
  'use strict';

  if (window.__mineradioBlogNavigationInstalled) return;
  window.__mineradioBlogNavigationInstalled = true;

  var script = document.currentScript;
  var configuredPath = script && script.dataset ? script.dataset.playerPath : '';
  var preloadEnabled = !script || !script.dataset || script.dataset.preload !== 'false';
  var PLAYER_PATH = normalizedPath(configuredPath || '/relaxation/music/');
  var PLAYER_EMBED_URL = PLAYER_PATH + '?embedded=1';
  var RETURN_URL_KEY = 'mineradio:return-url:' + PLAYER_PATH;
  var CLOSE_MESSAGE = 'mineradio:close';

  function normalizedPath(pathname) {
    var path = String(pathname || '/').replace(/\/index\.html$/i, '/');
    path = '/' + path.split('/').filter(Boolean).join('/');
    return path.replace(/\/+$/, '') + '/';
  }

  function isPlayerUrl(url) {
    return url.origin === window.location.origin && normalizedPath(url.pathname) === PLAYER_PATH;
  }

  function hasPlayerEntry() {
    var anchors = document.querySelectorAll('a[href]');
    for (var index = 0; index < anchors.length; index++) {
      try {
        if (isPlayerUrl(new URL(anchors[index].href, window.location.href))) return true;
      } catch (error) { }
    }
    return false;
  }

  function currentPageUrl() {
    return window.location.pathname + window.location.search + window.location.hash;
  }

  function validReturnUrl(value) {
    if (!value) return '';
    try {
      var url = new URL(value, window.location.origin);
      if (url.origin !== window.location.origin || normalizedPath(url.pathname) === PLAYER_PATH) return '';
      return url.pathname + url.search + url.hash;
    } catch (error) {
      return '';
    }
  }

  function storedReturnUrl() {
    try {
      return validReturnUrl(window.sessionStorage.getItem(RETURN_URL_KEY));
    } catch (error) {
      return '';
    }
  }

  function rememberReturnUrl(url) {
    try {
      window.sessionStorage.setItem(RETURN_URL_KEY, url);
    } catch (error) {
      // Storage can be unavailable in privacy-restricted browsing contexts.
    }
  }

  function setupPlayerBackLink() {
    var backLink = document.getElementById('blog-back-link');
    if (!backLink || backLink.dataset.blogNavigationReady === 'true') return;

    var embedded = window.parent !== window;
    var referrer = validReturnUrl(document.referrer);
    var returnUrl = referrer || storedReturnUrl() || '/';
    backLink.dataset.blogNavigationReady = 'true';
    backLink.href = returnUrl;

    backLink.addEventListener('click', function (event) {
      if (embedded) {
        event.preventDefault();
        window.parent.postMessage({ type: CLOSE_MESSAGE }, window.location.origin);
        return;
      }

      if (returnUrl !== '/' && window.history.length > 1) {
        event.preventDefault();
        window.history.back();
      }
    }, true);
  }

  if (normalizedPath(window.location.pathname) === PLAYER_PATH) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', setupPlayerBackLink, { once: true });
    } else {
      setupPlayerBackLink();
    }
    return;
  }

  var shell = null;
  var frame = null;
  var returnUrl = '';
  var lastFocusedElement = null;
  var preloadScheduled = false;

  function syncFrameReturnUrl() {
    if (!frame || !frame.contentDocument) return;
    try {
      var backLink = frame.contentDocument.getElementById('blog-back-link');
      if (backLink) backLink.href = returnUrl || '/';
    } catch (error) {
      // The player is normally same-origin; message-based closing remains available.
    }
  }

  function ensureShell() {
    if (shell) return;

    shell = document.createElement('div');
    shell.id = 'mineradio-shell';
    shell.hidden = true;
    shell.setAttribute('aria-hidden', 'true');

    frame = document.createElement('iframe');
    frame.id = 'mineradio-frame';
    frame.title = '八音盒';
    frame.allow = 'autoplay; fullscreen';
    frame.setAttribute('allowfullscreen', '');
    frame.addEventListener('load', function () {
      shell.classList.add('is-ready');
      syncFrameReturnUrl();
    });
    shell.appendChild(frame);
    document.body.appendChild(shell);
    frame.src = PLAYER_EMBED_URL;
  }

  function openPlayer() {
    returnUrl = validReturnUrl(currentPageUrl()) || '/';
    rememberReturnUrl(returnUrl);
    lastFocusedElement = document.activeElement;
    ensureShell();
    syncFrameReturnUrl();

    shell.hidden = false;
    shell.setAttribute('aria-hidden', 'false');
    document.body.classList.add('mineradio-shell-open');
    frame.focus();
  }

  function closePlayer() {
    if (!shell || shell.hidden) return;
    shell.hidden = true;
    shell.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('mineradio-shell-open');

    if (lastFocusedElement && document.contains(lastFocusedElement)) {
      lastFocusedElement.focus();
    }
  }

  function schedulePlayerPreload() {
    if (!preloadEnabled || preloadScheduled || !hasPlayerEntry()) return;
    preloadScheduled = true;

    var preload = function () {
      if (document.visibilityState === 'hidden') {
        preloadScheduled = false;
        return;
      }
      ensureShell();
    };

    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(preload, { timeout: 3500 });
    } else {
      window.setTimeout(preload, 2200);
    }
  }

  document.addEventListener('click', function (event) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    var anchor = event.target.closest && event.target.closest('a[href]');
    if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return;

    var url;
    try {
      url = new URL(anchor.href, window.location.href);
    } catch (error) {
      return;
    }
    if (!isPlayerUrl(url)) return;

    event.preventDefault();
    event.stopPropagation();
    openPlayer();
  }, true);

  window.addEventListener('message', function (event) {
    if (!frame || event.origin !== window.location.origin || event.source !== frame.contentWindow) return;
    if (event.data && event.data.type === CLOSE_MESSAGE) closePlayer();
  });

  document.addEventListener('pjax:send', closePlayer);

  if (document.readyState === 'complete') {
    schedulePlayerPreload();
  } else {
    window.addEventListener('load', schedulePlayerPreload, { once: true });
  }

  window.mineradioShell = {
    open: openPlayer,
    close: closePlayer,
    isOpen: function () {
      return Boolean(shell && !shell.hidden);
    }
  };
})();
