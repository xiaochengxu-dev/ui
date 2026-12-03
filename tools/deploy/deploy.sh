#!/usr/bin/env bash
# =============================================================================
# tools/deploy/deploy.sh —— Xiaochengxu Dev UI 远端部署逻辑（本仓唯一一份）
#
# 由 webhook 流水线（私有仓 xiaochengxu-dev/webhook 的 projects/xiaozhai-ui.sh）
# 与本地 tools/deploy-xiaozhai.ps1 共用：两处都写同一个 build.json 后交给本脚本落地。
#
# 用法：XUI_MODE=deploy|dry-run bash deploy.sh <解包目录>
#
# 包内约定（相对解包目录）：
#   css/ js/ locales/ tokens/ showcase/ README.md LICENSE build.json  ← 站点内容
#   .deploy/90-ui.conf                                                ← nginx vhost（可选）
#   .deploy/deploy.sh                                                 ← 本文件
#
# 设计要点：
#   * 站点目录用 rename 原子替换，先保留 ui.prev 做回滚；
#   * vhost 内容不变就不碰（避免每发一次就刷 backup），变了先在内存里 nginx -t 校验，失败即还原；
#   * 任何一步失败（含 reload 失败、本机冒烟失败、commit 对不上）都整体回滚并退出非 0，
#     绝不留「文件换了但没生效」的中间态。
#   * flock 串行化：webhook 发布与本机手工发布撞车时排队，不交叉写目录。
# =============================================================================

set -euo pipefail

MODE="${XUI_MODE:-deploy}"
SRC="${1:-}"
[ -n "$SRC" ] || { echo "用法: XUI_MODE=deploy bash deploy.sh <解包目录>" >&2; exit 2; }
SRC="${SRC%/}"

SITE_ROOT="${XUI_SITE_ROOT:-$HOME/zhai-demo/nginx/html/ui}"
CONF_DIR="${XUI_CONF_DIR:-$HOME/zhai-demo/nginx/conf.d}"
CONF_NAME="${XUI_DOMAIN_CONF:-90-ui.conf}"
CONTAINER="${XUI_CONTAINER:-zhai-demo-router}"
DOMAIN="${XUI_DOMAIN:-ui.xiaochengxu.dev}"
LOCAL_ORIGIN="${XUI_LOCAL_ORIGIN:-http://127.0.0.1:8088}"
LOCKFILE="${XUI_LOCK:-$HOME/.xui-deploy.lock}"

STAMP="$(date +%Y%m%d-%H%M%S)"
SITE_NAME="$(basename "$SITE_ROOT")"
PARENT="$(dirname "$SITE_ROOT")"
PREV="$PARENT/$SITE_NAME.prev"
NEW="$PARENT/.$SITE_NAME.new-$STAMP"

say() { printf '\n[deploy] %s\n' "$*"; }
info() { printf '         %s\n' "$*"; }
die() { printf '\n[deploy][失败] %s\n' "$*" >&2; exit 1; }

# ---------------------------------------------------------------------------
# 0. 路径护栏：删除/替换前必须确认目标就是本站目录
# ---------------------------------------------------------------------------
[[ "$SITE_ROOT" =~ ^/home/[a-z0-9._-]+/zhai-demo/nginx/html/ui$ ]] \
  || die "SITE_ROOT 必须形如 /home/<user>/zhai-demo/nginx/html/ui，当前：$SITE_ROOT"
[[ "$CONF_DIR" =~ ^/home/[a-z0-9._-]+/zhai-demo/nginx/conf\.d$ ]] \
  || die "CONF_DIR 必须形如 /home/<user>/zhai-demo/nginx/conf.d，当前：$CONF_DIR"
[ -d "$PARENT" ] || die "站点父目录不存在：$PARENT"

# ---------------------------------------------------------------------------
# 1. 包内容校验（宁可不发，也不发半成品）
# ---------------------------------------------------------------------------
say "1/6 校验发布包"
[ -d "$SRC" ] || die "解包目录不存在：$SRC"
for item in css js locales tokens showcase; do
  [ -d "$SRC/$item" ] || die "包内缺少目录：$item/"
done
for f in css/xui.css showcase/index.html showcase/sw.js build.json; do
  [ -f "$SRC/$f" ] || die "包内缺少文件：$f"
done
[ -f "$SRC/.deploy/$CONF_NAME" ] || info "包内无 .deploy/$CONF_NAME，本次只更新静态文件（不动 vhost）"

