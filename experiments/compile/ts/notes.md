# TypeScript 原件抽取

[适配器](adapter.mjs)使用本机已安装的 TypeScript 6.0.3 编译器 AST。Git 对象由完整提交和仓内相对路径读取，每个入口、类型声明与被调用助手都保留行号和完整源文件 SHA-256。编译器首先核对版本和文件摘要。其安装位置可通过 `SBS_COMPILE_TYPESCRIPT` 指定。

Paint 的 `Tool` 来自 `typeof tools[number]['id']`。抽取器检查常量数组、属性和类型查询，再从三版提取 14、15、19 个合法字符串。新版选择规则会内联同文件的 `isImageSelectionTool`。主对照只比较三版共同合法的 14 个输入；新增 `wand` 和 `range` 在旧类型域外。目录中的图标导入既没有进入计算闭包，也不会在原件采集中加载。

Rhythm 的源形参是 TypeScript `number`，共同 IR 只承诺安全整数。在这个输入域内 `Number.isInteger` 恒真，随后核对包含端点的区间判断；原件仍执行完整的整数检查。相同 IR 的三个版本各保留自己的原件来源。

Storybook `ProjectHistory.undo` 保留 AST 读写报告。它读取 `canUndo` getter，随后更新 `index`，在下一行读取 `entries` 并调用构造时注入的 `clone`。数组下标、回调的别名和返回对象无法由布尔或整数 IR 覆盖。未读取的 `maxEntries`、`equivalent` 与 `canRedo` 也保留在扫描里。

原件采集复制受支持函数的文字定义，在空 VM 上下文转译执行。运行时不调用 IR 求值器，输入必须落在已声明的域。切片没有运行被排除的导入、类构造、DOM 或模块初始化。脚本拒绝匿名闭包、外部调用、不明名字、未证明的算术溢出以及不受支持的控制流。

```bash
node experiments/compile/ts/test.mjs
```

该命令只读固定源码并核对抽取与 IR，原件采集由主批统一入口另行完成。
