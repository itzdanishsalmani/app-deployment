// Fills the page from version.json. The download button works without JS too.
(function () {
  var $ = function (id) { return document.getElementById(id); };

  if (!/Android/i.test(navigator.userAgent)) $('desktop-note').hidden = false;

  function lines(text) {
    return String(text || '')
      .split(/\r?\n/)
      .map(function (l) { return l.replace(/^\s*[-*•]\s*/, '').trim(); })
      .filter(Boolean);
  }

  function fillList(ul, text) {
    ul.textContent = '';
    var items = lines(text);
    if (!items.length) items = ['No changelog provided.'];
    items.forEach(function (t) {
      var li = document.createElement('li');
      li.textContent = t;
      ul.appendChild(li);
    });
  }

  function formatDate(iso) {
    if (!iso) return '';
    var d = new Date(iso + 'T00:00:00');
    if (isNaN(d)) return iso;
    return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  }

  function formatSize(bytes) {
    if (!bytes) return '';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  fetch('version.json?t=' + Date.now(), { cache: 'no-store' })
    .then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    })
    .then(function (v) {
      // Set download link from version.json (or fallback to Google Drive direct download)
      $('download').href = v.apkUrl || 'https://drive.google.com/uc?export=download&id=13PKry6yI8CPzXZsiXn0rGsuEAT-MhI7E';

      var parts = ['Version ' + v.latestVersionName];
      if (v.releaseDate) parts.push(formatDate(v.releaseDate));
      if (v.apkSizeBytes) parts.push(formatSize(v.apkSizeBytes));
      $('meta').textContent = parts.join(' · ');
      $('version-badge').textContent = 'v' + v.latestVersionName;
      fillList($('changelog'), v.changelog);
      if (v.sha256) $('sha').textContent = 'SHA-256: ' + v.sha256;

      var older = (v.releases || []).filter(function (r) {
        return r.versionCode !== v.latestVersionCode;
      });
      if (older.length) {
        var box = $('history-list');
        older.forEach(function (r) {
          var div = document.createElement('div');
          div.className = 'release';
          var h = document.createElement('h3');
          h.textContent = 'v' + r.versionName + ' ';
          var small = document.createElement('small');
          small.textContent = formatDate(r.releaseDate);
          h.appendChild(small);
          var ul = document.createElement('ul');
          fillList(ul, r.changelog);
          div.appendChild(h);
          div.appendChild(ul);
          box.appendChild(div);
        });
        $('history').hidden = false;
      }
    })
    .catch(function () {
      $('meta').textContent = "Couldn't load version info. The download still works.";
    });
})();
