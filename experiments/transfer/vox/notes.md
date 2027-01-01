# Vox 和 Wave 的精确替换预算

这里对照两个不同项目的固定端点。Vox f63f1a7c02ccee3af76c7d80e51dd7807ddec9b0 的 producer 使用 crates/vox-core/src/project/dubbing.rs 中的 rounded_duration 和 check_budget。Wave cf34e65de3b8ca73e1b163ba144320520d5403f5 的 consumer 在 crates/echo-desktop-bridge/src/vox_dubbing/protocol.rs 中用 Candidate::validate_budget 判定，并在 load_candidate 中计算相同的显示毫秒形状。

## 整数判定与证明条件

记帧数为 f，采样率为 r，窗口宽度为 w = end − start。核对两个原件方法及其整数宽度后，Replace 都在 1000f > wr 时返回预算错误。接受等价于 1000f ≤ wr，等号属于接受。Overlay 和 Insert 跳过这项预算判定。区间前提为 0 ≤ start ≤ end ≤ 14,400,000 ms，8,000 ≤ r ≤ 384,000，1 ≤ f ≤ 67,108,864。128 MiB 上限和 PCM16 每帧至少两字节导出保守帧数上限。这个上限用于算术安全，测试中的上界组合未声称能通过 WAV 的容器开销和其他准入条件。

由这些条件，1000f ≤ 67,108,864,000，wr ≤ 5,529,600,000,000，显示时长公式的分子 ≤ 67,109,056,000。乘积落在 u64 范围内，也落在 u128 范围内。有序减法和饱和减法在这个区间相等。Budget.lean 检查自然数区间界、两种位宽取模的比较等价，以及正反方向的接受与拒绝。它由源形状核对前提连接至 Rust 端点，使用到的假设包括原件比较和除法遵循所核对的标准 Rust 整数语义。离线 checker 单独重算边界，并逐行以 BigInt 核对原件返回。

对于非空 Replace 窗口，把显示时长记为 d = max(1, floor((1000f + floor(r/2))/r))。当 d < w 可直接接受，当 d > w 可直接拒绝，只有 d = w 需要读取精确帧数。把 d ≤ w 当作完整判定时，误接收区间恰为 wr < 1000f < wr + ceil(r/2)。定理还核对 r ≥ 8 kHz 时，q = floor(wr/1000) 和 q+1 显示相同，却在边界两侧。具体项目应用需要两点都在合法帧域。

## 原件对照

两边上游回归测试中，Vox 的 24 kHz、6001 帧、1000–1250 ms 和 Wave 的 24 kHz、24001 帧、1000–2000 ms 都会因为一帧超限而失败。这次使用原件算术方法复现这两条输入，并在相同条件下加入等号、显示误接收的最后一帧 6011 与显示超过窗口的第一帧 6012、44.1 kHz 非整除、其他模式和边界数值。Rust 编译并运行两个预算切片与一个按显示值判定的负对照。原件测试的完整项目夹具、发布、撤销、UI 和 WAV 解码入口未执行。采集也在调用前将 start > end 标为 unknown。

capture 从固定对象读方法和来源测试。形状检查确认比较方向、位宽和算式，最小编译单元只保留被读字段与错误构造外壳。Wave 的显示计算保留原赋值表达式。rustc 同次生成机器可执行物和 MIR，采集核对 Replace 门控、乘积检查、减法类型和严格比较指令。MIR 在空工作目录生成，证据只保存核对结果与摘要。Rust 切片覆盖 15 组合法数值、30 条端点判定。完全离线的 Node 验收核对两端和预算细化，Lean 文件可用已安装的 Lean 4.37.1 单独运行。

## 独立复验证明

在 SBS 仓库根目录运行。以下是本次实际使用的 Lean 本地二进制调用。

```sh
"$HOME/.elan/toolchains/leanprover--lean4---v4.37.1/bin/lean" -j 1 experiments/transfer/vox/Budget.lean
shasum -a 256 experiments/transfer/vox/Budget.lean
```

本次最终运行以零状态退出，SHA-256 为 6c4995779b284d131f7c065f07056febe404ffd056f093a4f48b3ef15aea7197。固化证据和离线验收同时核对该摘要。已选中同一工具链时，命令中的完整安装路径可以写成 lean。
