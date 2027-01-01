(() => {
  const $ = (id) => document.getElementById(id);
  const d = window.SBS_DATA;
  const fmt = (n) => n.toLocaleString('en-US');
  const op = (c) => (c === '!' ? '等待' : c === 'X' ? '清空' : '提交 ' + c);
  const text = (word) => [...word].map(op).join(' → ');
  const pressed = (b, yes) => b.setAttribute('aria-pressed', String(yes));
  function tab(active) {
    for (const [name, id] of [
      ['sym', 'toSym'],
      ['contract', 'toCheck'],
      ['orders', 'toOrders'],
    ]) {
      $(name).hidden = active !== name;
      pressed($(id), active === name);
    }
  }
  $('toSym').onclick = () => tab('sym');
  $('toCheck').onclick = () => tab('contract');
  $('toOrders').onclick = () => tab('orders');
  if (location.hash === '#orders') tab('orders');

  for (const s of Object.keys(d.orders[353].groups)) $('mixedWord').add(new Option(text(s), s));
  $('mixedWord').value = 'ABA!';
  const locks = [0, 1, 2].map((i) => {
    const label = document.createElement('label'),
      select = document.createElement('select');
    label.append(document.createElement('span'), select);
    $('locks').append(label);
    for (const [v, t] of [
      ['*', '不限'],
      ['0', '保持'],
      ['1', '放行'],
    ])
      select.add(new Option(t, v));
    select.onchange = orders;
    return select;
  });
  function orders() {
    const data = d.orders[$('mixedVersion').value],
      word = $('mixedWord').value,
      scope = $('scope').value;
    const { rows, goal } = data.groups[word];
    locks.forEach((select, i) => {
      select.previousElementSibling.textContent = i + 1 + ' · ' + op(word[i]) + ' 后';
    });
    const allowed = rows.filter((r) =>
      locks.every((el, i) => el.value === '*' || Number(el.value) === r.schedule[i]),
    );
    const success = allowed.filter((r) => r[scope]).length;
    $('mixCaption').textContent = allowed.length + ' 种时序中，' + success + ' 种与约束相容';
    $('mixRows').innerHTML = allowed
      .map(
        (row) =>
          '<tr class="' +
          (row[scope] ? '' : 'inconsistent') +
          '">' +
          row.schedule.map((bit) => '<td>' + (bit ? '放行' : '保持') + '</td>').join('') +
          '<td><b>' +
          (row.out || '空') +
          '</b></td><td>' +
          (row[scope] ? '<b class="ok">有解</b>' : '<b class="bad">无解</b>') +
          '</td></tr>',
      )
      .join('');
    const status =
      success === 0
        ? '保留的每一种时序都与要求冲突。'
        : success === allowed.length
          ? '保留的时序都可由当前约束解释。'
          : '存在可行时序，也存在违反要求的时序。';
    $('explain').textContent =
      status +
      (scope === 'weak'
        ? '去掉查询名，求解器无需解释结果属于哪个请求。'
        : goal
          ? '按最后一次请求，结果应属于 ' + goal + '。'
          : '最后一次操作是清空，应当没有结果。');
    $('mixLearning').textContent =
      '同样没有显示结果的两个状态，在等待后可能分开。只凭公开读数和可控时序，SBS 主动查询了 ' +
      data.train +
      ' 条路径，区分出 ' +
      data.states +
      ' 个状态。五步范围实测 648 个外部操作串，其中 ' +
      data.hidden +
      ' 个只有混合时序才会暴露冲突。';
  }
  for (const id of ['mixedWord', 'mixedVersion', 'scope']) $(id).onchange = orders;
  $('unlock').onclick = () => {
    for (const lock of locks) lock.value = '*';
    orders();
  };
  orders();

  let word = 'CBCBD';
  function setWord(next) {
    word = next;
    const desktop = window.matchMedia('(min-width:761px)').matches;
    const controls = [...word].map((c, i) => {
      const options = [...'ABCDX!']
        .map((a) => {
          const disabled = a === '!' && (!i || word[i - 1] === '!' || word[i + 1] === '!');
          return (
            '<option ' +
            (disabled ? 'disabled ' : '') +
            (c === a ? 'selected ' : '') +
            'value="' +
            a +
            '">' +
            (desktop ? op(a) : a === '!' ? '等' : a === 'X' ? '清' : a) +
            '</option>'
          );
        })
        .join('');
      return (
        '<label>0' + (i + 1) + '<select aria-label="第 ' + (i + 1) + ' 步">' + options + '</select></label>'
      );
    });
    $('sequence').innerHTML = controls.join('');
    $('sequence')
      .querySelectorAll('select')
      .forEach(
        (s, i) =>
          (s.onchange = () => {
            word = word.slice(0, i) + s.value + word.slice(i + 1);
            $('sequence')
              .querySelectorAll('select')
              .forEach((control, k) => {
                control.querySelector('[value="!"]').disabled =
                  !k || word[k - 1] === '!' || word[k + 1] === '!';
              });
            sym();
          }),
      );
    sym();
  }
  function resultLabel(c) {
    if (c === '.') return '空闲';
    return '显示 ' + c.toUpperCase() + ' · ' + (c === c.toLowerCase() ? '零匹配' : '有匹配');
  }
  function sym() {
    const detail = Number($('detail').value),
      version = $('version5').value;
    const proof = d.five.rows[version],
      group = proof.groups[detail];
    const full = word + (word.endsWith('!') ? '' : '!');
    const schedule = Number($('timing5').value === 'returned');
    const actual = (script) => proof.results[2 * d.five.scripts.indexOf(script) + schedule];
    const type = detail ? proof.types : [['A', 'B', 'C', 'D']];
    const labels = ['α', 'β', 'γ', 'δ'];
    const seen = new Map(),
      used = new Map(),
      symbols = new Map();
    const representative = [...full]
      .map((c) => {
        const bucket = type.find((items) => items.includes(c));
        if (!bucket) return c;
        if (!seen.has(c)) {
          const n = used.get(bucket) ?? 0;
          symbols.set(c, detail && c === 'D' ? '∅' : labels[n]);
          used.set(bucket, n + 1);
          seen.set(c, bucket[n]);
        }
        return seen.get(c);
      })
      .join('');
    let first = [...word]
      .map((c) => {
        if (!seen.has(c))
          return '<div class="action fixed"><b>' + op(c) + '</b><small>固定动作</small></div>';
        return (
          '<div class="action ' +
          (detail && c === 'D' ? 'empty' : '') +
          '"><b>' +
          symbols.get(c) +
          '</b><small>' +
          c +
          ' → ' +
          seen.get(c) +
          '</small></div>'
        );
      })
      .join('');
    const orig = actual(full),
      rep = actual(representative);
    const hasDiff = [...orig].some(
      (c, i) => c !== '.' && (c === c.toLowerCase()) !== (rep[i] === rep[i].toLowerCase()),
    );
    const anyEmpty = word.includes('D');
    const matching = detail
      ? '同时保持了查询身份和结果是否为空。'
      : hasDiff
        ? '结果来自对应的查询，但匹配数量分属空与非空。当前约束允许合并这两条流程。'
        : '相同的查询仍然相同，不同的查询仍然不同。两条流程的每次发布都对应到相同位置。';
    const box = (title, s, output) =>
      '<div><small>' +
      title +
      '</small><div class="code">' +
      s +
      '</div><div class="result"><b>' +
      resultLabel(output.at(-1)) +
      '</b></div><small>发布轨迹　' +
      [...output].map((c) => (c === '.' ? '·' : c.toUpperCase())).join(' ') +
      '</small></div>';
    $('relations').innerHTML =
      '<div class="spread pad"><h3>约束下的同一模式</h3><span class="sub">' +
      (detail ? '∅ 单独表示没有匹配的查询' : 'α、β… 按首次出现命名') +
      '</span></div><div class="track">' +
      first +
      '</div><div class="caption">字母表示查询对象，X 表示清空，! 表示等待。' +
      (full.length > 5 ? '末尾自动补一次等待。' : '') +
      '</div><div class="outcomes">' +
      box('原流程 · 实测', full, orig) +
      box('代表流程 · 实测', representative, rep) +
      '</div><div class="summary"><b class="ok">' +
      (full === representative ? '已是本类代表' : '可以共享代表') +
      '</b>' +
      matching +
      (detail && anyEmpty ? ' D 不参与 A、B、C 的重命名。' : '') +
      '</div>';
    $('orbitcaption').textContent = '第 ' + version + ' 版 · ' + group.order + ' 种保留约束的重命名';
    const bars = [
      ['全量', 12000],
      ['只看归属', proof.groups[0].representatives],
      ['再看是否为空', proof.groups[1].representatives],
    ]
      .map(
        ([title, n], i) =>
          '<div class="bar"><span>' +
          title +
          '</span><div class="rail"><i style="width:' +
          n / 120 +
          '%;background:' +
          (i === 0 ? 'var(--muted)' : detail + 1 === i ? 'var(--main)' : 'var(--alt)') +
          '"></i></div><strong>' +
          fmt(n) +
          '</strong></div>',
      )
      .join('');
    const [training, table, fullTime] = proof.stats;
    $('reduction').innerHTML =
      '<div class="bars">' +
      bars +
      '</div><div class="summary"><b>' +
      fmt(group.representatives) +
      ' 个代表</b>当前观察下，和全量实测对照有 0 条不一致。若要检查空结果，仍只用 910 个代表，会错 ' +
      fmt(proof.groups[0].wrongRich) +
      ' 条。</div><div class="pair"><div class="metric"><small>全部动作表推算 · 只验归属</small><strong class="ok">' +
      table.toFixed(2) +
      ' ms</strong><small>另计提炼动作表 ' +
      Math.round(training) +
      ' ms</small></div><div class="metric"><small>全部真实控制器实测</small><strong>' +
      Math.round(fullTime) +
      ' ms</strong><small>只跑当前代表 ' +
      Math.round(group.nativeMs) +
      ' ms</small></div></div>';
  }
  for (const name of ['version5', 'timing5', 'detail']) $(name).onchange = sym;
  $('reset5').onclick = () => {
    $('detail').value = '0';
    $('version5').value = '493';
    $('timing5').value = 'held';
    setWord('CBCBD');
  };
  window.matchMedia('(min-width:761px)').addEventListener('change', () => setWord(word));
  setWord(word);

  let white = true,
    selected = -1,
    sub = -1;
  $('version').innerHTML = Object.entries(d.versions)
    .map(([n, v]) => '<option value="' + n + '">第 ' + n + ' 版　' + v.sha + '</option>')
    .join('');
  $('version').value = '353';
  $('words').innerHTML = d.scripts
    .map((s, i) => '<option value="' + i + '">' + s + '　' + text(s) + '</option>')
    .join('');
  function choose(script) {
    $('words').value = String(d.scripts.indexOf(script));
    refresh();
  }
  function refresh() {
    selected = -1;
    sub = -1;
    render();
  }
  function label(s) {
    if (s === 'idle') return '空闲';
    if (s === 'clearing') return '清空待确认';
    return (s.startsWith('wait.') ? '等待 ' : '显示 ') + s.at(-1);
  }
  const publicState = (f) => (f.r ? '显示 ' + f.q : f.b ? '忙 · 无结果' : '闲 · 无结果');
  const names = { F: '后台完成', P: '投递', T: '刷新', X: '清空' };
  const events = { R: '结果通知', S: '状态通知', K: '取消请求', W: '工作线程接单' };
  function render() {
    const policy = $('policy').value,
      version = $('version').value,
      held = $('timing').value === 'held';
    const spec = d.profiles[policy],
      v = d.versions[version];
    const wi = Number($('words').value),
      word = d.scripts[wi],
      index = wi * 2 + Number(!held);
    const data = v.policies[policy];
    pressed($('white'), white);
    pressed($('black'), !white);
    document.querySelectorAll('[data-word]').forEach((b) => pressed(b, b.dataset.word === word));
    $('choices').hidden = !!spec.issues;
    $('overview').hidden = !!spec.issues;
    $('micro').hidden = !!spec.issues || !white;
    if (spec.issues) {
      $('trace').innerHTML =
        '<div class="summary"><b class="bad">' +
        (policy === 'both' ? '设计冲突' : '约束缺失') +
        ' · 12 处</b>最短组合为提交 A → 提交 B。' +
        (policy === 'both'
          ? '一条要求下一次发布 A，另一条要求发布 B。没有结果能同时满足两者。'
          : '新请求到来时，没有规定保留 A 还是改为 B，无法给实现打分。') +
        '</div><p class="pad">设计检查未通过，暂停实现验收。</p>';
      $('micro').innerHTML = '';
      $('overview').innerHTML = '';
      return;
    }
    const expected = spec.expected[wi],
      frames = v.routes[index].map((id) => d.frames[id]),
      blocks = d.sequences[index];
    let offset = 0;
    const detail = expected.map((goal, i) => {
      const start = offset;
      if (i) offset += blocks[i - 1].length;
      const f = frames[offset],
        bad = goal !== f.state && !(goal === 'clearing' && f.state === 'idle');
      return { goal, f, bad, start, end: offset };
    });
    const mismatch = detail.findIndex((s) => s.bad);
    const fail = data.first[index];
    if (selected < 0) selected = white && mismatch >= 0 ? mismatch : fail >= 0 ? fail : expected.length - 1;
    const steps = detail
      .map(({ goal, f, bad }, i) => {
        const state = white
          ? '<div><small>实现映射</small><span class="' +
            (bad ? 'warn' : '') +
            '">' +
            label(f.state) +
            '</span></div>'
          : '';
        return (
          '<button class="step ' +
          (fail === i ? 'broken' : '') +
          '" aria-pressed="' +
          (selected === i) +
          '"><small>0' +
          i +
          '</small><strong>' +
          (i ? op(word[i - 1]) : '起点') +
          '</strong><div><small>抽象承诺</small><span>' +
          label(goal) +
          '</span></div>' +
          state +
          '<div><small>黑盒观察</small><span class="' +
          (fail === i ? 'bad' : '') +
          '">' +
          publicState(f) +
          '</span></div></button>'
        );
      })
      .join('');
    const earlier = data.hidden.find(([s, m]) => s === word && m === $('timing').value);
    const message =
      fail < 0
        ? '公开观察均符合这条流程的要求。'
        : '第 ' +
          fail +
          ' 步首次不符，应当' +
          label(detail[fail].goal) +
          '，实际' +
          publicState(detail[fail].f) +
          '。';
    const diagnostic = white && mismatch >= 0 ? '内部映射在第 ' + mismatch + ' 步已经偏离。' : '';
    $('trace').innerHTML =
      '<div class="steps" style="--n:' +
      expected.length +
      '">' +
      steps +
      '</div><div class="summary"><b class="' +
      (fail < 0 ? 'ok' : 'bad') +
      '">' +
      (fail < 0 ? '本条通过' : '本条失败') +
      '</b>' +
      message +
      diagnostic +
      (earlier
        ? '<br><button id="earlier">在 ' + earlier[2].slice(0, -1) + ' 后提前等待，查看反例 →</button>'
        : '') +
      '</div>';
    document.querySelectorAll('.step').forEach(
      (button, i) =>
        (button.onclick = () => {
          selected = i;
          sub = -1;
          render();
          document.querySelectorAll('.step')[i].focus({ preventScroll: true });
        }),
    );
    if (earlier) $('earlier').onclick = () => choose(earlier[2]);
    if (white) {
      const row = detail[selected];
      if (sub < 0) sub = row.end;
      const f = frames[sub],
        timeline = ' ' + blocks.join('');
      const cuts = Array.from({ length: row.end - row.start + 1 }, (_, j) => {
        const i = row.start + j,
          a = timeline[i];
        return (
          '<button aria-pressed="' + (sub === i) + '">' + (j ? names[a] || op(a) : '动作前') + '</button>'
        );
      }).join('');
      const phase =
        f.phase === 'idle'
          ? '无活动任务'
          : f.worker + (f.phase === 'running' ? ' 正在后台运行' : ' 已返回，等待界面投递');
      const active = f.pending ? '，接下来处理 ' + f.pending : '';
      const ev = [...f.events].map((c) => events[c]).join('、') || '无';
      $('micro').innerHTML =
        '<div class="details"><div class="spread"><h3>第 ' +
        selected +
        ' 步 · 内部执行</h3><span class="' +
        (f.blocked ? 'warn' : 'ok') +
        '">' +
        (f.blocked ? '需要向前重放' : '可恢复值检查点') +
        '</span></div><div class="events">' +
        cuts +
        '</div><p>' +
        phase +
        active +
        (f.drop && f.worker ? '，当前结果将被丢弃' : '') +
        '。</p><p class="sub explain">本次事件　' +
        ev +
        '　·　不宜恢复的条件　' +
        (v.rule.includes('task.returned') ? '忙碌或有结果待投递' : '忙碌') +
        '</p></div>';
      document.querySelectorAll('.events button').forEach(
        (b, j) =>
          (b.onclick = () => {
            sub = row.start + j;
            render();
            document.querySelectorAll('.events button')[j].focus({ preventScroll: true });
          }),
      );
    }
    const all = Object.entries(d.versions)
      .map(([n, u]) => {
        const [pass, fail] = u.policies[policy].stats[0];
        return (
          '<button aria-pressed="' +
          (version === n) +
          '" data-version="' +
          n +
          '">第 ' +
          n +
          ' 版<span>' +
          pass +
          ' / ' +
          (pass + fail) +
          '</span></button>'
        );
      })
      .join('');
    $('overview').innerHTML =
      '<div class="panel-head"><h2>各版通过的流程</h2><span class="sub">设计自检通过 · ' +
      spec.states +
      ' 个状态 · ' +
      spec.edges +
      ' 条合法转移</span></div><div class="stamps">' +
      all +
      '</div><p>第 ' +
      version +
      ' 版有 ' +
      data.timing +
      ' 组相同输入因时序而显示不同查询。' +
      data.hidden.length +
      ' 条通过的流程可通过提前等待暴露反例。</p>';
    document.querySelectorAll('[data-version]').forEach(
      (b) =>
        (b.onclick = () => {
          $('version').value = b.dataset.version;
          refresh();
        }),
    );
  }
  for (const name of ['version', 'timing', 'policy', 'words']) $(name).onchange = refresh;
  document.querySelectorAll('[data-word]').forEach((b) => (b.onclick = () => choose(b.dataset.word)));
  $('black').onclick = () => {
    white = false;
    refresh();
  };
  $('white').onclick = () => {
    white = true;
    refresh();
  };
  choose('AB!');
})();
