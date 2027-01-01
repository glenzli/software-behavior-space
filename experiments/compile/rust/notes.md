# Rust 到公共行为 IR

`parser.rs` 使用 `syn` AST，输出语法形状和字节跨度。`adapter.mjs` 从固定 Git 对象取原始字节，按命名局部量、常量和模块别名封闭依赖，并检查窄整数运算的区间。`parser.mjs` 使用本机已有四项固定版本的包源码，在实验目录离线单线程构建语法前端。

| Wave 修订 | `valid_dynamics_times` |
| --- | --- |
| `1d6b02d` | `mix.rs` 存在，函数入口缺失 |
| `7470c95`、`dc8ce2d`、`cf34e65` | AST 提取出相同的三个闭区间判定 |

- 入参 `threshold` 为 `i16`，`attack` 和 `release` 为 `u16`。三个合法区间依次为 `[-6000, 0]`、`[1, 200]`、`[20, 2000]`。
- 来源包括 `assembly/mix.rs` 的入口和别名、`lib.rs` 的模块声明以及 `adjustment.rs` 的六项常量。候选 `adjustment/mod.rs` 必须缺席。重用需要同时检查三个源文件及缺席条件。
- 原模块扫描保存结构、枚举和字段来源。选中函数无需读取对象字段。`cf34e65` 的 `valid_chain` 接受 `&[AssemblyInsert]`，涉及迭代器和方法调用，拒答。

支持布尔和 `i8/u8/i16/u16/i32/u32` 标量、不可变命名绑定、条件、返回、同类型比较和短路、有区间证据的整数加减乘，以及直接标量的标准闭区间 `contains(&value)`。跨文件常量仅绑定唯一且无条件的 `crate` 模块别名和直接模块文件。泛型、可变借用、模块宏或通配导入、外部调用、动态分派、字符串和可能溢出的计算留在未知范围。

原件通道把 AST 锚定的函数、所用常量与 `use` 原件切片放入隔离探针，用 `rustc` 编译后批量调用。公共 IR 解释器独立产生预计结果。实验覆盖选定入口与依赖。上层调用、其他 feature 配置和应用生命周期需要各自的证据。

合成 `(-6000..=0).contains(&x)` 已使用同一前端验证闭区间、直接借用和 `i16` 形状。Wave 原仓 `assembly/mix/tests.rs` 的 DSP 插入往返测试已阅读，主实验执行的是隔离入口。逐版样本、时钟及审核见第十五期主归档。

主批的 Rust 部分共有五个修订位，提取三个、拒答两个。执行和独立冷轮各有 162 个原件输入，均与 IR 的标量结果一致。

```sh
node experiments/compile/cli.mjs plan experiments/compile/cohort.json
node --test --test-concurrency=1 test/compile-core.test.mjs
```

`plan` 重跑固定源码的静态提取与义务计算。已封存的结果可用 [归档复核入口](../continuation/notes.md#复核) 复算。
