"""Narrow exact Rust source body/prefix/branch matcher, no runtime claim."""
import sys,json,hashlib
from pathlib import Path
R=Path(__file__).resolve().parent;pins=json.loads((R/'pins.json').read_text())
P=Path.home()/'lab/code-formalization/experiments/observation-certificates/file-atomicity'
if not P.exists():P=Path('/tmp/sbs-astra62-file-atomicity-0101')
assert hashlib.sha256((P/'rust_cut.py').read_bytes()).hexdigest()==pins['prior_rust_lexer']
sys.path.insert(0,str(P))
from rust_cut import lex,toks,body,sha
def need(a,m):
 if not a:raise ValueError(m)
def exact(src,name,template):
 b,off=body(src,name);need(toks(b)==toks(template),'unsupported exact body '+name);return {'semantic_key':sha(json.dumps(toks(b),separators=(',',':'),ensure_ascii=False)),'source_sha256':sha(b),'line':src.count('\n',0,off)+1}
def cut(src,name,template,mode):
 b,off=body(src,name);z=lex(b);v=[a[0] for a in z];q=toks(template)
 positions=[i for i in range(len(v)-len(q)+1) if v[i:i+len(q)]==q]
 need(len(positions)==1,'unique source cut '+name)
 i=positions[0]
 if mode=='prefix':need(i==0,'prefix mismatch '+name)
 if mode=='suffix':need(i+len(q)==len(v),'suffix mismatch '+name)
 lo=off+z[i][1];hi=off+z[i+len(q)-1][2]
 return {'semantic_key':sha(json.dumps(q,separators=(',',':'),ensure_ascii=False)),'source_sha256':sha(src[lo:hi]),'line':src.count('\n',0,lo)+1}
