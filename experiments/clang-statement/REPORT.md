# 阶段85 · 从实际 typed AST 机械进入已有 statement SSA 解释器

独立探索范围：两个新最小 synthetic C++ TU，不是当前真实 Wave。先冻结 input bytes 和 AST/binding/primitive boundary（初始 manifest9091209b…，BOUNDARY7526c9ba…），后完成两次独立授权资源窗口。首次命令行编译器未找到 atomic 标准头，失败 exit1，未接受4.4 KiB残缺 AST，第二 TU没有执行；随后只从本地工具链文件确认 SDK 路径，并冻结修正 capture tool（retry manifest314abfac…，原两源不变）。在第二独立语法提取窗口使用明确 MacOSX27.0 SDK/libc++ include，两个 -fsyntax-only + AST dump filtered 执行均结束 exit0，无 diagnostics、object/link/native execution。原实际 clang argv/target/binary SHA/resourceDir/完整 captured dependencies 在 [capture receipt](archive/CAPTURE/capture.json)，seal30c94063…，两个 AST e56c36c5… /752a9de2…，source exact byte hashes1926b910… /f73a143e…。实际 Apple clang21.0.0 arm64-apple-darwin27.0.0，917 dependencies/TU（916 common 系统 header byte digests全部一致）。这证明本两独立 synthetic typed capture，**不是实际环境或外部 library response、caller、runtime**。

Actual shapes 匹配冻结预期，无新增 cast/类型宽松规则：direct owner FieldDecl、const atomic base cast、SeqCst order DeclRef、vector.empty const NoOp和direct clear；cached 的两个局部 const VarDecl init=c，普通 typed LValueToRValue guard/return指向独立已定义本地 DeclRef。source anchor/typed role/def-use 按 AST order入同一新 narrow lowerer，而非旧固定 If,Return-only recognizer、按 fixture 模式返回预填树。实际26/34 source-role anchors、two/four顶层statements；consistent process-local ID renumbering 不改变 normalized syntax identity；编辑 raw AST不能冒充原 capture。两份语法分别得到 syntaxRef a6e15d73…、a5b28f31…，全新 AST-backed normalized fixture source/scope refs与 Stage82手写 fixture、真实 Wave 都不同。

## 条件数学解释

Syntax-only certificate [syntax-proof](receipts/syntax-proof.json) 只给 typed syntax+provenance，不提供 primitive response。明确独立 synthetic conditional owner/frame/normal-response/reset/clock contract 后，[effect-proof](receipts/effect-proof.json) 把新 normalized tree交给**既有** Stage82 generic statement/SSA interpreter；新 guarded terms完全独立于旧 output oracle，随后与先前已经验收的 Stage82 对应 synthetic theorem 校准。精确比较 reset pre/post/guard/clock/ordered payload、每条 collect branch guard/post/outcome/typed return/clear count/clock/read-write/frame/roleMap及 ordered primitive payload terms，忽略仅新不同 synthetic refs（仍分别保存）；完全一致。由 term equality重用 prior independent arithmetic oracle数学范围，不重新枚举全504点、不创建新 point/row/actual witness，不新增 native monitor。实际新 fixture的source IDs/anchor ledger和旧 theorem scope不混同。

由这条符号等式，复用352 complete conditional input templates/152 unoffered OPEN、全部 modeled final state相等、clear104和 primitive expression累计2216、返回 true160→88、72变化、104个zero branch primitive order不同（32个虽末状态/return相同仍有 order差）。G1 admitted old72 PASS→new72 BAD、outside72；G2 local88 PASS和G3 single104 PASS保持，after-success repeat仍无新 seam。不是实际运行结果或 current qualifier，完全是明确 conditional math term projection 的等价及已经独立校准的结论。

## 离线专项验收

4 项专项测试通过：真实两个捕获各自绑定准确两/四条 statement及独立 source 身份；内存中一致 raw pointer ID 重命名不改变 normalized syntax/provenance，raw capture pin 拒绝改字节；14项 synthetic malformed typed AST 变异（错 local ID/type/receiver/field/order/guard/形状/物理 source span/顺序等）拒绝，未运行 mutant；独立条件 clear response 缺失使已 cache bool 的 true branch 保持OPEN、仅 reset prefix1，re-sealed effect proof篡改拒绝。无新 Clang/native/app/current source check 在离线 proof 验收阶段。Syntax独立重放checked=true seal706c1508…；effect独立重放checked=true seal301d7b94…。两份生成源检查全部过程使用固定归档 bytes、已有 parser/span及已有 Stage82解释器；actualRuntime UNKNOWN、actual R−empty/R+OPEN、newActualRows0/currentSourceVerifierInvocations0。未改旧 source owner 或真实 Wave。

详细边界与复验见 [说明](../../docs/clang-statement-fixture.md)。
