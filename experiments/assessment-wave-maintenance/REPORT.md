# 阶段 75 · 固定两步来源可以先维护证据，不假装能重发新源码

## 实际 source vector 与器件级条件

当前本机 Wave header SHA639210ea0fb3bff98c36f75cf378796ca79344388be4780fa89bae55968c83ec、诊断 test SHAa35ddd45ac8bb2671fc69eecad5cb5ad1107436b25f5ab1d9c3e1fc07d347335 原字节；外部 Stage72 source qualification receipt SHA707f67fb2e8bacb1cbfa82e57168480ee7609754f2fb84ec92500cb8690fc2c1、seal2b7d746c7c208b404b307926ae1e6001b086fcb28d8f2a6e01236c3c145f8d2c（2.6MB，需要外部必要回执）。只在已有 retained owner / 固定 caller / archived typed header / 252 full state 范围内条件资格。原 Stage73 raw owner、独立 source qualifier、proof 与 descriptor 完整原样。新增 typed record owner 只消费其新明确独立 check 的结果，不执行实际应用、原件代码、真实测试或 Clang。

在真实当前 workspace 对既有四份 proof 独立 intake：
- g1 admitted：完整源点504（352 admitted、152 source OPEN）；该要求144 selected，72 PASS、72 OUTSIDE_ENTERED_DOMAIN，条件 SAT。
- g1 required slot0：72 selected，36 PASS、36 MISSING_REQUIRED_OFFER，条件 UNSAT，未 offer 无完成钟，独立义务反例不是实际返回错误。
- g1 attempts slot0：72 selected，36 PASS、36 OPEN_SOURCE，UNKNOWN，无虚构 source RAISE/RETURN。
- g3 repeat：208 selected，104 OPEN_CONTINUATION、104 OUTSIDE_ENTERED_DOMAIN，UNKNOWN；末尾缺 fresh collect entry seam，无新完成钟。

各记录共享固定 full carrier/完整 point identity ref，保留完整 before projected state+slot 与选定 pointRef/counts/原 proof witness 的外部身份。原独立 goal / before selector / slots / additionalCollects 与 typed source scope 各自绑定不同 catalogKey；不能把未 offer 的点换作 caller 删除、把额外 collect 伪装在合格 pair2 内。记录条件 SAT/UNSAT/UNKNOWN 只属于该单独原 scope。真实 test 与生产 caller 仍 UNKNOWN，无实际 source/probe/permission 增量。

复验 g1 admitted record 由原 Wave owner true check 一次，当前 record 字节完全一致；原外部 qualification / proof SHA/seal/ref 必须同时提供。不同 Stage71 stateless metadata owner 不被扩充；新入口直接走固定 Wave 适配。

## Metadata-only 漂移对照

真实当前 source bytes 完全匹配时，inspection 仅给 EXPLICIT_FIXED_OWNER_REPLAY_REQUIRED_NO_CURRENT_CHECK，proofRechecked=false、parserEnvironmentRechecked=false。对 Stage72 两个 exact 原字节的可弃副本做三类 source 变化和外部证据缺失：
- header 添加普通注释，只有 header byte SHA 改变 ⇒ 撤回整个精确 qualification 和依赖 proof eligibility，当前 provider 不支持 changed source requalification。
- test 添加普通注释，header 保持原字节 ⇒ 同样撤回整个精确 qualification（即使 test 尚 OPEN/不计算 retained pair，也是固定当前 receipt 的诊断 source 输入），不据此说 retained theorem 变错。
- 删除可弃 test 文件，完整 pair snapshot 不可用 ⇒ 两个 vector identity 本次均 UNAVAILABLE，不报告部分源已验；同样撤回 exact proof eligibility。
- 源 vector 不变但外部必要 qualification 文件缺失 ⇒ 撤回证据复验 eligibility，需恢复原固定证据。绝不从 proof/record ref 猜造外部 receipt。

没有运行资格原核获取这些只读计划；self-sealed forged old record 可能通过 metadata integrity，但随后明确独立 intake check 拒绝，不宣传当前已验。原工具路径来自实际固定 owner，不采信记录增加的任意文件。changed source 的新 qualifier、compare 和 reissue 当前缺少资格，不自动构造计划改 SHA 或冒充当前结果。

## 可发现性与验收

持久 providers --actions 新的可选静态 route metadata：Wave 仅列 qualify/assess/verify/maintain-intake/maintain-inspect，PINNED_CURRENT_BYTES_STATIC 与两个固定 source roles、external qualification required；TS/Python 继续自己的原 stateless batch、maintenance 与原域 reissue。默认 providers 输出不变。Wave compare/reissue route 明确拒绝，未宣称 batch 或 actionable 支持；descriptor 和原 proof byte dependencies 不因这份展示改写。

原6项 focused tests 全通（2.187s，非性能基准）；独立审核后仅将 route 的首次请求读取改为已有 bounded-file 非 symlink 准入，新 symlink/stdin 拒绝和原 route 动作测试均通过（共7项已验证，未重跑无关用例）：原核真实 check count1、三个不同 offer/OPEN/追加动作边界、四项 source identity/缺外部回执元数据检查不调用原核、伪记录自封印仅可元数据不能复验、受审查工具 pin 不接受任意路径、消费期间可弃 test 源漂移拒绝、新需求另记录、旧 default providers 保持与实际支持 actions 以及 compare/reissue 明确拒绝。所有 source 修改只在可弃副本；不重发当前变更源码、不编译、不执行物理应用/探针、不自动改目录或外发。实际运行 UNKNOWN。见 [规则](../../docs/assessment-wave-maintenance.md)。
