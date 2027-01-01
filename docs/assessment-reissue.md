# 显式原需求重发：维护事务而不是换范围（阶段 74）

仍使用持久 scripts/sbs_current.py 的 maintain。原 Stage71 目录记录、inspect、compare、原 source qualification 和单项/批 proof owner 均保留原字节。新增 maintain reissue，仅接受已有当前有限 stateless raw TS/Python 的独立要求或同事务批要求；显式指定旧证和两个受允许的本地 workspace，不运行应用、不执行实际观察、不从 Git 或外部服务自动取得源码。

## 从旧记录构造请求

旧 record 必须用明确旧 workspace、request、qualification 和 proof 由原 owner 完整独立复验。自封印的旧记录、旧历史运行或同名函数都不能替代这一步；原原件遗失/漂移或旧 owner 不再可复验时拒绝这条维护事务，不猜测原要求或重建缺失原件。当前 workspace 的固定相对源路径及 entry 仍由当前原 owner 限定，按实际 bytes 得新 SHA。只将原请求的 qualificationRequest.source.sha256 替换为这一当前 SHA，逆向替回旧 SHA 时整个 canonical request 必须与原独立请求完全相同。原 caller 标识、参数类型、**完整有序声明域**、原独立 requirement 或有序 requirements 列表、目标、适用钟与观察权限不变；不允许提供新 caller 或新独立谓词。改变它们需要另建记录，而不是重发原主张。

--plan 先完成旧记录复验，并给出上述明确新 qualification/assessment request，记录新来源 bytes identity 和原完整请求，无新的 source qualification/proof，不能宣称当前需求成立。可选择保存此计划，在明确 --execute 时用 --approved-plan 绑定其精确内容。执行时重新独立准备；仅在原记录、实际新/旧源 bytes、受允许 workspace、owner 和所有计划输入完全匹配时接受批准计划。计划记录两端 resolved workspace 与固定相对 source 的 hash；相同 bytes 的另一 workspace 不是原计划批准的同一根。原独立旧 proof 自身仍可在符合其原条件的其他原字节快照上独立复验，工作区批准键并非源语义 identity。根绑定不是文件系统锁或暂态无变化证明。

## 明确执行与证据

--execute 为静态维护动作的明确授权，不需要另外用户提供新 request 或调用者域。不复用上次已检计划的可信 Boolean，先独立复验旧记录并构造当前计划。随后原 source qualifier 的 single 签发当前 raw qualification，原单项或批 proof owner 以原需求再次独立检查当前资格回执并签发当前 proof；现有维护 intake 对该新 proof 明确独立复验一次，形成新版本 record。它消费原 owner 签发的证书，而不是另一个重复的 solver。最后对已经独立审查的两个记录应用阶段71比较，末尾重绑双方 source/req/receipt/proof/tool bytes 和 workspace identity，不为比较再重复 owner 原核。新/旧记录必须逻辑 catalogKey 相同、原完整 caller 与独立要求相同、当前原域已有明确新结果且没有加入/移除任何点；否则拒绝本事务。解释语义合同或 parser/environment/clock/observation/authority 变化依然由现有原 scope 验证与比较拒绝，不自动跨合同运输。

因此一次 plan 只做一次旧 owner check，后续一次 execute（不包括此前独立 plan）包含旧 proof check 1、新 qualifier issuance 1、新 assessment issue 1（一次 qualifier recheck）、新 record intake proof check 1（一次 qualifier recheck），比较额外原核 check 0。单项或 batch 均不为每一个独立需求反复做 source qualification。原资格核、原 typed roster 和 monitor 每次都遵循自己的既有验证规则。本期不改变旧 intake 的独立证明核验要求，也不声称跨请求、跨事务或长期缓存已验句柄。

结果是一个可保存的 bundle：明确计划、当前原始 qualification receipt、完整当前 assessment proof、原域比较和新 currentRecord。所有原输入、当前 proof/record 版本、owner 与 scope 可追溯，不自动写目录、不修改生产代码或推送。内部仅在临时目录写 canonical UTF-8 request/qualification/proof 快照，清理临时文件；签发和读入 bundle 一致限制 canonical UTF-8 加输出换行在 4 MiB，原 request/qualification/proof 各自字节预算继续适用。若用户需保存新证据，从 plan.newAssessmentRequest、newQualification、newAssessmentProof、comparison.currentRecord 各取对应 JSON，以 canonical 序列化并附换行，不改变其原输入字节身份。--check 对已保存 bundle 的原输入和明确 workspace 重做独立事务，比较完整规范内容，不将自封印当作已验证。

当前源资格如果只得 OPEN，明确原域 reissue 只能给 UNKNOWN，不能把未支持代码或旧历史行当作已完成。旧 record 继续属于其被验证的旧版本，新的原域结果来自明确新 proof，不来自旧证自动转移。实际运行 UNKNOWN、无物理时钟/跨调用/探针/实际权限声明。inspect 仍为 metadata-only，不自动触发 reissue。

## 用法

    python3 -B scripts/sbs_current.py maintain reissue --record ORIGINAL_RECORD.json --old-workspace /允许的旧字节快照 --old-request ORIGINAL_REQUEST.json --old-qualification ORIGINAL_QUAL.json --old-proof ORIGINAL_PROOF.json --workspace /允许的当前源 --plan

将 stdout 保存为 plan 后，以同样参数改成 --execute --approved-plan APPROVED.json 即明确静态重发；也可直接显式 --execute（仍重新独立准备，不信任用户传入的自报计划）。保存完整 bundle 后，同样参数 --check BUNDLE.json 独立重做。不同 root 时须新建并明确批准计划，原数学源 proof 本身不被 workspace hash 改变。详见阶段报告。
