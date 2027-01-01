"""Exact C++ caller slice, compiler AST, CXX dependency source, Rust path anchors."""
import os,re,json,hashlib,subprocess,tempfile
from pathlib import Path
LAB=Path(os.getenv('SBS_LAB','/Users/g4i/lab'));W=LAB/'wave';ARC=LAB/'code-formalization/experiments/observation-certificates';OLD=ARC/'composed-support'
CARGO=Path.home()/'.cargo/registry/src/index.crates.io-1949cf8c6b5b557f'
CXX=CARGO/'cxx-1.0.198';GEN=CARGO/'cxx-build-1.0.198'
def H(x):return hashlib.sha256(x).hexdigest()
def sha(p):return H(p.read_bytes())
def ck(b,msg='obligation'):
 if not b:raise ValueError(msg)
# Frozen from current actual checkout and installed locked dependency; hashes
# regenerated below are compared to this fixed manifest before any qualification.
FILES={
 'cpp':W/'apps/desktop/src/desktop_backend.cpp','bridge':W/'crates/echo-desktop-bridge/src/lib.rs','session':W/'crates/echo-desktop-bridge/src/session.rs',
 'publication':W/'crates/echo-desktop-bridge/src/session/adjustment_publication.rs','project':W/'crates/echo-desktop-bridge/src/session/sound_assembly.rs',
 'domain':W/'crates/echo-domain/src/adjustment.rs','lock':W/'Cargo.lock','build':W/'crates/echo-desktop-bridge/build.rs',
 'codegen':GEN/'src/bridge/write.rs','parse':GEN/'src/syntax/parse.rs','primitive':GEN/'src/syntax/primitive.rs','generator_manifest':GEN/'Cargo.toml',
 'cxx_header':CXX/'include/cxx.h','cxx_cc':CXX/'src/cxx.cc','cxx_shim':CXX/'src/symbols/rust_vec.rs','rust_vec':CXX/'src/rust_vec.rs','cxx_manifest':CXX/'Cargo.toml',
 'prior_composed':OLD/'results.json',
 'prior_composed_case':OLD/'wave_case.py','prior_composed_link':OLD/'link.py',
 'prior_boundary':ARC/'boundary-compose/results.json'
}
def load():
 pins=json.loads((Path(__file__).parent/'pins.json').read_text());ck(set(pins)==set(FILES),'pin inventory')
 d={}
 for k,p in FILES.items():
  data=p.read_bytes();ck(H(data)==pins[k],'source/dep drift '+k);d[k]=data.decode()
 return d,pins
def balanced(s,i):
 # String/comment-aware brace scan. Callers specify opening brace.
 ck(s[i]=='{','brace start');depth=0;j=i;mode=None
 while j<len(s):
  c=s[j]
  if mode=='line':
   if c=='\n':mode=None
  elif mode=='comment':
   if s[j:j+2]=='*/':mode=None;j+=1
  elif mode:
   if c=='\\':j+=1
   elif c==mode:mode=None
  elif s[j:j+2]=='//':mode='line';j+=1
  elif s[j:j+2]=='/*':mode='comment';j+=1
  elif c in ('"',"'"):mode=c
  elif c=='{':depth+=1
  elif c=='}':
   depth-=1
   if depth==0:return j+1
  j+=1
 raise ValueError('unbalanced brace')
def block(s,anchor):
 ck(s.count(anchor)==1,'ambiguous '+anchor);i=s.index(anchor);j=s.index('{',i)
 return s[i:balanced(s,j)]
def caller(s):
 marker='bool DesktopBackend::setAssetAdjustment('
 idx=[m.start() for m in re.finditer(re.escape(marker),s)];ck(len(idx)==2,'overload count')
 i=idx[1];j=s.index('{',i);f=s[i:balanced(s,j)]
 ck('const QString& projectClipId' in f and 'qint64 expectedAdjustmentRevision' in f,'expanded overload')
 # first overload forwarding is additionally pinned/inspected
 a=s[idx[0]:balanced(s,s.index('{',idx[0]))];ck('return setAssetAdjustment(' in a and 'effectChain,' in a,'first overload forwarding')
 return f,a
