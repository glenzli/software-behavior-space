# 阶段 77 · 一批已登记要求的当前影响，先只读筛选

## 实际原记录目录与变化控制

明确清单包含真实当前 Paint (original 八点、mixed 三点两个不同 caller scope)、Shadow (三项独立需求的原批记录)、Wave (admitted、required offer、attempt、repeat 四个不同独立需求，共同明确固定 pair 资格) 共7条已有 checked-intake 记录。使用各自明确 workspace、req、qual、proof 路径，不用任意目录扫描，不改变原 acceptance receipts。此阶段只运行已有 typed inspect，不运行 source qualifier/proof replay，不借旧 intake 的 check 真值声称当前已证明。

| 清单 | 记录读取尝试/成功 | typed inspect 调用/完成 | 元数据全匹配 | 撤回/不可用 | 同原 scope + observed source bytes + resolved root 的元数据组 |
|---|---:|---:|---:|---:|---:|
| clean | 7/7 | 7/7 | 7 | 0 | 4 |
| drift | 8/7 | 7/7 | 3 | 5 | 2 |

clean 的两个 Paint 记录是同一实际 root/相同 source bytes，但不同 caller 和 raw 资格关系，不合组。Shadow batch 为另一个组。4个 Wave 不同明确 goal 使用同一固定 two-completion source qualification、同一 actual header+test bytes 和 current root，属于一个**仅 recorded source identity**规划组，不合并需求判断。当前仍各自有完整独立 source/receiver scope。

drift 采用已有阶段71可弃 Paint/Shadow source edits（原记录不改）、阶段75诊断 test-only 可弃 Wave 变化、另一个 Wave 记录的必要 external qualification 文件缺失，再列一条 missing record：
- Paint original、Shadow batch 源字节改变，当前证据 eligibility 撤回；可选择明确原记录重验并在新资格成立时按原完整 caller reissue，不自动执行。
- Wave admitted 的诊断 test-only bytes drift：固定两文件 source qualifier 的整体 eligibility 撤回，changed source 资格尚不可用；没有推断 retained header theorem 已错误。
- Wave attempts 指定必要外部 qualification 缺失，记录可读但 exact 当前 evidence replay eligibility 撤回；不当作语义 BAD。
- missing record 明确 METADATA_INSPECTION_UNAVAILABLE_WITHDRAW_ELIGIBILITY，不丢失/不污染其他7项。
- Paint mixed、Wave required/repeat 三项保持 metadata match；Wave required/repeat 仍仅共同来源身份组，不是相同 goal 或实际组合证明。全部漂移/不可用项不入组。

原 record、scope 和 independent requirement 仍归属对应来源版本，scan 不报原 SAT/UNSAT 为当前语义结论、不升级实际权限。所有记录 membership 匹配后才用于 recorded root/byte/scope 规划对齐。不支持 Wave changed-source compare/reissue。

## 确定性读取调用计数，不报速度

measure-reads.py 仅对实际固定 clean/drift scan 包裹原 snapshot/native qualifier 与 typed inspect 调用，重扫结果逐字节与归档 metadata 输出相同。两份试验分别 TS snapshot 2、Python 1、Wave 4（共7次固定 source vector snapshot）；stateless inspect 3、Wave inspect 4；全部 native qualifier 0 次。Wave snapshot 本身是完整两文件读取，未将此计数混同于 OS read 次数。没有读缓存、没有共享 snapshot、没有节省原 source qualification 的新性能结论。分组结果为未来明确独立 requalify/replay 筛选提供元数据，不降低原证明责任。

## 安全边界与验收

9项 focused tests 全通（rev2 增加2个窄边界控制，不作性能基准），涉及实际同字节副本和可弃变动：相同 bytes/root 但不同 caller scope 不合组、相同 scope/bytes 不同明确 root 不合组、观察到 root alias 在 inspect 中改变时撤回并不入组（向原 owner 传入开始解析固定 root）；最后一次显式 root 观察后不重新解析组键，防止把已经观察过的 bytes 绑定到之后改变的 alias；重封印 request/record 的 bytes identity 可一致，但 typed inspect 报 stale source request 时撤回，不入组；遍历前既有 bounded-file 非 symlink/stdin 准入，末尾 manifest bytes drift 拒绝；缺失记录不影响其余、重密封篡改旧 verdict 只可得到 metadata integrity status、不调用实际 owner check。无跨不同 proof/qualification/clock 的 transport 或已验句柄被伪造。原所有 source files、记录、typed inspect owner、默认 providers 未改，持久路由仅新增显式 maintain scan。实际运行 UNKNOWN，无 runtime/probe/external action 或隐式目录更新。

两个示例清单列出此次明确的实际 workspace 文件路径和可弃变化来源；实际语义复现可使用原冻结来源 bytes 在明确允许副本上重做。因为 output 仅作当前观察记录并绑定解析后的 root，各副本路径/hash 不同会产生不同元数据组身份，不应把旧 clean/drift metadata 输出当作别处的当前源证明。见 [规则](../../docs/assessment-current-impact.md)。
