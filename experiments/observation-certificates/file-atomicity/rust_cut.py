"""Conservative whole-body token recognizer, not general Rust AST/MIR.
Exact source-level effect ordering; library IO/drop/transport semantics are contracts.
"""
import re,hashlib,json
def sha(s):return hashlib.sha256(s.encode()).hexdigest()
def need(b,m):
 if not b:raise ValueError(m)
# Source contains no raw-string/nested-block-comment syntax in admitted methods.
LEX=re.compile(r'\s+|//[^\n]*|/\*.*?\*/|"(?:\\.|[^"\\])*"|[A-Za-z_][A-Za-z_0-9]*|[0-9][0-9_]*|::|->|=>|!=|==|>=|<=|\+=|-=|\|\||&&|.',re.S)
def lex(s):
 return [(m.group(),m.start(),m.end()) for m in LEX.finditer(s) if not(m.group().isspace() or m.group().startswith(('//','/*')))]
def toks(s):return [v[0] for v in lex(s)]
def body(s,name):
 t=lex(s);p=[i for i in range(len(t)-1) if t[i][0]=='fn' and t[i+1][0]==name]
 need(len(p)==1,'unique fn '+name);i=p[0]
 j=next(k for k in range(i+2,len(t)) if t[k][0]=='{')
 depth=0
 for k in range(j,len(t)):
  depth+=int(t[k][0]=='{')-int(t[k][0]=='}')
  if not depth:return s[t[j][1]+1:t[k][1]],t[j][1]+1
 raise ValueError('unclosed '+name)
