'use strict';
'require baseclass';
'require ui';

/*
 * LuCI 25.12 menu renderer for luci-theme-flclash.
 * Renders top-level icon rail groups and collapsible sub-navigation.
 */
return baseclass.extend({
	__init__: function() {
		ui.menu.load().then(L.bind(this.render, this));
	},

	iconFor: function(name) {
		var map = {
			flclash: 'M4 13h6V4H4v9Zm0 7h6v-5H4v5Zm10 0h6v-9h-6v9Zm0-16v5h6V4h-6Z',
			status: 'M3 13h4l2.5-7 4 14 2.5-7H21',
			system: 'M12 15.5A3.5 3.5 0 1 0 12 8.5a3.5 3.5 0 0 0 0 7Zm7.4-2.5a7.7 7.7 0 0 0 0-2l2-1.5-2-3.4-2.4 1a7.4 7.4 0 0 0-1.7-1L15 3.5h-4l-.3 2.6a7.4 7.4 0 0 0-1.7 1l-2.4-1-2 3.4 2 1.5a7.7 7.7 0 0 0 0 2l-2 1.5 2 3.4 2.4-1a7.4 7.4 0 0 0 1.7 1l.3 2.6h4l.3-2.6a7.4 7.4 0 0 0 1.7-1l2.4 1 2-3.4-2-1.5Z',
			services: 'M4 6h16M4 12h16M4 18h10',
			network: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-9 9h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18',
			vpn: 'M12 3 4 7v5c0 5 3.4 8.7 8 10 4.6-1.3 8-5 8-10V7l-8-4Z',
			nas: 'M4 5h16v6H4V5Zm0 8h16v6H4v-6Z'
		};
		var d = map[name] || 'M5 12h14M12 5v14';
		var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
		svg.setAttribute('viewBox', '0 0 24 24');
		svg.setAttribute('width', '18');
		svg.setAttribute('height', '18');
		svg.setAttribute('fill', 'none');
		svg.setAttribute('stroke', 'currentColor');
		svg.setAttribute('stroke-width', '1.8');
		svg.setAttribute('stroke-linecap', 'round');
		svg.setAttribute('stroke-linejoin', 'round');
		var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
		path.setAttribute('d', d);
		svg.appendChild(path);
		return svg;
	},

	render: function(tree) {
		var node = tree;
		var url = '';
		this.renderModeMenu(tree);

		if (L.env.dispatchpath.length >= 3) {
			for (var i = 0; i < 3 && node; i++) {
				node = node.children[L.env.dispatchpath[i]];
				url = url + (url ? '/' : '') + L.env.dispatchpath[i];
			}
			if (node)
				this.renderTabMenu(node, url);
		}
	},

	renderModeMenu: function(tree) {
		var container = document.getElementById('mainmenu');
		if (!container) return;
		container.textContent = '';

		var children = ui.menu.getChildren(tree);
		var activeTop = L.env.dispatchpath[0];
		var activeSub = L.env.dispatchpath[1];

		for (var i = 0; i < children.length; i++) {
			var top = children[i];
			var subs = ui.menu.getChildren(top);
			var isTopActive = (top.name === activeTop);

			var group = E('div', {
				'class': 'fl-nav-group',
				'data-open': isTopActive ? 'true' : 'false'
			});

			if (subs.length === 0) {
				group.appendChild(E('a', {
					'class': 'fl-nav-item' + (isTopActive ? ' active' : ''),
					'href': L.url(top.name),
					'data-section': _('Top'),
					'aria-current': isTopActive ? 'page' : null
				}, [
					E('span', { 'class': 'fl-nav-icon' }, [ this.iconFor(top.name) ]),
					E('span', { 'class': 'fl-nav-label' }, [ _(top.title) ])
				]));
			} else {
				var toggleBtn = E('button', {
					'type': 'button',
					'class': 'fl-nav-item' + (isTopActive ? ' active' : ''),
					'click': function(grp) {
						return function() {
							var next = grp.getAttribute('data-open') !== 'true';
							grp.setAttribute('data-open', next ? 'true' : 'false');
						};
					}(group)
				}, [
					E('span', { 'class': 'fl-nav-icon' }, [ this.iconFor(top.name) ]),
					E('span', { 'class': 'fl-nav-label' }, [ _(top.title) ]),
					E('span', { 'class': 'fl-nav-chevron', 'aria-hidden': 'true' }, [ '›' ])
				]);
				group.appendChild(toggleBtn);

				var subList = E('div', { 'class': 'fl-nav-sub' });
				for (var j = 0; j < subs.length; j++) {
					var sub = subs[j];
					var isSubActive = isTopActive && (sub.name === activeSub);
					subList.appendChild(E('a', {
						'href': L.url(top.name, sub.name),
						'class': isSubActive ? 'active' : null,
						'data-section': _(top.title),
						'aria-current': isSubActive ? 'page' : null
					}, [ _(sub.title) ]));
				}
				group.appendChild(subList);
			}

			container.appendChild(group);
		}
	},

	renderTabMenu: function(tree, url, level) {
		var container = document.getElementById('tabmenu');
		if (!container) return;
		var l = (level || 0) + 1;
		var ul = E('ul', { 'class': 'tabs' });
		var children = ui.menu.getChildren(tree);
		var activeNode = null;

		for (var i = 0; i < children.length; i++) {
			var isActive = (L.env.dispatchpath[l + 1] === children[i].name);
			var activeClass = isActive ? ' active' : '';
			ul.appendChild(E('li', { 'class': 'tabmenu-item-' + children[i].name + activeClass }, [
				E('a', { 'href': L.url(url, children[i].name) }, [ _(children[i].title) ])
			]));
			if (isActive) activeNode = children[i];
		}

		if (ul.children.length === 0) return;
		container.appendChild(ul);
		container.style.display = '';
		if (activeNode)
			this.renderTabMenu(activeNode, url + '/' + activeNode.name, l);
	}
});