def qualify(d,a,s):
 out={}
 out['byte_offset']=exact(d,'byte_offset','''
 let mut units = 0;
 for (index,ch) in text.char_indices() {
 if units == offset { return Ok(index); }
 units += ch.len_utf16();
 if units > offset { return Err("selection_changed".into()); }
 }
 if offset == units { Ok(text.len()) } else { Err("selection_changed".into()) }
 ''')
 out['draft_new']=exact(d,'new','''
 let document = manifest.draft.clone();
 let selection = match scope {
 "script" => None,
 "selection" => { let selection = selection.ok_or("selection_changed")?;
 let from = byte_offset(&document.text, selection.from)?;
 let to = byte_offset(&document.text, selection.to)?;
 if from >= to { return Err("selection_changed".into()); }
 Some(from..to) }
 _ => return Err("invalid_scope".into()),
 };
 if let Some(id) = &selected_audio && !manifest.audio.iter().chain(&manifest.candidates).any(|audio| &audio.id == id) {
 return Err("audio_missing".into()); }
 Ok(Self {project,manifest,document,selection,selected_audio,action:None,})
 ''')
 out['replace_prefix']=cut(d,'execute','''
 if !args.is_object() { return Err("invalid_tool_arguments".into()); }
 if name == "vox_inspect_draft" { return self.inspect(); }
 if name == "vox_prepare_generation" { return self.prepare_generation(&args); }
 if name == "vox_prepare_export" {
 let format = text(&args, "format")?;
 let audio_id = self.selected_audio.clone().ok_or("audio_missing")?;
 if !matches!(format.as_str(), "wav" | "srt" | "vtt") || (format != "wav" && !self.manifest.audio.iter().any(|audio| audio.id == audio_id)) { return Err("invalid_export_target".into()); }
 self.action = Some(Action::Export {audio_id,format});
 return Ok(json!({"prepared":true}));
 }
 let mut next = self.document.clone(); let mut new_range = self.selection.clone();
 match name { "vox_replace_script" => {
 let replacement = text(&args,"text")?;
 if let Some(range) = &self.selection {
 if args.get("format").is_some() { return Err("whole_script_scope_required".into()); }
 next.text.replace_range(range.clone(), &replacement);
 new_range = Some(range.start..range.start + replacement.len());
 } else {
 next.text = replacement;
 if let Some(format) = args.get("format") {
 next.format = serde_json::from_value(format.clone()).map_err(|_| "invalid_format")?;
 }
 }
 }
 ''','prefix')
 out['replace_commit']=cut(d,'execute','''
 next.operation().map_err(|error| error.code)?;
 self.document = next; self.selection = new_range;
 self.action = None;
 let analysis = self.document.analysis();
 Ok(json!({"staged":true,"ready":analysis["ready"],"issues":analysis["issues"],"roles":analysis["roles"],"readiness":analysis["readiness"]}),)
 ''','suffix')
 out['proposal_base']=exact(d,'proposal','''
 if self.document == self.manifest.draft && self.action.is_none() { return None; }
 Some(Proposal {
 project_id: self.manifest.id.clone(), base_version: self.manifest.version,
 base_digest: self.manifest.draft.digest(), before: self.manifest.draft.clone(),
 document: self.document.clone(), action: self.action.clone(), analysis: self.document.analysis(),
 })
 ''')
 out['project_id']=exact(a,'project','''
 let project = Project::open(Path::new(path)).map_err(|error| error.code)?;
 let manifest = project.read().map_err(|error| error.code)?;
 if manifest.id != id { return Err("stale_project".into()); }
 Ok((project, manifest))
 ''')
 out['chat_version']=cut(a,'chat','''
 let (project, manifest)=project(&request.path,&request.project_id)?;
 if manifest.version != request.version { return Err("stale_project".into()); }
 let path=project.path.to_string_lossy().to_string();
 let store=Store::open(&store::data_root(app)?,&project.path,&manifest.id)?;
 let mut history=store.read()?;
 let mut draft=Draft::new(project,manifest,&request.scope,request.selection.clone(),request.selected_audio.clone(),)?;
 let context=draft.inspect()?;
 ''','prefix')
 out['resolve']=exact(a,'assistant_resolve','''
 tauri::async_runtime::spawn_blocking(move || {
 let (project, manifest) = project(&path,&project_id)?;
 let store=Store::open(&store::data_root(&app)?,&project.path,&project_id)?;
 let mut history=store.read()?;
 let entry=history.exchanges.iter_mut().find(|entry| entry.id==exchange_id).ok_or("proposal_missing")?;
 if entry.status != "proposed" {return Err("proposal_missing".into());}
 let proposal=entry.proposal.clone().ok_or("proposal_missing")?;
 let mut action=None;
 let version=if apply {
 if proposal.project_id != manifest.id || proposal.base_version != manifest.version || proposal.base_digest != manifest.draft.digest() || proposal.before != manifest.draft {return Err("stale_proposal".into());}
 let revision=if proposal.document == manifest.draft {manifest.version} else {project.save(manifest.version,proposal.document.clone(),None).map_err(|error| error.code)?.version};
 entry.status="applied".into();action=proposal.action;revision
 } else {entry.status="dismissed".into();manifest.version};
 store.write(&mut history)?;
 Ok(json!({"history":history,"action":action,"version":version}))
 }).await.map_err(|_| "conversation_storage")?
 ''')
 out['save']=exact(s,'save','''
 draft.operation()?;
 let mut candidate=self.read()?;
 candidate.draft=draft.clone();
 super::materials::validate_libraries(&candidate)?;
 if title.as_ref().is_some_and(|t| t.is_empty() || t.len() > 512) { return Err(Error::new("invalid_title")); }
 self.update(expected,|m|{m.draft=draft;if let Some(t)=title {m.title=t;} Ok(())}).map(|x|x.0)
 ''')
 out['lock']=exact(s,'lock','''
 let lock=OpenOptions::new().read(true).write(true).create(true).truncate(false).open(self.path.join("project.lock"))?;
 lock.lock()?;
 Ok(lock)
 ''')
 out['update']=exact(s,'update','''
 let _lock=self.lock()?;
 let mut m=self.read()?;
 if m.version != expected { return Err(Error::new("stale_project")); }
 let out=f(&mut m)?;
 m.version=m.version.checked_add(1).ok_or_else(||Error::new("project_limit"))?;
 self.write(&m)?;
 Ok((m,out))
 ''')
 out['write']=exact(s,'write','''
 let temp=self.path.join(format!(".project-{}.tmp",uuid::Uuid::now_v7()));
 let bytes=serde_json::to_vec_pretty(m)?;
 if bytes.len()>16*1024*1024 {return Err(Error::new("project_limit"));}
 let mut file=private_file(&temp)?;
 file.write_all(&bytes)?;
 file.sync_all()?;
 fs::rename(temp,self.path.join("project.json"))?;
 File::open(&self.path)?.sync_all()?;
 Ok(())
 ''')
 return out
