# Wave C++ 归档源码、Clang AST 与有限投影调用资格

## 绑定

真实 Wave `apps/desktop/src/playback_session_handoff.hpp` 的当前字节 SHA-256
`639210ea0fb3bff98c36f75cf378796ca79344388be4780fa89bae55968c83ec`，
与[旧原件](../state-erasure/archive/original.hpp)相同。
复用 Stage38 原始归档 [Clang AST](../state-erasure/archive/ast.raw.jsonseq.gz)，
解压摘要 `5f6657f4081ba374297f7a6d70680708a0269aff079e7b8b3427bcfb1d56be9c`，
历史 Apple clang 21.0.0、arm64 Darwin、原 stub、源操作 IR、图和采样计划。
Stage38 seal `a928438a3ed96f0c1b0a12c14f71bdfaaa66e159b92dda7cf19ea8b27a197ca5`，
Stage42 cut seal `af43e8cb0969c4e83c7b9e1a07e229815df74aed28b77adf2a003c72583d07a1`。
当前未重新编译或启动原件，不需要 Clang 或应用执行。

## 精确条件投影

`collectRetired` 的独立 AST roster 对 if、比较及 integral cast、三个
外部库方法接收者、直接 this 的两个字段声明、SeqCst 常量和共同无条件
bool return 建立15个物理源 spans、两条完整路径。已有 scalar cut 由原核
重算，guard 和 ordered events 与新 AST roster 完整匹配。

| 旧前态 (reader count, nonempty) | 后态 | RETURN bool | 旧实际对应行 |
|---|---|---|---:|
| (0,false) | (0,false) | true |10|
| (0,true) | (0,false) | true |14|
| (1,false) | (1,false) | true |32|
| (1,true) | (1,true) | false |72|
| (2,false) | (2,false) | true |28|
| (2,true) | (2,true) | false |96|

六格共252条 Stage38 实际方法边界记录，全部经过原有 source/finite checker
与 Stage42 逐行投影核对，不增加任何实际观测数。2个零分支格的 journal
READ/WRITE/READ/EXIT，4个非零分支格 READ/READ/EXIT；已空时的 clear
仍是 WRITE。旧记录是前/后态/返回的历史对应，不是内部 journal 的实测。
新资格在调用者独立声明的具体六格上成立，既没有过滤 false，也不将旧
测试记录转成现实执行保证。

## 反例边界

- 混合请求 (0,false) 和 (3,true)：一个合格 RETURN、一个 OPEN；不把
  第三个 reader 当 false/实际拒绝。未在新声明域命中的分支仍显式保留。
- 实际 `publish`：14 个源码 spans，12 个 OPEN syntax sites（包含两次
  if、一次 return、重载/外部成员调用与 move/嵌套调用）。因缺语义资格，
  无完整 roster、后态、效果、返回值或异常结论。旧独立固定夹具观察仍有效，
  并不授权这个入口用其补上源语义。
- 比对物理 AST 的十个独立变异：读取序、零值、比较运算、字段 ID、接收者
  cast、额外 else/return、库方法名、宏展开位置、函数类型，均拒绝。
  源文件/AST 摘要、调用者域、重复点、错误 ownership 参数另拒绝；重封证书
  后省略分支/clear、反向 journal、伪造 after/RETURN/RAISE、旧行身份/位置/
  AST hash、将域外闭合、把 publish 假定为返回、篡改历史数量及运行时提升
  共15种拒绝。未编译这些变异。

限定一个 owner、两个 reader slot、最多三个 publish、保留外部 A/B
所有者、固定身份、成功的串行方法完成与 nonempty 投影。库内部、并发、
真实生命周期、异常与应用调用不在资格内。具体规则见
[归档资格接口](../../docs/cpp-qualification.md)。

## 复验收据

```bash
node --max-old-space-size=192 scripts/cpp_qualification.mjs --check experiments/cpp-qualification/receipts/proof.json
node --max-old-space-size=192 --test test/cpp-qualification.test.mjs
```

6 个 focused tests 全通过。两次独立静态检查输出字节相同 SHA-256
`c73ffbc8b87a0566c0bc41b45e02d57a3019efbb9c3298e3f39343bb9401739f`。
[proof.json](receipts/proof.json) SHA-256
`69c315c0f3ab255c2655096927fd89600737091e0ce343039030adbbaa269bcb`，
seal `dc9fa2d9c6ff84a24c44331850b0e4f9608a455528275dba6a336c3b11f9a235`。
以当前本机原字节和单件请求走 `--source` 路径，固定六格全合格；
单件 seal `a640a6cd66e189e1bfa55b3d831721d640f2b35dc63a83e5f268ba77d0ec87b4`。
这不是新 AST 编译或任意 C++ 原始文件的翻译；任何源码不同必须做新资格。
