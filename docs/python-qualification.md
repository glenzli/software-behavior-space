# 从原始 Python 字节到有类型的局部调用关系

这里把源资格化放在需求、策略与商之前。输入是独立声明的源文件字节身份、入口及调用者有限参数域，而不是一个声称已成功的行为关系。工具从原字节重新解析 AST，才核对支持的语言子集；缺少分支或来源不能由候选自报的覆盖率补齐。

## 信任边界与入口

新入口使用指定版本 CPython 3.14.2 的纯 AST 解析（明确 mode=exec、feature version 3.14、optimize=0，不生成应用字节码），通过实际解释器版本、cache tag、AST 模块和启动二进制字节指纹固定已审阅配置。安装的解析器是受信工具边界，这些指纹不是整套解释器动态库的完整性证明或任何生产环境的资格。复用第十五期已冻结的 guarded integer table AST template；新前端只调用其静态形状及提取函数，不调用其中隔离原件执行入口。不导入或执行被检查的应用模块、初始化器、回调或函数。

当前支持普通、唯一、无装饰的顶层函数，单个带 int 注解的普通参数，局部唯一整数字面量表，以及如下已验证结构：

1. 构造局部表；
2. 若精确整数不在表中，以标准 builtin ValueError 与固定前缀、整数默认格式抛出异常；
3. 否则返回该表的匹配整数。

复用旧提取器的静态形状、参数和 builtin 绑定检查，再拒绝入口本身为敏感 builtin 名称的情形，避免将同名选中函数误认成标准异常构造器。AST 位置使用 UTF-8 原字节区间；逐个核对入口、参数、局部表、guard、异常构造、raise、lookup、return、键和值的跨度。完整源文件哈希固定外部声明的扫描范围，但本期不执行模块，也不声称该函数在实际模块中已经正确绑定到外部调用者。

调用者合同明确是一条孤立串行直接函数调用完成边界，输入是各个独立声明的、JSON 安全整数编码的精确 Python builtin int（不是 bool/float、子类或对象）。要求标准 builtin/dict/f-string、成功局部表与异常/消息分配、不发生外部中断。这里只对该选中定义和明确前提证明投影值关系；真实模块初始化、导入、monkeypatch、对象身份、其他线程及分配失败均不获证。空持久状态投影只在该静态模板已资格化时成立，不代表任何真实环境无副作用。

## 从源 roster 到完整声明域

可信 AST template 独立核对一个 If、一个 Raise、一个 Return 以及完整三语句函数体。Guard 是成员否定（not in），真分支构造异常并 RAISE_TO_CALLER，假分支进入唯一正常返回。两分支与有序局部效果跨度由解析和模板直接导出，而非候选行为表的自报。令独立输入域为有限集 $D$，旧字典键集为 $K$，值映射为 $f:K\to\mathbb Z$。对每个 $x\in D$：

$$
x\notin K\Rightarrow \operatorname{RAISE}(\text{ValueError},p\mathbin{+}\operatorname{decimal}(x)),
\qquad
x\in K\Rightarrow \operatorname{RETURN}(f(x)).
$$

Guard 在完整 caller 域的精确成员判定转为已有 scalar BIL；仅 guard 为假时进入第十五期原正常返回 IR（其参数域仍为 K，不能把最后一个默认值当成越界结果）。两者由同一个已有类型和求值内核检查。RAISE 由狭义获证异常构造和精确整数格式生成带类型终结，不是 scalar RETURN、不是真假结果，也不是在实际源里删掉的输入。异常之后调用者如何捕获、恢复或继续需要另一个合格边界。局部效果保留参数绑定、表构造、成员 guard、查表/异常构造、RETURN/RAISE，均可回查源码跨度；不是新原件微时序记录。局部表身份按一次调用内声明位置绑定，不声称固定物理地址。

逐个求值并验独立 AST 分支 roster 的两个分支，检查覆盖的 pointRef 不重不漏。若某分支在 D 没有输入，记 NO_POINTS_IN_EXACT_DECLARED_DOMAIN_NOT_GLOBAL_UNREACHABILITY：这是对声明域的完整 guard 证明，不是源码全局不可达或拒绝。如果选中构造不在子集，则该输入的 R− 为空、R+ OPEN 且 carrierClosed=false；不能补前后态相等、返回 false、已知抛出或有限完成上载体。不支持的 AST 仍可产生有限语法位置清单，明确所有项只是 OPEN 语法候选，不冒充完整 CFG 或语义分支 roster。输入不符合调用者声明类型、绑定或新源哈希时，按适当边界拒绝资格或记 UNKNOWN；非声明输入没有证明，不是实际 source rejection。

## 可复验接口

单个请求为 sbs.python-raw-qualification-request/1，包含语言、仓内相对文件名、实际字节 SHA256、入口及上述 ISOLATED_STANDARD_PYTHON_3_14_EXACT_INT_CALL_V1 调用者合同的参数名与有限值。输出分开 sourceRef、scopeRef、semanticRef（解析配置、旧工具及本期资格实现哈希）、qualificationRef（来源、AST roster、跨度与合同）、actor/action/pointRef。每个已资格化条件点的 R− 与 R+ 指向同一带类型、效果和控制边界的局部行；其 exact 仅在声明域及来源前提下。与需求或安全谓词无关，未提前筛去异常。它不能单独组成任意真实跨步程序的迹证明。

```sh
node --max-old-space-size=192 scripts/python_qualification.mjs --source REQUEST.json SOURCE.py
node --max-old-space-size=192 scripts/python_qualification.mjs --source REQUEST.json SOURCE.py --check RECEIPT.json
```

复验从源字节重新生成 AST、guard、return IR、分支 roster、有限点及锚点，核对候选封印与当前完整结果。单个 raw source 入口不假定历史实际观察；旧记录须另外校验来源、作用域和每点对应。归档案例的额外核验仅加入已实际记录的四个 RETURN 与两个 RAISE，其他条件语义点不伪装成原件采集。所有实际运行观察权限仍 UNKNOWN。
