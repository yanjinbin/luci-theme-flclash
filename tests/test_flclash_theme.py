import json
import os
import pathlib
import stat
import unittest


ROOT = pathlib.Path(__file__).resolve().parent.parent
BASE = ROOT
THEME = BASE / "luci-theme-flclash"
APP = BASE / "luci-app-flclash"


class FlClashThemeAndAppTests(unittest.TestCase):
    def test_theme_package_files_exist(self):
        expected = [
            THEME / "Makefile",
            THEME / "htdocs/luci-static/flclash/cascade.css",
            THEME / "htdocs/luci-static/flclash/flclash-theme.js",
            THEME / "htdocs/luci-static/flclash/logo.svg",
            THEME / "htdocs/luci-static/resources/menu-flclash.js",
            THEME / "root/etc/uci-defaults/30_luci-theme-flclash",
            THEME / "ucode/template/themes/flclash/header.ut",
            THEME / "ucode/template/themes/flclash/footer.ut",
            THEME / "ucode/template/themes/flclash/sysauth.ut",
        ]
        for path in expected:
            self.assertTrue(path.is_file(), f"Missing theme file: {path}")

    def test_app_package_files_exist(self):
        expected = [
            APP / "Makefile",
            APP / "htdocs/luci-static/resources/flclash/dashboard.css",
            APP / "htdocs/luci-static/resources/view/flclash/dashboard.js",
            APP / "root/etc/config/flclash",
            APP / "root/usr/libexec/rpcd/luci.flclash",
            APP / "root/usr/share/luci/menu.d/luci-app-flclash.json",
            APP / "root/usr/share/rpcd/acl.d/luci-app-flclash.json",
            APP / "po/zh_Hans/flclash.po",
            BASE / "preview/index.html",
        ]
        for path in expected:
            self.assertTrue(path.is_file(), f"Missing app file: {path}")

    def test_scripts_are_executable(self):
        for script in [
            THEME / "root/etc/uci-defaults/30_luci-theme-flclash",
            APP / "root/usr/libexec/rpcd/luci.flclash",
        ]:
            mode = os.stat(script).st_mode
            self.assertTrue(mode & stat.S_IXUSR, f"Script not executable: {script}")

    def test_theme_does_not_hijack_default_mediaurlbase(self):
        uci_defaults = (THEME / "root/etc/uci-defaults/30_luci-theme-flclash").read_text()
        self.assertIn("set luci.themes.FlClash=/luci-static/flclash", uci_defaults)
        self.assertNotIn("mediaurlbase", uci_defaults)

    def test_cascade_css_has_flclash_seeds_and_color_scheme_mapping(self):
        css = (THEME / "htdocs/luci-static/flclash/cascade.css").read_text()
        self.assertIn("color-scheme: light dark;", css)
        self.assertIn('&:has(> head > meta[name="color-scheme"][content="dark"])', css)
        for seed in ("purple", "pink", "red", "orange", "yellow", "green"):
            self.assertIn(f':root[data-accent="{seed}"]', css)

    def test_menu_and_acl_json_are_valid(self):
        menu = json.loads((APP / "root/usr/share/luci/menu.d/luci-app-flclash.json").read_text())
        acl = json.loads((APP / "root/usr/share/rpcd/acl.d/luci-app-flclash.json").read_text())
        self.assertIn("admin/flclash", menu)
        self.assertEqual(menu["admin/flclash"]["action"]["path"], "flclash/dashboard")
        self.assertIn("luci-app-flclash", acl)
        self.assertIn("luci.flclash", acl["luci-app-flclash"]["read"]["ubus"])

    def test_clients_prefer_reachable_neighbor_ip_over_stale_hints(self):
        rpcd = (APP / "root/usr/libexec/rpcd/luci.flclash").read_text()
        self.assertIn("function neighStateRank(state)", rpcd)
        self.assertIn("neighStateRank(state) >= neighStateRank(prev.state)", rpcd)

        dashboard = (APP / "htdocs/luci-static/resources/view/flclash/dashboard.js").read_text()
        self.assertIn("ip: (active && nb.ip) ? nb.ip : (l.ipaddr || nb.ip || ''),", dashboard)
        self.assertIn("var ip = nb.ip || (h.ipaddrs && h.ipaddrs[0]) || '';", dashboard)


if __name__ == "__main__":
    unittest.main()
