# 香港边缘 · HTTP/3（QUIC）落地说明

> 这份东西**不在本仓的自动发布链路上**。`tools/deploy-xiaozhai.ps1` 只动 mf01
> （`~/zhai-demo/nginx/`），香港边缘是另一台机器、而且和别的站点共用，所以这里只放
> 结论 + 可直接粘贴的片段，落地需要人工执行并回滚演练。

---

## 1. 现状（2026-12-01 实测）

| 项 | 结果 | 怎么测的 |
| --- | --- | --- |
| DNS | Cloudflare 权威，`ui.xiaozhai.dev` 是 **A 记录直连 190.92.241.251**（DNS only，无 `cf-ray`） | `Resolve-DnsName` + 响应头 |
| TLS 终结 | 在香港边缘，`Server: nginx/1.30.7`，TLSv1.3 | `curl -D -` / `openssl s_client` |
| ALPN | 只有 **h2** | `openssl s_client -alpn h2,http/1.1` |
| `Alt-Svc` | **无** → 浏览器根本不会尝试 QUIC | `curl -D -` |
| UDP 443 | **没有监听** | `ss -lun | grep 443`（cf01） |
| 边缘 nginx 编译选项 | **包含 `--with-http_v3_module`**（nginx:stable-alpine / 1.30.7） | `docker exec nginx nginx -V` |

**结论：不用重编译、不用换镜像，只差「监听 + 宣告 + 放通 UDP」三件事。**
这也意味着 HTTP/3 的收益在你这套链路上是「最后一位」——它治的是丢包和移动网络，
桌面有线 + 已经 h2 的场景只有个位数百分点。先把 gzip 和长缓存做掉再考虑它。

---

## 2. 落地三步

### 2.1 边缘 vhost 加 QUIC 监听 + Alt-Svc

只改 `ui.xiaozhai.dev` 的 server 块，片段见
[`40-quic-http3.conf.example`](40-quic-http3.conf.example)：

```nginx
listen 443 quic reuseport;   # reuseport 整个 nginx 只能写一次
add_header Alt-Svc 'h3=":443"; ma=86400' always;
```

注意：

- **`reuseport` 只能出现一次**。如果同机还有别的 server 要开 QUIC，只有第一个写
  `reuseport`，其余写 `listen 443 quic;`。
- nginx 1.25.1+ 用 `http2 on;`，不要再用 `listen 443 ssl http2;`（已废弃写法会告警）。
- `Alt-Svc` 是**按 host 宣告**的，所以只给 `ui.xiaozhai.dev` 加，别的站点不受影响。
  也别加到 http/80 的 server 里（浏览器不认明文宣告）。

### 2.2 放通 UDP 443

这是最容易漏的一步。现状是 DNS 直连、没有 CDN 兜底，UDP 必须真的能进来：

- 云厂商安全组 / 本机防火墙放通 **UDP 443**；
- 如果 443 是通过 DNAT 转到容器端口（现场观察到容器是 `20443->443/tcp`），
  那 **UDP 也要有对应的一条 DNAT**，否则 QUIC 握手包直接丢；
- `docker ps` 里要能看到 `20443->443/udp`（或等价映射）。

### 2.3 验证

```bash
# 1) 语法
docker exec nginx nginx -t

# 2) 宣告
curl -sSI https://ui.xiaozhai.dev/showcase/ | grep -i alt-svc
#   期望：alt-svc: h3=":443"; ma=86400

# 3) 真的能走 QUIC（curl 需要 --http3 版本；macOS/Homebrew 或官方镜像自带）
curl --http3 -sSI https://ui.xiaozhai.dev/showcase/ | head -3

# 4) UDP 监听
ss -lun | grep ':443'

# 5) 浏览器：DevTools → Network → 右键表头打开 Protocol 列，刷新后应显示 h3
```

首次访问仍然会走 h2（浏览器要先看到 `Alt-Svc` 才知道），第二次及以后才可能升到 h3。
所以**别用「第一次 curl 没走 h3」判定失败**。

---

## 3. 风险与回滚

| 风险 | 说明 | 处理 |
| --- | --- | --- |
| 共享边缘 | 这台机器还跑着 kvideo / music / nextcloud / plane / vault / registry 等 vhost | 只改 `ui.xiaozhai.dev` 的 server 块；`reuseport` 冲突会让 `nginx -t` 直接失败，不会静默生效 |
| UDP 未放通 | QUIC 不可达，浏览器会静默回退 h2（不报错、也不生效） | 用 §2.3 第 3、4 步确认，别只看 `nginx -t` |
| 会话复用差异 | h3 与 h2 是两条独立链路，早期可能出现「个别用户偶发慢」 | `Alt-Svc` 的 `ma` 设 86400（一天），出问题把这个头删掉即可让浏览器自然退回 h2 |
| 配置写坏 | 边缘是 public 入口，写坏 = 全站 502 | 改前备份 vhost；`nginx -t` 通过再 `nginx -s reload`；回滚就是把备份拷回 + reload |

回滚（一条命令，不需要重启容器）：

```bash
cp /path/to/40-xiaozhai.conf.bak /path/to/conf.d/40-xiaozhai.conf
docker exec nginx nginx -t && docker exec nginx nginx -s reload
```

---

## 4. 另一个选项：Cloudflare 橙云代理

能免费拿到 H3 + Brotli + 边缘缓存，但：

- 多一跳，大陆/香港用户可能被调度到更远的 CF 边缘，**实测可能更慢**；
- 现在全站 `no-cache`，CF 什么都不会缓存 → 只赚到 Brotli 和 H3；
- 要重新设计缓存规则，比改源站复杂。

**建议顺序：先在源站把压缩和长缓存做掉（本仓已完成），再评估是否要橙云。**
如果最终目标是「大陆用户更快」，比 HTTP/3 值钱得多的是：把静态站点直接放在香港，
省掉「HK → frps → mf01」那一跳隧道往返（每请求 ~60ms）。
