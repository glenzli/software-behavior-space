# Python 原件抽取

[适配器](adapter.mjs)通过已安装 Python 的标准 AST 检查函数签名、局部整数字典、成员守卫、`ValueError` 形状和返回的字典查询。源文件由固定 Git 对象提供，保存完整文件 SHA-256 和函数起始行。编译期只解析文本。

Shadow 的 `_orientation` 有四个合法输入，分别是 `0`、`3`、`5`、`6`。合法域写入共同 IR 的 `values`。字典查询的分支表达式只在这个有限域内求值，布尔值以及域外整数由共同执行器报告未知。异常守卫形状另有证据，独立探针会在主计划封存后执行 `1` 和 `2`，并记录 Python 实际抛出的异常。`_camera_matrix` 的对象访问和浮点矩阵计算超出该子集，拒绝记录仍保留访问与调用位置。

采集只编译原始函数 AST 节点，不执行原模块导入或初始化。运行环境只提供这一片段需要的 `int` 和 `ValueError`。这项观察覆盖四个方向标签的映射，不涉及相机方位识别或 DNG 读写。

```bash
mkdir -p runs/compile/python
node experiments/compile/python/test.mjs
node experiments/compile/projection/python-boundary.mjs --check
```

测试核对静态抽取与 IR。最后一条命令只复核已采集的独立异常记录。
