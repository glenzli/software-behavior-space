# 同一有限/余有限代数怎样处理多语言三值符号前像

[数学规则](../../docs/symbolic-preimages.md) · [独立谓词基](request.json) · [归档证书](receipts/proof.json)。

复用阶段63/66两份此前已核验不同抽象作用域回执，以及阶段51/54/60旧有限
名册、原有 point/row/journal 引用和投影关系。旧源码/模型未重核编译，不运行
应用、原件、native 或物理探针。本期归档核验只按精确 byte pin 绑定旧证据并
复算独立三值前像规则。新的数学监视合同不注册为旧 native monitor 或当前
评估入口；旧语言参数 wire 不转换为同一类型，无新实际源行或旧历史迁移。

[共同代数](../../src/symbolic_preimages/core.py)用 tail XOR 有限支持做交并、相对补、
非空/覆盖和三值终止分区，数学闭包不依赖语言值表示。固定 archive adapter
分别提供 TS code-unit 与 Python canonical signed decimal、源格子、读值、
前像及精确大小/非空见证。既有两个专用 monitor 和证书原样不动。范围仅为
常量、参数、固定前缀 exact-int 消息、已获证完成退出字段和有限 eager array，
以及 eq/ne/contains、not、ordered and；任意语言表达式、record 构造及不具
有限支持的新算子均未获证。actualRuntime=UNKNOWN，mayPromoteLive=false。

## 独立旧名册对照

独立请求各含13个谓词基，生成全部有序二元组合及 not、嵌套和三元变体，
去重后每种语言221式。先在各自已获证抽象域算 T/F/U 前像（无需遍历补集），
再仅在原8/19已声明旧点投影，与固定 `src/feedback/monitor.py` data-only
求值相对照。只接受已获证比较及原有限 ASCII 字符串/安全整数；原生 surrogate
编码桥与 TS input / protocol text 未合格比较明确拒绝，不将投影当成任意新域
wire 桥或真正的调用。两个比较旧 scope 与新数学 scope refs 始终分别保存。

| 项目 | Python | TypeScript |
| --- | ---: | ---: |
| 独立公式数 | 221 | 221 |
| 原已声明点 | 8 | 19 |
| 旧点监视对照 | 1768 | 4199 |
| T/F/U 对照计数 | 393/772/603 | 898/2443/858 |
| 标签差异 | 0 | 0 |
| 符号公式节点访问 | 2634 | 3315 |
| 符号 atom 前像访问 | 1206 | 1559 |
| 最大源键∪已访问 atom 有限支持 + 余格 | 6 | 7 |

共442个公式-作用域实例、5967个旧点对照，标签全部一致。访问数是符号计算
工作计数；旧证据准入及独立逐点对照另计，不是耗时加速或新源码验证量。
有限点对照不证明巨大/无限补集；全覆盖来自已获证源符号结构与有限/余有限
集合代数和有序三值归纳。分区上界仅适用已给定的有限 atom 支持；任意表达式
不保证如此少。数学非空见证也不构成实际输入、运行次数或查询预算保证。

## 对抗控制

34项 Python、21项 TS 控制，另有3个真正旧 OPEN 源作用域的错接入拒绝。
Python 域 N=18014398509481983。示例：

- 先 false 后缺读：N 个 PASS；先 message 再 false：N−4 PASS、4 UNKNOWN。
- 两次同字段读仍有4个正常 RETURN 缺 exception.message，`not` 不抹掉 U。
- eager array 即使长度不等或第一个 contains 元素已经匹配，后面的缺读仍 U；
  先 RAISE guard 可跳过正常分支该读。合法但不能匹配的消息文本，guarded 为全 PASS，
  unguarded 仍有4个 U。错误 decimal wire / 类型不作为已定义不等。
- TS 两个不同 surrogate 文字前像各精确单点；剩余仍可数无限。`contains` 不把
  typed code-unit scalar 的 wire 列表当作实际观察数组。拒绝错 sort、非法 unit、
  null/boxed wire；未获证比较为 UNKNOWN，限定旧投影也拒绝其比较。
- 旧 matrix、mixed、DOM 名册的1/2/1 OPEN 行没有完成时钟；错接到新完整
  数学证书的旧作用域被拒，常假独立监视也不能关闭这些 OPEN 源。

U 在最终证书中只聚合分类，**逐次读出现/缺口理由的完整 ledger 尚未实现**；
内部区分已知缺字段、未获证观察及比较，不能因此声明新的实际监视权限或 native
诊断等价。资格缺口是保守未知，不代表某个实际值不存在。原先 source qualification
与 native monitor owner 未变。

## 静态验收

专项运行：

```sh
python3 -I -S -B test/symbolic_preimages/test_certificate.py -v
```

从仓库根目录冷复验归档（没有新增 CLI）：

```sh
python3 -I -S -B - <<'PY'
import sys,json
from pathlib import Path
sys.path.insert(0,str(Path.cwd()))
from src.symbolic_preimages.certificate import check_archive
print(json.dumps(check_archive(),sort_keys=True,separators=(',',':')))
PY
```

专项6项全通过，包括10项 resealed 篡改控制（旧标签、数学计数、作用域、未知
删减、假 ledger/native 权限、伪证据 pins、OPEN 提升等），另查精确集合代数、
未知读顺序、重复字段、非整数 JSON、旧作用域错接入。归档 check 重新计算一次
实验结果，旧源码证书复用精确 SHA，而非新源码资格或实际运行。

固定归档 SHA-256 `f771ce0052904f3e524f7061e3b3140712d529f5d5c7799be2ebd7b76f7f7d34`，
seal `2b4b47f2592348acf522b366fb3d6d4197b60dafa19142461bbacade91ee3ed8`。
两次独立冷复验输出相同 SHA-256
`c7f7c2536217b968ed8f8b3859d2cb82054ca506957a16e5783681c826afe92e`。
