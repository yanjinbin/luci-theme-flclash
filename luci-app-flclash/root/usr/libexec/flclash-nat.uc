#!/usr/bin/env ucode
'use strict';

/*
 * Pure-ucode RFC 3489 / 5780 STUN NAT type detector (NAT1–NAT4 / Open Internet).
 * Zero external binary dependencies; requires ucode-mod-socket.
 */

import * as fs from 'fs';
import { connect } from 'ubus';

const CACHE_FILE = '/tmp/flclash-nat.json';
const STUN_HOSTS = [
	{ host: 'stun.miwifi.com', port: 3478 },
	{ host: 'stun.qq.com', port: 3478 },
	{ host: 'stun.syncthing.net', port: 3478 }
];

function u16(v) { return chr((v >> 8) & 255) + chr(v & 255); }
function n16(s, i) { return ord(s, i) * 256 + ord(s, i + 1); }

function isIpv4(s) {
	if (type(s) != 'string' || !match(s, /^\d+\.\d+\.\d+\.\d+$/)) return false;
	for (let p in split(s, '.')) if (+p > 255) return false;
	return true;
}

function isPublic4(ip) {
	if (!isIpv4(ip)) return false;
	let a = map(split(ip, '.'), v => +v);
	if (a[0] == 0 || a[0] == 10 || a[0] == 127 || a[0] >= 224) return false;
	if (a[0] == 100 && a[1] >= 64 && a[1] <= 127) return false;
	if (a[0] == 169 && a[1] == 254) return false;
	if (a[0] == 172 && a[1] >= 16 && a[1] <= 31) return false;
	if (a[0] == 192 && a[1] == 168) return false;
	if (a[0] == 198 && (a[1] == 18 || a[1] == 19)) return false;
	return true;
}

function randBytes(n) {
	let f = fs.open('/dev/urandom', 'r');
	let b = f ? f.read(n) : null;
	if (f) f.close();
	if (b && length(b) == n) return b;
	let out = '';
	for (let i = 0; i < n; i++) out += chr((time() + i * 37) & 255);
	return out;
}

function resolveDoh(domain) {
	for (let base in ['https://223.5.5.5/resolve?type=1&name=', 'https://1.12.12.12/resolve?type=1&name=']) {
		let p = fs.popen(`/usr/bin/curl -4 -fsS --connect-timeout 2 --max-time 3 "${base}${domain}" 2>/dev/null`, 'r');
		if (!p) continue;
		let out = p.read(16384) ?? '';
		p.close();
		try {
			let d = json(out);
			for (let ans in (d?.Answer ?? [])) {
				if (ans?.type == 1 && isPublic4(ans.data)) return ans.data;
			}
		} catch (_) {}
	}
	return null;
}

function buildStunReq(txid, changeReqFlags) {
	// STUN Binding Request (0x0001), RFC 5389 magic cookie 0x2112A442
	let attrs = '';
	if (changeReqFlags != null) {
		// CHANGE-REQUEST attribute (0x0003), len 4
		attrs = u16(0x0003) + u16(4) + chr(0, 0, 0, changeReqFlags);
	}
	return u16(0x0001) + u16(length(attrs)) + chr(0x21, 0x12, 0xa4, 0x42) + txid + attrs;
}

function parseStunResp(buf, txid) {
	if (!buf || length(buf) < 20) return null;
	if (n16(buf, 0) != 0x0101) return null; // Binding Success Response
	if (substr(buf, 8, 12) != txid) return null;
	let msgLen = n16(buf, 2);
	let end = min(length(buf), 20 + msgLen);
	let pos = 20;
	let mapped = null, changed = null;

	while (pos + 4 <= end) {
		let atype = n16(buf, pos);
		let alen = n16(buf, pos + 2);
		pos += 4;
		if (pos + alen > end) break;

		if (atype == 0x0020 && alen >= 8 && ord(buf, pos + 1) == 1) {
			// XOR-MAPPED-ADDRESS
			let port = n16(buf, pos + 2) ^ 0x2112;
			let ip = sprintf('%d.%d.%d.%d',
				ord(buf, pos + 4) ^ 0x21,
				ord(buf, pos + 5) ^ 0x12,
				ord(buf, pos + 6) ^ 0xa4,
				ord(buf, pos + 7) ^ 0x42);
			mapped = { ip, port };
		} else if (atype == 0x0001 && alen >= 8 && ord(buf, pos + 1) == 1 && !mapped) {
			// MAPPED-ADDRESS
			let port = n16(buf, pos + 2);
			let ip = sprintf('%d.%d.%d.%d', ord(buf, pos + 4), ord(buf, pos + 5), ord(buf, pos + 6), ord(buf, pos + 7));
			mapped = { ip, port };
		} else if ((atype == 0x0005 || atype == 0x802c) && alen >= 8 && ord(buf, pos + 1) == 1) {
			// CHANGED-ADDRESS (0x0005) or OTHER-ADDRESS (0x802c)
			let port = n16(buf, pos + 2);
			let ip = sprintf('%d.%d.%d.%d', ord(buf, pos + 4), ord(buf, pos + 5), ord(buf, pos + 6), ord(buf, pos + 7));
			changed = { ip, port };
		}
		pos += alen + ((4 - (alen % 4)) % 4);
	}
	return { mapped, changed };
}

function stunQuery(sock, s, ip, port, changeFlags) {
	let txid = randBytes(12);
	let pkt = buildStunReq(txid, changeFlags);
	let dest = { family: sock.AF_INET, address: ip, port: port };
	for (let attempt = 0; attempt < 2; attempt++) {
		s.send(pkt, 0, dest);
		let ev = sock.poll(1200, s);
		if (!ev || !length(ev) || !(ev[0][1] & sock.POLLIN)) continue;
		let rx = s.recv(1500, 0);
		let parsed = parseStunResp(rx, txid);
		if (parsed && parsed.mapped) return parsed;
	}
	return null;
}

