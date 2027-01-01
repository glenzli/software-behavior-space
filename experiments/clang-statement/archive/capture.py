"""Explicit isolated syntax-only capture driver. Never run without granted slot.

No use of application code, current Wave workspace, normal-response evidence,
linker, executable, or runtime. Source filenames relative to capture cwd.
"""
from pathlib import Path
import hashlib, json, os, re, resource, signal, subprocess, sys

HERE=Path(__file__).resolve().parent
FIXED={
 "inline.cpp":"1926b91002195d1e067bf3a7b64c9a887c418fa17d3d90178868d90da3fc1763",
 "cached.cpp":"f73a143eca19ba6693b06ce6115f10af5b079d0267211142729420339d0206cb",
 "BOUNDARY.md":"7526c9bae86efe773e272f58a71510dc031b2a3d8f984e755217fc185e0cb5c1",
}
COMPILER=Path('/Library/Developer/CommandLineTools/usr/bin/clang++')
CLT=Path('/Library/Developer/CommandLineTools').resolve()
SDK=CLT/'SDKs/MacOSX27.0.sdk'
CXX_INCLUDE=SDK/'usr/include/c++/v1'
SDK_PINS={
 'SDKSettings.json':'7b93ad7e534cc4b31c6a4e39d19b5e0288acf2168c2649479a796d1cb51939fb',
 'usr/include/c++/v1/atomic':'774fc36d8a582d3cb57abb364eca01f0a5c63dbeea95be25953c8930af382192',
 'usr/include/c++/v1/vector':'44496379be8141bbbd16e23c4e60f8e4bf07e43b4c17f2500204fdc0d3722689',
 'usr/include/c++/v1/memory':'ad474dbfb0ea527bc3feaa78d4b63037aecde1681ccc52316c15f70723b2d4f6',
 'usr/include/c++/v1/limits':'81410652fd22810e1157c3e252271d9e977a64b047c5c7158fe5034beffc06de',
}
# No ambient override of explicit SDK/header roots.
ENV={k:v for k,v in os.environ.items() if k not in
 ('CPATH','CPLUS_INCLUDE_PATH','C_INCLUDE_PATH','OBJC_INCLUDE_PATH','SDKROOT','MACOSX_DEPLOYMENT_TARGET')}
LIMIT=4*1024*1024
def sha(p):
 h=hashlib.sha256()
 assert p.is_file()
 with p.open('rb') as f:
  for b in iter(lambda:f.read(1<<20),b''):h.update(b)
 return h.hexdigest()
def small(p,maxbytes,empty=False):
 assert p.is_file() and not p.is_symlink() and (0 if empty else 1)<=p.stat().st_size<=maxbytes,p
 b=p.read_bytes();assert len(b)<=maxbytes,p
 return b
def metadata(arg):
 p=subprocess.run([str(COMPILER),arg],cwd=HERE,env=ENV,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=5,check=False)
 assert p.returncode==0 and len(p.stdout)<65536 and len(p.stderr)<65536
 return p.stdout.decode('utf8').strip()
def bounded_capture(cmd,out,err):
 def setlimit():resource.setrlimit(resource.RLIMIT_FSIZE,(LIMIT,LIMIT))
 with out.open('xb') as stdout,err.open('xb') as stderr:
  p=subprocess.Popen(cmd,cwd=HERE,env=ENV,stdout=stdout,stderr=stderr,stdin=subprocess.DEVNULL,start_new_session=True,preexec_fn=setlimit)
  try:return p.wait(timeout=15)
  except subprocess.TimeoutExpired:
   os.killpg(p.pid,signal.SIGKILL);p.wait()
   raise
def deps(raw,source,resource_dir):
 # Deliberately narrow Make depfile parser: exact target, continuation,
 # escaped blanks/backslash/hash/colon only. Refuse unknown syntax.
 text=raw.decode('utf8').replace('\\\r\n','').replace('\\\n','')
 assert text.startswith('sbs-synthetic-ast:')
 text=text[len('sbs-synthetic-ast:'):]
 tokens=[];token='';i=0
 while i<len(text):
  c=text[i];i+=1
  if c=='\\':
   assert i<len(text) and text[i] in (' ','\t','\\','#',':')
   token+=text[i];i+=1
  elif c.isspace():
   if token:tokens.append(token);token=''
  else:
   assert c not in ('$','#',':')
   token+=c
 if token:tokens.append(token)
 assert tokens
 found={}
 for t in tokens:
  q=Path(t);p=(HERE/q).resolve() if not q.is_absolute() else q.resolve()
  if p==HERE/source:
   k=source
  else:
   assert p.is_relative_to(CLT) or p.is_relative_to(resource_dir),f'unexpected non-toolchain dependency: {p}'
   k=str(p)
  assert p.is_file() and p.stat().st_size<=16*1024*1024
  found[k]={'byteSHA':sha(p),'bytes':p.stat().st_size}
 assert source in found and found[source]['byteSHA']==FIXED[source]
 return found