if [ -n "$(find "$SRC" -type l -print -quit)" ]; then
  die "包内含符号链接，拒绝发布：$(find "$SRC" -type l -print | head -5 | tr '\n' ' ')"
fi

# build.json 是唯一真源：buildId / commit(40 位) / commitShort(7 位) / builtAt / repo
[ -s "$SRC/build.json" ] || die "build.json 为空"
json_field() { # <字段名> -> JSON 里的字符串值
  sed -n "s/.*\"$1\" *: *\"\([^\"]*\)\".*/\1/p" "$SRC/build.json" | head -1
}
COMMIT="$(json_field commit)"
BUILD_ID="$(json_field buildId)"
BUILT_AT="$(json_field builtAt)"
[ -n "$COMMIT" ] || die "build.json 里读不到 commit 字段"
[ -n "$BUILD_ID" ] || die "build.json 里读不到 buildId 字段（页面构建号与自动刷新都靠它）"
SIZE="$(du -sh "$SRC" | cut -f1)"
FILES="$(find "$SRC" -type f | wc -l | tr -d ' ')"
info "buildId $BUILD_ID · commit $COMMIT · builtAt ${BUILT_AT:-?} · $FILES 个文件 · $SIZE"

# ---------------------------------------------------------------------------
# 2. 演练模式：只校验，不碰线上
# ---------------------------------------------------------------------------
if [ "$MODE" = "dry-run" ]; then
  say "演练模式（dry-run）：校验通过，未改动线上任何文件"
  info "包可以发布：commit $COMMIT · $FILES 个文件 · $SIZE"
  info "当前线上目录：$(du -sh "$SITE_ROOT" 2>/dev/null | cut -f1) / $(find "$SITE_ROOT" -type f 2>/dev/null | wc -l | tr -d ' ') 个文件"
  exit 0
fi
[ "$MODE" = "deploy" ] || die "未知模式：$MODE（只接受 deploy / dry-run）"

# ---------------------------------------------------------------------------
# 3. 串行化：本机手工发布 / webhook 发布同时触发时排队
# ---------------------------------------------------------------------------
exec 9>"$LOCKFILE"
flock -n 9 || die "已有另一个部署在进行（$LOCKFILE），本次退出"

# ---------------------------------------------------------------------------
# 4. 原子替换站点目录（旧版本留作 ui.prev）
# ---------------------------------------------------------------------------
say "2/6 原子替换站点目录"
# 收拾历史残缺（上一次中断留下的 .ui.new-*）
find "$PARENT" -maxdepth 1 -type d -name ".$SITE_NAME.new-*" -mtime +0 -exec rm -rf {} + 2>/dev/null || true

mkdir -p "$NEW"
for item in css js locales tokens showcase README.md LICENSE build.json; do
  [ -e "$SRC/$item" ] || continue
  cp -a "$SRC/$item" "$NEW/"
done
find "$NEW" -type d -exec chmod 755 {} +
find "$NEW" -type f -exec chmod 644 {} +
info "已就绪：$NEW（$FILES 个文件）"

# 构建号：往页面里注入 <meta name="build-id">，配合 js/build.js 轮询 build.json，
# 用户手上旧页面在发布后会自动刷新。口径必须与 build.json 一致：页面 meta 直接取
# build.json 里的 buildId（<commitShort>@<builtAt>），不再在部署脚本里二次拼装。
PAGE_FILE="$NEW/showcase/index.html"
INJECTED=0
if [ -f "$PAGE_FILE" ] && grep -q 'name="build-id"' "$PAGE_FILE"; then
  # 只换 content 的值；commit 是十六进制、builtAt 是 ISO 时间，不含 sed 特殊字符
  sed -E -i "s|(name=\"build-id\" content=\")[^\"]*(\")|\1${BUILD_ID}\2|" "$PAGE_FILE"
  INJECTED=1
  info "页面构建号：$BUILD_ID"
else
  info "页面里没有 build-id 占位符，跳过注入（该页面不会自动刷新）"
fi

# 静态资源版本化：给页面里的 css/js 引用追加 ?v=<build-id>。
# 配合 vhost 的 map（带 v= 才 immutable），重复访问从「20 个 304 回源」降到「1 个」。
# 先抹掉已有版本号再统一追加，保证脚本可以重复执行而不叠加。
VERSIONED=0
if [ -f "$PAGE_FILE" ]; then
  sed -E -i 's#((src|href)="[^"]*\.(css|js))\?v=[^"]*"#\1"#g' "$PAGE_FILE"
  sed -E -i "s#((src|href)=\"[^\"]*\.(css|js))\"#\1?v=${BUILD_ID}\"#g" "$PAGE_FILE"
  VERSIONED="$(grep -F -c "?v=${BUILD_ID}" "$PAGE_FILE" || true)"
  info "静态资源版本化：${VERSIONED:-0} 个 css/js 引用 → ?v=${BUILD_ID}"
