# Wave 当前 header 的 RAII slot reset → collect 条件源连接

[数学条件](../../docs/raii-release.md) · [请求](request.json) · [源码证书](receipts/proof.json) · [可选旧历史校准](receipts/historical-calibration.json)。

当前 `apps/desktop/src/playback_session_handoff.hpp` SHA
`639210ea0fb3bff98c36f75cf378796ca79344388be4780fa89bae55968c83ec`，
与阶段38原字节完全一致；冻结 Clang declaration AST 解压 SHA
`5f6657f4081ba374297f7a6d70680708a0269aff079e7b8b3427bcfb1d56be9c`。
所以固定 AST 只能因相同字节与原语义范围被静态接入，不声称已生成新的当前
Clang AST。旧 Stage58 collect proof 完整保持；source checker 独立核对相同
collect AST roster/旧六格，只用旧 graph **state roster** 为明确的252状态载体，
不读取 edges 或 native observations 计算新关系。无实际程序、测试执行、编译。

26个独立 typed header spans 核对 exact ctor owner alias、same owner readers_ field，
fetch_add/callback load 构造来源、deleted copy/assignment、无 move 声明、reference
与 raw pointer 成员、无 bases、单一 `fetch_sub(1,SeqCst)` RMW。10个固定旧 caller
源字节 spans 核对 `optional<Read>[2]`、外部强 A/B owner、emplace same owner、
8/9 的 engaged guard/reset、serial driver 和 collect。该 caller 无 typed AST，
动作完整语义来自上述 exact caller＋标准 optional reset 的明确条件；不把析构
函数内 RMW 当作对外独立 action 或证明内部 disengage 顺序。真实对象出现不由
symbolic slot/state ref 证明。distinct stable pointee 与对应 strong control block、
同一 epoch/owner、no-wrap/正常完成/无重入/无干扰、完整状态 frame 是新条件。

## 源关系直接推导

在504个 state×slot 请求点中352个 exact conditional offer/complete reset，
152个不在 declared offer（语义 OPEN，不等于运行时拒绝）。其 release before/after
完整 stateRefs 保持 fuel/current/callback/ordered retired/other slot；只有 n→n−1
和目标 slot=X。再接同一 owner 的 qualified projected collect，已获证 clear/empty
及源 full frame 提升在新作用域成立。不推进旧 Stage58 composition。

| release 前 n | retired 非空 b | admitted points | reset 后 b | 后续 collect return |
| --- | --- | ---: | --- | --- |
| 1 | false | 32 | false | true |
| 1 | true | 72 | true | true |
| 2 | false | 56 | false | true |
| 2 | true | 192 | true | false |

352个各自精确条件连接，160 true /192 false，各槽176个；152个 live null borrow
(`N`) 仍计活跃，不能当 absent (`X`)。仅有最后 read release 并不清 retired：
72个开始 n=1 且 b=true 点，reset 后 n=0、原 vector 尚在，随后 collect clear。
见 old state25 的对接 state74→16；两 reader 有退役项的 state59 reset→34→collect34
仍 false。都是固定 carrier 模型路径及明确条件，不声明这些新两步历史已被实际执行。
各完整动作消耗1，in-order 相同完整 projected state seam 消耗2；无真实线程并发
时钟保证。

## 独立可选历史校准

复用阶段38旧有限 checker 检查1402个已归档隔离边界，再逐一对照新352个 reset
条件点的 **旧独立** before/after/void marker 以及128个不同独立 collect 记录的
before/after/bool。旧记录来自分别恢复的夹具，不声称当作连续历史、相同物理
执行/object ID 或新观测。所有历史 calibration 单独的可选 receipt，source checker
不读 native rows，不复跑旧 source qualification/历史，原先固定证据 SHA 保持。

## 真实当前 caller 缺口

当前测试原件 SHA `a35ddd45ac8bb2671fc69eecad5cb5ad1107436b25f5ab1d9c3e1fc07d347335`，
[原字节快照](archive/playback_session_handoff_test.cpp.txt) 的 `inFlightReadSurvivesReplaceAndStop`
13个源语法 spans：callback local `read`、borrow、semaphore wait/release、join、
前后 collect、外部 owner reset 及 custom deleter、`destroyed==2` 断言。
它不是旧 retained A/B 夹具：最后 clear **可能**触发 last-owner custom deleter/
`delete session`，实际 control blocks、隐藏强 owner、析构正常完成与 frame 未获证；
源断言描述期望而非已实测 outcome。且 NDEBUG 可能消除含副作用的 assert，
没有现行 preprocessing/typed caller AST/编译语义与 std::thread/semaphore/join 资格。
因此真实测试 R−空、R+ OPEN，after/outcome/exit/journal/clock 均 null。真实
生产 controller 的 callback 生命周期/线程/Qt/opaque 调用也保持 OPEN。不要从
当前 header 字节相同或该测试源码反推真实应用可回收性。

## 验收

```sh
node --max-old-space-size=192 scripts/raii_release.mjs --check experiments/raii-release/receipts/proof.json
node --max-old-space-size=192 scripts/raii_release.mjs --history-check experiments/raii-release/receipts/historical-calibration.json
node --max-old-space-size=192 --test test/raii-release.test.mjs
# 另可核验当前实际源的 exact byte match，不生成新 AST 或执行源。
node --max-old-space-size=192 scripts/raii_release.mjs --source /path/to/header.hpp /path/to/test.cpp --check experiments/raii-release/receipts/proof.json
```

当前本机真实 header/test 两份输入经过最后一条静态源核验，与归档检查一致。
6项 focused tests 全通，包括12项 typed AST 篡改、12项 resealed frame/clock/offer/
scope/真实 caller 提升，独立断言 source 计算即使旧 graph edge/request table
移除也完全一致，源码 drift、错 caller contract 以及伪历史连续观测拒绝。
No native/app/compiler/probe run. ActualRuntime UNKNOWN, mayPromoteLive false,
newActualSourceRows=0。

固定源码证书 SHA-256 `707f67fb2e8bacb1cbfa82e57168480ee7609754f2fb84ec92500cb8690fc2c1`，
seal `2b7d746c7c208b404b307926ae1e6001b086fcb28d8f2a6e01236c3c145f8d2c`。
可选旧历史校准 SHA-256 `4bb2d9fec9acb850ddc30e1dc39bec754d6cb4db1f154690dacc6e4560a15d8b`，
seal `0552463c2e22a465cc49981d299b5caddedb6e041916e5f1afca21e590f34bc3`。
两次独立归档 check 和实际当前原字节 check 输出都为相同 SHA-256
`7d7ee64acfe007bcadeedcfcb0a4d39431cf5680cc2878969d7243c1aef5af02`。
可选历史 check 输出 SHA-256 `b95d31cba2266e7584bb452a0e73ccfbd7cd081d7e5550851d43f16624a38bc2`。
