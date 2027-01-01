# 持久入口与独立证明所有权（阶段 67）

## 固定的工具入口，不把注册表当作证明

后续当前评估调用统一从 scripts/sbs_current.py 进入：providers、qualify、assess、verify、impact。现有 scripts/sbs_assessment.py 是 Stage65 已发布原证明的程序字节依赖，原路径和全部 Stage65 原件不变。此次是一次明确入口过渡：新入口只分派，不拥有语言前端、关系判断、监视器、原证明或旧登记影响目录。此后接入新范围应先有经审查独立 provider owner，通过固定注册加入 current_registry，而不是再复制一套用户入口。旧 proof 仍由其当时所有者独立核验。原 scripts/sbs.mjs 与 package.json 也不改。

当前固定目录 src/assessment/providers 中，每 provider 一个规范文件名，由受审查静态映射验证精确 descriptor 字节、id 和 owner 枚举。只接受表中固定 provider Id；不允许调用者指定 executable、module、registry 路径或任意入口，不枚举目录来决定执行目标。registry 检查选中的唯一固定文件，明确的 owner 分支只调用既有 Python 函数，不从文件内容动态 import。不在名册的文件/别名，包括另存一份同 id 文件，无法注册；全目录 providers 检查会明确报 INVALID（异常条目或已登记 descriptor 漂移）。缺少规范 descriptor 即 NOT_REGISTERED，目标不能调用。独立的 providers 是元数据检查，不复验任何原核，不声称源资格或实际运行。

## 证明与依赖的分离原则

设本次目标来源及独立需求为 (S,Q)，选中的已审查 provider 为 p，固定原核为 V_p。证书资格依赖属于 V_p、它的真实源输入、其独立 scope/clock/observation/authority、所消费监视器与关系，以及该证明所绑定的 descriptor（对新 owner）。新入口只负责把明确 p 的 (S,Q) 送给 V_p，返回已验证的原生报告。拒绝不合格路由与证明是否具有既定资格是两件事：前者不推出后者的反例。

目标复验检查当前选定 descriptor 和原核，**不是复验/认证整个 registry**。相关依赖集合 D_p 不包含不相交 provider 的名册文件或 route-only 程序字节。添加另一个经过独立审查且不修改 D_p、原 owner、选中路由或来源的 provider q，独立 V_p 的检查内容保持不变。仅有 descriptor/源字节身份相等并不等于原核已经重验；当前路由必须真实调用其原核。shared checker/monitor/语言语义/实际 parser 环境的变化不是不相交更新，仍必须撤回资格或复验。程序代码和原核的信任基础也不能由 route 自报 checked=true 获得；独立 owner 的 check 是本证明的验收边界。

Stage65 的 TS route 由原 raw_ts.py 所有，沿用其原工具集合、证书和报告；不事后添入当前注册描述或修改原 proof。当前 route 准入要求正确 TS descriptor，但历史 Stage65 的直接入口仍能独立核验旧证。新 Python owner 固定自己的 descriptor SHA 及完整依赖集合；不消费 TS descriptor、TS owner 或当前目录/分派脚本为证明前提。当前注册扩展不修改 Stage62 归档影响固定15条名册，动态 raw 证明也不自动登记。局部验证和全 registry 元数据审计是不同结论。

后续语言或 symbolic、serial method、composition provider 不因为源入口同名或输出结构相似而自动注册。必须新建独立范围规定、原核和绑定，必要时更新静态候选 owner 映射，但保持已发布 owner 和 descriptor。当前 route 的真实读入和命令路径仍由用户当前授权限制。

## 当前 Python 有限原件

固定明确允许的 Shadow workspace 的 tools/raw-highlight-oracle/research_dng.py，准入 _orientation(libraw_orientation)，另保留 _camera_matrix(mosaic) 的实际 AST OPEN 对照。独立 caller 合同 ISOLATED_STANDARD_PYTHON_3_14_EXACT_INT_CALL_V1，有限非空去重 JSON safe int（严格排除 bool/float），不自动扩大到 Stage66 的符号输入域，隔离直接调用，不具有真实模块、malloc、外部状态、调度或组合资格。固定 SERIAL_FUNCTION_CALL_COMPLETION 与原有 params/typed exit 观测。只读 bounded source/receipt 快照，逐项原件字节与 qualifier 工具校验，调用固定 Stage51 single/checkSingle，不运行源模块或实际函数。成功原核回执只在当前事务内消费，assess/verify 各独立核验一次。新 proof 锁定本次动态 raw receipt 与独立需求，无旧历史证据导入。

当前完整分支名册由原核从 AST 重建。若声明域中全部属于某分支，另一分支的 NO_POINTS_IN_EXACT_DECLARED_DOMAIN_NOT_GLOBAL_UNREACHABILITY 是空点集的精确结论，不是全局不可达。原 Stage52 消费者仅接受已占据的分支点组；新 owner 独立核对 source roster、分支 id、guard 和退出一致、非空组与显式空组，把占据组的点分割传给原消费核，保留原分支和空组完整名册、原 source qualification 和语义来源在 proof/report 中。不篡改旧 owner、不伪造空组覆盖；原消费者仍检查占据组互斥和完整点集。未获语义资格的 OPEN 分支无完成时钟、无伪造 return；不因独立监视器为恒假消除 OPEN。

## 调用

    python3 -B scripts/sbs_current.py providers
    python3 -B scripts/sbs_current.py qualify --provider PYTHON_CURRENT_RAW_CALL --workspace /明确允许的/shadow --source-request experiments/assessment-current/requests/qualify-orientation-six.json
    python3 -B scripts/sbs_current.py assess --workspace /明确允许的/shadow --qualification experiments/assessment-current/receipts/qualification-orientation-six.json --request experiments/assessment-current/requests/assess-orientation-six.json
    python3 -B scripts/sbs_current.py verify --workspace /明确允许的/shadow --qualification experiments/assessment-current/receipts/qualification-orientation-six.json --request experiments/assessment-current/requests/assess-orientation-six.json --proof experiments/assessment-current/receipts/proof-orientation-six.json

qualify 的 stdout 是已签发原始回执，可由调用者保存（后续仍独立检查）；assess --proof 输出证明，verify 对明确 proof 重新校验。TS 和归档四种 provider/impact 继续走原范围。未提供当前源码、独立需求或支持的原语言范围时保留 UNKNOWN，拒绝任意执行器，不承诺当前源码全量、跨调用、物理运行或符号强度。详见阶段报告。