else
  info "页面文件不存在，跳过版本化"
fi

# Service Worker：缓存名必须跟着构建号走，否则旧缓存会跨版本残留
SW_FILE="$NEW/showcase/sw.js"
SW_INJECTED=0
if [ -f "$SW_FILE" ]; then
  sed -i "s|__BUILD_ID__|${BUILD_ID}|g" "$SW_FILE"
  SW_INJECTED=1
  info "Service Worker 缓存名：xui-${BUILD_ID}"
else
  info "包内没有 showcase/sw.js，跳过 SW 缓存名注入"
fi

SWAPPED=0
VHOST_BACKUP=""
rollback() {
  local reason="$1"
  printf '\n[deploy][回滚] %s\n' "$reason" >&2
  if [ -n "$VHOST_BACKUP" ] && [ -f "$VHOST_BACKUP" ]; then
    cp -a "$VHOST_BACKUP" "$CONF_DIR/$CONF_NAME" && printf '         已还原 %s\n' "$CONF_NAME" >&2
  elif [ -n "$VHOST_BACKUP" ] && [ ! -f "$VHOST_BACKUP" ]; then
    rm -f "$CONF_DIR/$CONF_NAME" && printf '         已移除本次新增的 %s\n' "$CONF_NAME" >&2
  fi
  if [ "$SWAPPED" = "1" ] && [ -d "$PREV" ]; then
    rm -rf "$SITE_ROOT"
    mv "$PREV" "$SITE_ROOT"
    printf '         已把站点目录回滚到上一版本\n' >&2
  fi
  docker exec "$CONTAINER" nginx -t >/dev/null 2>&1 && docker exec "$CONTAINER" nginx -s reload >/dev/null 2>&1 || true
  printf '[deploy][回滚] 线上已恢复为部署前状态\n' >&2
  exit 1
}

# 注意：先 mv 旧目录再 mv 新目录，中间窗口只有毫秒级；nginx 按路径 open 不会读半截文件
if [ -e "$SITE_ROOT" ]; then
  rm -rf "$PREV"
  mv "$SITE_ROOT" "$PREV"
fi
mv "$NEW" "$SITE_ROOT"
SWAPPED=1
info "已切换：$SITE_ROOT（上一版本保留在 $PREV）"

# ---------------------------------------------------------------------------
# 5. vhost 同步（内容一致就不碰）
# ---------------------------------------------------------------------------
say "3/6 同步 nginx vhost"
if [ -f "$SRC/.deploy/$CONF_NAME" ]; then
  local_hash="$(sha256sum "$SRC/.deploy/$CONF_NAME" | cut -d' ' -f1)"
  remote_hash=""
  [ -f "$CONF_DIR/$CONF_NAME" ] && remote_hash="$(sha256sum "$CONF_DIR/$CONF_NAME" | cut -d' ' -f1)"
  if [ "$local_hash" = "$remote_hash" ]; then
    info "线上 vhost 与本仓一致，跳过"
  else
    VHOST_BACKUP="$CONF_DIR/$CONF_NAME.bak-$STAMP"
    if [ -f "$CONF_DIR/$CONF_NAME" ]; then
      cp -a "$CONF_DIR/$CONF_NAME" "$VHOST_BACKUP"
      info "旧配置已备份：$(basename "$VHOST_BACKUP")"
    else
      VHOST_BACKUP="$CONF_DIR/.$CONF_NAME.absent-$STAMP"
      info "线上原本没有 $CONF_NAME（首次发布）"
    fi
    cp -a "$SRC/.deploy/$CONF_NAME" "$CONF_DIR/$CONF_NAME"
    info "已写入 $CONF_DIR/$CONF_NAME"
    # 只留最近 3 份备份，别让 conf.d 越堆越乱
    ls -1t "$CONF_DIR/$CONF_NAME".bak-* 2>/dev/null | tail -n +4 | while read -r old; do rm -f "$old"; done || true
  fi
else
  info "包内无 vhost，仅按现有配置 reload"
fi

