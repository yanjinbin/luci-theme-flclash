'use strict';
'require view';
'require rpc';
'require poll';

/*
 * luci-app-flclash — 实时网络面板（Bento 布局）
 * 信息组织参考 Vantage + Carbon，视觉体系遵循 FlClash Material You + Apple 动效。
 */

var callSummary = rpc.declare({
	object: 'luci.flclash',
	method: 'summary',
	expect: {}
});

var callClients = rpc.declare({
	object: 'luci.flclash',
	method: 'clients',
	expect: {}
});

var callServices = rpc.declare({
	object: 'luci.flclash',
	method: 'services',
	expect: {}
});

var STORAGE_LAYOUT = 'flclash.dashboard.layout.v3';
var STORAGE_ALIASES = 'flclash.dashboard.aliases.v1';

var DEFAULT_CARDS = [
	{ id: 'hero_health', label: '路由总览与健康指标', visible: true, span: 12 },
	{ id: 'services', label: '快捷服务入口（UU / Nikki / rtp2httpd）', visible: true, span: 6 },
	{ id: 'throughput', label: '实时吞吐趋势', visible: true, span: 6 },
	{ id: 'topology', label: '网络拓扑路径', visible: true, span: 7 },
	{ id: 'ports_sys', label: '物理网口与系统详情', visible: true, span: 5 },
	{ id: 'clients', label: '在线终端列表', visible: true, span: 12 }
];

var PRESETS = {
	overview: ['hero_health', 'services', 'throughput', 'topology', 'ports_sys', 'clients'],
	simple: ['hero_health', 'services', 'clients'],
	pro: ['hero_health', 'throughput', 'services', 'topology', 'ports_sys', 'clients']
};

function luciUrl(path) {
	if (typeof L !== 'undefined' && typeof L.url === 'function') {
		return L.url(path);
	}
	return '/cgi-bin/luci/' + String(path || '').replace(/^\/+/, '');
}

function svgIcon(pathD, size) {
	var ns = 'http://www.w3.org/2000/svg';
	var svg = document.createElementNS(ns, 'svg');
	svg.setAttribute('viewBox', '0 0 24 24');
	svg.setAttribute('width', String(size || 15));
	svg.setAttribute('height', String(size || 15));
	svg.setAttribute('fill', 'none');
	svg.setAttribute('stroke', 'currentColor');
	svg.setAttribute('stroke-width', '2');
	svg.setAttribute('stroke-linecap', 'round');
	svg.setAttribute('stroke-linejoin', 'round');
	svg.setAttribute('aria-hidden', 'true');
	var p = document.createElementNS(ns, 'path');
	p.setAttribute('d', pathD);
	svg.appendChild(p);
	return svg;
}

var ICONS = {
	uplink: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-9 9h18M12 3a13 13 0 0 1 0 18M12 3a13 13 0 0 0 0 18',
	cpu: 'M9 3v2m6-2v2M9 19v2m6-2v2M3 9h2m-2 6h2m14-6h2m-2 6h2M7 7h10v10H7V7Z',
	mem: 'M4 7h16v10H4V7Zm4 0v10m4-10v10m4-10v10',
	temp: 'M14 14.76V5a2 2 0 1 0-4 0v9.76a4 4 0 1 0 4 0Z',
	disk: 'M4 6h16v12H4V6Zm0 6h16M8 15h.01',
	conntrack: 'M4 12h4l3-7 4 14 3-7h2',
	clients: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm11 10v-2a4 4 0 0 0-3-3.87',
	router: 'M4 14h16v6H4v-6Zm4 3h.01M12 17h.01M6 14l2-6h8l2 6',
	lan: 'M4 6h16v12H4V6Zm4 4h8v4H8v-4Z',
	wifi: 'M5 12.55a11 11 0 0 1 14 0M8.53 16.11a6 6 0 0 1 6.95 0M12 20h.01',
	proxy: 'M13 2 4 14h7l-1 8 9-12h-7l1-8Z',
	tv: 'M4 7h16v11H4V7Zm5 14h6M9 3l3 4 3-4',
	boost: 'M12 3 4 7v5c0 5 3.4 8.7 8 10 4.6-1.3 8-5 8-10V7l-8-4Z',
	vpn: 'M12 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm-7 7a7 7 0 0 1 14 0'
};

function fmtBytes(bytes) {
	if (bytes == null || isNaN(bytes)) return '—';
	var units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
	var v = Math.max(0, Number(bytes));
	var i = 0;
	while (v >= 1024 && i < units.length - 1) {
		v /= 1024;
		i++;
	}
	return (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)) + ' ' + units[i];
}

function fmtRate(bytesPerSec) {
	if (bytesPerSec == null || isNaN(bytesPerSec)) return '0 B/s';
	return fmtBytes(bytesPerSec) + '/s';
}

function sig3(v) {
	return v >= 100 ? v.toFixed(0) : (v >= 10 ? v.toFixed(1) : (v.toFixed(2).replace(/\.?0+$/, '') || '0'));
}

function fmtBitsParts(bytesPerSec) {
	var bps = (bytesPerSec == null || isNaN(bytesPerSec) || bytesPerSec < 0) ? 0 : bytesPerSec * 8;
	var units = ['bit/s', 'kbit/s', 'Mbit/s', 'Gbit/s', 'Tbit/s'];
	var i = 0;
	while (bps >= 1000 && i < units.length - 1) {
		bps /= 1000;
		i++;
	}
	return { v: i === 0 ? bps.toFixed(0) : sig3(bps), u: units[i] };
}

function fmtBits(bytesPerSec) {
	var p = fmtBitsParts(bytesPerSec);
	return p.v + ' ' + p.u;
}

function fmtUptime(sec) {
	if (!sec && sec !== 0) return '—';
	var d = Math.floor(sec / 86400);
	var h = Math.floor((sec % 86400) / 3600);
	var m = Math.floor((sec % 3600) / 60);
	if (d > 0) return d + ' 天 ' + h + ' 小时';
	if (h > 0) return h + ' 小时 ' + m + ' 分';
	return m + ' 分钟';
}

function fmtLeaseRemaining(sec) {
	if (sec == null || isNaN(sec) || sec <= 0) return '—';
	var h = Math.floor(sec / 3600);
	var m = Math.floor((sec % 3600) / 60);
	if (h > 0) return h + ' 小时 ' + m + ' 分';
	return Math.max(1, m) + ' 分钟';
}

function ipSortKey(ip) {
	var parts = String(ip || '').split('.');
	if (parts.length !== 4) return 0xffffffff;
	return ((+parts[0] || 0) << 24) + ((+parts[1] || 0) << 16) + ((+parts[2] || 0) << 8) + (+parts[3] || 0);
}

function fmtPortSpeed(raw, up) {
	if (!raw) return up ? '已连接' : '未插网线';
	var s = String(raw).trim();
	var m = s.match(/^(\d+)\s*([FH])?$/i);
	if (m) {
		var mbps = parseInt(m[1], 10);
		var speedStr = mbps >= 1000 && mbps % 1000 !== 0
			? (mbps / 1000).toFixed(1) + 'G'
			: (mbps >= 1000 ? (mbps / 1000) + 'G' : mbps + 'M');
		var duplex = m[2] && m[2].toUpperCase() === 'H' ? ' 半双工' : ' 全双工';
		return speedStr + duplex;
	}
	return s;
}

function fmtUptimeDays(sec) {
	if (!sec && sec !== 0) return '已运行 —';
	var d = Math.floor(sec / 86400);
	var h = Math.floor((sec % 86400) / 3600);
	if (d > 0) return '已运行 ' + d + ' 天';
	if (h > 0) return '已运行 ' + h + ' 小时';
	return '已运行 ' + Math.max(1, Math.floor(sec / 60)) + ' 分钟';
}

function toneForPct(pct) {
	if (pct >= 85) return 'err';
	if (pct >= 65) return 'warn';
	return 'ok';
}

function loadJSON(key, fallback) {
	try {
		var raw = localStorage.getItem(key);
		return raw ? JSON.parse(raw) : fallback;
	} catch (_) {
		return fallback;
	}
}

function saveJSON(key, val) {
	try { localStorage.setItem(key, JSON.stringify(val)); } catch (_) {}
}

