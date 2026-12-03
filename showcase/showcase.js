/* ==========================================================================
 * XUI Interactive Showcase Controller
 * ========================================================================== */
(function () {
  "use strict";

  var XUI = window.XUI;
  var theme = XUI.theme;
  var i18n = XUI.i18n;
  var icons = XUI.icons;
  var ui = XUI.ui;

  /* ---------- Register Showcase Bilingual Dictionary ---------- */
  i18n.register("zh-CN", {
    "sc.cmdk": "命令面板",
    "sc.nav.system": "设计系统",
    "sc.nav.kit": "令牌与组件库",
    "sc.nav.apps": "软件场景样板",
    "sc.nav.editor": "文本编辑器 / IDE",
    "sc.nav.video": "视频编辑器 / NLE",
    "sc.nav.chat": "聊天工具 / IM",
    "sc.nav.drive": "云端网盘",
    "sc.meta.theme": "主题",
    "sc.meta.accent": "主色",
    "sc.meta.contrast": "对比度",
    "sc.meta.build": "构建",
    "sc.hero.title": "Xiaochengxu Dev UI 系统",
    "sc.hero.sub": "暗色优先 · 高密度桌面质感 · 五维正交（明暗 / 换皮 / 密度 / 动效 / 多语言）· 零外部依赖",
    "sc.btn.toast": "触发 Toast",
    "sc.btn.dialog": "打开 Dialog",
    "sc.btn.drawer": "侧滑 Drawer",
    "sc.btn.menu": "弹出菜单",
    "sc.sec.surfaces": "表面层级与语义色板",
    "sc.sec.controls": "按钮、表单与微交互",
    "sc.sec.vlist": "万级虚拟滚动列表（视口 ±10 行）",
    "sc.card.buttons": "按钮变体与状态",
    "sc.card.forms": "输入框、开关与滑块",
    "sc.btn.primary": "主操作",
    "sc.btn.secondary": "次操作",
    "sc.btn.soft": "柔和强调",
    "sc.btn.ghost": "幽灵",
    "sc.btn.danger": "危险",
    "sc.btn.loading": "点击模拟加载",
    "sc.btn.loadingText": "加载中…",
    "sc.btn.disabled": "禁用",
    "sc.form.search": "全局搜索",
    "sc.form.searchPh": "搜索组件、文件或命令…",
    "sc.form.sync": "跨窗口同步",
    "sc.form.auto": "自动保存",
    "sc.form.zoom": "视图缩放",
    "sc.ed.explorer": "工作区",
    "sc.ed.terminal": "终端输出",
    "sc.nle.play": "播放 / 暂停",
    "sc.nle.inspector": "属性检查器",
    "sc.nle.scale": "缩放",
    "sc.nle.opacity": "不透明度",
    "sc.chat.searchPh": "搜索会话…",
    "sc.chat.members": "成员与详情",
    "sc.chat.inputPh": "输入消息并按 Enter 发送…",
    "sc.chat.send": "发送",
    "sc.drive.root": "我的网盘",
    "sc.drive.quota": "云端存储空间",
    "sc.drive.colName": "名称",
    "sc.drive.colType": "类型",
    "sc.drive.colSize": "大小",
    "sc.drive.colModified": "修改时间",
    "sc.sec.primitives": "交互原语与手势",
    "sc.card.popover": "浮层 Popover",
    "sc.card.accordion": "手风琴 Accordion",
    "sc.card.combobox": "组合框 Combobox",
    "sc.card.scrub": "拖动数值 Scrubbable",
    "sc.card.hold": "长按确认 Hold to Confirm",
    "sc.card.toasts": "Toast 变体（含图标与倒计时）",
    "sc.btn.popover": "打开 Popover",
    "sc.btn.hold": "按住以重置",
    "sc.scrub.hint": "水平拖动 / 方向键微调 / 双击输入",
    "sc.pop.title": "行内说明",
    "sc.pop.body": "Popover 会自动翻转方向、钳制在视口内，并在退场过渡结束后才卸载——因此进出场都可以被打断。",
    "sc.pop.pin": "置顶",
    "sc.pop.got": "知道了",
    "sc.acc.q1": "零构建，纯脚本加载",
    "sc.acc.a1": "所有交互都以原生 JS + CSS 令牌实现，可直接用 file:// 打开，无需打包器或框架。",
    "sc.acc.q2": "可中断的退场生命周期",
    "sc.acc.a2": "浮层在退场过渡期间保持挂载，待 transitionend 或超时兜底触发后再卸载，避免闪断。",
    "sc.acc.q3": "合成层动效白名单",
    "sc.acc.a3": "关键帧只允许 transform / opacity / clip-path；折叠容器改用 grid-template-rows 过渡而非关键帧。",
    "sc.cb.ph": "搜索字体或命令…",
    "sc.toast.success": "成功",
    "sc.toast.warn": "警告",
    "sc.toast.error": "错误",
    "sc.toast.info": "信息",
    "sc.card.sortable": "拖拽排序 Drag Sortable",
    "sc.card.swipe": "滑动删除 Swipe to Dismiss",
    "sc.card.colorpicker": "取色器 Color Picker",
    "sc.btn.colorpicker": "选择颜色",
    "sc.sort.layers": "图层顺序",
    "sc.sort.fx": "特效堆栈",
    "sc.sort.audio": "音轨混合",
    "sc.sort.export": "导出队列",
    "sc.swipe.hint": "向左拖动或快速甩动 · xui:swipe",
    "sc.swipe.action": "删除",
    "sc.swipe.row": "待处理片段.mp4"
  });

  i18n.register("en-US", {
    "sc.cmdk": "Command",
    "sc.nav.system": "Design System",
    "sc.nav.kit": "Tokens & Components",
    "sc.nav.apps": "App Archetypes",
    "sc.nav.editor": "Text Editor / IDE",
    "sc.nav.video": "Video Editor / NLE",
    "sc.nav.chat": "Chat / IM",
    "sc.nav.drive": "Cloud Drive",
    "sc.meta.theme": "Theme",
    "sc.meta.accent": "Accent",
    "sc.meta.contrast": "Contrast",
    "sc.meta.build": "Build",
    "sc.hero.title": "Xiaochengxu Dev UI System",
    "sc.hero.sub": "Dark-first · High-density desktop craft · 5 orthogonal axes (Theme / Skin / Density / Motion / i18n) · Zero dependencies",
    "sc.btn.toast": "Show Toast",
    "sc.btn.dialog": "Open Dialog",
    "sc.btn.drawer": "Open Drawer",
    "sc.btn.menu": "Context Menu",
    "sc.sec.surfaces": "Surface Elevation & Semantic Palette",
    "sc.sec.controls": "Buttons, Inputs & Micro-interactions",
    "sc.sec.vlist": "Virtualized List (10,000 Rows · Overscan ±10)",
    "sc.card.buttons": "Button Variants & States",
    "sc.card.forms": "Inputs, Toggles & Sliders",
    "sc.btn.primary": "Primary",
    "sc.btn.secondary": "Secondary",
    "sc.btn.soft": "Soft Accent",
    "sc.btn.ghost": "Ghost",
    "sc.btn.danger": "Danger",
    "sc.btn.loading": "Simulate Loading",
    "sc.btn.loadingText": "Loading...",
    "sc.btn.disabled": "Disabled",
    "sc.form.search": "Global Search",
    "sc.form.searchPh": "Search components, files or commands...",
    "sc.form.sync": "Cross-window sync",
    "sc.form.auto": "Auto save",
    "sc.form.zoom": "Viewport Zoom",
    "sc.ed.explorer": "Explorer",
    "sc.ed.terminal": "Terminal Output",
    "sc.nle.play": "Play / Pause",
    "sc.nle.inspector": "Inspector",
    "sc.nle.scale": "Scale",
    "sc.nle.opacity": "Opacity",
    "sc.chat.searchPh": "Search channels...",
    "sc.chat.members": "Members & Details",
    "sc.chat.inputPh": "Type a message and press Enter...",
    "sc.chat.send": "Send",
    "sc.drive.root": "My Drive",
    "sc.drive.quota": "Cloud Storage Quota",
    "sc.drive.colName": "Name",
    "sc.drive.colType": "Type",
    "sc.drive.colSize": "Size",
    "sc.drive.colModified": "Modified",
    "sc.sec.primitives": "Interaction Primitives & Gestures",
    "sc.card.popover": "Popover",
    "sc.card.accordion": "Accordion",
    "sc.card.combobox": "Combobox",
    "sc.card.scrub": "Scrubbable Number",
    "sc.card.hold": "Hold to Confirm",
    "sc.card.toasts": "Toast Variants (icon + countdown)",
    "sc.btn.popover": "Open Popover",
    "sc.btn.hold": "Hold to Reset",
    "sc.scrub.hint": "Drag horizontally / arrow keys / double-click to type",
    "sc.pop.title": "Inline Hint",
    "sc.pop.body": "The popover flips sides, clamps to the viewport and only unmounts after its leave transition settles — so enter and exit both stay interruptible.",
    "sc.pop.pin": "Pin",
    "sc.pop.got": "Got it",
    "sc.acc.q1": "Zero-build classic script loading",
    "sc.acc.a1": "Every behavior is plain JS + CSS tokens, openable over file:// with no bundler or framework.",
    "sc.acc.q2": "Interruptible exit lifecycle",
    "sc.acc.a2": "Overlays stay mounted through their leave transition and unmount on transitionend or a timed fallback, never snapping.",
    "sc.acc.q3": "Composited motion allowlist",
    "sc.acc.a3": "Keyframes only touch transform / opacity / clip-path; folds tween grid-template-rows instead.",
    "sc.cb.ph": "Search fonts or commands...",
    "sc.toast.success": "Success",
    "sc.toast.warn": "Warn",
    "sc.toast.error": "Error",
    "sc.toast.info": "Info",
    "sc.card.sortable": "Drag Sortable",
    "sc.card.swipe": "Swipe to Dismiss",
    "sc.card.colorpicker": "Color Picker",
    "sc.btn.colorpicker": "Pick Color",
    "sc.sort.layers": "Layer Order",
    "sc.sort.fx": "Effect Stack",
    "sc.sort.audio": "Audio Mix",
    "sc.sort.export": "Export Queue",
    "sc.swipe.hint": "Drag left or fling · xui:swipe",
    "sc.swipe.action": "Delete",
    "sc.swipe.row": "clip-pending.mp4"
  });

  XUI.init({
    theme: { mode: "dark", skin: "amber", density: "default", motion: "full" },
    i18n: { defaultLocale: "zh-CN" }
  });

  /* ---------- Hydrate All Declarative [data-icon] Elements ---------- */
  function hydrateIcons(scope) {
    (scope || document).querySelectorAll("[data-icon]").forEach(function (node) {
      var name = node.getAttribute("data-icon");
      node.innerHTML = icons.svg(name, 15);
    });
  }

  document.getElementById("btn-mobile-nav").innerHTML = icons.svg("menu", 16);
  document.getElementById("ic-cmdk").innerHTML = icons.svg("command", 14);
  hydrateIcons(document);

  /* ---------- Build Top Studio Controls ---------- */
  var ctrlTheme = document.getElementById("ctrl-theme");
  var ctrlSkins = document.getElementById("ctrl-skins");
  var ctrlDensity = document.getElementById("ctrl-density");
  var ctrlMotion = document.getElementById("ctrl-motion");
  var btnLang = document.getElementById("btn-lang");

  function renderTopControls() {
    var st = theme.getState();

    // Theme mode segmented control
    var modes = [
      { id: "dark", ic: "moon", label: i18n.t("xui.theme.dark") },
      { id: "light", ic: "sun", label: i18n.t("xui.theme.light") },
      { id: "system", ic: "monitor", label: i18n.t("xui.theme.system") }
    ];
    ctrlTheme.innerHTML = "";
    modes.forEach(function (m) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "xui-seg-item" + (st.mode === m.id ? " is-active" : "");
      b.innerHTML = icons.svg(m.ic, 13) + '<span class="xui-hide-mobile">' + m.label + "</span>";
      b.addEventListener("click", function () { theme.setMode(m.id); });
      ctrlTheme.appendChild(b);
    });

    // Skin swatches + live custom color picker
    ctrlSkins.innerHTML = "";
    theme.SKINS.forEach(function (sk) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "xui-swatch" + (st.skin === sk.id ? " is-active" : "");
      b.title = i18n.t("xui.skin." + sk.id);
      b.setAttribute("aria-label", b.title);
      var color = st.resolvedTheme === "light" ? sk.light : sk.dark;
      b.innerHTML = '<span class="xui-swatch-dot" style="background:' + color + '"></span>';
      b.addEventListener("click", function () { theme.setSkin(sk.id); });
      ctrlSkins.appendChild(b);
    });

    var colorInput = document.createElement("input");
    colorInput.type = "color";
    colorInput.className = "sc-color-input";
    colorInput.value = st.activeAccent;
    colorInput.title = i18n.t("xui.skin.custom");
    colorInput.addEventListener("input", function () {
      theme.setCustomAccent(colorInput.value);
    });
    ctrlSkins.appendChild(colorInput);

    // Density segmented control
    ctrlDensity.innerHTML = "";
    ["compact", "default", "comfortable"].forEach(function (d) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "xui-seg-item" + (st.density === d ? " is-active" : "");
      b.textContent = i18n.t("xui.density." + d);
      b.addEventListener("click", function () { theme.setDensity(d); });
      ctrlDensity.appendChild(b);
    });

    // Motion segmented control
    ctrlMotion.innerHTML = "";
    ["full", "subtle", "reduced", "none"].forEach(function (m) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "xui-seg-item" + (st.motion === m ? " is-active" : "");
      b.textContent = i18n.t("xui.motion." + m);
      b.addEventListener("click", function () { theme.setMotion(m); });
      ctrlMotion.appendChild(b);
    });

    // Language button
    btnLang.innerHTML = icons.svg("globe", 14) + "<span>" + (i18n.getLocale() === "zh-CN" ? "中文 / EN" : "EN / 中文") + "</span>";

    // Sidebar status readout
    document.getElementById("status-theme").textContent = st.resolvedTheme + (st.mode === "system" ? " (auto)" : "");
    document.getElementById("status-accent").textContent = st.activeAccent;
    var bgHex = st.resolvedTheme === "light" ? "#FFFFFF" : "#14161A";
    var ratio = theme.contrastRatio(st.activeAccent, bgHex);
    document.getElementById("status-contrast").textContent = ratio.toFixed(2) + ":1";
  }

  btnLang.addEventListener("click", function () {
    i18n.toggleLocale();
  });

  theme.onChange(function () {
    renderTopControls();
    renderTokenRamp();
  });

  i18n.onChange(function () {
    renderTopControls();
  });

  /* ---------- Sidebar Navigation & Mobile Drawer ---------- */
  var sidebarEl = document.getElementById("sc-sidebar");
  var navItems = document.querySelectorAll("[data-view]");
  var viewPanels = document.querySelectorAll("[data-view-panel]");

  function switchView(viewId) {
    navItems.forEach(function (n) { n.classList.toggle("is-active", n.getAttribute("data-view") === viewId); });
    viewPanels.forEach(function (p) { p.classList.toggle("is-active", p.getAttribute("data-view-panel") === viewId); });
    sidebarEl.classList.remove("is-mobile-open");
  }

  navItems.forEach(function (btn) {
    btn.addEventListener("click", function () {
      switchView(btn.getAttribute("data-view"));
    });
  });

  document.getElementById("btn-mobile-nav").addEventListener("click", function () {
    sidebarEl.classList.toggle("is-mobile-open");
  });

  /* ---------- View 1: Token Ramp & Interactive Component Demos ---------- */
  var TOKEN_SWATCHES = [
    { token: "--bg-base", label: "Canvas Base" },
    { token: "--bg-elev-1", label: "Surface Elev 1" },
    { token: "--bg-elev-2", label: "Floating Elev 2" },
    { token: "--bg-elev-3", label: "Hover Elev 3" },
    { token: "--accent", label: "Active Accent" },
    { token: "--info", label: "Semantic Info" },
    { token: "--success", label: "Semantic Success" },
    { token: "--warn", label: "Semantic Warn" },
    { token: "--danger", label: "Semantic Danger" }
  ];

  function renderTokenRamp() {
    var host = document.getElementById("token-ramp");
    var cs = getComputedStyle(document.documentElement);
    host.innerHTML = TOKEN_SWATCHES.map(function (s) {
      var val = cs.getPropertyValue(s.token).trim();
      return (
        '<div class="sc-chip-card">' +
        '<div class="sc-chip-preview" style="background:var(' + s.token + ')"></div>' +
        '<div class="sc-chip-meta">' +
        '<span class="xui-t-caption" style="color:var(--text-1);font-weight:500;">' + s.label + "</span>" +
        '<span class="xui-t-micro xui-mono">' + s.token + " · " + val + "</span>" +
        "</div></div>"
      );
    }).join("");
  }

  document.getElementById("demo-toast").addEventListener("click", function () {
    ui.toast(i18n.getLocale() === "zh-CN" ? "主题偏好已保存并同步到全部窗口" : "Theme preferences saved & synced across windows", {
      type: "success",
      actionLabel: i18n.t("xui.action.undo"),
      onAction: function () { theme.cycleSkin(); }
    });
  });

  document.getElementById("demo-dialog").addEventListener("click", function () {
    ui.confirm({
      title: i18n.getLocale() === "zh-CN" ? "导出设计令牌快照" : "Export Token Snapshot",
      message: i18n.getLocale() === "zh-CN"
        ? "确认导出当前暗色/白天主题及皮肤配置？按 Esc 或点击遮罩可关闭并自动归还焦点。"
        : "Export active theme & skin tokens? Press Esc to dismiss and restore focus automatically.",
      confirmLabel: i18n.t("xui.action.export")
    }).then(function (ok) {
      if (ok) ui.toast(i18n.getLocale() === "zh-CN" ? "已生成 tokens.json 快照" : "Generated tokens.json snapshot", { type: "info" });
    });
  });

  document.getElementById("demo-drawer").addEventListener("click", function () {
    var st = theme.getState();
    ui.drawer({
      title: i18n.getLocale() === "zh-CN" ? "当前运行时状态" : "Active Runtime State",
      body:
        '<div class="xui-stack">' +
        '<p class="xui-t-caption" style="margin:0;">BroadcastChannel("xui-sync") enabled across windows.</p>' +
        '<div class="xui-card"><div class="xui-prop-grid">' +
        '<span class="xui-prop-key">Mode</span><span class="xui-prop-val xui-mono">' + st.mode + "</span>" +
        '<span class="xui-prop-key">Resolved</span><span class="xui-prop-val xui-mono">' + st.resolvedTheme + "</span>" +
        '<span class="xui-prop-key">Skin</span><span class="xui-prop-val xui-mono">' + st.skin + "</span>" +
        '<span class="xui-prop-key">Accent</span><span class="xui-prop-val xui-mono">' + st.activeAccent + "</span>" +
        '<span class="xui-prop-key">Density</span><span class="xui-prop-val xui-mono">' + st.density + "</span>" +
        '<span class="xui-prop-key">Motion</span><span class="xui-prop-val xui-mono">' + st.motion + "</span>" +
        '<span class="xui-prop-key">Locale</span><span class="xui-prop-val xui-mono">' + i18n.getLocale() + "</span>" +
        "</div></div></div>"
    });
  });

  document.getElementById("demo-menu").addEventListener("click", function (ev) {
    var rect = ev.currentTarget.getBoundingClientRect();
    ui.menu([
      { labelOnly: "Quick Actions" },
      { label: i18n.t("xui.theme.dark") + " / " + i18n.t("xui.theme.light"), icon: "sun", shortcut: "T", onClick: function () { theme.toggleMode(); } },
      { label: "Cycle Skin", icon: "palette", shortcut: "S", onClick: function () { theme.cycleSkin(); } },
      { separator: true },
      { label: i18n.t("xui.action.copy"), icon: "copy", shortcut: "Ctrl+C", onClick: function () { ui.toast("Copied CSS variables"); } },
      { label: i18n.t("xui.action.delete"), icon: "trash", danger: true, onClick: function () { ui.toast("Deleted item", { type: "error" }); } }
    ], rect.left, rect.bottom + 6);
  });

  var loadingBtn = document.getElementById("demo-loading-btn");
  loadingBtn.addEventListener("click", function () {
    if (loadingBtn.getAttribute("data-state") === "loading") return;
    var orig = loadingBtn.textContent;
    loadingBtn.setAttribute("data-state", "loading");
    loadingBtn.setAttribute("aria-busy", "true");
    loadingBtn.innerHTML =
      '<span class="xui-spinner" aria-hidden="true"></span>' +
      "<span>" + i18n.t("sc.btn.loadingText") + "</span>";
    setTimeout(function () {
      loadingBtn.removeAttribute("data-state");
      loadingBtn.removeAttribute("aria-busy");
      loadingBtn.textContent = orig;
    }, 1400);
  });

  var slider = document.getElementById("demo-slider");
  slider.addEventListener("input", function () {
    document.getElementById("demo-slider-val").textContent = slider.value + "%";
  });

  // 10,000-row Virtual List demo
  var virtualItems = [];
  for (var i = 1; i <= 10000; i++) {
    virtualItems.push({
      id: i,
      name: "Asset_" + String(i).padStart(5, "0") + (i % 3 === 0 ? ".flac" : i % 2 === 0 ? ".mov" : ".ts"),
      size: (i * 184321) % 450000000 + 20480
    });
  }
  ui.createVirtualList(document.getElementById("demo-vlist"), {
    items: virtualItems,
    rowHeight: 36,
    renderRow: function (item) {
      return (
        '<span class="xui-t-micro xui-mono" style="width:52px;color:var(--text-3)">#' + item.id + "</span>" +
        '<span class="xui-truncate" style="flex:1;">' + item.name + "</span>" +
        '<span class="xui-t-micro xui-mono" style="color:var(--text-2)">' + i18n.formatBytes(item.size) + "</span>"
      );
    }
  });

  /* ---------- Interaction Primitives: Popover / Scrub / Hold / Combobox / Toast ---------- */
  var popoverBtn = document.getElementById("demo-popover");
  if (popoverBtn) {
    popoverBtn.addEventListener("click", function () {
      var p = ui.popover(popoverBtn, {
        side: "bottom",
        align: "start",
        width: 280,
        content:
          '<div class="xui-popover-title">' + i18n.t("sc.pop.title") + "</div>" +
          '<div class="xui-popover-body">' + i18n.t("sc.pop.body") + "</div>" +
          '<div class="xui-popover-foot">' +
          '<button type="button" class="xui-btn is-sm is-ghost" data-popover-close>' + i18n.t("sc.pop.got") + "</button>" +
          '<button type="button" class="xui-btn is-sm is-primary" data-popover-close>' + i18n.t("sc.pop.pin") + "</button>" +
          "</div>"
      });
      if (p) {
        p.element.querySelectorAll("[data-popover-close]").forEach(function (b) {
          b.addEventListener("click", function () { ui.closePopover(); });
        });
      }
    });
  }

  var scrubHost = document.getElementById("demo-scrub");
  if (scrubHost) {
    var scrubBox = document.getElementById("demo-scrub-box");
    var scrubVals = [0, 0, 0];
    scrubHost.addEventListener("xui:scrub", function (ev) {
      var idx = Array.prototype.indexOf.call(scrubHost.children, ev.target);
      if (idx < 0) return;
      scrubVals[idx] = ev.detail.value;
      scrubBox.style.transform =
        "translate(" + scrubVals[0] + "px," + scrubVals[1] + "px) rotate(" + scrubVals[2] + "deg)";
    });
  }

  var holdBtn = document.getElementById("demo-hold");
  if (holdBtn) {
    holdBtn.addEventListener("xui:hold", function () {
      ui.toast(i18n.getLocale() === "zh-CN" ? "已重置全部运行时覆盖" : "All runtime overrides reset", { type: "success" });
    });
  }

  var comboboxEl = document.getElementById("demo-combobox");
  if (comboboxEl) {
    comboboxEl.addEventListener("xui:combobox", function (ev) {
      ui.toast((i18n.getLocale() === "zh-CN" ? "已选择字体：" : "Font selected: ") + ev.detail.label, { type: "info" });
    });
  }

  document.querySelectorAll("[data-toast]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var type = btn.getAttribute("data-toast");
      var msgs = {
        success: i18n.getLocale() === "zh-CN" ? "主题偏好已保存并同步" : "Preferences saved & synced",
        warn: i18n.getLocale() === "zh-CN" ? "检测到未保存的更改" : "Unsaved changes detected",
        error: i18n.getLocale() === "zh-CN" ? "同步失败，请重试" : "Sync failed, please retry",
        info: i18n.getLocale() === "zh-CN" ? "正在后台重新索引…" : "Re-indexing in background..."
      };
      ui.toast(msgs[type] || type, { type: type });
    });
  });

  /* ---------- Gestures: Drag Sortable / Swipe to Dismiss / Color Picker ---------- */
  var sortableEl = document.getElementById("demo-sortable");
  if (sortableEl) {
    sortableEl.addEventListener("xui:sort", function (ev) {
      var label = ev.detail.value;
      ui.toast((i18n.getLocale() === "zh-CN" ? "排序更新：" : "Reordered: ") +
        label + " → #" + (ev.detail.to + 1), { type: "info" });
    });
  }

  var swipeWrap = document.getElementById("demo-swipe");
  if (swipeWrap) {
    var swipeHost = swipeWrap.parentNode;
    swipeHost.addEventListener("xui:swipe", function () {
      ui.toast((i18n.getLocale() === "zh-CN" ? "已移除：" : "Dismissed: ") + i18n.t("sc.swipe.row"), { type: "warn" });
      /* Rebuild a fresh row so the gesture can be replayed. */
      setTimeout(function () {
        var w = document.createElement("div");
        w.className = "xui-swipe-wrap";
        w.id = "demo-swipe";
        w.innerHTML =
          '<div class="xui-swipe-action"><span data-icon="trash"></span><span>' + i18n.t("sc.swipe.action") + "</span></div>" +
          '<div class="xui-swipe-item" data-xui-swipe><span data-icon="play"></span><span>' + i18n.t("sc.swipe.row") + "</span></div>";
        swipeHost.appendChild(w);
        hydrateIcons(w);
        ui.initSwipeables(swipeHost);
      }, 700);
    });
  }

  var cpBtn = document.getElementById("demo-colorpicker");
  if (cpBtn) {
    var cpChip = document.getElementById("demo-colorpicker-chip");
    cpChip.style.background = "#FF7A45";
    cpChip.setAttribute("data-value", "#FF7A45");
    cpBtn.addEventListener("click", function () {
      ui.colorPicker(cpBtn, {
        value: cpChip.getAttribute("data-value"),
        onChange: function (c) {
          cpChip.style.background = c.hex;
          cpChip.setAttribute("data-value", c.hex);
        }
      });
    });
  }

  /* ---------- View 2: Text Editor / IDE ---------- */
  var EDITOR_FILES = {
    "theme.ts": [
      '<span class="sc-tok-cm">// Orthogonal 5-axis desktop theme controller</span>',
      '<span class="sc-tok-kw">export interface</span> <span class="sc-tok-fn">XUIThemeConfig</span> {',
      '  mode: <span class="sc-tok-str">"dark"</span> | <span class="sc-tok-str">"light"</span> | <span class="sc-tok-str">"system"</span>;',
      '  skin: <span class="sc-tok-str">"amber"</span> | <span class="sc-tok-str">"jade"</span> | <span class="sc-tok-str">"azure"</span> | <span class="sc-tok-str">"violet"</span> | <span class="sc-tok-str">"crimson"</span> | <span class="sc-tok-str">"slate"</span>;',
      '  density: <span class="sc-tok-str">"compact"</span> | <span class="sc-tok-str">"default"</span> | <span class="sc-tok-str">"comfortable"</span>;',
      '}',
      '',
      '<span class="sc-tok-kw">export function</span> <span class="sc-tok-fn">applyWorkspaceTheme</span>(cfg: XUIThemeConfig) {',
      '  window.XUI.theme.<span class="sc-tok-fn">setMode</span>(cfg.mode);',
      '  window.XUI.theme.<span class="sc-tok-fn">setSkin</span>(cfg.skin);',
      '  window.XUI.theme.<span class="sc-tok-fn">setDensity</span>(cfg.density);',
      '  <span class="sc-tok-kw">return</span> { synced: <span class="sc-tok-num">true</span>, channel: <span class="sc-tok-str">"xui-sync"</span> };',
      '}'
    ],
    "buffer.rs": [
      '<span class="sc-tok-cm">// Rope-based UTF-8 text buffer for high-density desktop editor</span>',
      '<span class="sc-tok-kw">pub struct</span> <span class="sc-tok-fn">TextBuffer</span> {',
      '    lines: Vec&lt;String&gt;,',
      '    dirty: <span class="sc-tok-kw">bool</span>,',
      '}',
      '',
      '<span class="sc-tok-kw">impl</span> <span class="sc-tok-fn">TextBuffer</span> {',
      '    <span class="sc-tok-kw">pub fn</span> <span class="sc-tok-fn">line_count</span>(&amp;self) -&gt; usize {',
      '        self.lines.<span class="sc-tok-fn">len</span>()',
      '    }',
      '}'
    ],
    "README.md": [
      '<span class="sc-tok-kw"># Xiaochengxu Editor</span>',
      '',
      'Powered by <span class="sc-tok-str">@xiaochengxu-dev/ui</span> design tokens &amp; resizable split panes.',
      '- Supports <span class="sc-tok-str">compact</span> density for dense IDE layouts',
      '- Built-in <span class="sc-tok-str">Ctrl+K</span> command palette &amp; virtualized file lists'
    ]
  };

  function renderEditorFile(name) {
    var lines = EDITOR_FILES[name] || [];
    document.getElementById("editor-code").innerHTML = lines.map(function (html, idx) {
      return (
        '<div class="sc-code-line' + (idx === 7 ? " is-current" : "") + '">' +
        '<span class="sc-code-ln">' + (idx + 1) + "</span>" +
        "<span>" + (html || "&nbsp;") + "</span></div>"
      );
    }).join("");
    document.querySelectorAll("[data-editor-file]").forEach(function (el) {
      el.classList.toggle("is-active", el.getAttribute("data-editor-file") === name);
    });
  }

  document.querySelectorAll("[data-editor-file]").forEach(function (el) {
    el.addEventListener("click", function () {
      renderEditorFile(el.getAttribute("data-editor-file"));
    });
  });
  renderEditorFile("theme.ts");

  /* ---------- View 3: Video Editor / NLE ---------- */
  var nleSec = 12.5;
  var nlePlaying = false;
  var nleTimer = null;

  function updateNleHead() {
    var pct = Math.max(0, Math.min(100, (nleSec / 35) * 100));
    var tc = i18n.formatTimecode(nleSec, 30);
    document.getElementById("nle-tc-bar").textContent = tc;
    document.getElementById("nle-tc-main").textContent = tc;
    document.querySelectorAll("[data-nle-head]").forEach(function (h) {
      h.style.left = pct + "%";
    });
  }

  document.getElementById("nle-play").addEventListener("click", function () {
    nlePlaying = !nlePlaying;
    if (nlePlaying) {
      nleTimer = setInterval(function () {
        nleSec = (nleSec + 0.1) % 35;
        updateNleHead();
      }, 100);
    } else {
      clearInterval(nleTimer);
    }
  });

  document.getElementById("nle-timeline").addEventListener("click", function (ev) {
    var lane = ev.target.closest(".xui-timeline-lane");
    if (!lane) return;
    var rect = lane.getBoundingClientRect();
    var ratio = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
    nleSec = ratio * 35;
    updateNleHead();
  });

  document.getElementById("nle-scale").addEventListener("input", function (ev) {
    document.getElementById("nle-scale-v").textContent = ev.target.value + "%";
  });
  document.getElementById("nle-opacity").addEventListener("input", function (ev) {
    document.getElementById("nle-opacity-v").textContent = ev.target.value + "%";
  });
  document.getElementById("nle-export").addEventListener("click", function () {
    ui.toast("Rendering ProRes 422 · 4K 30fps...", { type: "info" });
  });
  updateNleHead();

  /* ---------- View 4: Chat / IM ---------- */
  var CHANNELS = [
    { id: "design-system", unread: 2, tone: 0, msgs: [
      { who: "Lin", tone: 1, time: "10:14", text: "白天模式的对比度刚刚全部通过 WCAG AA 校验了！", self: false },
      { who: "You", tone: 0, time: "10:15", text: "太棒了，换皮和自定义主色也能实时跨窗口同步。", self: true },
      { who: "Kai", tone: 2, time: "10:16", text: "视频编辑器那边切到 compact + slate 皮肤非常干净，不干扰监看画面。", self: false }
    ]},
    { id: "video-engine", unread: 1, tone: 3, msgs: [
      { who: "Mina", tone: 4, time: "09:42", text: "WebGPU timeline scrubber is running at 120fps on 4K proxies.", self: false },
      { who: "You", tone: 0, time: "09:45", text: "Let's bind the timecode readout to XUI.i18n.formatTimecode.", self: true }
    ]},
    { id: "cloud-sync", unread: 0, tone: 5, msgs: [
      { who: "Bot", tone: 5, time: "08:30", text: "Nightly backup completed: 142.6 GB verified with zero checksum mismatches.", self: false }
    ]}
  ];
  var activeChannel = CHANNELS[0];

  function renderChatChannels() {
    var list = document.getElementById("chat-channels");
    list.innerHTML = "";
    CHANNELS.forEach(function (ch) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "sc-chat-item" + (ch === activeChannel ? " is-active" : "");
      b.innerHTML =
        '<span class="xui-avatar is-sm" data-tone="' + ch.tone + '">#<span class="xui-avatar-status"></span></span>' +
        '<span class="xui-t-small xui-truncate" style="flex:1;">' + ch.id + "</span>" +
        (ch.unread ? '<span class="xui-badge is-accent">' + ch.unread + "</span>" : "");
      b.addEventListener("click", function () {
        activeChannel = ch;
        ch.unread = 0;
        renderChatChannels();
        renderChatMessages();
      });
      list.appendChild(b);
    });
  }

  function renderChatMessages() {
    document.getElementById("chat-room-title").textContent = activeChannel.id;
    var stream = document.getElementById("chat-stream");
    stream.innerHTML = activeChannel.msgs.map(function (m) {
      return (
        '<div class="xui-chat-msg' + (m.self ? " is-self" : "") + '">' +
        '<span class="xui-avatar is-sm" data-tone="' + m.tone + '">' + m.who.charAt(0) + "</span>" +
        "<div>" +
        '<div class="xui-chat-meta"><strong>' + m.who + "</strong><span>" + m.time + "</span></div>" +
        '<div class="xui-chat-bubble">' + m.text + "</div>" +
        "</div></div>"
      );
    }).join("");
    stream.scrollTop = stream.scrollHeight;
  }

  document.getElementById("chat-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var inp = document.getElementById("chat-input");
    var val = inp.value.trim();
    if (!val) return;
    var now = new Date();
    var hh = String(now.getHours()).padStart(2, "0");
    var mm = String(now.getMinutes()).padStart(2, "0");
    activeChannel.msgs.push({ who: "You", tone: 0, time: hh + ":" + mm, text: val, self: true });
    inp.value = "";
    renderChatMessages();
  });

  document.getElementById("chat-thread-btn").addEventListener("click", function () {
    ui.drawer({
      title: "#" + activeChannel.id,
      body: '<div class="xui-stack"><div class="xui-badge is-success">End-to-end encrypted</div><p class="xui-t-caption">Shared XUI drawer pattern works seamlessly for Chat threads, Drive previews, and Editor inspections.</p></div>'
    });
  });

  renderChatChannels();
  renderChatMessages();

  /* ---------- View 5: Cloud Drive ---------- */
  var DRIVE_FILES = [
    { name: "Floating_Islands_4K.mov", type: "Video", icon: "film", tone: 1, size: 1842900120, modified: "2026-12-01 09:20" },
    { name: "XUI_Design_Tokens_v1.json", type: "JSON", icon: "code", tone: 0, size: 18432, modified: "2026-12-01 08:55" },
    { name: "Studio_Brand_Guidelines.pdf", type: "Document", icon: "fileText", tone: 2, size: 6291456, modified: "2026-11-30 18:10" },
    { name: "Ambient_Soundtrack_Master.flac", type: "Audio", icon: "waveform", tone: 4, size: 86421504, modified: "2026-11-29 21:05" },
    { name: "Terrain_Heightmap_8K.png", type: "Image", icon: "image", tone: 5, size: 42819012, modified: "2026-11-28 14:40" }
  ];

  function openDriveFileMenu(file, x, y) {
    ui.menu([
      { labelOnly: file.name },
      { label: i18n.t("xui.action.copy"), icon: "copy", onClick: function () { ui.toast("Copied link: " + file.name); } },
      { label: i18n.t("xui.action.rename"), icon: "edit", onClick: function () { ui.toast("Rename: " + file.name, { type: "info" }); } },
      { separator: true },
      { label: i18n.t("xui.action.delete"), icon: "trash", danger: true, onClick: function () { ui.toast("Moved to Trash: " + file.name, { type: "warn" }); } }
    ], x, y);
  }

  function renderDrive() {
    var tbody = document.getElementById("drive-tbody");
    var grid = document.getElementById("drive-grid-wrap");
    tbody.innerHTML = "";
    grid.innerHTML = "";

    DRIVE_FILES.forEach(function (f) {
      var tr = document.createElement("tr");
      tr.innerHTML =
        '<td><div class="xui-row">' + icons.svg(f.icon, 16) + '<span class="xui-truncate">' + f.name + "</span></div></td>" +
        '<td><span class="xui-badge">' + f.type + "</span></td>" +
        '<td class="xui-mono xui-t-caption">' + i18n.formatBytes(f.size) + "</td>" +
        '<td class="xui-mono xui-t-caption" style="color:var(--text-2)">' + f.modified + "</td>" +
        '<td><button type="button" class="xui-icon-btn is-sm" data-more>' + icons.svg("more", 15) + "</button></td>";
      tr.addEventListener("contextmenu", function (ev) {
        ev.preventDefault();
        openDriveFileMenu(f, ev.clientX, ev.clientY);
      });
      tr.querySelector("[data-more]").addEventListener("click", function (ev) {
        var r = ev.currentTarget.getBoundingClientRect();
        openDriveFileMenu(f, r.left - 140, r.bottom + 4);
      });
      tbody.appendChild(tr);

      var card = document.createElement("div");
      card.className = "sc-drive-card";
      card.innerHTML =
        '<div class="sc-drive-thumb" style="background:var(--tone-grad-' + f.tone + ')">' + icons.svg(f.icon, 28) + "</div>" +
        '<div class="xui-t-small xui-truncate">' + f.name + "</div>" +
        '<div class="xui-row" style="justify-content:space-between;"><span class="xui-badge">' + f.type + '</span><span class="xui-t-micro xui-mono">' + i18n.formatBytes(f.size) + "</span></div>";
      card.addEventListener("contextmenu", function (ev) {
        ev.preventDefault();
        openDriveFileMenu(f, ev.clientX, ev.clientY);
      });
      grid.appendChild(card);
    });
  }

  document.querySelectorAll("[data-drive-mode]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var mode = btn.getAttribute("data-drive-mode");
      document.querySelectorAll("[data-drive-mode]").forEach(function (b) { b.classList.toggle("is-active", b === btn); });
      document.getElementById("drive-table-wrap").style.display = mode === "table" ? "" : "none";
      document.getElementById("drive-grid-wrap").style.display = mode === "grid" ? "grid" : "none";
    });
  });

  document.getElementById("drive-upload").addEventListener("click", function () {
    ui.toast(i18n.getLocale() === "zh-CN" ? "正在上传 3 个文件（71%）…" : "Uploading 3 files (71%)...", { type: "info" });
  });

  renderDrive();

  /* ---------- Command Palette (Ctrl+K) & Global Shortcuts ---------- */
  function openShowcasePalette() {
    ui.commandPalette({
      commands: [
        { label: i18n.t("xui.theme.dark") + " / " + i18n.t("xui.theme.light"), group: "Theme", icon: "sun", shortcut: "T", action: function () { theme.toggleMode(); } },
        { label: "Cycle Accent Skin", group: "Theme", icon: "palette", shortcut: "S", action: function () { theme.cycleSkin(); } },
        { label: "Density: Compact (IDE / NLE)", group: "Density", icon: "sliders", action: function () { theme.setDensity("compact"); } },
        { label: "Density: Default", group: "Density", icon: "sliders", action: function () { theme.setDensity("default"); } },
        { label: "Density: Comfortable", group: "Density", icon: "sliders", action: function () { theme.setDensity("comfortable"); } },
        { label: "Switch Language (中文 / EN)", group: "i18n", icon: "globe", action: function () { i18n.toggleLocale(); } },
        { label: i18n.t("sc.nav.kit"), group: "View", icon: "layers", action: function () { switchView("kit"); } },
        { label: i18n.t("sc.nav.editor"), group: "View", icon: "code", action: function () { switchView("editor"); } },
        { label: i18n.t("sc.nav.video"), group: "View", icon: "film", action: function () { switchView("video"); } },
        { label: i18n.t("sc.nav.chat"), group: "View", icon: "message", action: function () { switchView("chat"); } },
        { label: i18n.t("sc.nav.drive"), group: "View", icon: "cloud", action: function () { switchView("drive"); } }
      ]
    });
  }

  document.getElementById("btn-cmdk").addEventListener("click", openShowcasePalette);
  document.addEventListener("keydown", function (ev) {
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "k") {
      ev.preventDefault();
      openShowcasePalette();
    }
  });

  /* Initial Render */
  renderTopControls();
  renderTokenRamp();

  /* ---------- Build-id Badge & Auto-Refresh ----------
   * 页头的构建号由发布脚本注入（取 build.json 的 buildId）；
   * XUI.build.watch 轮询 /build.json，发现发布端换了版本就提示并自动刷新。
   * 本地 `npm run serve` 下是 dev-<hash>，改文件即刷新（间隔也更短）。 */
  var buildBadge = document.getElementById("status-build");
  if (buildBadge && XUI.build) {
    buildBadge.textContent = XUI.build.label;
    buildBadge.title = XUI.build.isDev ? "dev build（未注入 commit）" : XUI.build.id;
  }
  if (XUI.build) {
    XUI.build.watch({
      onInfo: function (info) {
        if (!buildBadge || !info) return;
        var who = info.commitShort ? " · " + info.commitShort : "";
        buildBadge.title = (info.buildId || XUI.build.id) + who;
      }
    });
  }
})();
