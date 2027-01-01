"""Actual PageStore isolated source + finite structural owner fixture."""
import ast,copy,datetime,uuid,json,re,itertools,hashlib,time,sys
from dataclasses import dataclass,field
from typing import List,Dict,Set,Optional,Union,TypedDict,Any,Tuple
from pathlib import Path
from frontend import *
ROOT=Path('/Users/g4i/lab/paged-context/paged_context')
FILES={k:ROOT/(k+'.py') for k in ('storage','models','engine')}
def load():
 pins=json.loads((Path(__file__).parent/'pins.json').read_text());d={}
 for k,p in FILES.items():
  b=p.read_bytes();require(H(b)==pins[k],'actual source drift '+k);d[k]=b.decode()
 return d,pins
def overlay(src,facet):
 m=methods(src)
 if facet=='drop_parent':
  n=next(x for x in ast.walk(m['add_index_page']) if isinstance(x,ast.Assign) and any(isinstance(t,ast.Attribute) and t.attr=='parent_index_id' for t in x.targets))
  lines=src.splitlines(keepends=True);require(n.lineno==n.end_lineno,'controlled statement span')
  return ''.join(lines[:n.lineno-1]+lines[n.end_lineno:])
 if facet=='search_indexed':
  n=next(x for x in ast.walk(m['get_search_pool']) if isinstance(x,ast.Compare) and ast.unparse(x)=='p.parent_index_id is None')
  old=ast.get_source_segment(src,n);require(src.count(old)==1,'specific source observer span')
  return src.replace(old,'not p.indexed',1)
 if facet=='alias_escape':
  t='self.index_pages.append(index_page)';require(src.count(t)==1,'source edit')
  return src.replace(t,'external(self.index_pages)\n        '+t)
 if facet=='unqualified_exception':
  t='self.index_pages.append(index_page)';require(src.count(t)==1,'source edit')
  return src.replace(t,'raise RuntimeError("unqualified")\n        '+t)
 require(facet=='actual','facet');return src
def native_classes(storage,models):
 g={'dataclass':dataclass,'field':field,'uuid':uuid,'datetime':datetime.datetime,'List':List,'Dict':Dict,'Set':Set,'Optional':Optional,'Union':Union,'TypedDict':TypedDict,'Any':Any,'Tuple':Tuple}
 ma=ast.parse(models);classes=[n for n in ma.body if isinstance(n,ast.ClassDef) and n.name in ('PageManifest','IndexPageManifest','Page','IndexPage')]
 exec(compile(ast.Module(body=classes,type_ignores=[]),'<actual isolated models>','exec'),g)
 st=ast.parse(storage);c=next(n for n in st.body if isinstance(n,ast.ClassDef) and n.name=='PageStore')
 exec(compile(ast.Module(body=[c],type_ignores=[]),'<actual isolated PageStore>','exec'),g)
 return g
NOW=datetime.datetime(2000,1,1)
def page(g,pid,indexed,parent):
 return g['Page'](content='synthetic',summary='synthetic',keywords=[],is_pivot=False,id=pid,timestamp=NOW,indexed=indexed,parent_index_id=parent)
def idx(g,i,memberids=()):
 return g['IndexPage'](theme='synthetic',content='synthetic',page_ids=list(memberids),index_summary='synthetic',id=i,timestamp=NOW)
def nstore(g,state):
 pages,indices=state;s=g['PageStore']()
 for pid,flag,parent in pages:s.add_page(page(g,pid,flag,parent)) # actual zero-keyword source path
 for i in indices:s.index_pages.append(idx(g,i)) # structural fixture initial state, no history claim
 return s
def nstate(s):
 return (tuple((p.id,p.indexed,p.parent_index_id) for p in s.pages),tuple(i.id for i in s.index_pages))
def nact(g,state,members):
 s=nstore(g,state);oldpages=list(s.pages);oldidx=s.index_pages;oldrecords=[(p.content,p.summary,tuple(p.keywords),p.is_pivot,p.timestamp) for p in s.pages]
 i=idx(g,'new',members);r=s.add_index_page(i)
 frame=(oldrecords==[(p.content,p.summary,tuple(p.keywords),p.is_pivot,p.timestamp) for p in s.pages] and all(a is b for a,b in zip(oldpages,s.pages)))
 aliases=(s.index_pages is oldidx,s.index_pages[-1] is i,all(s.pages_by_id[p.id] is p for p in s.pages),frame,r is None)
 return s,(nstate(s),aliases)