function ensureCss() {
	var ver = '0.4.1';
	var existing = document.getElementById('flclash-dashboard-css');
	var targetHref = L.resource('flclash/dashboard.css') + '?v=' + ver;
	if (existing) {
		if (existing.getAttribute('data-ver') !== ver) {
			existing.href = targetHref;
			existing.setAttribute('data-ver', ver);
		}
		return;
	}
	var link = document.createElement('link');
	link.id = 'flclash-dashboard-css';
	link.setAttribute('data-ver', ver);
	link.rel = 'stylesheet';
	link.href = targetHref;
	document.head.appendChild(link);
}

return view.extend({
	state: null,

	initState: function() {
		var saved = loadJSON(STORAGE_LAYOUT, null);
		var cards = DEFAULT_CARDS.map(function(c) { return Object.assign({}, c); });
		if (saved && Array.isArray(saved.cards)) {
			var byId = {};
			cards.forEach(function(c) { byId[c.id] = c; });
			var ordered = [];
			saved.cards.forEach(function(s) {
				if (byId[s.id]) {
					byId[s.id].visible = s.visible !== false;
					ordered.push(byId[s.id]);
					delete byId[s.id];
				}
			});
			Object.keys(byId).forEach(function(k) { ordered.push(byId[k]); });
			cards = ordered;
		}

		this.state = {
			preset: (saved && PRESETS[saved.preset] && saved.preset) || 'overview',
			cards: cards,
			showLayoutEditor: false,
			paused: false,
			clientFilter: 'all',
			clientQuery: '',
			aliases: loadJSON(STORAGE_ALIASES, {}),
			prevCpu: null,
			prevWan: null,
			prevTs: null,
			history: { rx: [], tx: [] },
			lastData: null
		};
	},

	load: function() {
		ensureCss();
		this.initState();
		return Promise.all([
			callSummary().catch(function() { return {}; }),
			callClients().catch(function() { return {}; }),
			callServices().catch(function() { return {}; })
		]);
	},

	computeMetrics: function(summary) {
		var now = Date.now();
		var dt = this.state.prevTs ? Math.max(0.5, (now - this.state.prevTs) / 1000) : 3;

		var cpuPct = summary.cpu_pct != null ? summary.cpu_pct : 0;
		if (summary.cpu && summary.cpu.total > 0) {
			if (this.state.prevCpu && summary.cpu.total > this.state.prevCpu.total) {
				var dTotal = summary.cpu.total - this.state.prevCpu.total;
				var dIdle = summary.cpu.idle - this.state.prevCpu.idle;
				cpuPct = Math.round(Math.max(0, Math.min(100, (1 - dIdle / dTotal) * 100)));
			}
			this.state.prevCpu = summary.cpu;
		}

		var ifaces = summary.interfaces || [];
		var wan = ifaces.find(function(x) { return x.interface === 'wan'; }) ||
			ifaces.find(function(x) { return x.up && x.route && x.route.length; }) ||
			ifaces[0] || {};
		var wan6 = ifaces.find(function(x) { return (x.interface === 'wan_6' || x.interface === 'wan6') && x['ipv6-address'] && x['ipv6-address'].length; }) || {};
		var lan = ifaces.find(function(x) { return x.interface === 'lan'; }) || {};
		var wanDev = wan.l3_device || wan.device || 'eth1';
		var wanPhysDev = wan.device || wanDev;
		var devStats = (summary.netdev && (summary.netdev[wanDev] || summary.netdev[wanPhysDev])) || null;

		var rxRate = summary.rx_rate != null ? summary.rx_rate : 0;
		var txRate = summary.tx_rate != null ? summary.tx_rate : 0;
		if (devStats) {
			if (this.state.prevWan && devStats.rx_bytes >= this.state.prevWan.rx_bytes) {
				rxRate = (devStats.rx_bytes - this.state.prevWan.rx_bytes) / dt;
				txRate = (devStats.tx_bytes - this.state.prevWan.tx_bytes) / dt;
			}
			this.state.prevWan = devStats;
		}
		this.state.prevTs = now;

		this.state.history.rx.push(rxRate);
		this.state.history.tx.push(txRate);
		if (this.state.history.rx.length > 30) {
			this.state.history.rx.shift();
			this.state.history.tx.shift();
		}

		var mem = (summary.info && summary.info.memory) || {};
		var memTotal = mem.total || 0;
		var memAvail = mem.available != null ? mem.available : ((mem.free || 0) + (mem.buffered || 0) + (mem.cached || 0));
		var memUsed = Math.max(0, memTotal - memAvail);
		var memPct = memTotal > 0 ? Math.round((memUsed / memTotal) * 100) : 0;
		var memCached = mem.cached || 0;
		var memBuffered = mem.buffered || 0;

		var st = summary.storage || {};
		var stPct = st.total_kb > 0 ? Math.round((st.used_kb / st.total_kb) * 100) : 0;

		var ct = summary.conntrack || { count: 0, max: 65536 };
		var ctPct = ct.max > 0 ? Math.round((ct.count / ct.max) * 100) : 0;

		// Use the actual WAN L3 interface counters so RX/TX directions are always accurate.
		var wanPhysStats = (summary.devices && summary.devices[wanPhysDev] && summary.devices[wanPhysDev].statistics) || {};
		var totalRx = (devStats && devStats.rx_bytes) || wanPhysStats.rx_bytes || 0;
		var totalTx = (devStats && devStats.tx_bytes) || wanPhysStats.tx_bytes || 0;

		var releaseVer = (summary.board && summary.board.release && summary.board.release.version) || '25.12';
		var offloadLabel = summary.offload === 'hw' ? '硬件流控' : (summary.offload === 'sw' ? '软件流控' : '标准转发');

		var defaultRoute = (wan.route || []).find(function(r) { return r && r.target === '0.0.0.0' && r.mask === 0 && r.nexthop; }) ||
			(wan.route && wan.route[0]) || {};
		var wanGw = defaultRoute.nexthop || ((wan['ipv4-address'] && wan['ipv4-address'][0] && wan['ipv4-address'][0].address) || '—');

		return {
			cpuPct: cpuPct,
			memPct: memPct,
			memUsed: memUsed,
			memTotal: memTotal,
			memCached: memCached,
			memBuffered: memBuffered,
			stPct: stPct,
			stAvailKb: st.avail_kb || 0,
			stTotalKb: st.total_kb || 0,
			ctCount: ct.count || 0,
			ctMax: ct.max || 65536,
			ctPct: ctPct,
			thermalC: summary.thermal_c,
			wan: wan,
			wanDev: wanDev,
			wanPhysDev: wanPhysDev,
			wanGw: wanGw,
			lanIp: (lan['ipv4-address'] && lan['ipv4-address'][0] && lan['ipv4-address'][0].address) || '192.168.1.1',
			wanIp: (wan['ipv4-address'] && wan['ipv4-address'][0] && wan['ipv4-address'][0].address) || '—',
			publicIpv4: summary.public_ipv4 || '',
			wanIp6: (wan6['ipv6-address'] && wan6['ipv6-address'][0] && wan6['ipv6-address'][0].address) || '',
			wanIp6Mask: (wan6['ipv6-address'] && wan6['ipv6-address'][0] && wan6['ipv6-address'][0].mask) || '',
			wanIp6Prefix: (wan6['ipv6-prefix'] && wan6['ipv6-prefix'][0] && wan6['ipv6-prefix'][0].address)
				? (wan6['ipv6-prefix'][0].address + '/' + (wan6['ipv6-prefix'][0].mask || '64'))
				: '',
			wanIp6Dns: (wan6['dns-server'] && wan6['dns-server'][0]) || '',
			wan6Dev: wan6.l3_device || wan6.interface || '',
			wanDns: (wan['dns-server'] && wan['dns-server'][0]) || '—',
			releaseVer: releaseVer,
			offloadLabel: offloadLabel,
			rxRate: rxRate,
			txRate: txRate,
			totalRx: totalRx,
			totalTx: totalTx,
			uptime: summary.info && summary.info.uptime,
			load: (summary.info && summary.info.load) || [0, 0, 0]
		};
	},

	normalizeClients: function(clientsData, summary) {
		var leases = (clientsData && clientsData.dhcp_leases) || [];
		var hints = (clientsData && clientsData.host_hints) || {};
		var neigh = (clientsData && clientsData.neighbors) || {};
		var list = [];
		var seen = {};

		// Collect router's own LAN IPs so we don't list the router itself as a client.
		var ownIps = {};
		((summary && summary.interfaces) || []).forEach(function(ifc) {
			(ifc['ipv4-address'] || []).forEach(function(a) {
				if (a && a.address) ownIps[a.address] = true;
			});
		});

		leases.forEach(function(l) {
			var mac = (l.macaddr || '').toUpperCase();
			if (!mac) return;
			seen[mac] = true;
			var nb = neigh[mac] || {};
			var active = /REACHABLE|DELAY|PROBE/i.test(nb.state || '');
			list.push({
				mac: mac,
				hostname: l.hostname || '',
				ip: (active && nb.ip) ? nb.ip : (l.ipaddr || nb.ip || ''),
				vendor: l.vendor || '',
				conn: l.conn || 'Wired',
				band: l.band || '',
				signal: l.signal != null ? l.signal : null,
				rxRate: l.rx_rate || 0,
				txRate: l.tx_rate || 0,
				expires: l.expires != null ? l.expires : null,
				active: active || (l.rx_rate > 0) || (l.tx_rate > 0),
				dev: nb.dev || 'br-lan'
			});
		});

		Object.keys(hints).forEach(function(macKey) {
			var mac = macKey.toUpperCase();
			if (seen[mac]) return;
			var h = hints[macKey] || {};
			var nb = neigh[mac] || {};
			var ip = nb.ip || (h.ipaddrs && h.ipaddrs[0]) || '';
			// Skip link-local-only entries (no IPv4) and the router's own address.
			if (!ip || ownIps[ip]) return;
			var active = /REACHABLE|DELAY|PROBE/i.test(nb.state || '');
			list.push({
				mac: mac,
				hostname: h.name || '',
				ip: ip,
				vendor: h.vendor || '',
				conn: h.conn || 'Wired',
				band: h.band || '',
				signal: h.signal != null ? h.signal : null,
				rxRate: h.rx_rate || 0,
				txRate: h.tx_rate || 0,
				expires: null,
				active: active,
				dev: nb.dev || 'br-lan'
			});
		});

		list.sort(function(a, b) {
			if (a.active !== b.active) return a.active ? -1 : 1;
			return ipSortKey(a.ip) - ipSortKey(b.ip);
		});
		return list;
	},

	buildSparklineSvg: function(rxSeries, txSeries) {
		var w = 640, h = 148, pad = 10;
		var maxVal = Math.max(1024 * 64, Math.max.apply(null, rxSeries.concat(txSeries)));

		function toCoords(series) {
			var pts = [];
			var arr = series.length === 1 ? [series[0], series[0]] : series;
			for (var i = 0; i < arr.length; i++) {
				var x = pad + (i / (arr.length - 1)) * (w - pad * 2);
				var y = h - pad - (Math.max(0, arr[i]) / maxVal) * (h - pad * 2);
				pts.push([x, y]);
			}
			return pts;
		}

		var rxC = toCoords(rxSeries);
		var txC = toCoords(txSeries);
		var rxPts = rxC.map(function(p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); });
		var txPts = txC.map(function(p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); });
		var rxArea = 'M ' + pad + ',' + (h - pad) + ' L ' + rxPts.join(' L ') + ' L ' + (w - pad) + ',' + (h - pad) + ' Z';
		var txArea = 'M ' + pad + ',' + (h - pad) + ' L ' + txPts.join(' L ') + ' L ' + (w - pad) + ',' + (h - pad) + ' Z';

		var ns = 'http://www.w3.org/2000/svg';
		var svg = document.createElementNS(ns, 'svg');
		svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
		svg.setAttribute('class', 'fl-chart-svg');
		svg.setAttribute('preserveAspectRatio', 'none');
		svg.setAttribute('role', 'img');
		svg.setAttribute('aria-label', '实时下载与上传吞吐曲线');

		var defs = document.createElementNS(ns, 'defs');
		function addGrad(id, color, topOp) {
			var lg = document.createElementNS(ns, 'linearGradient');
			lg.setAttribute('id', id);
			lg.setAttribute('x1', '0'); lg.setAttribute('y1', '0');
			lg.setAttribute('x2', '0'); lg.setAttribute('y2', '1');
			var s1 = document.createElementNS(ns, 'stop');
			s1.setAttribute('offset', '0%');
			s1.setAttribute('stop-color', color);
			s1.setAttribute('stop-opacity', String(topOp));
			var s2 = document.createElementNS(ns, 'stop');
			s2.setAttribute('offset', '100%');
			s2.setAttribute('stop-color', color);
			s2.setAttribute('stop-opacity', '0');
			lg.appendChild(s1);
			lg.appendChild(s2);
			defs.appendChild(lg);
		}
		addGrad('fl-grad-rx', 'var(--d-primary)', 0.30);
		addGrad('fl-grad-tx', 'var(--d-success)', 0.22);
		svg.appendChild(defs);

		for (var g = 1; g <= 3; g++) {
			var gy = (h / 4) * g;
			var line = document.createElementNS(ns, 'line');
			line.setAttribute('x1', pad);
			line.setAttribute('x2', w - pad);
			line.setAttribute('y1', gy);
			line.setAttribute('y2', gy);
			line.setAttribute('stroke', 'currentColor');
			line.setAttribute('stroke-opacity', '0.07');
			line.setAttribute('stroke-dasharray', '4 4');
			svg.appendChild(line);
		}

		function addSeries(areaD, linePts, lastPt, color, gradId) {
			var area = document.createElementNS(ns, 'path');
			area.setAttribute('d', areaD);
			area.setAttribute('fill', 'url(#' + gradId + ')');
			svg.appendChild(area);

			var poly = document.createElementNS(ns, 'polyline');
			poly.setAttribute('points', linePts.join(' '));
			poly.setAttribute('fill', 'none');
			poly.setAttribute('stroke', color);
			poly.setAttribute('stroke-width', '2.4');
			poly.setAttribute('stroke-linecap', 'round');
			poly.setAttribute('stroke-linejoin', 'round');
			svg.appendChild(poly);

			if (lastPt) {
				var dot = document.createElementNS(ns, 'circle');
				dot.setAttribute('cx', lastPt[0].toFixed(1));
				dot.setAttribute('cy', lastPt[1].toFixed(1));
				dot.setAttribute('r', '3.8');
				dot.setAttribute('fill', color);
				svg.appendChild(dot);
			}
		}

		addSeries(rxArea, rxPts, rxC[rxC.length - 1], 'var(--d-primary)', 'fl-grad-rx');
		addSeries(txArea, txPts, txC[txC.length - 1], 'var(--d-success)', 'fl-grad-tx');
		return svg;
	},

	getNikkiUiUrl: function(services) {
		var nikki = (services && services.nikki) || {};
		var host = (window.location && window.location.hostname) || '192.168.1.1';
		var port = nikki.api_port || '9090';
		var path = nikki.ui_path || '/ui/';
		return nikki.ui_url || ('http://' + host + ':' + port + path);
	},

	renderHeroHealthCard: function(m, summary, clients, services) {
		var self = this;
		var wifiCount = clients.filter(function(c) { return c.conn === 'Wi-Fi'; }).length;
		var thermVal = m.thermalC != null ? m.thermalC.toFixed(1) + '°C' : '—';
		var thermTone = m.thermalC == null ? 'ok' : (m.thermalC >= 75 ? 'err' : m.thermalC >= 60 ? 'warn' : 'ok');

		var hw = summary.hardware || {};
		var cpuSubParts = [];
		if (hw.soc) cpuSubParts.push(hw.soc);
		if (hw.cores) cpuSubParts.push(hw.cores + '核' + (hw.arch ? ' ' + hw.arch : ''));
		if (hw.freq_mhz) cpuSubParts.push((hw.freq_mhz >= 1000 ? (hw.freq_mhz / 1000).toFixed(2) + ' GHz' : hw.freq_mhz + ' MHz'));
		var cpuSub = cpuSubParts.length ? cpuSubParts.join(' · ') : ((summary.board && summary.board.system) || 'ARM64');

		var emmcSub = '可用 / 共 ' + fmtBytes(m.stTotalKb * 1024);
		if (hw.emmc && hw.emmc.vendor) {
			emmcSub = hw.emmc.vendor + (hw.emmc.name ? ' ' + hw.emmc.name : '') +
				(hw.emmc.size_bytes ? ' · ' + fmtBytes(hw.emmc.size_bytes) : '');
		}

		var l1 = (m.load[0] / 65536).toFixed(2);
		var l5 = (m.load[1] / 65536).toFixed(2);
		var l15 = (m.load[2] / 65536).toFixed(2);
		var activeCount = clients.filter(function(c) { return c.active; }).length;
		var freqLabel = hw.freq_mhz ? (hw.freq_mhz >= 1000 ? (hw.freq_mhz / 1000).toFixed(2) + ' GHz' : hw.freq_mhz + ' MHz') : '—';
		var maxFreqLabel = hw.max_mhz ? (hw.max_mhz >= 1000 ? (hw.max_mhz / 1000).toFixed(2) + ' GHz' : hw.max_mhz + ' MHz') : '—';

		var tiles = [
			{
				icon: ICONS.cpu,
				label: '处理器',
				pill: '负载 ' + l1,
				pillCls: 'fl-pill-primary',
				val: m.cpuPct + '%',
				sub: cpuSub,
				pct: m.cpuPct,
				tone: toneForPct(m.cpuPct),
				tipTitle: '处理器硬件详情',
				tipRows: [
					['SoC / 架构', (hw.soc ? hw.soc + ' · ' : '') + (hw.cores || '?') + '核 ' + (hw.arch || 'ARM64')],
					['当前 / 最高频率', freqLabel + ' / ' + maxFreqLabel],
					['调速模式', hw.gov || '—'],
					['硬件加解密', hw.features || '—'],
					['负载 (1/5/15m)', l1 + ' / ' + l5 + ' / ' + l15]
				]
			},
			{
				icon: ICONS.mem,
				label: '内存',
				pill: m.memPct + '%',
				pillCls: 'fl-pill',
				val: fmtBytes(m.memUsed),
				sub: '总计 ' + fmtBytes(m.memTotal) + ' · 可用 ' + fmtBytes(Math.max(0, m.memTotal - m.memUsed)),
				pct: m.memPct,
				tone: toneForPct(m.memPct),
				tipTitle: '内存分配详情',
				tipRows: [
					['物理总量', fmtBytes(m.memTotal)],
					['已使用', fmtBytes(m.memUsed) + ' (' + m.memPct + '%)'],
					['当前可用', fmtBytes(Math.max(0, m.memTotal - m.memUsed))],
					['页面缓存 (Cached)', fmtBytes(m.memCached)],
					['内核缓冲 (Buffer)', fmtBytes(m.memBuffered)]
				]
			},
			{
				icon: ICONS.temp,
				label: 'SoC 温度',
				pill: thermTone === 'ok' ? '凉爽' : thermTone === 'warn' ? '偏温' : '过热',
				pillCls: thermTone === 'ok' ? 'fl-pill-ok' : thermTone === 'warn' ? 'fl-pill-warn' : 'fl-pill-err',
				val: thermVal,
				sub: (hw.soc ? hw.soc + ' 22nm · ' : '') + '热区实时监测',
				pct: m.thermalC != null ? Math.min(100, Math.round(m.thermalC)) : 0,
				tone: thermTone,
				tipTitle: '芯片温控详情',
				tipRows: [
					['当前最高热区', thermVal],
					['芯片平台', hw.soc ? hw.soc + ' (22nm)' : 'ARM64'],
					['调速策略', hw.gov || '—'],
					['温度阈值', '<60°C 凉爽 · ≥75°C 过热']
				]
			},
			{
				icon: ICONS.conntrack,
				label: '连接追踪',
				pill: m.ctPct + '%',
				pillCls: 'fl-pill',
				val: String(m.ctCount),
				sub: '上限 ' + m.ctMax,
				pct: Math.max(5, m.ctPct),
				tone: toneForPct(m.ctPct),
				tipTitle: 'Netfilter 连接追踪',
				tipRows: [
					['当前活跃条目', String(m.ctCount)],
					['最大容量上限', String(m.ctMax)],
					['使用率', m.ctPct + '%'],
					['转发加速', m.offloadLabel]
				]
			},
			{
				icon: ICONS.disk,
				label: '存储空间',
				pill: '已用 ' + m.stPct + '%',
				pillCls: 'fl-pill',
				val: fmtBytes(m.stAvailKb * 1024),
				sub: emmcSub,
				pct: m.stPct,
				tone: toneForPct(m.stPct),
				tipTitle: '存储与 eMMC 硬件详情',
				tipRows: [
					['Overlay 可用 / 总计', fmtBytes(m.stAvailKb * 1024) + ' / ' + fmtBytes(m.stTotalKb * 1024)],
					['Overlay 已用', fmtBytes(Math.max(0, (m.stTotalKb - m.stAvailKb) * 1024)) + ' (' + m.stPct + '%)'],
					['eMMC 品牌 / 型号', hw.emmc ? (hw.emmc.vendor + ' ' + (hw.emmc.name || '')) : '—'],
					['eMMC 物理总容', (hw.emmc && hw.emmc.size_bytes) ? fmtBytes(hw.emmc.size_bytes) : '—'],
					['生产日期', (hw.emmc && hw.emmc.date) || '—']
				]
			},
			{
				icon: ICONS.clients,
				label: '在线终端',
				pill: wifiCount + ' 无线',
				pillCls: 'fl-pill-primary',
				val: clients.length + ' 台',
				sub: (clients.length - wifiCount) + ' 台有线在线',
				pct: Math.min(100, clients.length * 8),
				tone: 'ok',
				tipTitle: '局域网终端统计',
				tipRows: [
					['局域网总终端', clients.length + ' 台'],
					['ARP 活跃终端', activeCount + ' 台'],
					['有线 / 无线', (clients.length - wifiCount) + ' 台 / ' + wifiCount + ' 台'],
					['局域网网关', m.lanIp]
				]
			}
		];

		var overallOk = !!m.wan.up && m.cpuPct < 85 && m.memPct < 85 && (m.thermalC == null || m.thermalC < 75);
		var statusLabel = !m.wan.up ? '外网离线' : (overallOk ? '一切正常' : '负载偏高');
		var statusCls = !m.wan.up ? 'fl-pill-err' : (overallOk ? 'fl-pill-ok' : 'fl-pill-warn');

		return E('section', { 'class': 'fl-card', 'data-card-id': 'hero_health', 'data-span': '12' }, [
			E('div', { 'class': 'fl-card-head' }, [
				E('h2', { 'class': 'fl-card-title' }, [ '系统健康概览' ]),
				E('div', { 'class': 'fl-dash-actions' }, [
					E('div', { 'class': 'fl-segs', 'role': 'group', 'aria-label': '视图预设' }, [
						['overview', '总览'],
						['simple', '精简'],
						['pro', '专业']
					].map(function(p) {
						return E('button', {
							'type': 'button',
							'class': 'fl-seg',
							'aria-pressed': String(self.state.preset === p[0]),
							'click': function() { self.applyPreset(p[0]); }
						}, [ p[1] ]);
					})),
					E('button', {
						'type': 'button',
						'class': 'fl-icon-btn',
						'click': function() {
							self.state.paused = !self.state.paused;
							self.rerender();
						}
					}, [ this.state.paused ? '继续' : '暂停' ]),
					E('button', {
						'type': 'button',
						'class': 'fl-icon-btn',
						'aria-expanded': String(this.state.showLayoutEditor),
						'click': function() {
							self.state.showLayoutEditor = !self.state.showLayoutEditor;
							self.rerender();
						}
					}, [ '自定义布局' ])
				])
			]),
			E('div', { 'class': 'fl-hero-bento' }, [
				E('div', { 'class': 'fl-hero-panel' }, [
					E('div', { 'class': 'fl-hero-top' }, [
						E('div', {}, [
							E('div', { 'class': 'fl-hero-model' }, [ statusLabel ]),
							E('div', { 'class': 'fl-hero-hw mono' }, [
								fmtUptimeDays(m.uptime) + ' · ' + ((summary.board && summary.board.model) || 'NanoPi R5C')
							])
						]),
						m.wan.up ? E('span', { 'class': 'fl-tip-host', 'tabindex': '0' }, [
							E('span', {
								'class': 'fl-pill ' + statusCls,
								'style': m.publicIpv4 ? 'cursor:pointer' : '',
								'click': function() {
									if (m.publicIpv4 && navigator.clipboard) {
										navigator.clipboard.writeText(m.publicIpv4).catch(function() {});
									}
								}
							}, [
								'联网正常 · ' + (m.publicIpv4 || m.wanIp)
							]),
							E('div', { 'class': 'fl-tip fl-tip-end', 'role': 'tooltip' }, [
								E('div', { 'class': 'fl-tip-title' }, [ '外网 IPv4 详情' ])
							].concat(m.publicIpv4 ? [
								E('div', { 'class': 'fl-tip-row' }, [
									E('span', { 'class': 'fl-tip-k' }, [ '公网 IPv4' ]),
									E('span', { 'class': 'fl-tip-v' }, [ m.publicIpv4 ])
								])
							] : []).concat([
								E('div', { 'class': 'fl-tip-row' }, [
									E('span', { 'class': 'fl-tip-k' }, [ m.publicIpv4 && m.publicIpv4 !== m.wanIp ? 'WAN 口 (NAT)' : 'WAN IPv4' ]),
									E('span', { 'class': 'fl-tip-v' }, [ m.wanIp ])
								])
							]).concat(m.wanDev ? [
								E('div', { 'class': 'fl-tip-row' }, [
									E('span', { 'class': 'fl-tip-k' }, [ '外网接口' ]),
									E('span', { 'class': 'fl-tip-v' }, [ m.wanDev ])
								])
							] : []))
						]) : E('span', { 'class': 'fl-pill ' + statusCls }, [ '外网离线' ])
					]),
					E('div', { 'class': 'fl-hero-speeds' }, [
						E('div', { 'class': 'fl-speed-box' }, [
							E('div', { 'class': 'fl-speed-label' }, [
								E('span', { 'class': 'fl-swatch-dot', 'style': 'background:var(--d-primary)' }),
								'实时下载'
							]),
							E('div', { 'class': 'fl-speed-val' }, [ fmtRate(m.rxRate) ])
						]),
						E('div', { 'class': 'fl-speed-box' }, [
							E('div', { 'class': 'fl-speed-label' }, [
								E('span', { 'class': 'fl-swatch-dot', 'style': 'background:var(--d-success)' }),
								'实时上传'
							]),
							E('div', { 'class': 'fl-speed-val' }, [ fmtRate(m.txRate) ])
						])
					]),
					E('div', { 'class': 'fl-hero-foot' }, [
						E('span', { 'class': 'mono' }, [ 'DNS ' + m.wanDns + ' · ImmortalWrt ' + m.releaseVer ]),
						m.wanIp6 ? E('span', { 'class': 'fl-tip-host', 'tabindex': '0' }, [
							E('span', { 'class': 'fl-pill fl-pill-primary' }, [ 'IPv6 已连通' ]),
							E('div', { 'class': 'fl-tip fl-tip-end', 'role': 'tooltip' }, [
								E('div', { 'class': 'fl-tip-title' }, [ '外网 IPv6 详情' ]),
								E('div', { 'class': 'fl-tip-row' }, [
									E('span', { 'class': 'fl-tip-k' }, [ 'IPv6 地址' ]),
									E('span', { 'class': 'fl-tip-v' }, [ m.wanIp6 + (m.wanIp6Mask ? '/' + m.wanIp6Mask : '') ])
								])
							].concat(m.wanIp6Prefix ? [
								E('div', { 'class': 'fl-tip-row' }, [
									E('span', { 'class': 'fl-tip-k' }, [ '委托前缀 (PD)' ]),
									E('span', { 'class': 'fl-tip-v' }, [ m.wanIp6Prefix ])
								])
							] : []).concat(m.wanIp6Dns ? [
								E('div', { 'class': 'fl-tip-row' }, [
									E('span', { 'class': 'fl-tip-k' }, [ 'IPv6 DNS' ]),
									E('span', { 'class': 'fl-tip-v' }, [ m.wanIp6Dns ])
								])
							] : []).concat(m.wan6Dev ? [
								E('div', { 'class': 'fl-tip-row' }, [
									E('span', { 'class': 'fl-tip-k' }, [ '外网接口' ]),
									E('span', { 'class': 'fl-tip-v' }, [ m.wan6Dev ])
								])
							] : []))
						]) : E('span', { 'class': 'fl-pill' }, [ '纯 IPv4' ])
					])
				]),
				E('div', { 'class': 'fl-health-grid' }, tiles.map(function(t) {
					return E('div', { 'class': 'fl-tile', 'tabindex': '0' }, [
						E('div', { 'class': 'fl-tile-top' }, [
							E('span', { 'class': 'fl-tile-head-left' }, [
								E('span', { 'class': 'fl-tile-icon' }, [ svgIcon(t.icon, 13) ]),
								E('span', { 'class': 'fl-tile-label' }, [ t.label ])
							]),
							E('span', { 'class': 'fl-pill ' + t.pillCls }, [ t.pill ])
						]),
						E('div', { 'class': 'fl-tile-val' }, [ t.val ]),
						E('div', { 'class': 'fl-tile-sub' }, [ t.sub ]),
						E('div', { 'class': 'fl-meter' }, [
							E('div', {
								'class': 'fl-meter-fill',
								'data-tone': t.tone,
								'style': 'width:' + Math.max(4, Math.min(100, t.pct)) + '%'
							})
						]),
						E('div', { 'class': 'fl-tip', 'role': 'tooltip' }, [
							E('div', { 'class': 'fl-tip-title' }, [ t.tipTitle ])
						].concat((t.tipRows || []).map(function(r) {
							return E('div', { 'class': 'fl-tip-row' }, [
								E('span', { 'class': 'fl-tip-k' }, [ r[0] ]),
								E('span', { 'class': 'fl-tip-v' }, [ r[1] ])
							]);
						})))
					]);
				}))
			])
		]);
	},

	renderServicesCard: function(services) {
		var uu = (services && services.uuplugin) || { installed: false, running: false };
		var nikki = (services && services.nikki) || { installed: false, running: false };
		var rtp = (services && services.rtp2httpd) || { installed: false, running: false };
		var ts = (services && services.tailscale) || { installed: false, running: false };

		// UU 加速器置顶首位
		var items = [
			{
				icon: ICONS.boost,
				color: '#00a741',
				featured: true,
				name: 'UU 游戏加速器',
				pathLabel: 'services/uuplugin',
				href: luciUrl('admin/services/uuplugin'),
				desc: uu.detail || (uu.running ? '主机与游戏加速运行中' : '前往 UU 加速器设置'),
				running: !!uu.running
			},
			{
				icon: ICONS.proxy,
				color: 'var(--d-primary)',
				featured: false,
				name: 'Nikki 代理服务',
				pathLabel: 'services/nikki',
				href: luciUrl('admin/services/nikki'),
				uiHref: this.getNikkiUiUrl(services),
				uiLabel: 'Nikki UI',
				desc: nikki.detail || (nikki.running ? 'mihomo 规则分流运行中' : '前往 Nikki 配置页'),
				running: !!nikki.running
			},
			{
				icon: ICONS.tv,
				color: '#de7405',
				featured: false,
				name: 'rtp2httpd 组播',
				pathLabel: 'services/rtp2httpd',
				href: luciUrl('admin/services/rtp2httpd'),
				desc: rtp.detail || (rtp.running ? 'IPTV 组播转单播运行中' : '前往 rtp2httpd 配置页'),
				running: !!rtp.running
			},
			{
				icon: ICONS.vpn,
				color: '#8b5cf6',
				featured: false,
				name: 'Tailscale 组网',
				pathLabel: 'services/tailscale',
				href: luciUrl('admin/services/tailscale'),
				desc: ts.detail || (ts.running ? 'Tailnet 异地组网在线' : '前往 Tailscale 配置页'),
				running: !!ts.running,
				statusText: ts.running ? '运行中' : (ts.state === 'needs_login' ? '未登录' : '未启动')
			}
		];

		return E('section', { 'class': 'fl-card', 'data-card-id': 'services', 'data-span': '6' }, [
			E('div', { 'class': 'fl-card-head' }, [
				E('h2', { 'class': 'fl-card-title' }, [ '快捷核心服务' ])
			]),
			E('div', { 'class': 'fl-services-grid' }, items.map(function(s) {
				return E('div', {
					'class': 'fl-service-tile',
					'data-featured': String(s.featured),
					'style': '--svc-color:' + s.color
				}, [
					E('div', { 'class': 'fl-service-top' }, [
						E('span', { 'class': 'fl-service-icon' }, [ svgIcon(s.icon, 17) ]),
						E('span', { 'class': 'fl-pill ' + (s.running ? 'fl-pill-ok' : 'fl-pill-warn') }, [
							s.statusText || (s.running ? '运行中' : '未启动')
						])
					]),
					E('a', { 'class': 'fl-service-body', 'href': s.href }, [
						E('span', { 'class': 'fl-service-name' }, [ s.name + ' ›' ]),
						E('span', { 'class': 'fl-service-desc' }, [ s.desc ])
					]),
					E('div', { 'class': 'fl-service-foot' }, [
						E('span', { 'class': 'fl-service-path' }, [ s.pathLabel ]),
						s.uiHref
							? E('a', { 'class': 'fl-service-btn', 'href': s.uiHref, 'target': '_blank', 'rel': 'noopener noreferrer' }, [ s.uiLabel + ' ↗' ])
							: E('a', { 'class': 'fl-pill', 'href': s.href }, [ '打开' ])
					])
				]);
			}))
		]);
	},

	renderThroughputCard: function(m) {
		var peakRx = Math.max.apply(null, [0].concat(this.state.history.rx));
		var peakTx = Math.max.apply(null, [0].concat(this.state.history.tx));
		var curRx = fmtBitsParts(m.rxRate);
		var curTx = fmtBitsParts(m.txRate);

		return E('section', { 'class': 'fl-card', 'data-card-id': 'throughput', 'data-span': '6' }, [
			E('div', { 'class': 'fl-card-head' }, [
				E('div', { 'class': 'fl-uplink-head-left' }, [
					E('h2', { 'class': 'fl-card-title' }, [ '上行链路' ]),
					E('span', { 'class': 'fl-pill mono' }, [ m.wanDev ])
				]),
				E('div', { 'class': 'fl-uplink-peak mono' }, [
					E('span', { 'class': 'fl-uplink-peak-label' }, [ '峰值' ]),
					E('span', { 'class': 'fl-dir-rx' }, [ '↓ ' + fmtBits(peakRx) ]),
					E('span', { 'class': 'fl-dir-tx' }, [ '↑ ' + fmtBits(peakTx) ])
				])
			]),
			E('div', { 'class': 'fl-uplink-bar' }, [
				E('div', { 'class': 'fl-uplink-rate is-rx' }, [
					E('span', { 'class': 'fl-uplink-arrow' }, [ '↓' ]),
					E('span', { 'class': 'fl-uplink-num mono' }, [ curRx.v ]),
					E('span', { 'class': 'fl-uplink-unit mono' }, [ curRx.u ])
				]),
				E('div', { 'class': 'fl-uplink-rate is-tx' }, [
					E('span', { 'class': 'fl-uplink-arrow' }, [ '↑' ]),
					E('span', { 'class': 'fl-uplink-num mono' }, [ curTx.v ]),
					E('span', { 'class': 'fl-uplink-unit mono' }, [ curTx.u ])
				])
			]),
			E('div', { 'class': 'fl-chart-box' }, [
				this.buildSparklineSvg(this.state.history.rx, this.state.history.tx)
			]),
			E('div', { 'class': 'fl-chart-summary is-two' }, [
				E('div', { 'class': 'fl-mini-kv' }, [
					E('span', { 'class': 'fl-mini-k' }, [ '累计下行流量' ]),
					E('span', { 'class': 'fl-mini-v' }, [ fmtBytes(m.totalRx) ])
				]),
				E('div', { 'class': 'fl-mini-kv' }, [
					E('span', { 'class': 'fl-mini-k' }, [ '累计上行流量' ]),
					E('span', { 'class': 'fl-mini-v' }, [ fmtBytes(m.totalTx) ])
				])
			])
		]);
	},

	renderTopologyCard: function(m, summary, clients, clientsData) {
		var speedSec = Math.max(0.75, Math.min(3.2, 2.9 - (m.rxRate / (16 * 1024 * 1024)))).toFixed(2) + 's';
		var wired = clients.filter(function(c) { return c.conn !== 'Wi-Fi'; }).length;
		var wifi = clients.length - wired;
		var hasRadio = clientsData && clientsData.wireless && Object.keys(clientsData.wireless).length > 0;
		var devices = summary.devices || {};
		var lanPorts = Object.keys(devices).filter(function(k) {
			return /^(eth|lan|enp|sfp)/.test(k) && k !== m.wanPhysDev;
		});

		var branches = lanPorts.map(function(name) {
			var d = devices[name] || {};
			var up = !!(d.carrier || d.up);
			return E('div', { 'class': 'fl-topo-node' }, [
				E('div', { 'class': 'fl-topo-node-head' }, [
					E('span', { 'class': 'fl-topo-title-wrap' }, [ svgIcon(ICONS.lan, 14), '有线 LAN (' + name + ')' ]),
					E('span', { 'class': 'fl-pill fl-pill-primary' }, [ wired + ' 台' ])
				]),
				E('div', { 'class': 'fl-topo-node-meta mono' }, [ fmtPortSpeed(d.speed, up) + ' · ' + m.lanIp ])
			]);
		});

		if (branches.length === 0) {
			branches.push(E('div', { 'class': 'fl-topo-node' }, [
				E('div', { 'class': 'fl-topo-node-head' }, [
					E('span', { 'class': 'fl-topo-title-wrap' }, [ svgIcon(ICONS.lan, 14), '局域网 br-lan' ]),
					E('span', { 'class': 'fl-pill fl-pill-primary' }, [ wired + ' 台' ])
				]),
				E('div', { 'class': 'fl-topo-node-meta mono' }, [ m.lanIp ])
			]));
		}

		if (hasRadio || wifi > 0) {
			branches.push(E('div', { 'class': 'fl-topo-node' }, [
				E('div', { 'class': 'fl-topo-node-head' }, [
					E('span', { 'class': 'fl-topo-title-wrap' }, [ svgIcon(ICONS.wifi, 14), '无线接入点' ]),
					E('span', { 'class': 'fl-pill fl-pill-ok' }, [ wifi + ' 台' ])
				]),
				E('div', { 'class': 'fl-topo-node-meta' }, [ '已启用本地射频' ])
			]));
		}

		var rxParts = fmtBitsParts(m.rxRate);
		var txParts = fmtBitsParts(m.txRate);

		return E('section', { 'class': 'fl-card', 'data-card-id': 'topology', 'data-span': '7' }, [
			E('div', { 'class': 'fl-card-head' }, [
				E('h2', { 'class': 'fl-card-title' }, [ '实时网络路径' ]),
				E('span', { 'class': 'fl-card-meta mono' }, [ (m.wan.proto || 'wan').toUpperCase() + ' (' + m.wanPhysDev + ') → ' + ((summary.board && summary.board.hostname) || 'R5C') + ' → br-lan' ])
			]),
			E('div', { 'class': 'fl-topo-stage' }, [
				E('div', { 'class': 'fl-topo' }, [
					E('div', { 'class': 'fl-topo-node' }, [
						E('div', { 'class': 'fl-topo-node-head' }, [
							E('span', { 'class': 'fl-topo-title-wrap' }, [ svgIcon(ICONS.uplink, 14), '互联网' ]),
							E('span', { 'class': 'fl-pill ' + (m.wan.up ? 'fl-pill-ok' : 'fl-pill-err') }, [ m.wan.up ? '在线' : '断开' ])
						]),
						E('div', { 'class': 'fl-topo-node-meta mono' }, [ m.wanGw ]),
						E('div', { 'class': 'fl-topo-node-meta mono' }, [ 'DNS ' + m.wanDns ])
					]),
					E('div', { 'class': 'fl-topo-link' }, [
						E('div', { 'class': 'fl-topo-rate is-rx mono' }, [
							E('strong', {}, [ rxParts.v ]),
							E('span', {}, [ rxParts.u ])
						]),
						E('div', { 'class': 'fl-topo-wire', 'style': '--pulse-dur:' + speedSec }, [
							E('span', { 'class': 'fl-topo-bead' }),
							E('span', { 'class': 'fl-topo-bead b2' })
						]),
						E('div', { 'class': 'fl-topo-rate is-tx mono' }, [
							E('strong', {}, [ txParts.v ]),
							E('span', {}, [ txParts.u ])
						]),
						E('div', { 'class': 'fl-topo-iface mono' }, [ m.wanDev ])
					]),
					E('div', { 'class': 'fl-topo-node router' }, [
						E('div', { 'class': 'fl-topo-node-head' }, [
							E('span', { 'class': 'fl-topo-title-wrap' }, [ svgIcon(ICONS.router, 14), (summary.board && summary.board.hostname) || 'R5C' ]),
							E('span', { 'class': 'fl-pill' }, [ m.offloadLabel ])
						]),
						E('div', { 'class': 'fl-topo-node-meta' }, [ (summary.board && summary.board.model) || 'OpenWrt 网关' ]),
						E('div', { 'class': 'fl-topo-node-meta mono' }, [ '追踪 ' + m.ctCount + ' 连接 · ' + m.releaseVer ])
					]),
					E('div', { 'class': 'fl-topo-wire', 'style': '--pulse-dur:' + speedSec }, [
						E('span', { 'class': 'fl-topo-bead' }),
						E('span', { 'class': 'fl-topo-bead b2' })
					]),
					E('div', { 'class': 'fl-topo-branches' }, branches)
				])
			])
		]);
	},

	renderPortsAndSysCard: function(m, summary) {
		var devices = summary.devices || {};
		var portNames = Object.keys(devices).filter(function(k) {
			return /^(eth|lan|wan|enp|sfp)/.test(k);
		});
		if (portNames.length === 0) portNames = Object.keys(devices).slice(0, 4);

		var portEls = portNames.map(function(name, idx) {
			var d = devices[name] || {};
			var up = !!(d.carrier || d.up);
			var role = name === m.wanPhysDev ? 'WAN' : (portNames.length === 2 ? 'LAN' : ('LAN ' + (idx + 1)));
			var speed = fmtPortSpeed(d.speed, up);
			var rx = d.statistics && d.statistics.rx_bytes;
			var tx = d.statistics && d.statistics.tx_bytes;
			return E('div', { 'class': 'fl-port', 'data-up': String(up) }, [
				E('div', { 'class': 'fl-port-head' }, [
					E('span', { 'class': 'mono' }, [ name + ' (' + role + ')' ]),
					E('span', { 'class': 'fl-pill ' + (up ? 'fl-pill-ok' : '') }, [ up ? '在线' : '未连' ])
				]),
				E('div', { 'class': 'fl-port-speed' }, [ speed ]),
				E('div', { 'class': 'fl-tile-sub mono' }, [ '↓ ' + fmtBytes(rx || 0) + '  ↑ ' + fmtBytes(tx || 0) ])
			]);
		});

		var l1 = (m.load[0] / 65536).toFixed(2);
		var l5 = (m.load[1] / 65536).toFixed(2);
		var l15 = (m.load[2] / 65536).toFixed(2);

		return E('section', { 'class': 'fl-card', 'data-card-id': 'ports_sys', 'data-span': '5' }, [
			E('div', { 'class': 'fl-card-head' }, [
				E('h2', { 'class': 'fl-card-title' }, [ '物理网口与系统详情' ]),
				E('span', { 'class': 'fl-card-meta' }, [ portNames.length + ' 个物理网口' ])
			]),
			E('div', { 'class': 'fl-ports-grid' }, portEls),
			E('div', { 'class': 'fl-sys-kv-grid' }, [
				E('div', { 'class': 'fl-mini-kv' }, [
					E('span', { 'class': 'fl-mini-k' }, [ '平均负载 (1/5/15m)' ]),
					E('span', { 'class': 'fl-mini-v' }, [ l1 + ' / ' + l5 + ' / ' + l15 ])
				]),
				E('div', { 'class': 'fl-mini-kv' }, [
					E('span', { 'class': 'fl-mini-k' }, [ '固件与内核' ]),
					E('span', { 'class': 'fl-mini-v' }, [ m.releaseVer + ' · ' + ((summary.board && summary.board.kernel) || '6.x') ])
				]),
				E('div', { 'class': 'fl-mini-kv' }, [
					E('span', { 'class': 'fl-mini-k' }, [ '上游 DNS' ]),
					E('span', { 'class': 'fl-mini-v' }, [ m.wanDns ])
				]),
				E('div', { 'class': 'fl-mini-kv' }, [
					E('span', { 'class': 'fl-mini-k' }, [ '转发加速' ]),
					E('span', { 'class': 'fl-mini-v' }, [ m.offloadLabel ])
				])
			])
		]);
	},

	openAliasModal: function(client, currentName) {
		var self = this;
		var existing = document.getElementById('fl-alias-dialog');
		if (existing) existing.remove();

		var input = E('input', {
			'type': 'text',
			'class': 'fl-modal-input',
			'value': currentName || '',
			'placeholder': '输入设备别名，留空恢复默认名称'
		});

		var dialog = E('dialog', { 'id': 'fl-alias-dialog', 'class': 'fl-dash fl-modal' }, [
			E('h3', { 'class': 'fl-modal-title' }, [ '设置终端别名' ]),
			E('p', { 'class': 'fl-modal-sub mono' }, [ (client.ip || '—') + ' · ' + client.mac ]),
			input,
			E('div', { 'class': 'fl-modal-actions' }, [
				E('button', {
					'type': 'button',
					'class': 'fl-icon-btn',
					'click': function() {
						delete self.state.aliases[client.mac];
						saveJSON(STORAGE_ALIASES, self.state.aliases);
						dialog.close();
						self.rerender();
					}
				}, [ '恢复默认' ]),
				E('div', { 'class': 'fl-modal-right' }, [
					E('button', {
						'type': 'button',
						'class': 'fl-icon-btn',
						'click': function() { dialog.close(); }
					}, [ '取消' ]),
					E('button', {
						'type': 'button',
						'class': 'fl-btn-primary',
						'click': function() {
							var trimmed = input.value.trim();
							if (trimmed) self.state.aliases[client.mac] = trimmed;
							else delete self.state.aliases[client.mac];
							saveJSON(STORAGE_ALIASES, self.state.aliases);
							dialog.close();
							self.rerender();
						}
					}, [ '保存' ])
				])
			])
		]);

		dialog.addEventListener('click', function(ev) {
			if (ev.target === dialog) dialog.close();
		});
		dialog.addEventListener('close', function() {
			dialog.remove();
		});
		input.addEventListener('keydown', function(ev) {
			if (ev.key === 'Enter') {
				ev.preventDefault();
				var trimmed = input.value.trim();
				if (trimmed) self.state.aliases[client.mac] = trimmed;
				else delete self.state.aliases[client.mac];
				saveJSON(STORAGE_ALIASES, self.state.aliases);
				dialog.close();
				self.rerender();
			}
		});

		document.body.appendChild(dialog);
		if (typeof dialog.showModal === 'function') dialog.showModal();
		else dialog.setAttribute('open', '');
		input.focus();
		input.select();
	},

	renderClientsCard: function(clients) {
		var self = this;
		var q = this.state.clientQuery.trim().toLowerCase();
		var f = this.state.clientFilter;

		var filtered = clients.filter(function(c) {
			if (f === 'wired' && c.conn === 'Wi-Fi') return false;
			if (f === 'wifi' && c.conn !== 'Wi-Fi') return false;
			if (!q) return true;
			var alias = (self.state.aliases[c.mac] || '').toLowerCase();
			return c.hostname.toLowerCase().includes(q) ||
				alias.includes(q) ||
				c.ip.toLowerCase().includes(q) ||
				c.mac.toLowerCase().includes(q) ||
				c.vendor.toLowerCase().includes(q);
		});

		var hasAnyTraffic = clients.some(function(c) { return c.rxRate > 0 || c.txRate > 0; });

		var rows = filtered.map(function(c) {
			var customAlias = self.state.aliases[c.mac];
			var displayName = customAlias || c.hostname || ('终端 ' + (c.ip ? c.ip.split('.').pop() : c.mac.slice(-5)));
			var subNote = c.vendor || (customAlias ? (c.hostname && c.hostname !== customAlias ? ('原名 ' + c.hostname) : '') : (c.hostname ? '' : '未上报主机名 · 点击可命名'));
			var stateLabel = c.active ? '活跃' : '已连接';
			var stateCls = c.active ? 'fl-pill-ok' : 'fl-pill';
			var extraCol = hasAnyTraffic
				? ('↓ ' + fmtRate(c.rxRate) + ' / ↑ ' + fmtRate(c.txRate))
				: (c.expires != null ? ('租约剩 ' + fmtLeaseRemaining(c.expires)) : '静态 / ARP');

			var nameRowChildren = [ E('span', { 'class': 'fl-client-name-text' }, [ displayName ]) ];
			if (customAlias) {
				nameRowChildren.push(E('span', { 'class': 'fl-alias-tag' }, [ '别名' ]));
			}
			var btnChildren = [ E('span', { 'class': 'fl-client-name-row' }, nameRowChildren) ];
			if (subNote) {
				btnChildren.push(E('span', { 'class': 'fl-client-vendor' }, [ subNote ]));
			}

			return E('tr', {}, [
				E('th', { 'scope': 'row' }, [
					E('button', {
						'type': 'button',
						'class': 'fl-client-name-btn fl-client-cell',
						'title': '点击设置终端别名',
						'click': function() {
							self.openAliasModal(c, displayName);
						}
					}, btnChildren)
				]),
				E('td', { 'class': 'mono' }, [ c.ip || '—' ]),
				E('td', { 'class': 'mono' }, [ c.mac ]),
				E('td', {}, [
					E('span', { 'class': 'fl-pill ' + (c.conn === 'Wi-Fi' ? 'fl-pill-primary' : '') }, [
						c.conn === 'Wi-Fi' ? (c.signal != null ? ('Wi-Fi · ' + c.signal + ' dBm') : 'Wi-Fi') : '有线 LAN'
					])
				]),
				E('td', { 'class': 'mono' }, [ extraCol ]),
				E('td', {}, [
					E('span', { 'class': 'fl-pill ' + stateCls }, [ stateLabel ])
				])
			]);
		});

		var hasWifiClients = clients.some(function(c) { return c.conn === 'Wi-Fi'; });
		var toolbarChildren = [];
		if (hasWifiClients) {
			toolbarChildren.push(E('div', { 'class': 'fl-segs', 'role': 'group', 'aria-label': '按接入方式筛选' }, [
				['all', '全部'],
				['wired', '有线'],
				['wifi', 'Wi-Fi']
			].map(function(item) {
				return E('button', {
					'type': 'button',
					'class': 'fl-seg',
					'aria-pressed': String(self.state.clientFilter === item[0]),
					'click': function() {
						self.state.clientFilter = item[0];
						self.rerender();
					}
				}, [ item[1] ]);
			})));
		}
		toolbarChildren.push(E('input', {
			'type': 'search',
			'class': 'fl-search-input',
			'placeholder': '搜索设备名、IP、MAC、厂商...',
			'value': this.state.clientQuery,
			'input': function(ev) {
				self.state.clientQuery = ev.target.value;
				self.rerender();
			}
		}));

		return E('section', { 'class': 'fl-card', 'data-card-id': 'clients', 'data-span': '12' }, [
			E('div', { 'class': 'fl-card-head' }, [
				E('h2', { 'class': 'fl-card-title' }, [ '在线终端列表' ]),
				E('span', { 'class': 'fl-card-meta' }, [ '显示 ' + filtered.length + ' / ' + clients.length + ' 台 · 点击名称可改别名' ])
			]),
			E('div', { 'class': 'fl-clients-toolbar' }, toolbarChildren),
			E('div', {
				'tabindex': '0',
				'role': 'region',
				'aria-label': '在线终端列表',
				'class': 'fl-table-wrapper'
			}, [
				E('table', { 'class': 'fl-clients-table' }, [
					E('thead', {}, [
						E('tr', {}, [
							E('th', { 'scope': 'col' }, [ '设备名称' ]),
							E('th', { 'scope': 'col' }, [ 'IP 地址' ]),
							E('th', { 'scope': 'col' }, [ 'MAC 地址' ]),
							E('th', { 'scope': 'col' }, [ '接入方式' ]),
							E('th', { 'scope': 'col' }, [ hasAnyTraffic ? '实时流量' : 'DHCP 租约' ]),
							E('th', { 'scope': 'col' }, [ '状态' ])
						])
					]),
					E('tbody', {}, rows.length ? rows : [
						E('tr', {}, [
							E('td', { 'colspan': '6' }, [ '没有匹配的在线终端。' ])
						])
					])
				])
			])
		]);
	},

	renderLayoutEditor: function() {
		if (!this.state.showLayoutEditor) return E('div', { 'hidden': true });
		var self = this;

		return E('section', { 'class': 'fl-layout-panel', 'aria-label': '自定义面板布局' }, [
			E('div', { 'class': 'fl-card-head', 'style': 'margin-bottom:4px' }, [
				E('h3', { 'class': 'fl-card-title' }, [ '自定义卡片布局' ]),
				E('button', {
					'type': 'button',
					'class': 'fl-seg',
					'click': function() { self.applyPreset('overview'); }
				}, [ '恢复默认' ])
			])
		].concat(this.state.cards.map(function(card, idx) {
			return E('div', { 'class': 'fl-layout-row' }, [
				E('label', {}, [
					E('input', {
						'type': 'checkbox',
						'checked': card.visible ? '' : null,
						'change': function(ev) {
							card.visible = ev.target.checked;
							self.persistLayout();
							self.rerender();
						}
					}),
					E('span', {}, [ card.label ])
				]),
				E('div', { 'class': 'fl-layout-moves' }, [
					E('button', {
						'type': 'button',
						'class': 'fl-icon-btn',
						'aria-label': '上移',
						'disabled': idx === 0 ? '' : null,
						'click': function() { self.moveCard(idx, -1); }
					}, [ '↑' ]),
					E('button', {
						'type': 'button',
						'class': 'fl-icon-btn',
						'aria-label': '下移',
						'disabled': idx === self.state.cards.length - 1 ? '' : null,
						'click': function() { self.moveCard(idx, 1); }
					}, [ '↓' ])
				])
			]);
		})));
	},

	persistLayout: function() {
		saveJSON(STORAGE_LAYOUT, {
			preset: this.state.preset,
			cards: this.state.cards.map(function(c) { return { id: c.id, visible: c.visible }; })
		});
	},

	applyPreset: function(preset) {
		var order = PRESETS[preset] || PRESETS.overview;
		var byId = {};
		DEFAULT_CARDS.forEach(function(c) { byId[c.id] = Object.assign({}, c); });
		var next = [];
		order.forEach(function(id) {
			if (byId[id]) {
				byId[id].visible = true;
				next.push(byId[id]);
				delete byId[id];
			}
		});
		Object.keys(byId).forEach(function(id) {
			byId[id].visible = false;
			next.push(byId[id]);
		});
		this.state.preset = preset;
		this.state.cards = next;
		this.persistLayout();
		this.rerender();
	},

	moveCard: function(idx, delta) {
		var target = idx + delta;
		if (target < 0 || target >= this.state.cards.length) return;
		var tmp = this.state.cards[idx];
		this.state.cards[idx] = this.state.cards[target];
		this.state.cards[target] = tmp;
		this.persistLayout();
		this.rerender();
	},

	buildDashboardContent: function(data) {
		var self = this;
		var summary = data[0] || {};
		var clientsData = data[1] || {};
		var services = data[2] || {};
		var m = this.computeMetrics(summary);
		var clients = this.normalizeClients(clientsData, summary);

		var renderers = {
			hero_health: function() { return self.renderHeroHealthCard(m, summary, clients, services); },
			services: function() { return self.renderServicesCard(services); },
			throughput: function() { return self.renderThroughputCard(m); },
			topology: function() { return self.renderTopologyCard(m, summary, clients, clientsData); },
			ports_sys: function() { return self.renderPortsAndSysCard(m, summary); },
			clients: function() { return self.renderClientsCard(clients); }
		};

		var visibleCards = this.state.cards
			.filter(function(c) { return c.visible && renderers[c.id]; })
			.map(function(c) {
				var node = renderers[c.id]();
				if (self.state.preset === 'simple' && c.id === 'services') {
					node.setAttribute('data-span', '12');
				}
				return node;
			});

		return E('div', { 'class': 'fl-dash' }, [
			this.renderLayoutEditor(),
			E('div', { 'class': 'fl-bento' }, visibleCards)
		]);
	},

	rerender: function() {
		if (!this.rootEl || !this.state.lastData) return;
		this.rootEl.textContent = '';
		this.rootEl.appendChild(this.buildDashboardContent(this.state.lastData));
	},

	render: function(data) {
		var self = this;
		this.state.lastData = data;
		this.rootEl = E('div', { 'id': 'flclash-dashboard-root' }, [
			this.buildDashboardContent(data)
		]);

		poll.add(function() {
			if (self.state.paused) return Promise.resolve();
			// Don't clobber an open modal or active search input during background refresh.
			var openModal = document.querySelector('dialog#fl-alias-dialog[open]');
			var activeSearch = document.activeElement && document.activeElement.classList &&
				document.activeElement.classList.contains('fl-search-input');
			if (openModal || activeSearch) return Promise.resolve();
			return Promise.all([
				callSummary().catch(function() { return self.state.lastData[0]; }),
				callClients().catch(function() { return self.state.lastData[1]; }),
				callServices().catch(function() { return self.state.lastData[2]; })
			]).then(function(nextData) {
				self.state.lastData = nextData;
				self.rerender();
			});
		}, 3);

		return this.rootEl;
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
