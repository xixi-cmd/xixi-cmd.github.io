(function () {
  'use strict';

  document.documentElement.setAttribute('data-mineradio-playback-boost', 'loading');
  if (typeof window.togglePlay !== 'function') {
    document.documentElement.setAttribute('data-mineradio-playback-boost', 'missing-runtime');
    return;
  }
  document.documentElement.setAttribute('data-mineradio-playback-boost', 'ready');

  var originalTogglePlay = window.togglePlay;
  var originalRegisterTracks = window.__mineradioRegisterWebTracks;
  var primed = null;
  var primeTimer = 0;
  var pendingStartTimer = 0;
  var pendingStartBusy = false;

  function queueItemKeyFor(track) {
    if (!track) return '';
    if (typeof window.queueItemKey === 'function') {
      try {
        return String(window.queueItemKey(track) || '');
      } catch (error) { }
    }
    return String(track.id || track.url || '');
  }

  function currentTrack() {
    var queue = Array.isArray(window.playQueue) ? window.playQueue : [];
    var index = Number(window.currentIdx);
    if (!Number.isInteger(index) || index < 0 || index >= queue.length) index = 0;
    return queue[index] ? { index: index, track: queue[index] } : null;
  }

  function releasePrimedAudio() {
    if (!primed || !primed.media) {
      primed = null;
      return;
    }
    try {
      primed.media.pause();
      primed.media.removeAttribute('src');
      primed.media.load();
    } catch (error) { }
    primed = null;
  }

  function clearEarlyPlayState() {
    window.__mineradioEarlyPlayRequested = false;
    var button = document.getElementById('play-btn');
    if (button) {
      button.disabled = false;
      button.removeAttribute('aria-busy');
    }
  }

  function markEarlyPlayRequested() {
    window.__mineradioEarlyPlayRequested = true;
    var button = document.getElementById('play-btn');
    if (button) {
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
    }
  }

  function playbackData(track) {
    return {
      code: 200,
      url: track.url,
      level: track.playbackLevel || 'standard',
      source: 'meting',
      provider: 'netease',
      trial: !!track.trial
    };
  }

  function primeCurrentTrack() {
    primeTimer = 0;
    var current = currentTrack();
    if (!current || !current.track || !current.track.url) return;

    var key = queueItemKeyFor(current.track);
    if (primed && primed.key === key) return;
    releasePrimedAudio();

    var media = new Audio();
    media.crossOrigin = 'anonymous';
    media.preload = 'auto';
    media.src = current.track.url;
    media.__mineradioQueueItemKey = key;
    try { media.load(); } catch (error) { }

    primed = {
      index: current.index,
      key: key,
      media: media,
      track: current.track
    };

    if (window.__mineradioEarlyPlayRequested) schedulePendingStart();
  }

  function schedulePrime() {
    if (primeTimer) window.clearTimeout(primeTimer);
    primeTimer = window.setTimeout(primeCurrentTrack, 0);
  }

  function canUsePrimedAudio(current) {
    return !!(
      primed &&
      primed.media &&
      current &&
      current.index === primed.index &&
      queueItemKeyFor(current.track) === primed.key &&
      current.track.url === primed.track.url
    );
  }

  function startPrimedTrack() {
    if (pendingStartBusy || typeof window.playQueueAt !== 'function') return Promise.resolve(false);
    var current = currentTrack();
    if (!canUsePrimedAudio(current)) return Promise.resolve(false);

    pendingStartBusy = true;
    if (pendingStartTimer) {
      window.clearTimeout(pendingStartTimer);
      pendingStartTimer = 0;
    }

    var prepared = primed;
    primed = null;
    clearEarlyPlayState();

    return Promise.resolve(window.playQueueAt(current.index, {
      manual: true,
      suppressPlayFailureNotice: false,
      albumGaplessHandoff: true,
      preloadedAudio: prepared.media,
      preloadedData: playbackData(current.track),
      preloadedProxyAudioUrl: current.track.url
    })).finally(function () {
      pendingStartBusy = false;
    });
  }

  function schedulePendingStart() {
    if (!window.__mineradioEarlyPlayRequested || pendingStartBusy || !primed || !primed.media) return;
    var media = primed.media;
    var start = function () {
      media.removeEventListener('canplay', start);
      startPrimedTrack();
    };
    if (media.readyState >= 2) {
      startPrimedTrack();
      return;
    }
    media.addEventListener('canplay', start, { once: true });
    if (pendingStartTimer) window.clearTimeout(pendingStartTimer);
    pendingStartTimer = window.setTimeout(start, 2400);
  }

  if (typeof originalRegisterTracks === 'function') {
    window.__mineradioRegisterWebTracks = function () {
      var result = originalRegisterTracks.apply(this, arguments);
      schedulePrime();
      return result;
    };
  }

  window.togglePlay = function () {
    if (!Array.isArray(window.__mineradioWebTracks)) {
      markEarlyPlayRequested();
      return Promise.resolve(false);
    }
    var current = currentTrack();
    if (!current) {
      markEarlyPlayRequested();
      return Promise.resolve(false);
    }
    var activeAudio = window.audio;
    if ((!activeAudio || !activeAudio.src) && canUsePrimedAudio(current)) {
      return startPrimedTrack();
    }
    return originalTogglePlay.apply(this, arguments);
  };

  if (Array.isArray(window.__mineradioWebTracks)) schedulePrime();
})();