def nobs(s,k):
 if k=='get_retrieval_candidates':
  y=s.get_retrieval_candidates()
  return tuple(p.id for p in y),y is not s.pages,all(s.pages_by_id[p.id] is p for p in y)
 if k=='get_search_pool':
  i,y=s.get_search_pool()
  return tuple(p.id for p in i),tuple(p.id for p in y),i is s.index_pages,y is not s.pages,all(s.pages_by_id[p.id] is p for p in y)
 raise ValueError('observer')
def heap(state,members=()):
 pages,indices=state
 h={'store':{k:Ref(k) for k in ('pages','pages_by_id','index_pages','keyword_index','theme_index')},'pages':[],'pages_by_id':{},'index_pages':[],
 'keyword_index':{},'theme_index':{},'index:new':{'id':'new','page_ids':Ref('members')},'members':list(members)}
 for pid,flag,parent in pages:
  r=Ref('page:'+pid);h['pages'].append(r);h['pages_by_id'][pid]=r;h[r.id]={'id':pid,'indexed':flag,'parent_index_id':parent}
 for i in indices:
  r=Ref('index:'+i);h['index_pages'].append(r);h[r.id]={'id':i,'page_ids':Ref('members')}
 return Runtime(h)
def istate(r):
 return tuple((r.get(p)['id'],r.get(p)['indexed'],r.get(p)['parent_index_id']) for p in r.get(Ref('pages'))),tuple(r.get(i)['id'] for i in r.get(Ref('index_pages')))
def iact(ir,state,members):
 r=heap(state,members);v=r.call(ir['add_index_page'],Ref('index:new'))
 alias=(r.get(Ref('store'))['index_pages']==Ref('index_pages'),r.get(Ref('index_pages'))[-1]==Ref('index:new'),all(r.get(Ref('pages_by_id'))[r.get(p)['id']]==p for p in r.get(Ref('pages'))),True,v is None)
 return r,(istate(r),alias,tuple(r.events))
def iobs(ir,r,k):
 v=r.call(ir[k])
 if k=='get_search_pool':
  ii,y=v;return tuple(r.get(p)['id'] for p in r.get(ii)),tuple(r.get(p)['id'] for p in r.get(y)),ii==Ref('index_pages'),y!=Ref('pages'),all(p==r.get(Ref('pages_by_id'))[r.get(p)['id']] for p in r.get(y))
 y=v;return tuple(r.get(p)['id'] for p in r.get(y)),y!=Ref('pages'),all(p==r.get(Ref('pages_by_id'))[r.get(p)['id']] for p in r.get(y))
def fixture():
 rows=[]
 for ids in ((),('A',),('B',),('A','B')):
  for flags in itertools.product([(False,None),(False,'old'),(True,None),(True,'old')],repeat=len(ids)):
   state=tuple((pid,*f) for pid,f in zip(ids,flags))
   for old in ((),('old',)):
    for n in range(3):
     for mem in itertools.product(('A','B','missing'),repeat=n):rows.append(((state,old),mem))
 require(len(rows)==650,'fixture size')
 return rows
def observer_support(ir,k):
 # Extract record field reads from automatically lowered AST. ID and list
 # topology are observer-channel definitions for projected returned refs.
 code=ir[k]['ir']
 if k=='get_retrieval_candidates':
  require(len(code)==1 and code[0][0]=='return','candidate return shape')
  comp=code[0][1]
 else:
  require(len(code)==2 and code[0][0]=='assign' and code[1]==('return',('tuple',(('attr',('read','self'),'index_pages'),('read',code[0][1])))),'pool return alias shape')
  comp=code[0][2]
 require(comp[0]=='listcomp' and comp[2]==('attr',('read','self'),'pages') and len(comp[3])==1 and comp[4]==('read',comp[1]),'observer returns Page references')
 cond=comp[3][0];require(cond in (('not',('attr',('read',comp[1]),'indexed')),('is_none',('attr',('read',comp[1]),'parent_index_id'))),'observer field projection not qualified')
 f=sorted({r[1] for r in ir[k]['reads'] if r[0]=='Page'})
 require(set(f)<= {'indexed','parent_index_id'},'unexpected source field support; need new qualification')
 return tuple(f),any(r[0]=='PageStore' and r[1]=='index_pages' for r in ir[k]['reads'])
def projection(state,support):
 pages,indices=state;fields,idxs=support
 def f(p,k):return p[1] if k=='indexed' else p[2] is None
 # parent identity is observed only via is-None predicate in actual source.
 return tuple((p[0],*(f(p,k) for k in fields)) for p in pages),indices if idxs else ()
def stage_key(ir,k,scope):
 return digest({'semantic_ir':ir[k]['semantic_key'],'method_source_sha256':ir[k]['source_sha256'],'scope':scope,'typed_reads':ir[k]['reads'],'typed_writes':ir[k]['writes']})