# Exact allowed complete body shapes. External call effects are not inferred
# from name: they are registered typed contracts with UNKNOWN alternatives.
T={
'reserve':'''
 if more > self.limit - length { return Err(format!("文件超过 {} MiB。", self.limit / (1024 * 1024))); }
 Ok(())
''',
'append_file_stream':'''
 let (id, bytes) = file_packet(request)?;
 tauri::async_runtime::spawn_blocking(move || {
 let streams = app.state::<Streams>();
 let mut files = streams.files.lock().map_err(|error| error.to_string())?;
 let file = files.pending.get_mut(&id).ok_or("保存已结束。")?;
 file.reserve(file.length, bytes.len())?;
 file.temporary.write_all(&bytes).map_err(|error| error.to_string())?;
 file.length += bytes.len(); Ok(())
 }).await.map_err(|error| error.to_string())?
''',
'stage_file_stream_chunk':'''
 let (id, bytes) = file_packet(request)?;
 tauri::async_runtime::spawn_blocking(move || {
 let streams = app.state::<Streams>();
 let mut files = streams.files.lock().map_err(|error| error.to_string())?;
 let file = files.pending.get_mut(&id).ok_or("保存已结束。")?;
 let offset = file.spool.as_ref().map_or(0, |spool| spool.length);
 file.reserve(offset, bytes.len())?;
 if file.spool.is_none() {
 let parent = file.target.parent().ok_or("保存位置无效")?;
 let spool = tempfile::tempfile_in(parent).map_err(|error| error.to_string())?;
 file.spool = Some(Spool { file: spool, length: 0, });
 }
 let spool = file.spool.as_mut().unwrap();
 spool.file.seek(SeekFrom::Start(offset as u64)).and_then(|_| spool.file.write_all(&bytes)).map_err(|error| error.to_string())?;
 spool.length += bytes.len();
 Ok(offset)
 }).await.map_err(|error| error.to_string())?
''',
'file_packet':'''
 let InvokeBody::Raw(packet) = request.body() else { return Err("需要二进制文件数据。".into()); };
 if packet.len() <= 4 || packet.len() > 4 + MAX_CHUNK { return Err("文件数据分块大小无效。".into()); }
 let id = u32::from_le_bytes(packet[..4].try_into().unwrap());
 Ok((id, packet[4..].to_vec()))
''',
'take_file':'''
 app.state::<Streams>().files.lock().map_err(|error| error.to_string())?.pending.remove(&id).ok_or_else(|| "保存已结束。".into())
''',
'publish':'''
 if file.length == 0 { return Err("文件内容不完整。".into()); }
 file.temporary.as_file().sync_all().map_err(|error| error.to_string())?;
 file.temporary.persist(&file.target).map_err(|error| error.error.to_string())?;
 Ok(())
''',
'finish_file_stream':'''
 tauri::async_runtime::spawn_blocking(move || publish(take_file(&app, id)?)).await.map_err(|error| error.to_string())?
''',
'cancel_file_stream':'''
 app.state::<Streams>().files.lock().map_err(|error| error.to_string())?.pending.remove(&id);
 Ok(())
''',
'drop':'''
 if let Ok(mut registry) = self.0.lock() { registry.assembling = false; }
''',
'assemble_file_stream':'''
 tauri::async_runtime::spawn_blocking(move || {
 let streams = app.state::<Streams>();
 let mut registry = streams.files.lock().map_err(|error| error.to_string())?;
 if registry.assembling { return Err("已有一份 PSB 正在拼装。".into()); }
 let mut file = registry.pending.remove(&id).ok_or("保存已结束。")?;
 if file.length != 0 { return Err("PSB 输出位置已写入数据。".into()); }
 let mut spool = file.spool.take().ok_or("保存没有可读取的暂存数据。")?;
 registry.assembling = true; drop(registry);
 let _slot = AssemblySlot(&streams.files);
 let mut buffer = vec![0; COPY_BUFFER];
 let mut inline = 0;
 for part in parts { match part {
 StagedPart::Bytes { bytes } => {
 if bytes.len() > MAX_CHUNK - inline { return Err("PSB 文件头超过上限。".into()); }
 inline += bytes.len();
 file.reserve(file.length, bytes.len())?;
 file.temporary.write_all(&bytes).map_err(|error| error.to_string())?;
 file.length += bytes.len();
 }
 StagedPart::Range { offset, size } => {
 if offset > spool.length || size > spool.length - offset { return Err("暂存数据范围无效。".into()); }
 file.reserve(file.length, size)?;
 spool.file.seek(SeekFrom::Start(offset as u64)).map_err(|error| error.to_string())?;
 let mut remaining = size;
 while remaining > 0 {
 let length = remaining.min(buffer.len());
 spool.file.read_exact(&mut buffer[..length]).and_then(|()| file.temporary.write_all(&buffer[..length])).map_err(|error| error.to_string())?;
 remaining -= length;
 }
 file.length += size;
 }
 } }
 drop(spool); publish(file)
 }).await.map_err(|error| error.to_string())?
''',
'start':'''
 let name = target.file_name().ok_or("文件名无效")?.to_string_lossy().into_owned();
 let parent = target.parent().ok_or("保存位置无效")?;
 let streams = app.state::<Streams>();
 let mut registry = streams.files.lock().map_err(|error| error.to_string())?;
 if registry.assembling || !registry.pending.is_empty() { return Err("已有一份文件正在保存。".into()); }
 let temporary = Builder::new().prefix(".paint-save-").tempfile_in(parent).map_err(|error| error.to_string())?;
 let id = streams.next_id.fetch_add(1, Ordering::Relaxed);
 registry.pending.insert(id, Pending { target, temporary, length: 0, limit, spool: None, }, );
 Ok(Ticket { id, name })
'''
}
SEEK='spool.file.seek(SeekFrom::Start(offset as u64)).and_then(|_| spool.file.write_all(&bytes))'
UNSEEK='spool.file.write_all(&bytes)'
# Ordered source anchors for typed port obligations. Effect descriptions are
# independent registered semantics, not an assertion that Rust IO is atomic.
E={
'reserve':[('more > self.limit - length','logical limit guard; rejects before write')],
'file_packet':[('packet.len() <= 4 || packet.len() > 4 + MAX_CHUNK','packet length guard'),('u32::from_le_bytes(packet[..4].try_into().unwrap())','little-endian ticket decode')],
'start':[('registry.assembling || !registry.pending.is_empty()','reject busy before allocation'),('Builder::new().prefix(".paint-save-").tempfile_in(parent)','external temporary acquire'),('streams.next_id.fetch_add(1, Ordering::Relaxed)','increment id'),('registry.pending.insert','owner insert')],
'append_file_stream':[('files.pending.get_mut(&id)','borrow existing owner; missing exits'),('file.reserve(file.length, bytes.len())?','capacity reject precedes effect'),('file.temporary.write_all(&bytes).map_err(|error| error.to_string())?','external write; may mutate prefix before Err'),('file.length += bytes.len()','logical length increment only on successful write')],
'stage_file_stream_chunk':[('let offset = file.spool.as_ref().map_or(0, |spool| spool.length);','logical offset read'),('file.reserve(offset, bytes.len())?','capacity guard'),('file.spool = Some(Spool { file: spool, length: 0, });','owner spool acquire before write'),(SEEK,'seek to logical offset then external write; Err may follow prefix mutation'),('spool.length += bytes.len()','logical spool length increment after success')],
'take_file':[('.pending.remove(&id)','remove pending owner before publish')],
'publish':[('file.length == 0','reject empty'),('file.temporary.as_file().sync_all().map_err(|error| error.to_string())?','sync failure exits before persist'),('file.temporary.persist(&file.target).map_err(|error| error.error.to_string())?','opaque publication contract')],
'finish_file_stream':[('publish(take_file(&app, id)?)','take before publish even if later failure')],
'cancel_file_stream':[('.pending.remove(&id)','remove only pending ownership; no target operation')],
'drop':[('self.0.lock()','conditional lock succeeds'),('registry.assembling = false','release slot only if lock succeeds')],
'assemble_file_stream':[('if registry.assembling','busy reject before take'),('registry.pending.remove(&id)','consume ticket'),('file.length != 0','length reject after take'),('file.spool.take().ok_or("保存没有可读取的暂存数据。")?','spool reject after take'),('registry.assembling = true','set slot'),('let _slot = AssemblySlot(&streams.files);','RAII guard constructed'),('for part in parts','ordered part loop'),('bytes.len() > MAX_CHUNK - inline','inline budget guard'),('file.reserve(file.length, bytes.len())?','logical capacity guard'),('file.temporary.write_all(&bytes).map_err(|error| error.to_string())?','inline write'),('file.length += bytes.len()','inline length after successful write'),('offset > spool.length || size > spool.length - offset','logical range guard'),('file.reserve(file.length, size)?','range capacity guard'),('spool.file.seek(SeekFrom::Start(offset as u64)).map_err(|error| error.to_string())?','spool seek'),('while remaining > 0','bounded copy loop'),('spool.file.read_exact(&mut buffer[..length]).and_then(|()| file.temporary.write_all(&buffer[..length])).map_err(|error| error.to_string())?','exact read then external write; possible prefix failure'),('remaining -= length','progress after successful substep'),('file.length += size','range length after whole copy'),('drop(spool); publish(file)','publish only after entire part loop')]
}
def qualify(src,facet='actual'):
 out={}
 for name,template in T.items():
  b,off=body(src,name)
  if name=='stage_file_stream_chunk' and facet=='no_seek':template=template.replace(SEEK,UNSEEK)
  need(toks(b)==toks(template),'unsupported complete Rust body '+name)
  ts=lex(b);values=[x[0] for x in ts];prev=-1;effects=[]
  for snippet,effect in E[name]:
   if name=='stage_file_stream_chunk' and snippet==SEEK and facet=='no_seek':
    snippet=UNSEEK;effect='external write at existing cursor; no reset'
   needle=toks(snippet);poss=[i for i in range(len(ts)-len(needle)+1) if values[i:i+len(needle)]==needle]
   need(len(poss)==1,'ambiguous/missing anchor '+name+' '+snippet)
   i=poss[0];need(i>prev,'effect order changed '+name);prev=i
   lo=off+ts[i][1];hi=off+ts[i+len(needle)-1][2]
   effects.append({'effect':effect,'line':src.count('\n',0,lo)+1,'source_sha256':sha(src[lo:hi]),'tokens':needle})
  out[name]={'body_sha256':sha(b),'semantic_key':sha(json.dumps(values,separators=(',',':'),ensure_ascii=False)),'effects':effects}
 return out
def variant(src):
 a='''spool
            .file
            .seek(SeekFrom::Start(offset as u64))
            .and_then(|_| spool.file.write_all(&bytes))'''
 need(src.count(a)==1,'unique stage seek anchor')
 return src.replace(a,'spool.file.write_all(&bytes)',1)
