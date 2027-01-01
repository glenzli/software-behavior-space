from pathlib import Path
import hashlib,json
HOME=Path.home()/'lab';B=HOME/'code-formalization/experiments/observation-certificates'
FILES={
 'paint':('paint-recovery-claim/evidence.json','36cdfc8fed06893b9fa721690a3bd8dc90e92dccc5d43c1cc458b8087d83006c'),
 'paint-ledger':('paint-recovery-claim/typed-ledger-evidence.json','95f162a702633f67437ee098d0e5334be1077532c87d707c4d03c8b846e78eb3'),
 'cas':('shadow-preview-cas/evidence.json','b430a18dd3003f64d06c6852a5b2ce453ca34a68a0c1fda6fa4bfd2f7f01414c'),
 'cas-ledger':('shadow-preview-cas/typed-cas-ledger.json','bcc476975c33fbaa90d21bbc8d1b4ed0ab3b203210b560ff033c4b5f6f8ea1ae'),
 'warmup':('shadow-warmup-quotient/artifact.json','f7b39a6680d179a7c8e90a6c5df2e239d55d6dc5571c59afa3b8da5707aed4de'),
 'retry':('shadow-retry-region/artifact.json','0639bd343b777fff5c38d9eb9a5f5b8cef226ba70a58adbef2ab95fe0858fac7'),
 'python':('/tmp/sbs-sol-python-embed-jan1.KdCbQc4D/artifact.json','7d4e3f6f723e2674b60d7bb9cac2ed0c6ed0d97a3a3352b43f75a4249351c576'),
 'cpp':('/tmp/sbs-shadow-foundation-cpp.9QjRtYhh/static-evidence-normalized.json','66005365614b7dfd786b9b2def2fc629c15311b71c5749d3f48ac8641603487e'),
 'cpp-ledger':('/tmp/sbs-shadow-foundation-cpp.9QjRtYhh/typed-cpp-ledger.json','b59244b381d272674936fd20c460a2c7e77e214d586f259473d8d157b7b86230')
}
PREV='decbcecb465fe257bfe8493e69d2655d7a694c9a7fa367f315fb1dce28a8d2e5'
def sha(b):return hashlib.sha256(b).hexdigest()
def need(x,s):
 if not x:raise ValueError(s)
def find(loc,h):
 p=Path(loc) if loc.startswith('/') else B/loc
 if p.exists() and sha(p.read_bytes())==h:return p
 found=[q for q in B.glob('*/'+p.name) if sha(q.read_bytes())==h]
 need(len(found)==1,'cannot locate exact accepted evidence '+loc);return found[0]
def load():
 old=next((p.parent for p in B.glob('*/SHA256SUMS') if sha(p.read_bytes())==PREV),Path('/tmp/sbs-temporal-handle-quotient.2TO7Pv1K'))
 need(sha((old/'SHA256SUMS').read_bytes())==PREV,'Theory25 manifest')
 for line in (old/'SHA256SUMS').read_text().splitlines():
  h,f=line.split();need(sha((old/f).read_bytes())==h,'prior file')
 return {k:json.loads(find(loc,h).read_text()) for k,(loc,h) in FILES.items()}