def fields(rs):
 t=block(rs,'struct AssetAdjustmentWire {');body=t[t.index('{')+1:-1]
 f={n:t for n,t in re.findall(r'^\s*(\w+): ([\w<>]+),\s*$',body,re.M)}
 ck(len(f)==sum(bool(l.strip()) for l in body.splitlines()) and f['effect_chain']=='Vec<u8>','exact bridge fields')
 return f
def source_proof(d):
 ck(re.search(r'name = "cxx"\nversion = "1\.0\.198"',d['lock']) and re.search(r'name = "cxx-build"\nversion = "1\.0\.198"',d['lock']),'locked cxx version')
 ck('cxx_build::bridge("src/lib.rs")' in d['build'] and '#[cxx::bridge(namespace = "echo::desktop")]' in d['bridge'],'build source bridge')
 ck('version = "1.0.198"' in d['cxx_manifest'] and 'version = "1.0.198"' in d['generator_manifest'],'installed dependency version')
 struct=block(d['codegen'],"fn write_struct<'a>(")
 # Scope: known bridge generator source writes individual fields, default literals
 # only primitive kinds. No independent codegen execution or loaded ABI proof.
 for anchor in ['writeln!(out, " {} final {{", strct.name.cxx);','for field in &strct.fields {','write_type_space(out, &field.ty);','write!(out, "{}", field.name.cxx);','if let Some(primitive) = primitive::kind(&field.ty) {','writeln!(out, ";");']:
  ck(anchor in struct,'generator field shape '+anchor)
 ck('Type::RustVec(ty) => {' in d['codegen'] and 'write!(out, "::rust::Vec<");' in d['codegen'],'codegen Vec mapping')
 ck('return Ok(Type::RustVec(Box::new(Ty1 {' in d['parse'] and '_ => None,' in d['primitive'] and 'U8 => write!(out, "::std::uint8_t"),' in d['codegen'],'syntax Vec/u8/nonprimitive lowering')
 ck('self: &AssetAdjustmentWire' not in d['bridge'] and 'self: &mut AssetAdjustmentWire' not in d['bridge'],'no user generated record methods')
 for x in ['void Vec<T>::push_back(T &&value) {','this->emplace_back(std::move(value));','auto size = this->size();','this->reserve_total(size + 1);','this->set_len(size + 1);']:ck(x in d['cxx_header'],'locked ordinary vector append')
 ck('vec.reserve(additional);' in d['rust_vec'] and 'self.as_mut_vec().set_len(len)' in d['rust_vec'],'Rust append reserve/setlen')
 ck('Vec() noexcept;' in d['cxx_header'],'CXX default constructor declaration')
 for x in ['Vec<CXX_TYPE>::Vec() noexcept {','cxxbridge1$rust_vec$##RUST_TYPE##$new(this);','MACRO(u8, std::uint8_t)','FOR_EACH_RUST_VEC(RUST_VEC_OPS)']:ck(x in d['cxx_cc'],'CXX u8 specialization')
 ck('rust_vec_shims_for_primitive!(u8);' in d['cxx_shim'] and 'ptr::write(this, RustVec::new())' in d['cxx_shim'],'Rust u8 shim')
 ck('pub fn new() -> Self {\n        Self::from(Vec::new())' in d['rust_vec'] and 'pub fn len(&self) -> usize {\n        self.as_vec().len()' in d['rust_vec'],'Vec default length')
 f=fields(d['bridge']);return {'field_count':len(f),'effect_chain_field':'Vec<u8> → ::rust::Vec<::std::uint8_t>','locked_versions':'cxx/cxx-build 1.0.198',
  'derivation':['actual bridge field codegen emits individual non-static Vec member','implicit default initialization of local record invokes Vec<u8> default ctor','locked cxx macro numeric expansion u8 -> shim new','Rust shim ptr::write(RustVec::new()) -> Vec::new() -> len=0'],
  'generator_source_sha256':H(struct.encode()),'authority':'source-level default-empty under matching pinned generator/runtime, not generated artifact, ABI conformance, or currently deployed binary'}
