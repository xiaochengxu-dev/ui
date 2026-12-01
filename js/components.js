/* ==========================================================================
 * XUI Interactive Component Behaviors — Zero Dependencies
 *
 * Includes:
 *   - Toast notifications (success/warn/error/info + action button)
 *   - Dialog & Confirm (focus trap, Esc close, focus restore)
 *   - Drawer (left/right slide panel)
 *   - Context / Dropdown Menu (viewport clamped, keyboard navigable)
 *   - Command Palette (Ctrl+K / Cmd+K fuzzy search)
 *   - Tabs, TreeView, Resizable SplitPanes, VirtualList (overscan ±10)
 * ========================================================================== */
(function (root) {
  "use strict";

  var XUI = (root.XUI = root.XUI || {});

  function t(key) {
    return XUI.i18n ? XUI.i18n.t(key) : key;
  }

  function icon(name, size) {
    return XUI.icons ? XUI.icons.svg(name, size) : "";
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function getFocusables(container) {
    return Array.prototype.slice.call(
      container.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    ).filter(function (node) {
      return node.offsetParent !== null || node === document.activeElement;
    });
  }

  /* ---------- Shared Motion Helpers ----------
   * Overlays stay mounted while their leave transition plays, so exits are
   * interruptible and never snap. Timings are read from computed style, which
   * means data-motion="reduced" (0.01ms) collapses to a near-instant teardown.
   */
  function maxTime(list) {
    if (!list) return 0;
    return String(list).split(",").reduce(function (max, part) {
      var v = parseFloat(part);
      if (isNaN(v)) return max;
      return Math.max(max, /ms\s*$/.test(part.trim()) ? v : v * 1000);
    }, 0);
  }

  /* Run `done` once the node's leave transition settles (transitionend or a timed fallback). */
  function afterTransition(node, done) {
    var cs = window.getComputedStyle(node);
    var total = Math.max(maxTime(cs.transitionDuration), maxTime(cs.transitionDelay));
    var settled = false;
    var timer = null;
    function finish() {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      node.removeEventListener("transitionend", onEnd);
      done();
    }
    function onEnd(ev) { if (ev.target === node) finish(); }
    node.addEventListener("transitionend", onEnd);
    timer = setTimeout(finish, total + 48);
    return {
      cancel: function () {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        node.removeEventListener("transitionend", onEnd);
      }
    };
  }

  /* ========================================================================
   * 1. Toast
   * ======================================================================== */
  var toastStack = null;

  function ensureToastStack() {
    if (!toastStack || !toastStack.parentNode) {
      toastStack = el("div", "xui-toast-stack");
      toastStack.setAttribute("aria-live", "polite");
      document.body.appendChild(toastStack);
    }
    return toastStack;
  }

  function toast(message, opts) {
    var o = opts || {};
    var stack = ensureToastStack();
    var node = el("div", "xui-toast" + (o.type ? " is-" + o.type : ""));
    node.setAttribute("role", "status");
    node.appendChild(el("span", "xui-toast-msg", message));

    var duration = o.duration || 3200;
    var closed = false;
    var timer = null;

    function dismiss() {
      if (closed) return;
      closed = true;
      if (timer) clearTimeout(timer);
      node.classList.add("is-leaving");
      setTimeout(function () {
        if (node.parentNode) node.parentNode.removeChild(node);
      }, maxTime(window.getComputedStyle(node).animationDuration) + 48);
    }

    function arm(delay) {
      if (timer) clearTimeout(timer);
      timer = setTimeout(dismiss, delay);
    }

    if (o.actionLabel && typeof o.onAction === "function") {
      var btn = el("button", "xui-btn is-sm is-ghost", o.actionLabel);
      btn.type = "button";
      btn.addEventListener("click", function () {
        o.onAction();
        dismiss();
      });
      node.appendChild(btn);
    }

    /* Pause the countdown while the pointer rests on the toast so it can be read. */
    node.addEventListener("mouseenter", function () {
      if (timer) { clearTimeout(timer); timer = null; }
    });
    node.addEventListener("mouseleave", function () {
      if (!closed && !timer) arm(duration);
    });

    arm(duration);
    stack.appendChild(node);
    return { dismiss: dismiss };
  }

  /* ========================================================================
   * 2. Dialog & Confirm (with focus trap & focus restore)
   * ======================================================================== */
  var activeDialog = null;
  var dialogExit = null;

  function closeDialog(immediate) {
    if (!activeDialog) return;
    var state = activeDialog;
    activeDialog = null;
    document.removeEventListener("keydown", state.onKeydown);

    var backdrop = state.backdrop;
    backdrop.classList.remove("is-open");

    function teardown() {
      if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
      if (dialogExit && dialogExit.node === backdrop) dialogExit = null;
    }

    // A pending leave is superseded: cancel it so we never remove a live backdrop.
    if (dialogExit) { dialogExit.cancel(); dialogExit = null; }
    if (immediate === true) {
      teardown();
    } else {
      var handle = afterTransition(backdrop, teardown);
      dialogExit = { node: backdrop, cancel: handle.cancel };
    }

    if (state.lastFocused && typeof state.lastFocused.focus === "function") {
      try { state.lastFocused.focus(); } catch (e) { /* ignore */ }
    }
    if (typeof state.onClose === "function") state.onClose();
  }

  function dialog(opts) {
    closeDialog(true);
    var o = opts || {};
    var lastFocused = document.activeElement;

    var backdrop = el("div", "xui-dialog-backdrop");
    var box = el("div", "xui-dialog" + (o.size === "lg" ? " is-lg" : ""));
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");

    var head = el("div", "xui-dialog-head");
    var title = el("h3", "xui-dialog-title", o.title || "");
    head.appendChild(title);

    if (o.dismissible !== false) {
      var closeBtn = el("button", "xui-icon-btn is-sm");
      closeBtn.type = "button";
      closeBtn.setAttribute("aria-label", t("xui.action.close"));
      closeBtn.innerHTML = icon("close", 16);
      closeBtn.addEventListener("click", closeDialog);
      head.appendChild(closeBtn);
    }

    var body = el("div", "xui-dialog-body");
    if (typeof o.body === "string") body.innerHTML = o.body;
    else if (o.body instanceof HTMLElement) body.appendChild(o.body);

    box.appendChild(head);
    box.appendChild(body);

    if (Array.isArray(o.actions) && o.actions.length) {
      var foot = el("div", "xui-dialog-foot");
      o.actions.forEach(function (act) {
        var b = el("button", "xui-btn" + (act.variant ? " is-" + act.variant : ""), act.label);
        b.type = "button";
        b.addEventListener("click", function () {
          var res = typeof act.onClick === "function" ? act.onClick() : true;
          if (res !== false) closeDialog();
        });
        foot.appendChild(b);
      });
      box.appendChild(foot);
    }

    backdrop.appendChild(box);
    backdrop.addEventListener("click", function (ev) {
      if (ev.target === backdrop && o.dismissible !== false) closeDialog();
    });

    function onKeydown(ev) {
      if (ev.key === "Escape" && o.dismissible !== false) {
        ev.preventDefault();
        closeDialog();
        return;
      }
      if (ev.key === "Tab") {
        var list = getFocusables(box);
        if (!list.length) return;
        var first = list[0], last = list[list.length - 1];
        if (ev.shiftKey && document.activeElement === first) {
          ev.preventDefault();
          last.focus();
        } else if (!ev.shiftKey && document.activeElement === last) {
          ev.preventDefault();
          first.focus();
        }
      }
    }

    document.body.appendChild(backdrop);
    document.addEventListener("keydown", onKeydown);
    activeDialog = { backdrop: backdrop, lastFocused: lastFocused, onKeydown: onKeydown, onClose: o.onClose };

    // Commit the pre-open style before flipping .is-open so the enter transition plays.
    void backdrop.offsetWidth;
    backdrop.classList.add("is-open");

    var focusList = getFocusables(box);
    if (focusList.length) focusList[0].focus();
    else { box.setAttribute("tabindex", "-1"); box.focus(); }

    return { close: closeDialog, element: box };
  }

  function confirm(opts) {
    var o = opts || {};
    return new Promise(function (resolve) {
      var resolved = false;
      function done(val) {
        if (resolved) return;
        resolved = true;
        resolve(val);
      }
      dialog({
        title: o.title || t("xui.action.confirm"),
        body: '<p style="margin:0;color:var(--text-2);line-height:1.55">' + (o.message || "") + "</p>",
        onClose: function () { done(false); },
        actions: [
          { label: o.cancelLabel || t("xui.action.cancel"), variant: "ghost", onClick: function () { done(false); } },
          { label: o.confirmLabel || t("xui.action.confirm"), variant: o.danger ? "danger" : "primary", onClick: function () { done(true); } }
        ]
      });
    });
  }

  /* ========================================================================
   * 3. Drawer
   * ======================================================================== */
  var activeDrawer = null;
  var drawerExit = null;

  function closeDrawer(immediate) {
    if (!activeDrawer) return;
    var state = activeDrawer;
    activeDrawer = null;
    document.removeEventListener("keydown", state.onKeydown);

    var backdrop = state.backdrop;
    var panel = state.panel;
    backdrop.classList.remove("is-open");
    panel.classList.remove("is-open");

    function teardown() {
      if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
      if (panel.parentNode) panel.parentNode.removeChild(panel);
      if (drawerExit && drawerExit.panel === panel) drawerExit = null;
    }

    if (drawerExit) { drawerExit.cancel(); drawerExit = null; }
    if (immediate === true) {
      teardown();
    } else {
      // The panel carries the slide transition, so it decides when teardown is safe.
      var handle = afterTransition(panel, teardown);
      drawerExit = { panel: panel, cancel: handle.cancel };
    }

    if (typeof state.onClose === "function") state.onClose();
  }

  function drawer(opts) {
    closeDrawer(true);
    var o = opts || {};
    var backdrop = el("div", "xui-drawer-backdrop");
    var panel = el("aside", "xui-drawer");
    if (o.side === "left") panel.setAttribute("data-side", "left");
    if (o.width) panel.style.width = typeof o.width === "number" ? o.width + "px" : o.width;

    var head = el("div", "xui-drawer-head");
    head.appendChild(el("strong", "xui-t-small", o.title || ""));
    var closeBtn = el("button", "xui-icon-btn is-sm");
    closeBtn.type = "button";
    closeBtn.innerHTML = icon("close", 16);
    closeBtn.addEventListener("click", closeDrawer);
    head.appendChild(closeBtn);

    var body = el("div", "xui-drawer-body");
    if (typeof o.body === "string") body.innerHTML = o.body;
    else if (o.body instanceof HTMLElement) body.appendChild(o.body);

    panel.appendChild(head);
    panel.appendChild(body);
    backdrop.addEventListener("click", closeDrawer);

    function onKeydown(ev) {
      if (ev.key === "Escape") closeDrawer();
    }

    document.body.appendChild(backdrop);
    document.body.appendChild(panel);
    document.addEventListener("keydown", onKeydown);

    // Commit the off-screen state before sliding in so the enter transition plays.
    void panel.offsetWidth;
    backdrop.classList.add("is-open");
    panel.classList.add("is-open");

    activeDrawer = { backdrop: backdrop, panel: panel, onKeydown: onKeydown, onClose: o.onClose };
    return { close: closeDrawer, element: panel };
  }

  /* ========================================================================
   * 4. Context / Dropdown Menu
   * ======================================================================== */
  var menuEl = null;
  var menuExit = null;
  var menuState = { items: [], focusIdx: -1, onClose: null };

  function closeMenu(immediate) {
    if (!menuEl) return;
    var node = menuEl;
    node.classList.remove("is-open");
    menuState.items = [];
    menuState.focusIdx = -1;
    document.removeEventListener("mousedown", onMenuOutside, true);
    document.removeEventListener("keydown", onMenuKeydown, true);

    if (menuExit) { menuExit.cancel(); menuExit = null; }
    if (immediate === true) {
      node.innerHTML = "";
    } else {
      var handle = afterTransition(node, function () {
        node.innerHTML = "";
        if (menuExit && menuExit.node === node) menuExit = null;
      });
      menuExit = { node: node, cancel: handle.cancel };
    }

    if (typeof menuState.onClose === "function") {
      var cb = menuState.onClose;
      menuState.onClose = null;
      cb();
    }
  }

  function onMenuOutside(ev) {
    if (menuEl && !menuEl.contains(ev.target)) closeMenu();
  }

  function onMenuKeydown(ev) {
    if (ev.key === "Escape") { ev.preventDefault(); closeMenu(); return; }
    if (!menuState.items.length) return;
    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
      ev.preventDefault();
      var dir = ev.key === "ArrowDown" ? 1 : -1;
      menuState.focusIdx = (menuState.focusIdx + dir + menuState.items.length) % menuState.items.length;
      menuState.items.forEach(function (btn, idx) {
        btn.classList.toggle("is-focused", idx === menuState.focusIdx);
      });
      menuState.items[menuState.focusIdx].focus();
    }
  }

  function menu(items, x, y, onClose) {
    closeMenu(true);
    if (!menuEl) {
      menuEl = el("div", "xui-menu");
      menuEl.setAttribute("role", "menu");
      document.body.appendChild(menuEl);
    }

    menuState.items = [];
    menuState.focusIdx = -1;
    menuState.onClose = onClose || null;

    (items || []).forEach(function (item) {
      if (item.separator) {
        menuEl.appendChild(el("div", "xui-menu-sep"));
        return;
      }
      if (item.labelOnly) {
        menuEl.appendChild(el("div", "xui-menu-label", item.labelOnly));
        return;
      }
      var btn = el(
        "button",
        "xui-menu-item" + (item.danger ? " is-danger" : "") + (item.active ? " is-active" : "")
      );
      btn.type = "button";
      btn.setAttribute("role", "menuitem");
      if (item.disabled) btn.disabled = true;

      var left = el("span", "xui-row");
      if (item.icon) {
        var ic = el("span");
        ic.innerHTML = icon(item.icon, 14);
        left.appendChild(ic);
      }
      left.appendChild(el("span", "", item.label || ""));
      btn.appendChild(left);

      if (item.shortcut) {
        btn.appendChild(el("kbd", "xui-kbd", item.shortcut));
      }

      btn.addEventListener("click", function () {
        closeMenu();
        if (typeof item.onClick === "function") item.onClick();
      });
      menuEl.appendChild(btn);
      if (!item.disabled) menuState.items.push(btn);
    });

    // Measure with offset* (transform-free) and clamp to the viewport, then anchor
    // transform-origin to the edge the menu grew from so it expands out of its trigger.
    var w = menuEl.offsetWidth;
    var h = menuEl.offsetHeight;
    var leftPos = Math.min(x, window.innerWidth - w - 10);
    var topPos = Math.min(y, window.innerHeight - h - 10);
    menuEl.style.transformOrigin = (y + h + 10 > window.innerHeight ? "bottom left" : "top left");
    menuEl.style.left = Math.max(8, leftPos) + "px";
    menuEl.style.top = Math.max(8, topPos) + "px";

    // offsetWidth above forced a style flush, so the pre-open state is committed.
    menuEl.classList.add("is-open");

    setTimeout(function () {
      document.addEventListener("mousedown", onMenuOutside, true);
      document.addEventListener("keydown", onMenuKeydown, true);
    }, 0);

    return { close: closeMenu };
  }

  /* ========================================================================
   * 5. Command Palette (Ctrl+K / Cmd+K)
   * ======================================================================== */
  var activeCmdk = null;
  var cmdkExit = null;

  function closeCommandPalette(immediate) {
    if (!activeCmdk) return;
    var s = activeCmdk;
    activeCmdk = null;
    var backdrop = s.backdrop;
    backdrop.classList.remove("is-open");

    function teardown() {
      if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
      if (cmdkExit && cmdkExit.node === backdrop) cmdkExit = null;
      if (s.lastFocused && typeof s.lastFocused.focus === "function") {
        try { s.lastFocused.focus(); } catch (e) { /* ignore */ }
      }
    }

    if (cmdkExit) { cmdkExit.cancel(); cmdkExit = null; }
    if (immediate === true) {
      teardown();
    } else {
      var handle = afterTransition(backdrop, teardown);
      cmdkExit = { node: backdrop, cancel: handle.cancel };
    }
  }

  function commandPalette(opts) {
    closeCommandPalette(true);
    var o = opts || {};
    var commands = Array.isArray(o.commands) ? o.commands : [];
    var lastFocused = document.activeElement;
    var selectedIdx = 0;
    var filtered = commands.slice();

    var backdrop = el("div", "xui-cmdk-backdrop");
    var box = el("div", "xui-cmdk");
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");

    var inputRow = el("div", "xui-cmdk-input-row");
    var searchIc = el("span", "xui-t-caption");
    searchIc.innerHTML = icon("search", 16);
    var input = el("input", "xui-cmdk-input");
    input.type = "text";
    input.placeholder = o.placeholder || t("xui.cmdk.placeholder");
    var escKbd = el("kbd", "xui-kbd", "Esc");
    inputRow.appendChild(searchIc);
    inputRow.appendChild(input);
    inputRow.appendChild(escKbd);

    var list = el("div", "xui-cmdk-list");
    var foot = el("div", "xui-cmdk-foot");
    foot.appendChild(el("span", "", t("xui.cmdk.hint")));
    foot.appendChild(el("span", "xui-nums", commands.length + " cmds"));

    box.appendChild(inputRow);
    box.appendChild(list);
    box.appendChild(foot);
    backdrop.appendChild(box);

    function renderList() {
      list.innerHTML = "";
      if (!filtered.length) {
        var empty = el("div", "xui-t-caption", t("xui.cmdk.empty"));
        empty.style.padding = "20px";
        empty.style.textAlign = "center";
        list.appendChild(empty);
        return;
      }
      if (selectedIdx >= filtered.length) selectedIdx = 0;
      filtered.forEach(function (cmd, idx) {
        var item = el("button", "xui-cmdk-item" + (idx === selectedIdx ? " is-selected" : ""));
        item.type = "button";
        var left = el("span", "xui-row");
        if (cmd.icon) {
          var ic = el("span");
          ic.innerHTML = icon(cmd.icon, 15);
          left.appendChild(ic);
        }
        left.appendChild(el("span", "", cmd.label));
        if (cmd.group) left.appendChild(el("span", "xui-badge", cmd.group));
        item.appendChild(left);
        if (cmd.shortcut) item.appendChild(el("kbd", "xui-kbd", cmd.shortcut));

        item.addEventListener("mouseenter", function () {
          selectedIdx = idx;
          list.querySelectorAll(".xui-cmdk-item").forEach(function (n, i) {
            n.classList.toggle("is-selected", i === selectedIdx);
          });
        });
        item.addEventListener("click", function () {
          closeCommandPalette();
          if (typeof cmd.action === "function") cmd.action();
        });
        list.appendChild(item);
      });
    }

    input.addEventListener("input", function () {
      var q = input.value.trim().toLowerCase();
      filtered = !q ? commands.slice() : commands.filter(function (c) {
        return (
          (c.label && c.label.toLowerCase().indexOf(q) >= 0) ||
          (c.group && c.group.toLowerCase().indexOf(q) >= 0) ||
          (c.keywords && c.keywords.toLowerCase().indexOf(q) >= 0)
        );
      });
      selectedIdx = 0;
      renderList();
    });

    input.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") { ev.preventDefault(); closeCommandPalette(); }
      else if (ev.key === "ArrowDown" && filtered.length) {
        ev.preventDefault();
        selectedIdx = (selectedIdx + 1) % filtered.length;
        renderList();
      } else if (ev.key === "ArrowUp" && filtered.length) {
        ev.preventDefault();
        selectedIdx = (selectedIdx - 1 + filtered.length) % filtered.length;
        renderList();
      } else if (ev.key === "Enter" && filtered[selectedIdx]) {
        ev.preventDefault();
        var cmd = filtered[selectedIdx];
        closeCommandPalette();
        if (typeof cmd.action === "function") cmd.action();
      }
    });

    backdrop.addEventListener("click", function (ev) {
      if (ev.target === backdrop) closeCommandPalette();
    });

    document.body.appendChild(backdrop);
    activeCmdk = { backdrop: backdrop, lastFocused: lastFocused };
    renderList();

    // Commit the pre-open style before flipping .is-open so the enter transition plays.
    void backdrop.offsetWidth;
    backdrop.classList.add("is-open");
    input.focus();

    return { close: closeCommandPalette };
  }

  /* ========================================================================
   * 6. Declarative Tabs & Trees
   * ======================================================================== */
  function initTabs(scope) {
    (scope || document).querySelectorAll("[data-xui-tabs]").forEach(function (group) {
      if (group._xuiBound) return;
      group._xuiBound = true;
      var tabs = group.querySelectorAll("[data-tab]");
      var panels = group.querySelectorAll("[data-tab-panel]");
      tabs.forEach(function (btn) {
        btn.addEventListener("click", function () {
          var target = btn.getAttribute("data-tab");
          tabs.forEach(function (b) {
            var on = b === btn;
            b.classList.toggle("is-active", on);
            b.setAttribute("aria-selected", on ? "true" : "false");
          });
          panels.forEach(function (p) {
            p.classList.toggle("is-active", p.getAttribute("data-tab-panel") === target);
          });
        });
      });
    });
  }

  function initTrees(scope) {
    (scope || document).querySelectorAll(".xui-tree").forEach(function (tree) {
      if (tree._xuiBound) return;
      tree._xuiBound = true;

      /* Give each children box a single clipped inner track so the CSS can animate
       * grid-template-rows 0fr -> 1fr instead of snapping display:none. */
      tree.querySelectorAll(".xui-tree-children").forEach(function (box) {
        if (box.querySelector(":scope > .xui-tree-children-inner")) return;
        var inner = el("div", "xui-tree-children-inner");
        while (box.firstChild) inner.appendChild(box.firstChild);
        box.appendChild(inner);
      });

      tree.addEventListener("click", function (ev) {
        var row = ev.target.closest(".xui-tree-row");
        if (!row) return;
        var next = row.nextElementSibling;
        if (next && next.classList.contains("xui-tree-children")) {
          var open = !next.classList.contains("is-open");
          next.classList.toggle("is-open", open);
          row.setAttribute("aria-expanded", open ? "true" : "false");
        }
        tree.querySelectorAll(".xui-tree-row").forEach(function (r) {
          r.classList.toggle("is-active", r === row);
        });
      });
    });
  }

  /* ========================================================================
   * 7. Sliding Indicators (Segmented Control pill / Tabs underline)
   *    FLIP-style: one absolutely positioned node per host, moved with
   *    transform + width only. Self-heals when consumers rebuild innerHTML.
   * ======================================================================== */
  function initIndicators(scope) {
    (scope || document).querySelectorAll(".xui-seg, .xui-tabs-list").forEach(function (host) {
      if (host._xuiIndBound) return;
      host._xuiIndBound = true;

      var isSeg = host.classList.contains("xui-seg");
      var activeSel = isSeg ? ".xui-seg-item.is-active" : ".xui-tab.is-active";
      var indicator = el("span", isSeg ? "xui-seg-indicator" : "xui-tab-indicator");
      indicator.setAttribute("aria-hidden", "true");
      host.insertBefore(indicator, host.firstChild);
      host.setAttribute("data-xui-indicator", "");

      function place(immediate) {
        if (!indicator.isConnected) host.insertBefore(indicator, host.firstChild);
        var active = host.querySelector(activeSel);
        var ar = active ? active.getBoundingClientRect() : null;
        if (!ar || !ar.width) {
          indicator.style.opacity = "0";
          return;
        }
        var hr = host.getBoundingClientRect();
        var scrollX = host.scrollLeft || 0;
        var x, y, w, h;

        if (isSeg) {
          var segCls = "xui-seg-indicator" + (active.classList.contains("is-accent") ? " is-accent" : "");
          if (indicator.className !== segCls) indicator.className = segCls;
          x = ar.left - hr.left - host.clientLeft + scrollX;
          y = ar.top - hr.top - host.clientTop;
          w = ar.width;
          h = ar.height;
        } else {
          var editor = host.classList.contains("is-editor");
          var tabCls = "xui-tab-indicator" + (editor ? " is-editor" : "");
          if (indicator.className !== tabCls) indicator.className = tabCls;
          // Mirrors the CSS ::after geometry: 8px inset at the bottom, full width for editor tabs.
          var pad = editor ? 0 : 8;
          x = ar.left - hr.left - host.clientLeft + scrollX + pad;
          w = Math.max(0, ar.width - pad * 2);
          h = 2;
          y = editor ? (ar.top - hr.top) : (ar.top - hr.top + ar.height - 2);
        }

        if (immediate) indicator.style.transition = "none";
        indicator.style.opacity = "1";
        indicator.style.width = w + "px";
        indicator.style.height = h + "px";
        indicator.style.transform = "translate(" + Math.round(x) + "px," + Math.round(y) + "px)";
        if (immediate) {
          void indicator.offsetWidth;
          indicator.style.transition = "";
        }
      }

      function resync() { place(false); }

      place(true);

      if (typeof MutationObserver !== "undefined") {
        var mo = new MutationObserver(resync);
        mo.observe(host, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
      }
      if (typeof ResizeObserver !== "undefined") {
        var ro = new ResizeObserver(function () { place(true); });
        ro.observe(host);
      }
    });
  }

  /* ========================================================================
   * 8. Tooltips (single floating node: viewport clamped, edge flipped,
   *    origin-anchored, with a fast-follow grace period between triggers)
   * ======================================================================== */
  var tooltipEl = null;
  var tooltipTimer = null;
  var tooltipTarget = null;
  var tooltipHiddenAt = 0;

  function tooltipNode() {
    if (!tooltipEl) {
      tooltipEl = el("div", "xui-tooltip");
      tooltipEl.setAttribute("role", "tooltip");
      document.body.appendChild(tooltipEl);
    }
    return tooltipEl;
  }

  function placeTooltip(target) {
    var node = tooltipNode();
    var tr = target.getBoundingClientRect();
    var w = node.offsetWidth;
    var h = node.offsetHeight;
    var gap = 6;
    var place = target.getAttribute("data-tooltip-pos");
    if (place !== "top" && place !== "bottom" && place !== "left" && place !== "right") {
      place = tr.top - gap - h >= 4 ? "top" : "bottom";
    }

    var x, y;
    if (place === "top") { x = tr.left + tr.width / 2 - w / 2; y = tr.top - gap - h; }
    else if (place === "bottom") { x = tr.left + tr.width / 2 - w / 2; y = tr.bottom + gap; }
    else if (place === "left") { x = tr.left - gap - w; y = tr.top + tr.height / 2 - h / 2; }
    else { x = tr.right + gap; y = tr.top + tr.height / 2 - h / 2; }

    var origin = "50% 100%";
    if (place === "bottom") origin = "50% 0";
    else if (place === "left") origin = "100% 50%";
    else if (place === "right") origin = "0 50%";

    node.setAttribute("data-pos", place);
    node.style.transformOrigin = origin;
    node.style.left = Math.round(Math.max(6, Math.min(x, window.innerWidth - w - 6))) + "px";
    node.style.top = Math.round(Math.max(6, Math.min(y, window.innerHeight - h - 6))) + "px";
  }

  function showTooltip(target) {
    var text = target.getAttribute("data-tooltip");
    if (!text) return;
    tooltipTarget = target;
    var node = tooltipNode();
    node.textContent = text;
    placeTooltip(target);
    node.classList.add("is-open");
  }

  function hideTooltip() {
    if (tooltipTimer) { clearTimeout(tooltipTimer); tooltipTimer = null; }
    if (!tooltipEl) return;
    tooltipEl.classList.remove("is-open");
    if (tooltipTarget) tooltipHiddenAt = Date.now();
    tooltipTarget = null;
  }

  function initTooltips() {
    if (document._xuiTipBound) return;
    document._xuiTipBound = true;
    document.documentElement.classList.add("xui-tooltip-js");

    document.addEventListener("pointerover", function (ev) {
      var target = ev.target.closest && ev.target.closest("[data-tooltip]");
      if (!target || target === tooltipTarget) return;
      if (tooltipTimer) clearTimeout(tooltipTimer);
      var attr = target.getAttribute("data-tooltip-delay");
      // Fast-follow: hopping between neighbouring triggers shows the next one instantly.
      var delay = attr != null ? parseInt(attr, 10) : (Date.now() - tooltipHiddenAt < 400 ? 0 : 320);
      tooltipTimer = setTimeout(function () { showTooltip(target); }, isNaN(delay) ? 0 : delay);
    });

    document.addEventListener("pointerout", function (ev) {
      var target = ev.target.closest && ev.target.closest("[data-tooltip]");
      if (!target) return;
      if (tooltipTimer) { clearTimeout(tooltipTimer); tooltipTimer = null; }
      if (tooltipTarget === target) hideTooltip();
    });

    // A press, a scroll or losing the window dismisses the tooltip immediately.
    document.addEventListener("pointerdown", hideTooltip, true);
    window.addEventListener("scroll", hideTooltip, true);
    window.addEventListener("blur", hideTooltip);
  }

  function initAll(scope) {
    initTabs(scope);
    initTrees(scope);
    initSplits(scope);
    initIndicators(scope);
    initTooltips();
  }

  /* ---------- Resizable Split Panes ---------- */
  function initSplits(scope) {
    (scope || document).querySelectorAll(".xui-split").forEach(function (split) {
      if (split._xuiBound) return;
      split._xuiBound = true;
      var vertical = split.getAttribute("data-dir") === "vertical";
      var handles = split.querySelectorAll(":scope > .xui-split-handle");

      handles.forEach(function (handle) {
        handle.addEventListener("mousedown", function (ev) {
          ev.preventDefault();
          var prev = handle.previousElementSibling;
          var next = handle.nextElementSibling;
          if (!prev || !next) return;

          var startPos = vertical ? ev.clientY : ev.clientX;
          var prevSize = vertical ? prev.getBoundingClientRect().height : prev.getBoundingClientRect().width;
          var nextSize = vertical ? next.getBoundingClientRect().height : next.getBoundingClientRect().width;
          var minSize = parseInt(prev.getAttribute("data-min") || "120", 10);

          handle.classList.add("is-dragging");
          document.body.style.cursor = vertical ? "row-resize" : "col-resize";

          function onMove(moveEv) {
            var delta = (vertical ? moveEv.clientY : moveEv.clientX) - startPos;
            var newPrev = Math.max(minSize, Math.min(prevSize + nextSize - minSize, prevSize + delta));
            prev.style.flex = "0 0 " + newPrev + "px";
          }

          function onUp() {
            handle.classList.remove("is-dragging");
            document.body.style.cursor = "";
            document.removeEventListener("mousemove", onMove);
            document.removeEventListener("mouseup", onUp);
          }

          document.addEventListener("mousemove", onMove);
          document.addEventListener("mouseup", onUp);
        });
      });
    });
  }

  /* ========================================================================
   * 9. Virtual List (Viewport ±10 overscan for 10,000+ rows)
   * ======================================================================== */
  function createVirtualList(container, opts) {
    var o = opts || {};
    var items = o.items || [];
    var rowHeight = o.rowHeight || 38;
    var overscan = o.overscan != null ? o.overscan : 10;
    var renderRow = o.renderRow || function (item) { return String(item); };

    container.classList.add("xui-vlist");
    container.innerHTML = "";
    var spacer = el("div", "xui-vlist-spacer");
    container.appendChild(spacer);

    function render() {
      spacer.style.height = items.length * rowHeight + "px";
      var scrollTop = container.scrollTop;
      var viewH = container.clientHeight || 320;
      var start = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);
      var end = Math.min(items.length, Math.ceil((scrollTop + viewH) / rowHeight) + overscan);

      var frag = document.createDocumentFragment();
      for (var i = start; i < end; i++) {
        var row = el("div", "xui-vlist-row");
        row.style.height = rowHeight + "px";
        row.style.top = i * rowHeight + "px";
        row.setAttribute("data-index", String(i));
        var content = renderRow(items[i], i);
        if (typeof content === "string") row.innerHTML = content;
        else if (content instanceof HTMLElement) row.appendChild(content);
        frag.appendChild(row);
      }
      spacer.innerHTML = "";
      spacer.appendChild(frag);
    }

    container.addEventListener("scroll", render, { passive: true });
    render();

    return {
      update: function (nextItems) { items = nextItems || []; render(); },
      refresh: render
    };
  }

  function initAll(scope) {
    initTabs(scope);
    initTrees(scope);
    initSplits(scope);
    initIndicators(scope);
    initTooltips();
  }

  XUI.ui = {
    toast: toast,
    dialog: dialog,
    closeDialog: closeDialog,
    confirm: confirm,
    drawer: drawer,
    closeDrawer: closeDrawer,
    menu: menu,
    closeMenu: closeMenu,
    commandPalette: commandPalette,
    closeCommandPalette: closeCommandPalette,
    initTabs: initTabs,
    initTrees: initTrees,
    initSplits: initSplits,
    initIndicators: initIndicators,
    initTooltips: initTooltips,
    createVirtualList: createVirtualList,
    initAll: initAll
  };
})(typeof window !== "undefined" ? window : globalThis);
