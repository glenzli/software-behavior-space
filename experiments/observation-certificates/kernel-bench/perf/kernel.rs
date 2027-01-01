// Private std-only candidate kernels, intentionally not compiled yet.
// Normalized binary protocol, not replacement for arbitrary JS input coercions.
use std::{collections::HashMap,io::{self,Read,Write},time::Instant};
type Res<T> = Result<T,String>;
const MAX_N: usize=10_000;
const MAX_REL_N:usize=2048;
const MAX_INPUT:usize=48*1024*1024;
struct Reader<'a>{b:&'a[u8],p:usize}
impl<'a> Reader<'a>{
 fn take(&mut self,n:usize)->Res<&'a[u8]>{
  let z=self.p.checked_add(n).ok_or("input overflow")?;
  let out=self.b.get(self.p..z).ok_or("truncated input")?;
  self.p=z;Ok(out)
 }
 fn u32(&mut self)->Res<u32>{Ok(u32::from_le_bytes(self.take(4)?.try_into().unwrap()))}
 fn u64(&mut self)->Res<u64>{Ok(u64::from_le_bytes(self.take(8)?.try_into().unwrap()))}
 fn u8(&mut self)->Res<u8>{Ok(self.take(1)?[0])}
 fn end(&self)->Res<()>{if self.p==self.b.len(){Ok(())}else{Err("trailing bytes".into())}}
}
fn put32(o:&mut Vec<u8>,v:u32){o.extend_from_slice(&v.to_le_bytes())}
fn put64(o:&mut Vec<u8>,v:u64){o.extend_from_slice(&v.to_le_bytes())}
fn elapsed(t:Instant)->f64{t.elapsed().as_secs_f64()*1000.0}
#[derive(Clone)]
struct Matrix {n:usize,w:usize,words:Vec<u64>}
impl Matrix {
 fn zero(n:usize)->Self{let w=n.div_ceil(64);Self{n,w,words:vec![0;n*w]}}
 fn row(&self,i:usize)->&[u64]{&self.words[i*self.w..(i+1)*self.w]}
 fn set(&mut self,i:usize,j:usize){self.words[i*self.w+j/64]|=1u64<<(j%64)}
 fn identity(n:usize)->Self{let mut x=Self::zero(n);for i in 0..n{x.set(i,i)}x}
}
struct PowerInput{n:usize,exponent:Vec<u64>,adj:Vec<Vec<usize>>,goal:Vec<u64>}
fn read_power(r:&mut Reader)->Res<PowerInput>{
 let n=r.u32()? as usize;if n==0||n>MAX_REL_N{return Err("relation n outside admitted benchmark".into())}
 let e=r.u32()? as usize;if e>16{return Err("exponent exceeds normalized envelope".into())}
 let mut exponent=Vec::with_capacity(e);for _ in 0..e{exponent.push(r.u64()?)}
 if exponent.last()==Some(&0){return Err("noncanonical exponent".into())}
 let mut adj=Vec::with_capacity(n);let mut total=0usize;
 for _ in 0..n{
  let d=r.u32()? as usize;
  total=total.checked_add(d).ok_or("edge count overflow")?;
  if total>4_000_000{return Err("edge count budget".into())}
  let mut row=Vec::with_capacity(d);
  for _ in 0..d{let j=r.u32()? as usize;if j>=n{return Err("edge outside domain".into())}row.push(j)}
  adj.push(row);
 }
 let w=n.div_ceil(64);let mut goal=Vec::with_capacity(w);for _ in 0..w{goal.push(r.u64()?)}
 if n%64!=0 && goal[w-1]>>(n%64)!=0{return Err("nonzero goal padding".into())}
 r.end()?;Ok(PowerInput{n,exponent,adj,goal})
}
fn build(p:&PowerInput)->Matrix{let mut b=Matrix::zero(p.n);for(i,row)in p.adj.iter().enumerate(){for &j in row{b.set(i,j)}}b}
// Same semantic row-cache policy as powers.mjs, not an uncached algorithm
// comparison. Borrow immutable left rows as cache keys and reuse full images.
fn compose(left:&Matrix,right:&Matrix)->Matrix{
 let n=left.n;let w=left.w;assert_eq!(n,right.n);let mut out=Matrix::zero(n);
 let mut cache:HashMap<&[u64],usize>=HashMap::new();
 for i in 0..n{
  let row=left.row(i);let start=i*w;
  if let Some(&j)=cache.get(row){out.words.copy_within(j*w..(j+1)*w,start);continue}
  for (wi,&mask) in row.iter().enumerate(){
   let mut x=mask;
   while x!=0{
    let k=wi*64+x.trailing_zeros() as usize;
    debug_assert!(k<n);
    let q=right.row(k);
    let dst=&mut out.words[start..start+w];
    for (d,&r) in dst.iter_mut().zip(q){*d|=r}
    x&=x-1;
   }
  }
  cache.insert(row,i);
 }
 out
}
fn powers(mut result:Matrix,mut base:Matrix,e:&[u64])->(Matrix,u32){
 let length=if let Some(t)=e.last(){(e.len()-1)*64+(64-t.leading_zeros() as usize)}else{0};
 let mut products=0u32;
 for k in 0..length{
  if (e[k/64]>>(k%64))&1!=0{result=compose(&result,&base);products+=1}
  if k+1<length{base=compose(&base,&base);products+=1}
 }
 (result,products)
}
fn classify(r:&Matrix,goal:&[u64])->Vec<u8>{
 (0..r.n).map(|i|{
  let row=r.row(i);if row.iter().all(|x|*x==0){return 4}
  let may=row.iter().zip(goal).any(|(x,y)|(*x&*y)!=0);
  let must=row.iter().zip(goal).all(|(x,y)|(*x&!*y)==0);
  u8::from(may)|u8::from(must)<<1
 }).collect()
}
fn encode_power(r:&Matrix,prod:u32,labels:&[u8])->Vec<u8>{
 let mut out=Vec::with_capacity(24+r.words.len()*8+labels.len());
 out.extend_from_slice(b"SBSRES01");put32(&mut out,r.n as u32);put32(&mut out,r.w as u32);put32(&mut out,prod);put32(&mut out,0);
 for &w in &r.words{put64(&mut out,w)}
 out.extend_from_slice(labels);out
}
#[derive(Clone,Copy)]
struct Edge{kind:u8,to:u32}
struct DistInput{n:usize,a:usize,edges:Vec<Edge>}
fn read_dist(r:&mut Reader)->Res<DistInput>{
 let n=r.u32()? as usize;let a=r.u32()? as usize;
 if n==0||n>MAX_N||a==0||a>128||n*a>400_000{return Err("region domain budget".into())}
 let mut edges=Vec::with_capacity(n*a);
 for _ in 0..n*a{
  let kind=r.u8()?;let to=r.u32()?;
  if !matches!(kind,0..=2)|| (kind==0 && to as usize>=n) || (kind!=0 && to!=u32::MAX){return Err("invalid normalized region edge".into())}
  edges.push(Edge{kind,to});
 }
 r.end()?;Ok(DistInput{n,a,edges})
}
fn incoming(p:&DistInput)->Vec<Vec<usize>>{
 let mut inc=vec![Vec::new();p.n];
 for (i,edges) in p.edges.chunks(p.a).enumerate(){for e in edges{if e.kind==0{inc[e.to as usize].push(i)}}}
 inc
}
fn shortest(p:&DistInput,inc:&[Vec<usize>],terminal:u8)->(Vec<i32>,Vec<i32>){
 let mut d=vec![0i32;p.n];let mut q=Vec::new();
 for (i,edges) in p.edges.chunks(p.a).enumerate(){if edges.iter().any(|e|e.kind==terminal){d[i]=1;q.push(i)}}
 let mut head=0;while head<q.len(){let j=q[head];head+=1;for &i in &inc[j]{if d[i]>0{continue}d[i]=d[j]+1;q.push(i)}}
 let first=p.edges.chunks(p.a).enumerate().map(|(i,edges)|{
  edges.iter().position(|e| (e.kind==terminal && d[i]==1) || (e.kind==0 && d[e.to as usize]>0 && d[e.to as usize]+1==d[i])).map_or(-1,|x|x as i32)
 }).collect();
 (d,first)
}
fn encode_dist(n:usize,b:&(Vec<i32>,Vec<i32>),u:&(Vec<i32>,Vec<i32>))->Vec<u8>{
 let mut o=Vec::with_capacity(12+n*16);o.extend_from_slice(b"SBSDRO01");put32(&mut o,n as u32);
 for i in 0..n{for x in [b.0[i],b.1[i],u.0[i],u.1[i]]{put32(&mut o,x as u32)}}
 o
}
fn main_run()->Res<()>{
 let repeat=std::env::args().nth(1).map(|x|x.parse::<usize>().map_err(|_|"invalid repeat".to_string())).transpose()?.unwrap_or(1);
 if !(1..=20).contains(&repeat){return Err("repeat budget".into())}
 let wall=Instant::now();let mut raw=Vec::new();
 io::stdin().take((MAX_INPUT+1) as u64).read_to_end(&mut raw).map_err(|e|e.to_string())?;
 if raw.len()>MAX_INPUT{return Err("input byte budget".into())}
 let read_ms=elapsed(wall);let parse=Instant::now();let mut r=Reader{b:&raw,p:0};let magic=r.take(8)?;
 if magic==b"SBSPOW01"{
  let p=read_power(&mut r)?;let parse_ms=elapsed(parse);
  let mut output=Vec::new();let mut prod=0;let mut samples:Vec<String>=Vec::new();
  for _ in 0..repeat {
   let t=Instant::now();let id=Matrix::identity(p.n);let setup=elapsed(t);
   let t=Instant::now();let base=build(&p);let build=elapsed(t);
   let t=Instant::now();let (result,products)=powers(id,base,&p.exponent);let kernel=elapsed(t);prod=products;
   let t=Instant::now();let labels=classify(&result,&p.goal);let mat=elapsed(t);
   let t=Instant::now();output=encode_power(&result,products,&labels);let ser=elapsed(t);
   samples.push(format!("{{\"setup_ms\":{setup},\"build_ms\":{build},\"kernel_ms\":{kernel},\"materialize_ms\":{mat},\"serialize_ms\":{ser}}}"));
  }
  let t=Instant::now();io::stdout().write_all(&output).map_err(|e|e.to_string())?;let write_ms=elapsed(t);
  eprintln!("{{\"mode\":\"power\",\"read_ms\":{read_ms},\"parse_ms\":{parse_ms},\"samples\":[{}],\"write_ms\":{write_ms},\"products\":{prod},\"input_bytes\":{},\"output_bytes\":{}}}",samples.join(","),raw.len(),output.len());
 }else if magic==b"SBSDST01"{
  let p=read_dist(&mut r)?;let parse_ms=elapsed(parse);
  let mut output=Vec::new();let mut samples:Vec<String>=Vec::new();
  for _ in 0..repeat {
   let t=Instant::now();let inc=incoming(&p);let build=elapsed(t);
   let t=Instant::now();let b=shortest(&p,&inc,1);let u=shortest(&p,&inc,2);let kernel=elapsed(t);
   let t=Instant::now();output=encode_dist(p.n,&b,&u);let ser=elapsed(t);
   samples.push(format!("{{\"build_ms\":{build},\"kernel_ms\":{kernel},\"serialize_ms\":{ser}}}"));
  }
  let t=Instant::now();io::stdout().write_all(&output).map_err(|e|e.to_string())?;let write_ms=elapsed(t);
  eprintln!("{{\"mode\":\"distance\",\"read_ms\":{read_ms},\"parse_ms\":{parse_ms},\"samples\":[{}],\"write_ms\":{write_ms},\"input_bytes\":{},\"output_bytes\":{}}}",samples.join(","),raw.len(),output.len());
 }else{return Err("bad input magic".into())}
 Ok(())
}
fn main(){if let Err(e)=main_run(){eprintln!("error: {e}");std::process::exit(2)}}
