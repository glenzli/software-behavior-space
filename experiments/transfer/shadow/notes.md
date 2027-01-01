# Shadow 比较入场和预览就绪

固定 Shadow 的 a7edad8b9097d9f2e30fd0fe993d738239f03a11 与 52aa1824b89c416f15a71337795b3bf52bbb1cbd。真实 Qt6 加载两个版本的 ReviewSelectionState.qml 和 ReviewComparisonState.qml，并在合成 QtObject 内执行从 ReviewWorkspace.qml 提取的 compareSelectedPhotos()。选择数从实际选择对象绑定。测试提供无照片文件的占位来源标识、合成导航应答和 culling arena 布尔属性。

## 可区分的比较历史

取两条历史，第一条只选已有预览的 A，第二条同时选已有预览的 A 和有身份而等待预览的 B。两者的默认 selectedVisualSnapshots() 都只含 A。共同调用 compareSelectedPhotos() 后，旧版两条都拒绝。新版只允许第二条入场，状态为 compareMode=true、comparisonReady=false、groupCount=2。两个窗格的预览来源都就绪时 comparisonReady 才成立。显式调用新版的 refreshDisplayedGroupPreviews() 后，合成导航返回 B 原身份的预览，双窗就绪变为 true。返回其他身份时仍为 false。

两个主窗都已就绪、仅比较组第三张仍在等待时，comparisonReady 保持 true。第三张使新版进入三成员组总览，旧版的正好两张守卫会拒绝。新版允许用 selectedVisualSnapshots(true) 保留等待成员。旧版没有此参数，证据将该投影标为 unsupported。Arena 激活与已在比较中的重入都被拒绝。两个不同 representationId 的同一 photoId 保留为独立成员。重复或缺失身份的防御路径用直接注入的异常选择映射验证，普通选择使用源码自带的复合键，不从注入结果推断 UI 能产生那些状态。

## 证据范围

两个固定版本各运行十二个合成选择夹具。旧版入场两次，新版入场八次。节点按初始数组、参数投影、守卫和原件快照的后置属性保留证据。离线 Node 逐项复算投影、入场、双窗、分组和两种受控预览返回。两版各自的原仓 review_comparison_state_contract_test.cpp 用 Qt 6.11.2、moc 与 C++20 原样编译执行通过。工作区切片外的导航、自动调度、后端、图像渲染与完整桌面入口未运行。
