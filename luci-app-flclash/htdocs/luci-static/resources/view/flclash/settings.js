'use strict';
'require view';
'require form';
'require rpc';
'require ui';

var callSetHome = rpc.declare({
	object: 'luci.flclash',
	method: 'set_home',
	params: [ 'home' ],
	expect: {}
});

return view.extend({
	render: function() {
		var m, s, o;

		m = new form.Map('flclash', '首页与 FlClash 面板设置',
			'在此切换登录后默认进入的首页 Dashboard（Vantage 或 FlClash），无需卸载任一插件。');

		s = m.section(form.NamedSection, 'global', 'flclash', '基础设置');
		s.anonymous = true;
		s.addremove = false;

		o = s.option(form.ListValue, 'default_home', '默认首页 Dashboard',
			'决定访问 http://192.168.1.1/ 登录后默认跳转的首页。');
		o.value('vantage', 'Vantage 面板 (/admin/dashboard)');
		o.value('flclash', 'FlClash 面板 (/admin/flclash)');
		o.default = 'vantage';

		o = s.option(form.ListValue, 'preset', 'FlClash 默认视图预设');
		o.value('overview', '总览');
		o.value('simple', '精简');
		o.value('pro', '专业');
		o.default = 'overview';

		o = s.option(form.Value, 'poll_interval', '实时刷新间隔（秒）');
		o.datatype = 'range(1,30)';
		o.default = '3';

		var originalSave = m.save.bind(m);
		m.save = function() {
			return originalSave().then(function() {
				var sel = document.querySelector('select[id$="default_home"]');
				var home = sel ? sel.value : 'vantage';
				return callSetHome(home).then(function(res) {
					if (res && res.ok) {
						ui.addNotification(null, E('p', '默认首页已切换为：' + (home === 'flclash' ? 'FlClash 面板 (/admin/flclash)' : 'Vantage 面板 (/admin/dashboard)') + '，刷新页面立即生效。'), 'info');
					}
				});
			});
		};

		return m.render();
	}
});