def ctype(t):
 nums={'u64':'std::uint64_t','u8':'std::uint8_t','i16':'std::int16_t','u16':'std::uint16_t','i8':'std::int8_t','bool':'bool','String':'rust::String'}
 if t.startswith('Vec<'):
  z=t[4:-1];return 'rust::Vec<'+(nums[z] if z in nums else z)+'>'
 return nums[t]
def generate(d,facet):
 f,forward=caller(d['cpp']);sig=f[:f.index('{')].replace('DesktopBackend::','')
 if facet=='preseed':
  t='if (!appendEffectChain(effectChain, adjustment.effect_chain)) {'
  ck(f.count(t)==1);f=f.replace(t,'adjustment.effect_chain.push_back(4);\n        '+t)
 elif facet=='drop_guard_return':
  t='qWarning("effect chain is outside the supported contract");\n            return false;'
  ck(f.count(t)==1);f=f.replace(t,'qWarning("effect chain is outside the supported contract");')
 elif facet!='actual':raise ValueError('facet')
 fs=fields(d['bridge']);decl='\n'.join(ctype(v)+' '+k+';' for k,v in fs.items())
 code=r'''#include "cxx.h"
#include <cstdint>
#include <cstddef>
#include <array>
#include <string>
#include <vector>
#include <optional>
using qlonglong=long long; using qint64=long long; using qsizetype=std::ptrdiff_t;
struct QString {bool isEmpty()const;std::string toStdString()const; static QString fromUtf8(const char*);bool startsWith(const QString&)const;};
#define QStringLiteral(x) QString{}
struct QVariant {int toInt()const;bool toBool()const;QString toString()const;};
struct QVariantList:std::vector<QVariant>{bool isEmpty()const;};
struct QVariantMap {QVariant value(const QString&)const; QVariant value(const QString&,int)const; QVariant value(const QString&,bool)const;};
struct QByteArray {std::string toStdString()const;};
struct QJsonDocument {enum JsonFormat{Compact};static QJsonDocument fromVariant(const QVariantMap&);bool isObject()const;QByteArray toJson(JsonFormat)const;};
struct CreativeVfxProjection {static std::optional<int> fromQml(const QVariantMap&);static QByteArray toJson(int);};
namespace echo::audio{inline constexpr std::size_t kEffectNodeCount=22;}
namespace echo::desktop {
struct EqualizerBandWire{};struct EditSegmentWire{};struct EffectMaskWire{};
struct AssetAdjustmentWire {
'''+decl+r'''
};
}
void qWarning(const char*,...);
const char* qPrintable(const QString&);
bool appendEqualizerBands(const QVariantList&,rust::Vec<echo::desktop::EqualizerBandWire>&);
bool appendEditSegments(const QVariantList&,qlonglong,qlonglong,rust::Vec<echo::desktop::EditSegmentWire>&);
bool appendEffectMasks(const QVariantList&,const QVariantList&,qlonglong,qlonglong,rust::Vec<echo::desktop::EffectMaskWire>&);
'''+block(d['cpp'],'bool appendEffectChain(')+r'''
struct Session {int session_save_project_clip_adjustment(std::string,std::string,std::string,const echo::desktop::AssetAdjustmentWire&);
int session_set_asset_adjustment_if_current(std::string,qint64,const echo::desktop::AssetAdjustmentWire&);
void session_set_asset_adjustment(std::string,const echo::desktop::AssetAdjustmentWire&);};
int soundAssemblyRevisionForQml(int);
#define emit
struct DesktopBackend {Session* session_;
void projectClipSaved(int);void assetAdjustmentSaved(const QString&,int);void projectContentChanged();void assetsChanged();void projectClipSaveConflicted();void assetAdjustmentSaveConflicted(const QString&);void adjustmentSaveFailed(const QString&);QString tr(const char*);
'''+sig+';\n};\n'+f+'\n'
 return code,f,forward
