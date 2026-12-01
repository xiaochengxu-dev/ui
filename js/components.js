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

    var closed = false;
    function dismiss() {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      node.classList.add("is-leaving");
      setTimeout(function () {
        if (node.parentNode) node.parentNode.removeChild(node);
      }, 150);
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

    var timer = setTimeout(dismiss, o.duration || 3200);
    stack.appendChild(node);
    return { dismiss: dismiss };
  }

  /* ========================================================================
   * 2. Dialog & Confirm (with focus trap & focus restore)
   * ======================================================================== */
  var activeDialog = null;

  function closeDialog() {
    if (!activeDialog) return;
    var state = activeDialog;
    activeDialog = null;
    document.removeEventListener("keydown", state.onKeydown);
    if (state.backdrop.parentNode) state.backdrop.parentNode.removeChild(state.backdrop);
    if (state.lastFocused && typeof state.lastFocused.focus === "function") {
      try { state.lastFocused.focus(); } catch (e) { /* ignore */ }
    }
    if (typeof state.onClose === "function") state.onClose();
  }

  function dialog(opts) {
    closeDialog();
    var o = opts || {};
    var lastFocused = document.activeElement;

    var backdrop = el("div", "xui-dialog-backdrop is-open");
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

  function closeDrawer() {
    if (!activeDrawer) return;
    var state = activeDrawer;
    activeDrawer = null;
    document.removeEventListener("keydown", state.onKeydown);
    state.backdrop.classList.remove("is-open");
    state.panel.classList.remove("is-open");
    setTimeout(function () {
      if (state.backdrop.parentNode) state.backdrop.parentNode.removeChild(state.backdrop);
      if (state.panel.parentNode) state.panel.parentNode.removeChild(state.panel);
    }, 220);
    if (typeof state.onClose === "function") state.onClose();
  }

  function drawer(opts) {
    closeDrawer();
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

    requestAnimationFrame(function () {
      backdrop.classList.add("is-open");
      panel.classList.add("is-open");
    });

    activeDrawer = { backdrop: backdrop, panel: panel, onKeydown: onKeydown, onClose: o.onClose };
    return { close: closeDrawer, element: panel };
  }

  /* ========================================================================
   * 4. Context / Dropdown Menu
   * ======================================================================== */
  var menuEl = null;
  var menuState = { items: [], focusIdx: -1, onClose: null };

  function closeMenu() {
    if (!menuEl) return;
    menuEl.classList.remove("is-open");
    menuEl.innerHTML = "";
    menuState.items = [];
    menuState.focusIdx = -1;
    document.removeEventListener("mousedown", onMenuOutside, true);
    document.removeEventListener("keydown", onMenuKeydown, true);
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
    closeMenu();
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

    menuEl.classList.add("is-open");
    var rect = menuEl.getBoundingClientRect();
    var leftPos = Math.min(x, window.innerWidth - rect.width - 10);
    var topPos = Math.min(y, window.innerHeight - rect.height - 10);
    menuEl.style.left = Math.max(8, leftPos) + "px";
    menuEl.style.top = Math.max(8, topPos) + "px";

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

  function closeCommandPalette() {
    if (!activeCmdk) return;
    var s = activeCmdk;
    activeCmdk = null;
    if (s.backdrop.parentNode) s.backdrop.parentNode.removeChild(s.backdrop);
    if (s.lastFocused && typeof s.lastFocused.focus === "function") {
      try { s.lastFocused.focus(); } catch (e) { /* ignore */ }
    }
  }

  function commandPalette(opts) {
    closeCommandPalette();
    var o = opts || {};
    var commands = Array.isArray(o.commands) ? o.commands : [];
    var lastFocused = document.activeElement;
    var selectedIdx = 0;
    var filtered = commands.slice();

    var backdrop = el("div", "xui-cmdk-backdrop is-open");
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
    input.focus();

    return { close: closeCommandPalette };
  }

  /* ========================================================================
   * 6. Declarative Tabs, Trees, Resizable SplitPanes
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
   * 7. Virtual List (Viewport ±10 overscan for 10,000+ rows)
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
    createVirtualList: createVirtualList,
    initAll: initAll
  };
})(typeof window !== "undefined" ? window : globalThis);