function saveResult(res) {
	res.updated_at = time();
	fs.writefile(CACHE_FILE, sprintf('%J\n', res));
	print(sprintf('%J\n', res));
}

let sock = null;
try { sock = require('socket'); } catch (e) {
	saveResult({ ok: false, code: 'no_socket', label: '缺少 socket 模块', detail: '请安装 ucode-mod-socket' });
	exit(0);
}

let bus = connect();
let ifaces = bus ? (bus.call('network.interface', 'dump')?.interface ?? []) : [];
if (bus) bus.disconnect();

let wan = null;
for (let i in ifaces) {
	if (i.interface == 'wan' && i.up) { wan = i; break; }
}
let wanIp = wan?.['ipv4-address']?.[0]?.address ?? '';
let wanDev = wan?.l3_device ?? wan?.device ?? '';

if (!wanIp) {
	saveResult({ ok: false, code: 'no_wan', label: '外网未连接', detail: '未获取到 WAN IPv4' });
	exit(0);
}

let serverIp = null, serverPort = 3478, serverHost = '';
for (let entry in STUN_HOSTS) {
	let ip = resolveDoh(entry.host);
	if (!ip) {
		let infos = sock.addrinfo(entry.host, entry.port, { family: sock.AF_INET, socktype: sock.SOCK_DGRAM });
		for (let info in (infos ?? [])) {
			if (isPublic4(info?.addr?.address)) { ip = info.addr.address; break; }
		}
	}
	if (ip) {
		serverIp = ip;
		serverPort = entry.port;
		serverHost = entry.host;
		break;
	}
}

if (!serverIp) {
	saveResult({ ok: false, code: 'dns_failed', label: 'STUN 解析失败', detail: '无法解析公网 STUN 服务器' });
	exit(0);
}

let s = sock.create(sock.AF_INET, sock.SOCK_DGRAM, 0);
if (!s) {
	saveResult({ ok: false, code: 'socket_err', label: '检测失败', detail: '无法创建 UDP 套接字' });
	exit(0);
}

let result = { ok: false, code: 'blocked', label: 'UDP 受阻', detail: 'STUN 无响应', server: serverHost };
try {
	s.bind({ family: sock.AF_INET, address: wanIp, port: 0 });
	if (wanDev) s.setopt(sock.SOL_SOCKET, sock.SO_BINDTODEVICE, wanDev);

	// Test I: basic binding request
	let t1 = stunQuery(sock, s, serverIp, serverPort, null);
	if (!t1 || !t1.mapped) {
		s.close();
		saveResult(result);
		exit(0);
	}

	let ext = t1.mapped;
	if (ext.ip == wanIp && isPublic4(wanIp)) {
		// Direct public IP; check Test II (change IP + port)
		let t2 = stunQuery(sock, s, serverIp, serverPort, 0x06);
		result = t2
			? { ok: true, code: 'open', nat: 'Open', label: '公网直连', detail: `${ext.ip}:${ext.port} · 无 NAT`, ext_ip: ext.ip, ext_port: ext.port, server: serverHost }
			: { ok: true, code: 'nat1', nat: 'NAT1', label: 'NAT 1 (全锥型)', detail: `${ext.ip}:${ext.port} · 公网防火墙`, ext_ip: ext.ip, ext_port: ext.port, server: serverHost };
	} else {
		// Behind NAT: Test II (change IP + port)
		let t2 = stunQuery(sock, s, serverIp, serverPort, 0x06);
		if (t2) {
			result = { ok: true, code: 'nat1', nat: 'NAT1', label: 'NAT 1 (全锥型)', detail: `外网映射 ${ext.ip}:${ext.port}`, ext_ip: ext.ip, ext_port: ext.port, server: serverHost };
		} else if (t1.changed) {
			// Test I to alternate IP:port to distinguish Symmetric (NAT4) vs Restricted (NAT2/NAT3)
			let t1b = stunQuery(sock, s, t1.changed.ip, t1.changed.port, null);
			if (t1b && t1b.mapped && (t1b.mapped.ip != ext.ip || t1b.mapped.port != ext.port)) {
				result = { ok: true, code: 'nat4', nat: 'NAT4', label: 'NAT 4 (对称型)', detail: `外网映射 ${ext.ip}:${ext.port}`, ext_ip: ext.ip, ext_port: ext.port, server: serverHost };
			} else {
				// Test III (change port only)
				let t3 = stunQuery(sock, s, serverIp, serverPort, 0x02);
				if (t3) {
					result = { ok: true, code: 'nat2', nat: 'NAT2', label: 'NAT 2 (受限锥型)', detail: `外网映射 ${ext.ip}:${ext.port}`, ext_ip: ext.ip, ext_port: ext.port, server: serverHost };
				} else {
					result = { ok: true, code: 'nat3', nat: 'NAT3', label: 'NAT 3 (端口受限)', detail: `外网映射 ${ext.ip}:${ext.port}`, ext_ip: ext.ip, ext_port: ext.port, server: serverHost };
				}
			}
		} else {
			result = { ok: true, code: 'nat3', nat: 'NAT3', label: 'NAT 3 (端口受限)', detail: `外网映射 ${ext.ip}:${ext.port}`, ext_ip: ext.ip, ext_port: ext.port, server: serverHost };
		}
	}
} catch (e) {
	result = { ok: false, code: 'error', label: '检测异常', detail: '' + e };
}
s.close();
saveResult(result);