def main():
 assert sys.argv[1:]==['--approved-isolated-ast-only'], 'explicit isolated AST-only invocation required'
 assert all(sha(HERE/name)==digest for name,digest in FIXED.items())
 assert all(sha(SDK/name)==digest for name,digest in SDK_PINS.items())
 # No auto-select another compiler. Read explicit known local compiler only.
 exe=COMPILER.resolve(strict=True);assert exe.is_relative_to(CLT) and exe.is_file()
 compilerSHA=sha(exe)
 version=metadata('--version');target=metadata('-dumpmachine')
 resourceDir=Path(metadata('-print-resource-dir')).resolve(strict=True);assert resourceDir.is_relative_to(CLT)
 out=HERE/'CAPTURE';out.mkdir(exist_ok=False)
 captures={}
 flags=['-isysroot',str(SDK),'-stdlib=libc++','-isystem',str(CXX_INCLUDE),'-std=c++20','-x','c++','-fsyntax-only','-fno-color-diagnostics','-Xclang','-ast-dump=json','-Xclang','-ast-dump-filter=SbsTypedStatementFixture','-MD']
 for source in ('inline.cpp','cached.cpp'):
  basename=Path(source).stem
  ast=out/(basename+'.ast.jsonseq');err=out/(basename+'.diagnostics.txt');dep=out/(basename+'.d')
  argv=[str(COMPILER),*flags,'-MF',str(dep.relative_to(HERE)),'-MT','sbs-synthetic-ast',source]
  rc=bounded_capture(argv,ast,err)
  assert rc==0,f'{source} syntax-only capture failed ({rc})'
  small(ast,LIMIT);small(err,262144,empty=True);dependencies=deps(small(dep,524288),source,resourceDir)
  assert sha(HERE/source)==FIXED[source] and sha(exe)==compilerSHA
  captures[source]={'sourceSHA':FIXED[source],'sourceBytes':(HERE/source).stat().st_size,'argv':argv,'exitCode':rc,
      'astFile':ast.name,'astSHA':sha(ast),'astBytes':ast.stat().st_size,
      'diagnosticsFile':err.name,'diagnosticsSHA':sha(err),'diagnosticsBytes':err.stat().st_size,
      'depFile':dep.name,'depSHA':sha(dep),'dependencies':dependencies,
      'observation':'POST_CAPTURE_HEADER_DIGESTS_NOT_A_LOCKED_TOOLCHAIN_SNAPSHOT'}
 assert all(sha(HERE/name)==digest for name,digest in FIXED.items())
 assert all(sha(SDK/name)==digest for name,digest in SDK_PINS.items())
 body={'format':'sbs.synthetic-isolated-clang-typed-syntax-capture/1',
       'compiler':{'invoked':str(COMPILER),'resolved':str(exe),'binarySHA':compilerSHA,'version':version,
                   'target':target,'resourceDir':str(resourceDir)},
       'sourceIdentity':FIXED,'sdk':{'root':str(SDK),'explicitLibcxxInclude':str(CXX_INCLUDE),'pins':SDK_PINS},
       'ambientHeaderOverridesRemoved':True,'mode':'CXX20_SYNTAX_ONLY_FILTERED_AST_NO_APP_NO_EXECUTION_NO_LINK',
       'cwdRole':'ISOLATED_SYNTHETIC_SOURCE_FIXTURE_DIRECTORY_RELATIVE_SOURCE_NAMES',
       'captures':captures,'actualRuntime':'UNKNOWN','actualSourceRows':0,
       'primitiveNormalResponseAuthority':'NOT_ESTABLISHED_BY_CAPTURE','typedCallerAST':'ABSENT'}
 canonical=lambda x:json.dumps(x,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode()
 body['seal']=hashlib.sha256(canonical(body)).hexdigest()
 (out/'capture.json').write_bytes(canonical(body)+b'\n')
 print(json.dumps({'captureSeal':body['seal'],'astFiles':{k:v['astSHA'] for k,v in captures.items()},
                   'compiler':version,'actualRuntime':'UNKNOWN'},ensure_ascii=False))
if __name__=='__main__':main()
