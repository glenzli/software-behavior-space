# 第 26 期 · 两个工作区的插画登记是否共用集合

**两版可追到的生产挂载按工作区隔离登记集合。** 第 25 期把不同工作区的任务送入同一个合成 Set，能说明键规则的差别。在这两版已追踪的挂载和切换路径中，该前提没有成立。工作区 B 是否能在 A 的异步工作尚未结束时进入自己的集合，取决于切换路径。

固定源码取自 Storybook 的 book1（20acd8960ae4be26166aeda07c6f507dee2dc8bd）和 book2（9e3353d39418f1577248dfe74d986099ebd4e16f）。文内行号均指各自的 Git blob。[事实归档](facts.json)

## 已知源码

| 检查点 | book1 | book2 |
|---|---|---|
| 编辑器传入当前工作区 | EditorScreen 1305–1334 | EditorScreen 1440–1487，App 另在 23 行按工作区给 EditorScreen 设置 key |
| 实际钩子宿主 | StudioDock 46 行以工作区作为 StudioSession 的 key，96 行在该 Session 内调用队列钩子 | StudioDock 89、189 行同样接线 |
| 集合持有与登记键 | 队列 329 行通过 useRef 保存 Set，581–591 行按页面和区域登记及释放 | 队列 607 行通过 useRef 保存 Set，916–927 行按工作区、页面和区域登记及释放 |
| 卸载 | 队列 556–575 行标记未挂载并取消 drawing 阶段 | 队列 875–899 行同样仅对 drawing 阶段执行这一路取消 |

同一 Session 重渲染时，useRef 保留已安装的集合。新渲染求出 Set 初值，不会覆盖已有 current。不同 workspaceId 改变 StudioSession 的 key，正常 React 挂载产生新的 ref 和 Set。先返回欢迎页再打开项目也会卸载并重建 Session。RightSidebar 的折叠和工具页签切换使用宽度、hidden 和 inert，仍渲染会话。只要外层未卸载且 key 相同，这两种界面变化不会重建集合。

job 的 workspaceId 来自捕获时的 context。两版 bridge 都核对当前快照、绑定的 workspace 与请求的 workspace，book2 还核对 assets 的 workspace。已准备的批量任务在真正加入队列前重新读取快照。手工按钮走当前 Session 的队列，按 job id 从本地队列重新取得任务，核对目标仍匹配才调用 promote。自动路径检查过时任务，异步绘制返回后检查取消和挂载状态，再在无需人工审图的分支调用 promote。book2 的历史候选选用也走本地查找、当前目标核对和 promote。book2 的基准设置还会占用同一个 Session 的集合，资格与清理边界另计。

这两份队列文件的字面扫描分别找到 6、11 行 promoting 引用，分类为初始化、读取、登记和删除。找到的直接 await promote 调用分别为 2、3 处。扫描提供定位，不替代别名和全应用通达性证明。

## 条件结论与未核时序

- **book1 同窗口关闭 A 再开启 B。** 关闭按钮调用 closeProject。前端切换检查已有切换或保存，再等待原生命令并撤下编辑器。原生 close、open、storyboard_promote 使用同一 ProjectManager 的 operation_lock，且 promote 校验请求的工作区仍为当前工作区。这个锁覆盖各自的原生段。关闭流程没有等待旧队列 Promise 或它的 finally。B 以新 Session 和空集合进入，B 能否实际抵达 promote 时 A 的 JS 续体仍未收尾是 **UNKNOWN**。
- **book2 同窗口切换。** ProjectContext 在切换前等待当前 workspace 的会话 flush。已注册的 StudioSession 检查其已渲染的队列，若有 applying 状态则抛出 STORYBOARD_CONVERSATION_BUSY。在该状态可见且注册有效时，切换停在打开或关闭原生命令之前。若时序落在状态尚未提交、注册变动或其他退出路径，仍需事件顺序证据。
- **book2 编辑器中打开另一项目。** 当前窗口已有项目时，文件选择和最近项目入口都转到 openStorybookWindow。原生命令启动新进程，另开线程回收子进程。若新进程成功打开 B 且 B 的任务通过自身入口，B 可以取得自己的登记，前端这条路径没有等待 A 的 promote 结束。两窗实际何时重叠、原生提升是否同时执行均未实测，两个集合在这条路径上分属独立实例。

A 卸载后的异步续体仍可能持有 A 的闭包。两版提升都在原生调用前后核对活性与当前目标，旧闭包的 finally 在受保护调用离开时释放它原先的 Set。卸载本身没有同步清空 Set，也没有证明已发出的原生动作被撤销。book1 的重复 verify 和 book2 的 withPreparedArtwork 复查分别见 promotionContinue 与 preparedContinue 源码锚。对此之外的入口、外部调用者或实际调度，结论保持 **UNKNOWN**。

复验命令为 `node experiments/compatibility/workspaces/capture.mjs --check`。它从固定 Git 对象核对 28 个版本—文件对和 86 个片段锚，使用 `SBS_REPO_ROOT` 可切换两个仓库所在的父目录。验证只读取源码，未挂载 React、运行应用或编译原生代码。[采集脚本](capture.mjs)
