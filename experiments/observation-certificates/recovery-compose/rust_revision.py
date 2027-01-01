"""Strict whole-token body qualifier for native save revision protocol."""
import sys,hashlib,json
from pathlib import Path
R=Path(__file__).resolve().parent;pins=json.loads((R/'pins.json').read_text())
P=Path.home()/'lab/code-formalization/experiments/observation-certificates/file-atomicity'
if not P.exists():P=Path('/tmp/sbs-astra62-file-atomicity-0101')
assert hashlib.sha256((P/'rust_cut.py').read_bytes()).hexdigest()==pins['prior_rust_lexer']
sys.path.insert(0,str(P))
from rust_cut import lex,toks,body,sha,need
T={
'revision':'''
 let modified = metadata.modified().map_err(|e| e.to_string())?.duration_since(UNIX_EPOCH).map_err(|e| e.to_string())?;
 Ok(format!("{}:{}", metadata.len(), modified.as_nanos()))
''',
'file_revision':'''revision(&fs::metadata(path).map_err(|e| e.to_string())?)''',
'check_expected':'''
 if let Some(expected) = expected {
 if file_revision(path).ok().as_deref() != Some(expected) { return Err(CHANGED.into()); }
 }
 Ok(())
''',
'project_file':'''
 Ok(ProjectFile { path: path.into_os_string().into_string().map_err(|_| "项目路径包含无法表示的字符")?, revision, })
''',
'write_file':'''
 if bytes.len() as u64 > MAX_DOCUMENT { return Err("项目文件过大".into()); }
 let parent = path.parent().ok_or("文件路径无效")?;
 let name = path.file_name().ok_or("文件路径无效")?;
 let parent = fs::canonicalize(parent).map_err(|e| {
 if expected.is_some() && e.kind() == std::io::ErrorKind::NotFound { CHANGED.into() } else { e.to_string() }
 })?;
 let destination = parent.join(name);
 check_expected(&destination, expected)?;
 let mut pending = tempfile::NamedTempFile::new_in(&parent).map_err(|e| e.to_string())?;
 pending.write_all(bytes).map_err(|e| e.to_string())?;
 pending.as_file().sync_all().map_err(|e| e.to_string())?;
 check_expected(&destination, expected)?;
 let written = pending.persist(&destination).map_err(|e| e.to_string())?;
 let saved_revision = revision(&written.metadata().map_err(|e| e.to_string())?)?;
 check_expected(&destination, Some(&saved_revision))?;
 project_file(destination, saved_revision)
''',
'write_document':'''
 let path = request.headers().get("x-rhythm-path").and_then(|value| value.to_str().ok()).ok_or("缺少保存路径")?;
 let path = String::from_utf8(STANDARD.decode(path).map_err(|_| "保存路径编码无效")?).map_err(|_| "保存路径编码无效")?;
 let expected = request.headers().get("x-rhythm-revision").and_then(|value| value.to_str().ok()).map(str::to_owned);
 let bytes = match request.body() {
 InvokeBody::Raw(bytes) if bytes.len() as u64 <= MAX_DOCUMENT => bytes.clone(),
 InvokeBody::Raw(_) => return Err("项目文件过大".into()),
 _ => return Err("项目保存需要二进制数据".into()),
 };
 tauri::async_runtime::spawn_blocking(move || { write_file(Path::new(&path), &bytes, expected.as_deref()) }).await.map_err(|e| e.to_string())?
'''
}
E={
'revision':[('metadata.modified()','mtime read'),('metadata.len()','byte length read'),('modified.as_nanos()','mtime nanos token')],
'file_revision':[('fs::metadata(path)','path metadata, not content')],
'check_expected':[('if let Some(expected) = expected','expected optional'),('file_revision(path).ok().as_deref() != Some(expected)','revision equality guard; metadata error also mismatch')],
'project_file':[('path.into_os_string().into_string().map_err(|_| "项目路径包含无法表示的字符")?','path encoding may error after publish')],
'write_document':[('request.headers().get("x-rhythm-path")','decode path header'),('request.headers().get("x-rhythm-revision")','optional expected identity header'),('match request.body()','raw bytes guard'),('write_file(Path::new(&path), &bytes, expected.as_deref())','forward exact expected to native save')],
'write_file':[('bytes.len() as u64 > MAX_DOCUMENT','size reject'),('fs::canonicalize(parent)','canonical target parent'),('check_expected(&destination, expected)?','first expected check'),('tempfile::NamedTempFile::new_in(&parent)','isolate temporary'),('pending.write_all(bytes)','temporary write'),('pending.as_file().sync_all()','temporary sync'),('check_expected(&destination, expected)?','second expected check, not an atomic compare-and-persist'),('pending.persist(&destination)','opaque target publication'),('written.metadata()','postpublication metadata read may fail'),('check_expected(&destination, Some(&saved_revision))?','postpublication revision check may fail'),('project_file(destination, saved_revision)','construct returned receipt (can fail)')]
}
def qualify(s):
 out={}
 for n,t in T.items():
  b,off=body(s,n);a=lex(b);v=[x[0] for x in a]
  need(v==toks(t),'unsupported Rust complete body '+n)
  last=-1;effects=[]
  for snip,effect in E[n]:
   q=toks(snip);matches=[i for i in range(last+1,len(v)-len(q)+1) if v[i:i+len(q)]==q]
   need(matches,'missing ordered anchor '+n+' '+snip);i=matches[0];last=i
   lo=off+a[i][1];hi=off+a[i+len(q)-1][2]
   effects.append({'effect':effect,'line':s.count('\n',0,lo)+1,'source_sha256':sha(s[lo:hi]),'tokens':q})
  out[n]={'semantic_key':sha(json.dumps(v,ensure_ascii=False,separators=(',',':'))),'source_sha256':sha(b),'effects':effects}
 return out
