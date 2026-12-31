# M0 v0.3：启动与浏览器基座验证

已完成静态首屏、异步启动、最小资源分组、性能打点和音频解锁状态。M1/M2 的驾驶、60 Hz 物理、连锁、触控与失败重试保持可用。真实 iOS/Android 刘海、安全区和系统中断验收仍未完成。

## 实现与指标语义

- `index.html` 自带约 2 KB 的 HTML/内联 CSS 首屏、可访问加载状态、窄屏/安全区留白、失败重试和无脚本提示；不依赖游戏 CSS、Babylon 或 Havok。
- `main.ts` 只启动轻量 `Bootstrap`。游戏模块与 Havok WASM 并行下载；`AssetManifest` 区分 shell/opening/后段/共享后段/后续关卡。当前八个目标都在开场，因此保留在 opening；尚无正式 GLB、纹理和音频，不创建虚假的后续资源或完整 AssetManager。
- 加载失败时销毁当前游戏资源，保留首屏和 Retry Loading。一次启动只允许一个进行中的请求；离页取消下载，旧尝试的迟到回调不覆盖新状态。生产构建使用相对 base，JS/CSS/WASM 在子目录中加载。
- `BootMetrics` 记录 FCP、bootstrap、runtimeReady、engineReady、physicsReady、openingAssetsReady、firstGameVisual 和 firstPlayable。首个游戏画面在 Scene 就绪且渲染调用完成后标记；它是提交画面的应用指标，不是精确的 GPU 呈现时间。
- TTP 只在页面可见、Scene 就绪、控制已开放、有物理体并完成至少两个真实模拟步时记录；Shell 出现、音频解锁或按钮可见均不算 TTP。所有时间以 navigationStart 为零，加载重试不重置这个基准，另有 attempt 区分。
- Debug → Print Startup Report 展示同源 Resource/Navigation Timing、下载/编码/解码体积、原始 DPR、实际绘制尺寸和实验标签；日志仅本地，不发送分析服务。资源汇总截止到首次可玩，偶有 favicon 在截止后完成，汇总会略有差别。
- `AudioManager` 在可信用户手势的同步调用链内创建单一 AudioContext 并发起 resume；重复手势共享进行中的解锁，失败允许静音游玩，后续手势可重试。暂停挂起上下文，迟到的恢复不能越过暂停。没有新增音效/BGM，不会自动生成或播放音乐。

## 可复现配置

```bash
pnpm build
pnpm profile:boot
```

服务器只监听 `127.0.0.1:4173`，用于本地实验，不是生产部署：

| 地址 | 行为 |
| --- | --- |
| `/cold/` | 所有响应 no-store，避免 HTTP 缓存；不清除浏览器已有的编译器/驱动缓存 |
| `/warm/` | HTML no-store，资产 max-age=86400；首访用于预热，之后重新加载 |
| `/slow/` | no-store + 每个响应约 1.6 Mbps、150 ms 初始延迟；并发响应不共享带宽，不等同于手机网络限速 |
| `/fail-once/` | 第一次 WASM 请求返回 503；点击 Retry Loading 后成功。重新启动服务器可重新触发 |
| `/shell-only/` | 移除模块脚本，只保留 HTML/CSS，用于验证无游戏运行时的静态首屏 |

可压缩响应启用 gzip；部署到真实平台时需另外核对 CDN 的缓存、压缩和 iframe。测试主机为 Apple M4、macOS 27.3，浏览器为内置 Chromium 159，主视口 1280×720；没有 CPU 降速，没有手机硬件仿真。

## 测量结果

以下为最终并行加载版本，单位 ms。样本数很小，仅用于工程定位；不代表目标设备总体的 p75/p95 或发行平台保证。

