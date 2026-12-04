# DSH Local Probe 0.1：本机只读握手

这是独立插件，不依赖 PowerPack。它验证一条闭环：已连接到本机的受信客户端发起请求，DSH Host 返回对应编号和执行结果。**不是**桌面会话遥控器，也不调用模型、SSH、文件工具或 shell。

## 边界

- 默认关闭。启用后只监听 IPv4 回环 `127.0.0.1:43831`。**不要**接 Cloudflare Tunnel、公开反向代理或公网端口。
- 只接受带独立 256 位随机认证令牌的 `POST /v1/probe`，请求 JSON 只允许一个编号 `{"id":"probe_0001"}`。无通用命令、任意文本或路径字段。
- 拒绝带浏览器跨站标记的请求与不匹配的 Host；不会把令牌放到 URL、输出或日志。令牌和 DSH 账户、模型 API Key、SSH 完全分开。
- 令牌文件放在你控制、只对授权账户可读的位置。令牌不贴到聊天里、不上传、不放进 Git；如果 Dot 的本地执行环境不允许访问，只能用你能批准的最小授权，不能借用私人会话或绕开限制。
- 同一个 Host 实例中，最近 128 个相同请求编号返回原回执。关闭试验 DSH 进程就关闭监听。无后台驻留安装。

## Windows 试用（用独立 Web 配置，不碰当前桌面）

Linux 实测 **Node.js 24 + DSH Web 0.2.0-rc.2 / 0.2.2-rc.5**。当前老桌面宿主用户优先选同版本 Web CLI **0.2.0-rc.2**。如果 PATH 里是 `0.1.5-rc.3` 等其他版本，**不要直接用它**。下面的 `$dsh` 应指向已经装好并经版本核实的独立测试 CLI，不要覆盖原 CLI。将本目录作为当前目录。尚未验证 Windows 图形桌面，不能据 Web 测试安装进正在用的桌面配置。

PowerShell 窗口 A：

```powershell
$dsh = 'C:\替换为测试版路径\dsh.cmd'
& $dsh --version
$probeHome = Join-Path $env:LOCALAPPDATA ('dsh-local-probe-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $probeHome | Out-Null
$env:DSH_HOME = Join-Path $probeHome 'home'
$env:DSH_LOCAL_PROBE_TOKEN_FILE = Join-Path $probeHome 'bridge.token'
$env:DSH_LOCAL_PROBE_PORT = '43831'
node .\probe.mjs init
& $dsh plugin --profile web add "link:$PWD"
$env:DSH_LOCAL_PROBE_ENABLE = '1'
& $dsh --profile web --no-open --port 43832
```

版本不符、安装报错或端口已占用就停，不要杀现有 DSH 进程。端口冲突只给试验实例换端口。启动日志有 `[dsh-local-probe] Enabled on 127.0.0.1:43831` 才表示插件开了。不要分享 DSH 启动时可能打印的 Web 登录链接。

PowerShell 窗口 B：进入同一个插件目录，将下面路径换成窗口 A 的 `$env:DSH_LOCAL_PROBE_TOKEN_FILE`（只复制路径，不读出令牌内容）。

```powershell
$env:DSH_LOCAL_PROBE_TOKEN_FILE = 'C:\替换为实际路径\bridge.token'
$env:DSH_LOCAL_PROBE_PORT = '43831'
node .\probe.mjs
```

看到 `"task": "host-probe"` 和 `"status": "completed"` 才算回执成功。要让 Dot 发一次真实请求，本地电脑必须在线、连接 Dot，而且本地调用器必须有你允许的令牌读取方式；目前没有在你的电脑上建立这条授权。试完在窗口 A 按 Ctrl+C。若确认不再用，只清理这次新建的试验目录和单独令牌，不改桌面配置。

## 验证记录

- `npm test`：正确授权、重复编号原样回执、错令牌、跨站请求、错误 Host、增加命令字段、超长正文、查询字符串、默认关闭。
- Linux 隔离环境分别实际安装到 DSH Web 0.2.0-rc.2 / 0.2.2-rc.5：本机探针收到回执，未授权得到 401，进程退出后端口关闭。未跑 Windows 实机、桌面会话或手机到 Windows 的完整链路。

## 贡献者

- [叶子（Leafyezi233）](https://github.com/Leafyezi233)：提出本机 DSH 桥接的使用需求，确定试装和发布范围。
- **Claude（OpenAI Dot）**：实现只读探针，编写测试与安装说明。