def ast(p,d,facet):
 code,f,forward=generate(d,facet);file=p/(facet+'.cpp');file.write_text(code)
 z=subprocess.run(['clang++','-std=c++20','-fsyntax-only','-I'+str(CXX/'include'),'-Xclang','-ast-dump=json','-Xclang','-ast-dump-filter=DesktopBackend::setAssetAdjustment',str(file)],capture_output=True,text=True,timeout=35)
 ck(z.returncode==0,z.stderr[:2000])
 text=z.stdout;decoder=json.JSONDecoder();roots=[]
 while text.strip():
  text=text.lstrip();node,i=decoder.raw_decode(text);roots.append(node);text=text[i:]
 defs=[x for x in roots if any(c.get('kind')=='CompoundStmt' for c in x.get('inner',[]))]
 ck(len(defs)==1,'Clang definition selection')
 return defs[0],code,f,forward
def walk(n,path=()):
 yield n,path
 for c in n.get('inner',[]):yield from walk(c,path+(n,))
def kinds(n):
 return [x.get('kind') for x,_ in walk(n)]
def refnames(n):
 return [x.get('referencedDecl',{}).get('name') for x,_ in walk(n) if x.get('kind')=='DeclRefExpr']
def membernames(n):
 return [x.get('name') for x,_ in walk(n) if x.get('kind')=='MemberExpr']
def snippet(n,code):
 r=n.get('range',{});a=r.get('begin',{});b=r.get('end',{})
 if 'offset' not in a or 'offset' not in b:return 'UNLOCATED'
 return code[a['offset']:b['offset']+b.get('tokLen',1)]