| 条件 | FCP | FirstGameVisual | TTP | 首玩传输量 |
| --- | ---: | ---: | ---: | ---: |
| 冷缓存 1 | 76 | 260 | 260 | 1,041,911 B |
| 冷缓存 2 | 68 | 234 | 234 | 1,043,701 B |
| 冷缓存 3 | 64 | 216 | 216 | 1,043,701 B |
| 热缓存 1（资产已预热） | 68 | 157 | 157 | 1,405 B，11 个缓存资源 |
| 热缓存 2 | 104 | 120 | 133 | 1,405 B，11 个缓存资源 |
| 受限响应带宽，冷缓存 | 220 | 4321 | 4321 | 1,041,912 B |
| 桌面浏览器窄视口 390×844，冷缓存 | 60 | 222 | 230 | 不作为手机样本 |

本机冷缓存达到 FCP≤1 s、TTP≤3 s 的内部目标。慢速实验达到 TTP≤5 s 次目标，仍比 3 s 主目标多 1.321 s。真实手机/网络基线必须独立测量，不能据此关闭真机性能闸门。

### 瓶颈及本轮优化

首次串行版本的慢速样本：FCP 216 ms、TTP **6173 ms**。游戏 JS 在 335 ms 开始下载，WASM 直到 2260 ms 才开始；两次下载落在同一关键路径上。

并行版本：游戏 JS 与 WASM 分别在 **338/339 ms** 开始；WASM 下载耗时 3612 ms，physicsReady 4012 ms，TTP **4321 ms**，该样本缩短 1852 ms。后续瓶颈主要是物理 WASM 传输以及首次材质/shader 加载。下一步应在真机和共享带宽限制下评估 Brotli/缓存、WASM 分发和运行时依赖裁剪，不降低碰撞正确性或虚报可玩时刻。

最终 Vite 生产构建体积（十进制约值）：

| 内容 | 未压缩 | 构建报告 gzip |
| --- | ---: | ---: |
| 静态 HTML/首屏 | 1.96 KB | 1.08 KB |
| 轻量启动入口 | 9.89 KB | 3.74 KB |
| 异步 GameApp/Babylon 运行时 | 1.365 MB | 335.90 KB |
| Havok WASM | 2.095 MB | 668.98 KB |
| 游戏 CSS | 8.05 KB | 2.54 KB |

浏览器首玩已完成资源的编码体积约 1.04 MB、解码体积约 3.64 MB，另含运行时 shader 模块。服务器实际 gzip 参数与构建报告可能不同。主游戏 chunk 仍有 >500 KB 提示；本轮主要收益是首屏解耦和并行下载，并未声称总代码体积已大幅缩减。

## 功能验证

- `/shell-only/`：浏览器确认 0 个 script、0 个 canvas，标题与加载提示正常显示。390×844 首屏宽度未溢出，卡片位于左右各 20 px 留白内。
- 子目录生产包：游戏、WASM 与 shader 成功加载；无根路径依赖。
- WASM 503：首屏显示错误与 Retry Loading；点击后 attempt=2，恢复真实控制和 4 KO 连锁；失败等待时间保留在导航时间基准中。
- AudioContext：真实键鼠手势后 RUNNING；手动暂停后 SUSPENDED，后续操作恢复 RUNNING。正式声音尚未加入，验证的是上下文生命周期。
- 390×844 游戏画布绘制为 273×360；既有 667×375、844×390、2560×1080 布局记录和 DPR 3 的比例/预算单测继续适用。
- `pnpm test`：11 个文件、56 项通过，包含音频并发/失败/迟到恢复/释放、启动指标就绪门槛、资源失败重试/取消，以及全部驾驶/连锁测试。类型检查、生产构建通过。

## 尚不能替代的设备验收

真实 iOS Safari / Android Chrome 的刘海与系统手势区、地址栏收放、高 DPR GPU 负载、音频解锁和系统中断；目标设备冷/热缓存与网络分组 p75/p95；真实平台 iframe/CDN。`roadmap.md` 的手机布局验收仍保留未勾选，代码实现和桌面响应式验证已完成。

指标解释参考 [MDN Resource Timing transferSize](https://developer.mozilla.org/en-US/docs/Web/API/PerformanceResourceTiming/transferSize)；音频生命周期参考 [MDN AudioContext.resume](https://developer.mozilla.org/en-US/docs/Web/API/AudioContext/resume)。
