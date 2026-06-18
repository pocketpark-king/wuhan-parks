// 武汉口袋公园 · 纯静态版
var parks = PARK_DATA;
var sortMode = 'hot';
var currentFilters = { search: '', tag: '', district: 'all' };
var userLocation = null;

function escapeHTML(s) {
  if (typeof s !== 'string') return '';
  return s.replace(/[&<>"']/g, function(c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;' }[c] || '&quot;';
  });
}

function haversine(lat1, lon1, lat2, lon2) {
  var R = 6371, dLat = (lat2 - lat1) * Math.PI / 180, dLon = (lon2 - lon1) * Math.PI / 180;
  var a = Math.sin(dLat/2) * Math.sin(dLat/2) + Math.cos(lat1*Math.PI/180) * Math.cos(lat2*Math.PI/180) * Math.sin(dLon/2) * Math.sin(dLon/2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function gid(p) { return p.id || p.name + '|' + p.district; }

function hotScore(park) {
  var s = park.stats || { count: 0, avg: 0 };
  return (s.avg || 0) * (1 - 1 / (s.count + 4)) + Math.log10(s.count + 1) * 0.7;
}

function starHtml(avg) {
  var s = '';
  for (var i = 1; i <= 5; i++) {
    if (i <= avg) s += '<i class="fas fa-star"></i>';
    else if (i - 0.5 <= avg && avg < i) s += '<i class="fas fa-star-half-alt"></i>';
    else s += '<i class="far fa-star"></i>';
  }
  return s;
}

function loadStorage() {
  try {
    var r = JSON.parse(localStorage.getItem('pr') || '{}');
    var c = JSON.parse(localStorage.getItem('pc') || '{}');
    parks.forEach(function(p) {
      var id = gid(p);
      var rs = r[id] || { count: 0, total: 0, avg: 0 };
      rs.avg = rs.count > 0 ? Math.round((rs.total / rs.count) * 10) / 10 : 0;
      p.stats = rs; p.comments = c[id] || [];
    });
  } catch(e) {}
  initFilters(); renderParks(); getUserLocation();
}

function addRating(park, rt) {
  var r = JSON.parse(localStorage.getItem('pr') || '{}');
  var id = gid(park); if (!r[id]) r[id] = { count: 0, total: 0 };
  r[id].count++; r[id].total += rt;
  localStorage.setItem('pr', JSON.stringify(r));
  loadStorage();
}

function saveComment(park, nm, tx) {
  var c = JSON.parse(localStorage.getItem('pc') || '{}');
  var id = gid(park); if (!c[id]) c[id] = [];
  c[id].push({ name: escapeHTML(nm), text: escapeHTML(tx), time: new Date().toLocaleString() });
  localStorage.setItem('pc', JSON.stringify(c));
  loadStorage();
}

function initFilters() {
  var tags = [...new Set(parks.flatMap(function(p) { return p.tags || []; }))].sort();
  var h = '<button class="tag-filter-btn active" data-tag="">全部</button>';
  tags.forEach(function(t) { h += '<button class="tag-filter-btn" data-tag="' + t + '">' + t + '</button>'; });
  document.getElementById('tagFilters').innerHTML = h;
  var dists = [...new Set(parks.map(function(p) { return p.district; }))].sort();
  h = '<button class="district-btn active" data-district="all">全部</button>';
  dists.forEach(function(d) { h += '<button class="district-btn" data-district="' + d + '">' + d + '</button>'; });
  document.getElementById('districtFilters').innerHTML = h;
}

function renderParks() {
  var filtered = parks.slice();
  if (currentFilters.search) {
    var s = currentFilters.search.toLowerCase();
    filtered = filtered.filter(function(p) {
      return (p.name && p.name.toLowerCase().indexOf(s) >= 0) ||
             (p.district && p.district.toLowerCase().indexOf(s) >= 0) ||
             (p.tags && p.tags.some(function(t) { return t.toLowerCase().indexOf(s) >= 0; }));
    });
  }
  if (currentFilters.tag) filtered = filtered.filter(function(p) { return p.tags && p.tags.indexOf(currentFilters.tag) >= 0; });
  if (currentFilters.district !== 'all') filtered = filtered.filter(function(p) { return p.district === currentFilters.district; });
  if (sortMode === 'hot') filtered.sort(function(a, b) { return hotScore(b) - hotScore(a); });
  var grid = document.getElementById('parkGrid'); if (!grid) return;
  var out = '';
  filtered.forEach(function(p, i) {
    var stat = p.stats || { count: 0, avg: 0 };
    var avg = stat.avg || 0, cnt = stat.count || 0;
    var stars = starHtml(avg);
    var pid = encodeURIComponent(gid(p));
    var tagHtml = p.tags ? p.tags.slice(0, 3).map(function(t) { return '<span class="tag">' + escapeHTML(t) + '</span>'; }).join('') : '';
    var desc = p.description ? p.description.substring(0, 65) : '';
    var img = p.image || ''; var mapUrl = p.mapUrl || '';
    out += '<div class="park-card" data-id="' + escapeHTML(pid) + '">';
    out += '<div class="image-wrapper"><img class="park-image" src="' + escapeHTML(img) + '" loading="lazy" alt="' + escapeHTML(p.name) + '"></div>';
    out += '<div class="card-content"><div class="park-name">' + escapeHTML(p.name) + '</div>';
    out += '<span class="park-district">' + escapeHTML(p.district) + '</span>';
    out += '<div class="rating-row"><span class="stars-container">' + stars + '</span>';
    out += '<span class="avg-rating">' + (avg > 0 ? avg.toFixed(1) : '新') + '</span>';
    out += '<span class="review-count"><i class="far fa-comment"></i> ' + cnt + '</span></div>';
    out += '<div class="tags">' + tagHtml + '</div>';
    out += '<div class="desc-short">' + escapeHTML(desc) + '\u2026</div></div>';
    out += '<button class="map-btn" data-url="' + escapeHTML(mapUrl) + '"><i class="fas fa-location-dot"></i> 导航</button></div>';
  });
  grid.innerHTML = out || '<div style="text-align:center;padding:60px;color:#888;">没有匹配的公园</div>';
}

function showDetail(park) {
  if (!park) return;
  var stat = park.stats || { count: 0, avg: 0 }; var avg = stat.avg || 0;
  var stars = '';
  for (var i = 1; i <= 5; i++) {
    if (i <= avg) stars += '\u2605'; else if (i - 0.5 <= avg && avg < i) stars += '\u00bd'; else stars += '\u2606';
  }
  var nearbyHtml = (park.nearby && park.nearby.length)
    ? park.nearby.map(function(n) { return '<div class="attraction-item"><div class="attraction-icon"><i class="fas fa-map-signal"></i></div><div><div class="attraction-name">' + escapeHTML(n.name) + '</div><div class="attraction-desc">' + escapeHTML(n.desc) + '</div></div></div>'; }).join('')
    : '<div style="padding:15px;color:#7ca07c;">暂无周边推荐</div>';
  var comments = park.comments || [];
  var commentHtml = comments.length
    ? comments.map(function(c) { return '<div class="modal-comment-item"><div style="display:flex;justify-content:space-between"><b>' + escapeHTML(c.name) + '</b><span style="color:#8faa8f;">' + (c.time || '') + '</span></div><div>' + escapeHTML(c.text) + '</div></div>'; }).join('')
    : '<div style="padding:10px;color:#888;">暂无评论</div>';
  var m = '<img class="modal-image" src="' + escapeHTML(park.image || '') + '" alt="' + escapeHTML(park.name) + '"><div class="modal-body">';
  m += '<h2 class="modal-name">' + escapeHTML(park.name) + '</h2><span class="park-district">' + escapeHTML(park.district) + '</span>';
  m += '<div class="modal-tags">' + (park.tags ? park.tags.map(function(t) { return '<span class="tag">#' + escapeHTML(t) + '</span>'; }).join('') : '') + '</div>';
  m += '<div class="rating-panel"><div class="big-stars">' + stars + '</div>';
  m += '<div style="margin:15px 0"><span class="star-selector" id="starSelector">\u2606\u2606\u2606\u2606\u2606</span> <button class="tag-filter-btn" id="submitRating" style="background:#2d5a2c;color:white;">打分</button></div>';
  m += '<div>' + stat.count + '人评分 \u00b7 平均 ' + (stat.avg ? stat.avg.toFixed(1) : '暂无') + '</div></div>';
  m += '<div class="modal-desc">' + escapeHTML(park.description || '') + '</div>';
  m += '<div><i class="fas fa-map-pin"></i> ' + escapeHTML(park.address || '') + '</div>';
  m += '<div><i class="fas fa-bus"></i> ' + escapeHTML(park.transport || '') + '</div>';
  m += '<div class="nearby-attractions"><h4><i class="fas fa-umbrella-beach"></i> 附近玩法</h4>' + nearbyHtml + '</div>';
  m += '<div class="modal-comments"><h4>评论 \u00b7 ' + comments.length + '</h4><div class="modal-comment-list">' + commentHtml + '</div>';
  m += '<div style="display:flex;flex-direction:column;gap:8px;"><input id="modalCommentName" placeholder="昵称" value="游客"><textarea id="modalCommentText" placeholder="说说你的体验\u2026"></textarea><button class="tag-filter-btn" id="modalSubmitComment" style="background:#2d5a2c;color:white;">发布</button></div></div>';
  m += '<button class="close-modal-btn" style="background:#888;color:white;border:none;padding:10px 20px;border-radius:20px;cursor:pointer;">关闭</button></div>';
  document.getElementById('modalContent').innerHTML = m;
  document.getElementById('parkModal').style.display = 'block';
  var selectedRating = 0;
  var starSel = document.getElementById('starSelector');
  if (starSel) starSel.addEventListener('click', function(e) {
    var rect = starSel.getBoundingClientRect();
    var w = rect.width / 5; var star = Math.floor((e.clientX - rect.left) / w) + 1;
    if (star > 5) star = 5; selectedRating = star;
    starSel.innerText = '\u2605'.repeat(star) + '\u2606'.repeat(5 - star);
  });
  document.getElementById('submitRating')?.addEventListener('click', function() {
    if (selectedRating < 1) return alert('请先选择星星');
    addRating(park, selectedRating);
  });
  document.getElementById('modalSubmitComment')?.addEventListener('click', function() {
    var name = document.getElementById('modalCommentName').value.trim() || '游客';
    var text = document.getElementById('modalCommentText').value.trim();
    if (!text) return alert('评论不能为空');
    saveComment(park, name, text);
  });
}

function getUserLocation() {
  var loc = document.getElementById('locStatus'); if (!loc) return;
  loc.textContent = '正在获取位置...';
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      function(pos) {
        userLocation = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        loc.textContent = '定位成功，附近推荐：';
        updateNearbyParks();
      },
      function() {
        loc.textContent = '定位失败，显示默认推荐';
        userLocation = { lat: 30.592, lng: 114.305 };
        updateNearbyParks();
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  } else {
    loc.textContent = '浏览器不支持定位';
    userLocation = { lat: 30.592, lng: 114.305 };
    updateNearbyParks();
  }
}

function updateNearbyParks() {
  if (!userLocation || !parks.length) return;
  var el = document.getElementById('nearbyList'); if (!el) return;
  var withDist = parks.map(function(p) { return { park: p, dist: haversine(userLocation.lat, userLocation.lng, p.lat, p.lng) }; });
  withDist.sort(function(a, b) { return a.dist - b.dist; });
  var html = '';
  withDist.slice(0, 5).forEach(function(item) {
    var p = item.park, d = item.dist;
    var distStr = d < 1 ? Math.round(d * 1000) + '米' : d.toFixed(1) + '公里';
    html += '<div class="nearby-item" data-id="' + escapeHTML(gid(p)) + '"><span>' + escapeHTML(p.name) + '</span><span>' + distStr + '</span></div>';
  });
  el.innerHTML = html;
}

document.addEventListener('DOMContentLoaded', function() {
  loadStorage();
  document.getElementById('tagFilters')?.addEventListener('click', function(e) {
    var btn = e.target.closest('.tag-filter-btn'); if (!btn) return;
    currentFilters.tag = btn.dataset.tag;
    document.querySelectorAll('.tag-filter-btn').forEach(function(b) { b.classList.remove('active'); });
    btn.classList.add('active'); renderParks();
  });
  document.getElementById('districtFilters')?.addEventListener('click', function(e) {
    var btn = e.target.closest('.district-btn'); if (!btn) return;
    currentFilters.district = btn.dataset.district;
    document.querySelectorAll('.district-btn').forEach(function(b) { b.classList.remove('active'); });
    btn.classList.add('active'); renderParks();
  });
  document.getElementById('searchBtn')?.addEventListener('click', function() {
    currentFilters.search = document.getElementById('searchInput')?.value || ''; renderParks();
  });
  document.getElementById('searchInput')?.addEventListener('keypress', function(e) {
    if (e.key === 'Enter') { currentFilters.search = this.value; renderParks(); }
  });
  var tagsExpanded = false;
  document.getElementById('toggleTagsBtn')?.addEventListener('click', function() {
    tagsExpanded = !tagsExpanded;
    document.getElementById('tagFilters')?.classList.toggle('expanded', tagsExpanded);
    this.innerHTML = tagsExpanded ? '<i class="fas fa-chevron-up"></i> 收起' : '<i class="fas fa-chevron-down"></i> 展开';
  });
  document.getElementById('sortToggle')?.addEventListener('click', function() {
    sortMode = sortMode === 'hot' ? 'default' : 'hot';
    this.innerHTML = sortMode === 'hot' ? '<i class="fas fa-fire"></i> 按热度' : '<i class="fas fa-list"></i> 默认';
    renderParks();
  });
  var modal = document.getElementById('parkModal');
  window.addEventListener('click', function(e) { if (e.target === modal) modal.style.display = 'none'; });
  document.getElementById('parkGrid')?.addEventListener('click', function(e) {
    var btn = e.target.closest('.map-btn');
    if (btn) { var url = btn.dataset.url; if (url) window.open(url); return; }
    var card = e.target.closest('.park-card'); if (!card) return;
    var pid = decodeURIComponent(card.dataset.id);
    var park = parks.find(function(p) { return gid(p) === pid; }); if (park) showDetail(park);
  });
  document.getElementById('nearbyList')?.addEventListener('click', function(e) {
    var item = e.target.closest('.nearby-item'); if (!item) return;
    var park = parks.find(function(p) { return gid(p) === item.dataset.id; }); if (park) showDetail(park);
  });
  document.getElementById('modalContent')?.addEventListener('click', function(e) {
    if (e.target.closest('.close-modal-btn')) document.getElementById('parkModal').style.display = 'none';
  });
  document.querySelectorAll('.nav-item').forEach(function(item) {
    item.addEventListener('click', function() {
      document.querySelectorAll('.nav-item').forEach(function(n) { n.classList.remove('active'); });
      this.classList.add('active');
      document.querySelectorAll('.page').forEach(function(p) { p.classList.remove('active-page'); });
      var page = document.getElementById(this.dataset.page + '-page'); if (page) page.classList.add('active-page');
    });
  });
  document.getElementById('submitFeedback')?.addEventListener('click', function() {
    var el = document.getElementById('feedbackText'); if (!el || !el.value.trim()) return alert('请输入反馈内容');
    try {
      var fb = JSON.parse(localStorage.getItem('pf') || '[]');
      fb.push({ message: el.value.trim(), time: new Date().toLocaleString() });
      localStorage.setItem('pf', JSON.stringify(fb));
      alert('感谢反馈！'); el.value = '';
    } catch(e) { alert('提交失败'); }
  });
});