'use strict';

(function installMineradioWebAdapter() {
  var nativeFetch = window.fetch.bind(window);
  var config = window.MINERADIO_CONFIG || {};
  var tracks = [];
  var trackMap = Object.create(null);
  var lyricCache = Object.create(null);
  var refreshedPlaylistTracks = Object.create(null);
  var playlistMeta = { id: '', name: '网易云歌单', trackCount: 0 };
  var resolveTracksReady = null;
  var tracksReadyPromise = new Promise(function (resolve) { resolveTracksReady = resolve; });

  function jsonResponse(payload, status) {
    return new Response(JSON.stringify(payload == null ? {} : payload), {
      status: status || 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8' }
    });
  }

  function trackIdFromUrl(url) {
    var match = String(url || '').match(/[?&](?:id|songid)=(\d+)/i);
    return match ? match[1] : '';
  }

  function registerTracks(nextTracks, nextPlaylistMeta) {
    tracks = Array.isArray(nextTracks) ? nextTracks : [];
    trackMap = Object.create(null);
    tracks.forEach(function (track) {
      var id = String(track && (track.id || trackIdFromUrl(track.url) || trackIdFromUrl(track.lrc)) || '');
      if (id) trackMap[id] = track;
    });
    playlistMeta = Object.assign({}, playlistMeta, nextPlaylistMeta || {}, { trackCount: tracks.length });
    window.__mineradioWebTracks = tracks;
    if (resolveTracksReady) {
      resolveTracksReady(tracks);
      resolveTracksReady = null;
    }
  }

  function findTrack(id) {
    return trackMap[String(id || '')] || null;
  }

  function emptyLyricPayload() {
    return { lyric: '', tlyric: '', yrc: '', ytlrc: '' };
  }

  function lyricText(value) {
    if (typeof value === 'string') return value;
    if (!value || typeof value !== 'object') return '';
    return String(value.lyric || value.lrc || value.text || '');
  }

  function normalizeLyricPayload(payload) {
    if (typeof payload === 'string') return { lyric: payload, tlyric: '', yrc: '', ytlrc: '' };
    payload = payload && typeof payload === 'object' ? payload : {};
    var data = payload.data && typeof payload.data === 'object' ? payload.data : payload;
    return {
      lyric: lyricText(data.lrc) || lyricText(data.lyric),
      tlyric: lyricText(data.tlyric) || lyricText(data.trans) || lyricText(data.translation),
      yrc: lyricText(data.yrc) || lyricText(data.qrc),
      ytlrc: lyricText(data.ytlrc)
    };
  }

  function hasTimedLyrics(payload) {
    payload = payload || {};
    return /\[(?:\d{1,2}:\d{1,2}(?:\.\d{1,3})?|\d+,\d+)\]/.test(String(payload.yrc || payload.lyric || ''));
  }

  function inlineLyricPayload(track) {
    var payload = normalizeLyricPayload({
      lyric: track && track.lyric,
      tlyric: track && (track.tlyric || track.trans || track.translatedLyric),
      yrc: track && (track.yrc || track.qrc),
      ytlrc: track && track.ytlrc
    });
    if (!payload.lyric && track && typeof track.lrc === 'string' && !/^https?:\/\//i.test(track.lrc)) {
      payload.lyric = track.lrc;
    }
    return payload;
  }

  async function readLyricResponse(response) {
    if (!response.ok) throw new Error('HTTP ' + response.status);
    var text = await response.text();
    var trimmed = text.trim();
    if (!trimmed) return emptyLyricPayload();
    var contentType = String(response.headers && response.headers.get('content-type') || '');
    if (/json/i.test(contentType) || /^[{[]/.test(trimmed)) {
      try { return normalizeLyricPayload(JSON.parse(trimmed)); } catch (error) { }
    }
    return normalizeLyricPayload(text);
  }

  async function requestLyricUrl(url) {
    if (!/^https?:\/\//i.test(String(url || ''))) return emptyLyricPayload();
    var response = await nativeFetch(url, { mode: 'cors', cache: 'no-store' });
    return readLyricResponse(response);
  }

  function configuredPlaylistIdsForTrack(track) {
    var ids = [track && track.playlistId, config.playlistId].concat(Array.isArray(config.playlistIds) ? config.playlistIds : []);
    return ids.map(function (id) { return String(id || '').trim(); }).filter(Boolean).filter(function (id, index, list) {
      return list.indexOf(id) === index;
    });
  }

  function requestFreshPlaylistTracks(playlistId) {
    if (refreshedPlaylistTracks[playlistId]) return refreshedPlaylistTracks[playlistId];
    var endpoint = String(config.metingEndpoint || '').trim();
    if (!endpoint) return Promise.resolve([]);
    var url = new URL(endpoint, window.location.href);
    url.searchParams.set('server', 'netease');
    url.searchParams.set('type', 'playlist');
    url.searchParams.set('id', playlistId);
    url.searchParams.set('r', String(Date.now()));
    refreshedPlaylistTracks[playlistId] = nativeFetch(url.toString(), { mode: 'cors', cache: 'no-store' })
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      })
      .then(function (rows) { return Array.isArray(rows) ? rows : []; })
      .catch(function () { return []; });
    return refreshedPlaylistTracks[playlistId];
  }

  async function refreshTrackLyricSource(track) {
    var id = String(track && track.id || '');
    var playlistIds = configuredPlaylistIdsForTrack(track);
    for (var i = 0; i < playlistIds.length; i++) {
      var rows = await requestFreshPlaylistTracks(playlistIds[i]);
      for (var j = 0; j < rows.length; j++) {
        var candidate = rows[j] || {};
        var candidateId = String(candidate.id || trackIdFromUrl(candidate.url) || trackIdFromUrl(candidate.lrc) || '');
        if (candidateId !== id) continue;
        ['lrc', 'lyric', 'tlyric', 'trans', 'yrc', 'qrc', 'ytlrc'].forEach(function (field) {
          if (candidate[field]) track[field] = candidate[field];
        });
        return track;
      }
    }
    return track;
  }

  async function lyricPayload(track) {
    if (!track) return emptyLyricPayload();
    var key = String(track.id || track.lrc || track.name || '');
    if (lyricCache[key]) return lyricCache[key];
    var inlinePayload = inlineLyricPayload(track);
    if (hasTimedLyrics(inlinePayload)) {
      lyricCache[key] = inlinePayload;
      return inlinePayload;
    }
    var payload = emptyLyricPayload();
    try {
      payload = await requestLyricUrl(track.lrc);
      if (!hasTimedLyrics(payload)) {
        await refreshTrackLyricSource(track);
        if (track.lrc) payload = await requestLyricUrl(track.lrc);
      }
    } catch (error) {
      try {
        await refreshTrackLyricSource(track);
        payload = await requestLyricUrl(track.lrc);
      } catch (retryError) {
        console.warn('[Mineradio Web] lyric request failed:', track.name, retryError);
      }
    }
    if (!hasTimedLyrics(payload) && hasTimedLyrics(inlinePayload)) payload = inlinePayload;
    if (hasTimedLyrics(payload)) lyricCache[key] = payload;
    return payload;
  }

  function searchTracks(requestUrl) {
    var query = String(requestUrl.searchParams.get('keywords') || requestUrl.searchParams.get('q') || '')
      .trim()
      .toLocaleLowerCase();
    var limit = Math.max(1, Math.min(100, Number(requestUrl.searchParams.get('limit')) || 30));
    var offset = Math.max(0, Number(requestUrl.searchParams.get('offset')) || 0);
    var matched = query ? tracks.filter(function (candidate) {
      return [candidate && candidate.name, candidate && candidate.artist, candidate && candidate.album]
        .map(function (value) { return String(value || '').toLocaleLowerCase(); })
        .join(' ')
        .indexOf(query) >= 0;
    }) : tracks;
    var page = matched.slice(offset, offset + limit);
    return {
      code: 200,
      songs: page,
      result: page,
      total: matched.length,
      hasMore: offset + page.length < matched.length,
      nextOffset: offset + page.length
    };
  }

  async function handleApiRequest(requestUrl) {
    var path = requestUrl.pathname;
    var id = requestUrl.searchParams.get('id') || '';

    if (path === '/api/song/url') {
      var song = findTrack(id);
      return jsonResponse(song ? {
        code: 200,
        url: song.url,
        level: 'standard',
        br: 128000,
        source: 'meting',
        provider: 'netease',
        trial: false
      } : { code: 404, url: null, message: 'track_not_found' }, song ? 200 : 404);
    }
    if (path === '/api/lyric') return jsonResponse(await lyricPayload(findTrack(id)));
    if (path === '/api/playlist/tracks') {
      return jsonResponse({
        code: 200,
        songs: tracks,
        tracks: tracks,
        total: tracks.length,
        hasMore: false,
        nextOffset: tracks.length,
        playlist: playlistMeta
      });
    }
    if (path === '/api/search') return jsonResponse(searchTracks(requestUrl));

    return jsonResponse({ code: 404, message: 'unsupported_web_endpoint' }, 404);
  }

  window.__mineradioNativeFetch = nativeFetch;
  window.__mineradioWebTracks = null;
  window.__mineradioWebTracksReady = tracksReadyPromise;
  window.__mineradioRegisterWebTracks = registerTracks;
  window.__mineradioWebLyricPayload = lyricPayload;
  window.__mineradioNormalizeLyricPayload = normalizeLyricPayload;
  window.MINERADIO_WEB_MODE = true;

  window.fetch = function mineradioWebFetch(input, init) {
    var url = typeof input === 'string' ? input : input && input.url || '';
    var resolved = new URL(url, window.location.href);
    if (resolved.origin === window.location.origin && resolved.pathname.indexOf('/api/') === 0) {
      return handleApiRequest(resolved);
    }
    return nativeFetch(input, init);
  };
})();
