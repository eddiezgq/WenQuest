/* 官网“看视频认识问渠”（第 80 轮）：读 /data/videos.json（工作流 site-videos.yml 每天从 YouTube 播放列表生成，只含公开视频），
   把视频画成卡片；点画面才加载 YouTube 播放器（youtube-nocookie），页面不因视频变慢。
   用法：WQVideos.render({pop: 元素, sew: 元素, popN: 3（中英各几期，0 = 全部）, sewLatest: 1, pinned: [...], all: false}) */
(function () {
  var EN = function () { return document.documentElement.lang === 'en'; };
  function T(zh, en) { return '<span data-zh>' + zh + '</span><span data-en>' + en + '</span>'; }
  function esc(s) { return String(s || '').replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function dur(iso) {
    var m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(iso || '');
    if (!m) return '';
    var h = +m[1] || 0, mi = +m[2] || 0, s = +m[3] || 0;
    return (h ? h + ':' + String(mi).padStart(2, '0') : mi) + ':' + String(s).padStart(2, '0');
  }
  function card(v, extra) {
    var bv = v.bv ? ' · <a href="https://www.bilibili.com/video/' + esc(v.bv) + '" target="_blank" rel="noopener">B 站</a>' : '';
    return '<div class="vcard"><button class="play" type="button" data-yt="' + esc(v.id) + '" aria-label="' + esc(v.title) + '"' +
      ' style="background-image:url(https://i.ytimg.com/vi/' + esc(v.id) + '/hqdefault.jpg)"></button>' +
      '<div class="cap">' + esc(v.title) + '<small>' + (extra || '') + (v.date ? esc(v.date) : '') + (v.dur ? ' · ' + dur(v.dur) : '') +
      ' · <a href="https://www.youtube.com/watch?v=' + esc(v.id) + '" target="_blank" rel="noopener">YouTube</a>' + bv + '</small></div></div>';
  }
  function empty(channel) {
    return '<div class="vempty">' + T('即将上线：视频在 YouTube 上公开后会自动出现在这里。', 'Coming soon: videos appear here as soon as they are public on YouTube.') +
      (channel ? ' <a href="' + esc(channel) + '" target="_blank" rel="noopener">' + T('去频道看看 →', 'Visit the channel →') + '</a>' : '') + '</div>';
  }
  function wire(root) {
    root.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button.play');
      if (!b) return;
      var f = document.createElement('iframe');
      f.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(b.dataset.yt) + '?autoplay=1&rel=0';
      f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      f.allowFullscreen = true;
      f.title = b.getAttribute('aria-label') || 'video';
      b.replaceWith(f);
    });
  }
  // 第 190 轮：中英各一套卡片——英文模式只放英文播放列表（pop_en、sew_en），不再露出中文标题；切换语言不用重画
  function sets(zh, en) {
    return '<div class="vset" data-zh>' + zh + '</div><div class="vset" data-en>' + en + '</div>';
  }
  function byDate(a, b) { return a.date < b.date ? 1 : -1; }
  function sewPick(pool, pinned, latest, all, en) {
    var pub = {}; pool.forEach(function (v) { pub[v.id] = v; });
    if (all) return pool.slice().sort(byDate);
    var shown = [], used = {};
    (pinned || []).forEach(function (p) {
      var ids = (en ? [p.yt_en, p.yt] : [p.yt, p.yt_zh, p.yt_en]).filter(Boolean);
      for (var i = 0; i < ids.length; i++) {
        if (pub[ids[i]]) { shown.push(Object.assign({}, pub[ids[i]], { bv: en ? '' : p.bv })); used[ids[i]] = 1; return; }
      }
    });
    pool.slice().sort(byDate).filter(function (v) { return !used[v.id]; })
      .slice(0, Math.max(latest || 1, 3 - shown.length)).forEach(function (v) { shown.push(v); });
    return shown;
  }
  function cards(list, ch) { return list.length ? list.map(function (v) { return card(v); }).join('') : empty(ch); }
  function render(o) {
    if (!document.getElementById('wq-vset-css')) {
      var st = document.createElement('style'); st.id = 'wq-vset-css'; st.textContent = '.vset{display:contents}';
      document.head.appendChild(st);
    }
    fetch('/data/videos.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; }).then(function (d) {
      var L = (d && d.lists) || {}, ch = (d && d.channel) || '';
      var pz = L.pop_zh || [], pe = L.pop_en || [], sz = L.sew_zh || [], se = L.sew_en || [];
      if (o.pop) {
        var n = o.popN || 0;
        var zl = n ? pz.slice(0, n).concat(pe.slice(0, n)) : pz.concat(pe).sort(byDate);
        var el = n ? pe.slice(0, 2 * n) : pe.slice().sort(byDate);
        o.pop.innerHTML = sets(cards(zl, ch), cards(el, ch));
        wire(o.pop);
      }
      if (o.sew) {
        o.sew.innerHTML = sets(cards(sewPick(sz.concat(se), o.pinned, o.sewLatest, o.all, false), ch),
                               cards(sewPick(se, o.pinned, o.sewLatest, o.all, true), ch));
        wire(o.sew);
      }
    });
  }
  window.WQVideos = { render: render };
})();