# ---------------------------------------------------------------------------
# 6. nginx -t + reload（配置坏就回滚，绝不把坏配置留在线）
# ---------------------------------------------------------------------------
say "4/6 nginx -t + reload"
docker exec "$CONTAINER" nginx -t || rollback "nginx -t 未通过（配置或站点目录有问题）"
docker exec "$CONTAINER" nginx -s reload || rollback "nginx reload 失败"
info "reload 完成"

# ---------------------------------------------------------------------------
# 7. 本机冒烟：端口 8088 + Host 头，逐个断言
# ---------------------------------------------------------------------------
say "5/6 本机冒烟（$LOCAL_ORIGIN, Host: $DOMAIN）"

# nginx -s reload 是**异步**的：HUP 发出即返回，旧 worker 要处理完手上的请求才退出。
# 冒烟紧跟 reload 跑就可能命中旧 worker（旧配置）——2026-12-01 因此把「vhost 新增
# /favicon.ico 301」误判成 404 并回滚了一次。所以每个断言都给一个期限：成功即过，超时才失败。
SETTLE_SECONDS="${XUI_SETTLE_SECONDS:-10}"

code_local() { # path -> http_code
  curl -sS -m 8 -o /dev/null -w '%{http_code}' -H "Host: $DOMAIN" "$LOCAL_ORIGIN$1" 2>/dev/null || true
}
type_local() { # path -> content_type
  curl -sS -m 8 -o /dev/null -w '%{content_type}' -H "Host: $DOMAIN" "$LOCAL_ORIGIN$1" 2>/dev/null || true
}
commit_local() { # -> 线上 build.json 的 commit
  curl -sS -m 8 -H "Host: $DOMAIN" "$LOCAL_ORIGIN/build.json" 2>/dev/null \
    | sed -n 's/.*"commit" *: *"\([^"]*\)".*/\1/p' || true
}

# retry_until <描述> <期望值> <取值命令...>
retry_until() {
  local desc="$1" want="$2" got=""
  shift 2
  local deadline=$(( $(date +%s) + SETTLE_SECONDS ))
  while :; do
    got="$("$@" || true)"
    if [ "$got" = "$want" ]; then
      info "$desc -> $got"
      return 0
    fi
    if [ "$(date +%s)" -ge "$deadline" ]; then
      printf '         %s -> %s（期望 %s，已等 %ss）\n' "$desc" "${got:-无响应}" "$want" "$SETTLE_SECONDS" >&2
      return 1
    fi
    sleep 0.5
  done
}

for spec in "/:302" "/showcase/:200" "/css/xui.css:200" "/locales/zh-CN.json:200" "/js/xui.js:200" "/build.json:200"; do
  retry_until "${spec%:*}" "${spec##*:}" code_local "${spec%:*}" \
    || rollback "本机冒烟失败：${spec%:*}"
done

# 图标族单独断言：这三条最容易「文件在、但没生效」——
# 根 /favicon.ico 靠 vhost 跳转，manifest 靠 default_type，任何一个漏了都是静默失败。
for spec in "/favicon.ico:301" "/showcase/favicon.ico:200" "/showcase/og.png:200" "/showcase/apple-touch-icon.png:200"; do
  retry_until "${spec%:*}" "${spec##*:}" code_local "${spec%:*}" \
    || rollback "图标冒烟失败：${spec%:*}"
done

manifest_type=""
_deadline=$(( $(date +%s) + SETTLE_SECONDS ))
while :; do
  manifest_type="$(type_local /showcase/manifest.webmanifest)"
  case "$manifest_type" in
    application/manifest+json*) info "/showcase/manifest.webmanifest -> $manifest_type"; break ;;
  esac
  if [ "$(date +%s)" -ge "$_deadline" ]; then
    rollback "manifest 的 Content-Type 是「${manifest_type:-空}」（期望 application/manifest+json，检查 vhost 的 default_type）"
  fi
  sleep 0.5
done

retry_until "build.json commit" "$COMMIT" commit_local \
  || rollback "build.json 对不上：线上不是本次版本 $COMMIT"
info "build.json commit = $COMMIT（与本次发布一致）"

# 自动刷新的前提是「页面自带的构建号 == 端点里的 buildId」：任何一个没落地，
# 用户就会一直停在旧页面而没人发现。这条断言把两边的口径钉死在一起。
if [ "$INJECTED" = "1" ]; then
  page_build_id() { # -> 线上页面里注入的构建号
    curl -sS -m 8 -H "Host: $DOMAIN" "$LOCAL_ORIGIN/showcase/?cb=$STAMP" 2>/dev/null \
      | sed -n 's/.*name="build-id" content="\([^"]*\)".*/\1/p' | head -1 || true
  }
  retry_until "页面 buildId" "$BUILD_ID" page_build_id \
    || rollback "页面里的 buildId 不是本次版本（自动刷新会失效）"
  info "页面 buildId = $BUILD_ID（与 build.json 一致，发布后自动刷新已生效）"
