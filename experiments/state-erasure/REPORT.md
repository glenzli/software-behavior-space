# 第三十八期 · 从实际边界验证中消去不相关状态

**实际一次微型原生夹具捕获：1,402 条允许转移的 before、after、return 全部与原始有限模型一致。** 原完整关系 252 状态、1,402 转移，保持全部允许动作与返回值的最小商为 164 状态、1,002 转移。两种正投影通过现有商检查器，三个过度消去均有实际一动作区分后缀。

[数学条件](../../docs/state-erasure.md) · [归档回执](receipts/proof.json) · [原件复现限制](#可选原件复验)

## 1. 固定源与范围

Wave 的单个 PlaybackSessionHandoff 头文件精确 SHA-256 为 639210ea0fb3bff98c36f75cf378796ca79344388be4780fa89bae55968c83ec。固定一个 owner、两个串行 RAII 读者槽、三个 publish 燃料；A/B 外部共享拥有者保留且对象稳定不同，N 空指针，X 无读者。完成方法边界计步，没有微步调度与物理时间。AST 归档中核对六个类型字段及 owner 引用身份、十三条操作跨度和分支形状；通用 Clang 降低仍为 UNKNOWN（unsupported literal at byte 2345）。仅为已阅受控切片建模，不冒充通用 C++ 前端。

原先一次资源门槛未通过的静态结果保留。后来独占许可下仅编译一个私有测试夹具，删除其冗余直接 include（原头文件本身已包含同一个无保护的空 stub）。原头、stub、状态图、序列完整不变，两份 probe 字节和修正来源都保留；没有运行真实 Wave、音频设备或回调线程。原始资源记录显示编译与探针各一次、各 exit 0、全监测 paging/disk 无变化。这个许可不等于任何未来编译授权。

## 2. 应消去哪些字段

| 候选 | 状态 | 转移或代表行转移 | 资格 |
|---|---:|---:|---|
| 原完整有限关系 | 252 | 1,402 | 实际原生回放全部相符 |
| 保留当前、借指针、燃料和退休非空位 | 164 | 1,002 | 精确商；已知最小 |
| 额外保留两个派生字段 | 164 | 1,002 | 精确商；不增加区分类 |
| 再消去退休非空位 | 120 | 748 | 不合格 |
| 再消去借指针身份，仅保留占用 | 64 | 376 | 不合格 |
| 再消去当前身份 | 78 | 490 | 不合格 |

后面三个行数只是失效候选代表的转移行，并非可用商。现有最小求解内核分组大小 8→84→128→164，现有独立商检查器验证最终关系和两个正投影，未新写最小化算法。当前有效商状态/行分别减少 34.92%/28.53%；不将图压缩率解释为产品性能或实际内存下降。

真实的三组原生返回值：

- acquire:0 → publish:A → publish:A 与 acquire:0 → publish:B → publish:A 再执行 publish:A：true/false；
- acquire:0 → publish:A 与 publish:A → acquire:0 再执行 peek:0：N/A；
- acquire:0 → publish:A 与 acquire:0 → publish:B 再执行 publish:B：false/true。

每组原生 before/after/out 原样归档。同类当前观察为空，所以一个动作的区分长度是最短的；既有 distinguish 核验也返回此前封存的后缀。

## 3. 离线核验与控制

完整状态域 252 个状态 × 十种可能夹具命令，检查 1,402 条允许转移、1,118 个按夹具规则定义的不可用组合；每个可达状态有从初态的显式通过见证。原始 stdout 逐行解析与记录的实际返回一致，后态公式独立复核，而不是再次执行同一个生成器。不可用夹具命令未经原生执行，不是原程序拒绝的实测。

7 项专项测试独立变异源码、源跨度、分支形状、引用身份、实际行遗漏/伪造、原始和规范化行同时篡改、捕获序列、可达性、完整后态、非法命令、投影 map、负见证、资源门槛、重复编译、自封签作用域（时钟、身份、源、观察、并发边界等）和伪造结果，全部拒绝。两次冷发证逐字节一致。现在的本地头文件也单独核对为相同字节；这依然不产生实时资格。

归档保留两个历史清单的原始字节，并由新准入硬固定本期使用的成员以及原始/压缩字节 SHA；未将未携带的其它历史附件宣称为本期又一次完整清单重验。实际捕获原始 stdout、规范化行表、原始 AST、完整有限图用可逆 gzip 保存，解压后的 SHA 同样固定。原始头、两份夹具、空 stub、原始请求、资源记录、外部独立核验与三类原生见证不改变。

从仓库根目录运行：

```sh
node --max-old-space-size=192 scripts/state_erasure.mjs --proof
node --max-old-space-size=192 scripts/state_erasure.mjs --check experiments/state-erasure/receipts/proof.json
node --max-old-space-size=192 --test test/state-erasure.test.mjs
node scripts/state_erasure.mjs --source ../wave/apps/desktop/src/playback_session_handoff.hpp
```

前三条纯离线（Node 内置模块），不会启动 Clang、原生应用或再次捕获。最后一条仅核对显式文件字节，实时仍 UNKNOWN。

## 可选原件复验

**不属于普通核验。只有获得同机独占稳定资源门槛许可，才可在另一个临时目录运行一次微型夹具；不得覆盖冻结原始证据，也不执行实际 Wave。** 以下是隔离复制与手动可复验的命令。若系统分页、内存、磁盘、负载稳定性无法保障，停止，不自动重试。归档 capture-only.py 保留为实际执行证据，不将它作为默认入口在归档目录再次运行。

```sh
archive="$(pwd)/experiments/state-erasure/archive"
work="$(mktemp -d /tmp/sbs-wave-erasure-XXXXXX)"
mkdir -p "$work/echo/audio"
cp "$archive/original.hpp" "$archive/probe.cpp" "$archive/input.txt" "$work/"
cp "$archive/echo/audio/playback_stream.hpp" "$work/echo/audio/"
# 仅在另行获得独占资源审批、门槛成立且监控生效后：
/usr/bin/clang++ -std=c++20 -O0 -I"$work" "$work/probe.cpp" -o "$work/probe"
"$work/probe" < "$work/input.txt" > "$work/probe.log"
gzip -dc "$archive/probe.log.gz" | cmp - "$work/probe.log"
```

输入共 1,402 条已经允许的前缀及最后动作；若未来重新采得不同结果，须另存并核查，不得覆盖归档。生产并发、析构、最后拥有者释放、分配异常、作用域外执行、实际内存性能及部署行为保持 UNKNOWN。
