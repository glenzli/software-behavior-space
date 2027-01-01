# Storybook 插图准备的版本重试

固定读取 2573feed405ddf2a64268d3e763d83d8ebccff4b、a4fc6adcb320452d37883a39f4bc307095432613、90b1343e167b96ff1c4eb91e334d61fb61659d9e 和 9e3353d39418f1577248dfe74d986099ebd4e16f。TypeScript AST 从固定的 useIllustrationQueue.ts 提取 withPreparedArtwork，核对调用顺序、两种模式、旧尝试计数和新拒绝版本的赋值与比较。编译出的单函数只有四个合成入口和标准 Error。证据绑定原文件、函数体、每条事实的源位置与范围，离线验收独立重算每次准备、目标重读、运行及最终返回或抛错。

## 原件结果

四个版本各执行十六条合成脚本。旧版在第三次 stale 时停止。新版本准备阶段或运行阶段即使连续接收四次 stale，只要拒绝版本仍在变化，第五次也可以成功。稳定版本在第二次 stale 后停止。两次相同的拒绝版本后，如果检查时读到更新版本，原件继续，删除重读条件的对照会提前抛错。非 stale 错误直接外抛。latest 模式中的运行所用版本来自准备后的 fresh 快照，原件也用该 fresh 版本记住运行阶段的 stale。exact 模式会先验证准备结果和再次读取的版本相同。

阶梯夹具每个版本拒绝两次。m 个阶段的第二次拒绝之后会在重读时推动版本，从最后一个无进展阶段开始两次后停止。m 从 0 到 6 的停止次数实测为 2、4、6、8、10、12、14。输入限制为这些受控读写步骤，结果本身不扩展到持续变动或者会失败的真实运行环境。

## 两个观测范围

90b1343 引入 illustrationTargetMatches 的外层 transferInvalidated 守卫，withPreparedArtwork 与其直接前版保持同一函数散列。外层守卫只根据 AST 归档，重试脚本观测只覆盖助手函数。队列完整业务、真实生成和外部取消未进入这些脚本。

最新固定版本的 useIllustrationQueueRecovery.test.ts 在隔离副本用其原 mock 和单 worker Vitest 执行三条原测试。通过的三个用例分别覆盖 admission 时的并行保存、synchronization 时的并行保存，以及版本停滞。真实 Tauri 运输被原测试 mock 截住，测试环境也禁用 fetch。其他原文件用例由测试名称过滤。