fi

# ---------------------------------------------------------------------------
# 性能口径断言（2026-12 起）：压缩、版本化长缓存、SW 缓存名。
# 这三条「配了但没生效」都是静默的——只有头部能证明它真的落地了。
# ---------------------------------------------------------------------------
encoding_local() { # path -> content-encoding（必须显式声明 Accept-Encoding，curl 默认不带）
  curl -sS -m 8 -o /dev/null -D - -H "Accept-Encoding: gzip" -H "Host: $DOMAIN" "$LOCAL_ORIGIN$1" 2>/dev/null \
    | tr -d '\r' | sed -n 's/^[Cc]ontent-[Ee]ncoding: *//p' | head -1 || true
}
cc_local() { # path -> cache-control
  curl -sS -m 8 -o /dev/null -D - -H "Host: $DOMAIN" "$LOCAL_ORIGIN$1" 2>/dev/null \
    | tr -d '\r' | sed -n 's/^[Cc]ache-[Cc]ontrol: *//p' | head -1 || true
}
page_versioned() { # 页面里带版本的 css/js 引用数是否达标（直链 7 个 css + 7 个 js）
  local n
  n="$(curl -sS -m 8 -H "Host: $DOMAIN" "$LOCAL_ORIGIN/showcase/?cb=$STAMP" 2>/dev/null \
      | grep -F -c "?v=${BUILD_ID}" || true)"
  if [ "${n:-0}" -ge 7 ]; then echo yes; else echo "no(${n:-0})"; fi
}
sw_build_id() { # -> sw.js 里注入的构建号
  curl -sS -m 8 -H "Host: $DOMAIN" "$LOCAL_ORIGIN/showcase/sw.js" 2>/dev/null \
    | sed -n 's/.*const VERSION = "\([^"]*\)";.*/\1/p' | head -1 || true
}

retry_until "gzip /css/components.css" "gzip" encoding_local "/css/components.css" \
  || rollback "静态压缩没生效：/css/components.css 没有 Content-Encoding: gzip（检查 vhost 的 gzip / gzip_types）"
retry_until "gzip /showcase/ (HTML)" "gzip" encoding_local "/showcase/" \
  || rollback "HTML 没被压缩（gzip_min_length / gzip_types 检查一下）"

case "$(cc_local "/css/components.css?v=${BUILD_ID}")" in
  *immutable*) info "带 ?v= 的 css -> immutable 长缓存" ;;
  *) rollback "带 ?v= 的 css 没拿到 immutable（检查 vhost 的 map \$args \$xui_asset_cache）" ;;
esac
case "$(cc_local "/css/components.css")" in
  *no-cache*) info "不带 ?v= 的 css -> no-cache（外部直引 xui.css 不会被钉死）" ;;
  *) rollback "不带 ?v= 的 css 不再是 no-cache：外部项目直接引 css/xui.css 会被长缓存钉在旧版本" ;;
esac

retry_until "页面资源版本化" "yes" page_versioned \
  || rollback "页面里的 css/js 引用没有带上 ?v=$BUILD_ID（版本化注入没落地）"

if [ "$SW_INJECTED" = "1" ]; then
  retry_until "SW 缓存名" "$BUILD_ID" sw_build_id \
    || rollback "sw.js 里的构建号不是本次版本（旧 cache 会跨版本残留）"
  info "SW 缓存名 = xui-$BUILD_ID（activate 时会清掉上一版）"
fi

# ---------------------------------------------------------------------------
# 8. 收尾
# ---------------------------------------------------------------------------
say "6/6 完成"
info "站点：$SITE_ROOT"
info "版本：buildId $BUILD_ID · commit $COMMIT（${BUILT_AT:-?}）"
[ "$INJECTED" = "1" ] && info "构建号：$BUILD_ID（页面轮询 build.json，发布后自动刷新）"
info "性能口径：gzip + 版本化 immutable 缓存（?v=${BUILD_ID}）+ SW 缓存名 xui-${BUILD_ID}"
info "回滚：mv $PREV $SITE_ROOT && docker exec $CONTAINER nginx -s reload"
info "公网验证由调用方完成（webhook 流水线会再断言 https://$DOMAIN/ 的 302 与 /showcase/ 的 200）"
