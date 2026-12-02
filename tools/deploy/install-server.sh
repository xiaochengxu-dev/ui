#!/usr/bin/env bash
# =============================================================================
# tools/deploy/install-server.sh —— 在 mf01 上落地部署入口（应急通道），并授权 / 撤销临时公钥
#
# 日常发布走 webhook（GitHub → webhook.xiaochengxu.dev → mf01），**不需要任何 SSH 密钥**；
# 这里的能力只用于应急：某次要绕过 webhook、从一台外来机器直接发布时，才临时授权一把公钥。
#
# 幂等，可重复执行；写 /etc/ssh/ 的部分需要 sudo。
#
# 通过环境变量传参（避免在命令行里拼长公钥的引号地狱）：
#   XUI_STUB_SRC=/tmp/xui-deploy   ← 要安装的 stub 路径（不传则跳过）
#   XUI_PUBKEY='ssh-ed25519 ...'   ← 要授权/撤销的临时公钥（不传则只装 stub）
#   XUI_REVOKE=1                   ← 撤销该公钥而不是追加
#   XUI_TARGET_USER=boyce          ← 目标账号，默认 boyce
#
# 常用姿势（在 mf01 上最终都以 sudo 运行）：
#   # 1) 更新 stub（改部署入口本身时）
#   scp tools/deploy/xui-deploy.server mf01:/tmp/xui-deploy
#   ssh mf01 "sudo XUI_STUB_SRC=/tmp/xui-deploy bash -s" < tools/deploy/install-server.sh
#
#   # 2) 临时授权一把应急公钥（用完记得撤）
#   ssh mf01 "sudo XUI_PUBKEY='$(cat tmp_deploy.pub)' bash -s" < tools/deploy/install-server.sh
#
#   # 3) 撤销该公钥
#   ssh mf01 "sudo XUI_REVOKE=1 XUI_PUBKEY='$(cat tmp_deploy.pub)' bash -s" < tools/deploy/install-server.sh
#
# 为什么写在 /etc/ssh/tunnel_keys/ 而不是 ~/.ssh/authorized_keys：
#   公网入口跑的是独立 sshd 实例（/etc/ssh/sshd_tunnel_config），
#   AuthorizedKeysFile 指向 /etc/ssh/tunnel_keys/%u —— 独立白名单，撤销临时公钥不影响本人登录。
# =============================================================================

set -euo pipefail

TARGET_USER="${XUI_TARGET_USER:-boyce}"
STUB_SRC="${XUI_STUB_SRC:-}"
PUBKEY="${XUI_PUBKEY:-}"
REVOKE="${XUI_REVOKE:-0}"
KEYS_DIR=/etc/ssh/tunnel_keys
KEYS_FILE="$KEYS_DIR/$TARGET_USER"

say() { printf '[install] %s\n' "$*"; }
die() { printf '[install][失败] %s\n' "$*" >&2; exit 1; }

USER_HOME="$(getent passwd "$TARGET_USER" | cut -d: -f6)"
[ -n "$USER_HOME" ] || die "用户不存在：$TARGET_USER"
STUB_DST="$USER_HOME/bin/xui-deploy"

# ---------------------------------------------------------------------------
# 1. stub
# ---------------------------------------------------------------------------
if [ -n "$STUB_SRC" ]; then
  [ -f "$STUB_SRC" ] || die "找不到 stub 源文件：$STUB_SRC"
  install -d -m 755 -o "$TARGET_USER" -g "$TARGET_USER" "$(dirname "$STUB_DST")"
  install -m 755 -o "$TARGET_USER" -g "$TARGET_USER" "$STUB_SRC" "$STUB_DST"
  say "已安装 stub：$STUB_DST（$(wc -l < "$STUB_DST" | tr -d ' ') 行）"
else
  if [ -x "$STUB_DST" ]; then
    say "stub 已存在，未指定 XUI_STUB_SRC，保持不动：$STUB_DST"
  else
    say "警告：$STUB_DST 不存在，请先按上面的方式安装一次"
  fi
fi

# ---------------------------------------------------------------------------
# 2. 公钥
# ---------------------------------------------------------------------------
if [ -z "$PUBKEY" ]; then
  say "未提供 XUI_PUBKEY，跳过敏钥操作（完成）"
  exit 0
fi

case "$PUBKEY" in
  ssh-ed25519\ *|ssh-rsa\ *|ecdsa-sha2-*\ *) ;;
  *) die "公钥格式不对：${PUBKEY:0:40}..." ;;
esac

install -d -m 755 "$KEYS_DIR"
[ -f "$KEYS_FILE" ] || { : > "$KEYS_FILE"; chmod 644 "$KEYS_FILE"; say "新建白名单：$KEYS_FILE"; }

if [ "$REVOKE" = "1" ]; then
  cp -a "$KEYS_FILE" "$KEYS_FILE.bak-revoke-$(date +%Y%m%d-%H%M%S)"
  before="$(wc -l < "$KEYS_FILE" | tr -d ' ')"
  grep -vF "$PUBKEY" "$KEYS_FILE" > "$KEYS_FILE.tmp" || true
  mv "$KEYS_FILE.tmp" "$KEYS_FILE"
  chmod 644 "$KEYS_FILE"
  say "已撤销该公钥：$before 行 -> $(wc -l < "$KEYS_FILE" | tr -d ' ') 行"
else
  if grep -qF "$PUBKEY" "$KEYS_FILE"; then
    say "该公钥已在白名单里，跳过"
  else
    cp -a "$KEYS_FILE" "$KEYS_FILE.bak-$(date +%Y%m%d-%H%M%S)"
    # restrict 禁 pty / 端口转发 / agent 转发；command= 锁死到部署入口，拿到也开不了 shell
    printf 'restrict,command="%s" %s\n' "$STUB_DST" "$PUBKEY" >> "$KEYS_FILE"
    chmod 644 "$KEYS_FILE"
    say "已追加受限公钥到 $KEYS_FILE"
  fi
fi

say "当前白名单（$KEYS_FILE）："
awk '{printf "  %d: %.64s...\n", NR, $0}' "$KEYS_FILE"
