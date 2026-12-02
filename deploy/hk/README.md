# 香港边缘 · HTTP/3（QUIC）

> **状态：2026-12-01 已在边缘启用**（`ui.xiaochengxu.dev` 补上全站最后一处漏网的 vhost）。
> 这份东西**不在本仓的自动发布链路上**：`tools/deploy-xiaozhai.ps1` 只动 mf01，
> 香港边缘是另一台机器、和别的站点共用，改它必须人工执行并留回滚。

---

## 1. 边缘现状（实测，2026-12-01）

| 项 | 值 | 怎么测的 |
| --- | --- | --- |
| 公网入口 | `190.92.241.251`（机器内网 `192.168.0.224`） | `ssh root@190.92.241.251` |
| TLS/QUIC 终结 | 容器 **`nginx-edge`**（`nginx:1.30.7-alpine`，`--network host`），配置挂载宿主 `/etc/nginx/conf.d` | `docker inspect nginx-edge` |
| 编译选项 | **含 `--with-http_v3_module`** | `docker exec nginx-edge nginx -V` |
| UDP 443 | `UNCONN 0.0.0.0:443`（所有 quic server 共享一个套接字） | `ss -lun \| grep :443` |
| 既有 H3 覆盖 | `00-sites.conf` / `00-sites-com.conf`（2026-11-22 全量 rollout） | `nginx -T \| grep Alt-Svc` |
| 真实 h3 流量 | 日志里已有 `HTTP/3.0` 请求（Android Chrome → www.autional.cn） | `grep HTTP/3 access.log` |
| 本仓 vhost | `xiaochengxu.dev.conf`（2026-11-03 写的，早于 H3 全量上线，一直没补） | `ls /etc/nginx/conf.d/` |

> 结论：**不用重编译、不用换镜像、不用改安全组、不用重发布容器**。
> 顺带说明 Cloudflare 只做 DNS（A 记录直连，没有橙云），所以 H3 是在源站终结的。

## 2. 本次改了什么

只动 `xiaochengxu.dev.conf` 一个 server 块，加两行（片段见
[`40-quic-http3.conf.example`](40-quic-http3.conf.example)）：

```nginx
server {
    listen 443 ssl http2;
    listen 443 quic;                  # HTTP/3（与边缘其它站点同一套 rollout 口径）
    server_name xiaochengxu.dev *.xiaochengxu.dev;
    ...
    add_header Alt-Svc 'h3=":443"; ma=3600' always;
```

- `ma=3600` 与边缘其它站点一致：出问题时最多 1 小时浏览器自然回退 h2。
- **没加 `reuseport`**：边缘其它 server 都是 `listen 443 quic;`，全站共享一个 UDP 套接字；
  只有第一个才需要 `reuseport`，这里跟着既有约定走。
- **没有重启容器**：`listen 443 quic` 的套接字早就被其它 server 块创建好了，
  `nginx -s reload` 直接复用（如果哪天 UDP 套接字不存在了，才需要 `docker restart nginx-edge`）。

## 3. 应用记录（可照抄用于下次同类改动）

```bash
# 1) 备份（边缘的既有惯例：conf.d/<file>.bak-<用途>-<时间戳>）
cp -a /etc/nginx/conf.d/xiaochengxu.dev.conf \
      /etc/nginx/conf.d/xiaochengxu.dev.conf.bak-h3-20261201-135945

# 2) 改文件（本次：加 listen 443 quic + Alt-Svc，见上）

# 3) 门禁：nginx -t 不过就停手（边缘是全站入口，写坏=所有站点 502）
docker exec nginx-edge nginx -t

# 4) 生效
docker exec nginx-edge nginx -s reload
```

`nginx -t` 的输出里会有大量 `the "listen ... http2" directive is deprecated` 告警 ——
那是**全站既有**的写法（几十个 vhost 都是 `listen 443 ssl http2;`），不是本次引入的，可以先不管。

## 4. 验证

```bash
# 生效配置里确实有（不是只改了文件没 reload）
docker exec nginx-edge nginx -T | grep -A2 "server_name xiaochengxu.dev"
docker exec nginx-edge nginx -T | grep 'Alt-Svc' | tail -3

# 外网宣告
curl -sSI https://ui.xiaochengxu.dev/showcase/ | grep -i alt-svc
#   → Alt-Svc: h3=":443"; ma=3600

# 全站回归（同一个 nginx，别把别的站搞挂）
for h in ui.xiaochengxu.dev webhook.xiaochengxu.dev xiaochengxu.dev; do
  curl -k -sS -o /dev/null -w "$h %{http_code}\n" --resolve "$h:443:127.0.0.1" "https://$h/"
done
```

**客户端侧怎么确认真的走了 h3**：

- 真机 Chrome：DevTools → Network → 右键表头打开 **Protocol** 列 → 刷新后应显示 `h3`
  （首次访问仍走 h2，要等浏览器记住 `Alt-Svc` 之后的**下一次**新连接才升级，所以刷新两次再看）；
- 或 `curl --http3 -sSI https://ui.xiaochengxu.dev/showcase/`（需要带 nghttp3 的 curl）。

> 注意：如果客户端在**只支持 TCP 的 HTTP 代理**后面（比如 CI/无头浏览器走 CONNECT 代理），
> 它永远不会走 QUIC —— 这时"看不到 h3"是客户端环境限制，不是服务端没配对。
> 本次就是这么验证的：本机抓 `udp port 443` 0 包，但边缘日志里别的真机站点的请求是 `HTTP/3.0`。

## 5. 回滚

```bash
cp -a /etc/nginx/conf.d/xiaochengxu.dev.conf.bak-h3-20261201-135945 \
      /etc/nginx/conf.d/xiaochengxu.dev.conf
docker exec nginx-edge nginx -t && docker exec nginx-edge nginx -s reload
```

只想临时止血、又不想改配置：把 `add_header Alt-Svc ...` 那一行删掉再 reload，
浏览器在 `ma=3600` 到期后自然退回 h2（也可以让用户换网络/清缓存加速）。

## 6. 源文件同步（重要）

边缘的真实源文件是私有运维仓 `qcloud/xiaozhai-dev` 里的
[`hk/xiaochengxu.dev.conf`](../../../)（本机 `D:/xiaochengxu.dev/qcloud/xiaozhai-dev/hk/xiaochengxu.dev.conf`），
`scp` 过去就生效。**本次已同步该副本**（sha256 `6cb3d5e6…`，与线上一致），
否则下次照 RUNBOOK 从仓库 `scp` 会把 H3 又覆盖掉。

同步命令（下次改完照这个走）：

```bash
cd D:/xiaochengxu.dev/qcloud
scp -i autional-hk/autional.pem xiaozhai-dev/hk/xiaochengxu.dev.conf \
    root@190.92.241.251:/etc/nginx/conf.d/xiaochengxu.dev.conf
ssh -i autional-hk/autional.pem root@190.92.241.251 \
    'docker exec nginx-edge nginx -t && docker exec nginx-edge nginx -s reload'
```

## 7. 期待收益（别指望它治"慢"）

HTTP/3 治的是**丢包与移动网络**（0-RTT 握手、没有 TCP 队头阻塞）。
桌面有线 + 已经 h2 的场景是个位数百分点，这部分收益在 gzip 和长缓存上线之后还会被进一步稀释。
真正值得继续投入的是：把静态站点放到香港本机（省掉「HK → frps → mf01」每请求 ~60ms 的隧道往返），
或者给边缘加一层 `proxy_cache`。