def inspect_ast(root,code):
 dec=[n for n,p in walk(root) if n.get('kind')=='VarDecl' and n.get('name')=='adjustment']
 ck(len(dec)==1,'local owner declaration');a=dec[0];aid=a['id']
 ck('AssetAdjustmentWire' in a['type']['qualType'] and a.get('storageClass') is None,'owner automatic type')
 ck(any(n.get('kind')=='CXXConstructExpr' for n,p in walk(a)),'default constructor AST')
 try_nodes=[n for n,p in walk(root) if n.get('kind')=='CXXTryStmt'];ck(len(try_nodes)==1,'try scope')
 body=try_nodes[0]['inner'][0];ck(body['kind']=='CompoundStmt','try body')
 statements=body['inner'];refs=[];bad=[];whole=[];guards={};decl_i=None;firstwhole=[]
 expected={'appendEqualizerBands':'equalizer_bands','appendEffectChain':'effect_chain','appendEditSegments':'edit_segments','appendEffectMasks':'effect_masks'}
 publications={'session_save_project_clip_adjustment','session_set_asset_adjustment_if_current','session_set_asset_adjustment'}
 for i,stmt in enumerate(statements):
  if any(n.get('id')==aid for n,_ in walk(stmt)):decl_i=i
  for n,path in walk(stmt):
   if n.get('kind')!='DeclRefExpr' or n.get('referencedDecl',{}).get('id')!=aid:continue
   parent=path[-1]
   if parent.get('kind')=='MemberExpr':
    field=parent['name'];up=path[:-1]
    calls=[t for t in up if t.get('kind') in ('CallExpr','CXXMemberCallExpr','CXXOperatorCallExpr')]
    if field in expected.values():
     guard_name=next((k for k,v in expected.items() if v==field and k in refnames(stmt)),None)
     if guard_name is not None:
      guards[guard_name]={'statement_index':i,'condition_call_member':field,'source_sha256':H(snippet(stmt,code).encode()),
       'if_stmt':stmt['kind']=='IfStmt','negated_call':stmt['kind']=='IfStmt' and stmt['inner'][0].get('kind')=='UnaryOperator' and stmt['inner'][0].get('opcode')=='!',
       'condition_member_is_direct_arg':stmt['kind']=='IfStmt' and any(t.get('id')==n.get('id') for t,_ in walk(stmt['inner'][0])) and sum(t.get('kind')=='CallExpr' for t,_ in walk(stmt['inner'][0]))==1,
       'direct_false_return':stmt['kind']=='IfStmt' and stmt['inner'][-1].get('kind')=='CompoundStmt' and len(stmt['inner'][-1]['inner'])==2 and stmt['inner'][-1]['inner'][0].get('kind')=='CallExpr' and 'qWarning' in refnames(stmt['inner'][-1]['inner'][0]) and stmt['inner'][-1]['inner'][-1].get('kind')=='ReturnStmt' and any(q.get('kind')=='CXXBoolLiteralExpr' and q.get('value') is False for q,_ in walk(stmt['inner'][-1]['inner'][-1])),
       'has_else':stmt.get('hasElse',False)}
      refs.append([i,field,'direct_guard_member'])
     else:bad.append([i,field,snippet(stmt,code)])
    else:
     # Direct scalar/string assignment to other member. Reject if the local
     # owner occurs elsewhere in RHS, or this member is addressed/escaped.
     stmt_text=snippet(stmt,code)
     if re.match(r'^adjustment\.'+re.escape(field)+r'\s*=',stmt_text) and len([t for t,_ in walk(stmt) if t.get('kind')=='DeclRefExpr' and t.get('referencedDecl',{}).get('id')==aid])==1:
      refs.append([i,field,'direct_disjoint_member_assignment'])
     else:bad.append([i,field,stmt_text])
   else:
    calls=[t for t in path if t.get('kind')=='CXXMemberCallExpr']
    matches=[k for k in publications if calls and k in membernames(calls[-1])]
    if len(matches)==1:
     const_cast=any(t.get('kind')=='ImplicitCastExpr' and t.get('type',{}).get('qualType','').startswith('const echo::desktop::AssetAdjustmentWire') for t in path)
     whole.append([i,matches[0],n['type']['qualType'],const_cast])
    else:bad.append([i,'whole',snippet(stmt,code)])
 ck(decl_i is not None,'local declaration index')
 qualified=(not bad and set(guards)==set(expected) and all(g['if_stmt'] and g['negated_call'] and g['condition_member_is_direct_arg'] and g['direct_false_return'] and not g['has_else'] for g in guards.values())
    and guards['appendEffectChain']['statement_index']>decl_i and guards['appendEqualizerBands']['statement_index']>decl_i
    and guards['appendEqualizerBands']['statement_index']<guards['appendEffectChain']['statement_index']<guards['appendEditSegments']['statement_index']<guards['appendEffectMasks']['statement_index']
    and len(whole)==3 and all(i>guards['appendEffectMasks']['statement_index'] and isconst for i,n,t,isconst in whole)
    and not any(k in kinds(body) for k in ('GotoStmt','IndirectGotoStmt','LabelStmt','ForStmt','WhileStmt','DoStmt')))
 return {'admitted':qualified,'owner_decl_statement_index':decl_i,'owner_default_type':a['type']['qualType'],
  'direct_member_references':refs,'unsupported_owner_refs':bad,'guard_sites':guards,'whole_owner_call_sites':whole,
  'no_goto_loop':not any(k in kinds(body) for k in ('GotoStmt','IndirectGotoStmt','LabelStmt','ForStmt','WhileStmt','DoStmt')),
  'source_ast_scope':'full actual expanded caller body copied verbatim, installed actual rust::Vec header; other app/Qt/session definitions typed declarations/stubs; no native app/ABI execution'}
