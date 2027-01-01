use std::sync::{Arc,Mutex};
use std::thread;
mod original {
    use std::sync::Mutex;
    include!("original-function.rs");
    pub fn call<T>(slot:&Mutex<Option<(u32,T)>>,ticket:u32)->Result<T,String>{
        take_session(slot,ticket)
    }
}
mod mutant {
    use std::sync::Mutex;
    include!("mutant-function.rs");
    pub fn call<T>(slot:&Mutex<Option<(u32,T)>>,ticket:u32)->Result<T,String>{
        take_session(slot,ticket)
    }
}
fn main(){
    let keys=[0u32,1,u32::MAX];
    let mut single_cases=0;
    let mut sequences=0;
    let mut calls=0;
    for initial in [None,Some(0),Some(1),Some(u32::MAX)]{
        for query in keys{
            let slot=Mutex::new(initial.map(|k|(k,String::from("owned payload"))));
            let r=original::call(&slot,query);
            assert_eq!(r.as_deref().ok(),if initial==Some(query){Some("owned payload")}else{None});
            assert_eq!(slot.lock().unwrap().as_ref().map(|p|p.0),if initial==Some(query){None}else{initial});
            single_cases+=1;
        }
        for length in 0..=4 {
            for mut digits in 0..3usize.pow(length){
                let slot=Mutex::new(initial.map(|k|(k,String::from("owned payload"))));
                let mut model=initial;
                let mut successes=0;
                for _ in 0..length {
                    let ticket=keys[digits%3];digits/=3;
                    let expected=model==Some(ticket);
                    let got=original::call(&slot,ticket);
                    assert_eq!(got.as_deref().ok(),expected.then_some("owned payload"));
                    if expected{model=None;successes+=1;}
                    assert_eq!(slot.lock().unwrap().as_ref().map(|p|p.0),model);
                    calls+=1;
                }
                assert!(successes<=1);
                sequences+=1;
            }
        }
    }
    let concurrent=Arc::new(Mutex::new(Some((u32::MAX,String::from("one payload")))));
    let handles=(0..16).map(|i|{let s=concurrent.clone();thread::spawn(move||original::call(&s,if i%2==0{u32::MAX}else{0}))}).collect::<Vec<_>>();
    let successes=handles.into_iter().enumerate().filter_map(|(i,h)|{
        let r=h.join().unwrap();
        if i%2!=0{assert!(r.is_err());}
        r.ok()
    }).collect::<Vec<_>>();
    assert_eq!(successes,vec![String::from("one payload")]);
    assert!(concurrent.lock().unwrap().is_none());
    // Poisoned lock is an explicit rejected result, not a silent success.
    let poison=Mutex::new(Some((1u32,String::from("poison-held"))));
    let saved=std::panic::take_hook();
    std::panic::set_hook(Box::new(|_|{}));
    let p=std::panic::catch_unwind(||{let _guard=poison.lock().unwrap();panic!("controlled poison")});
    std::panic::set_hook(saved);
    assert!(p.is_err());
    assert!(original::call(&poison,1).is_err());
    assert_eq!(poison.lock().unwrap_err().into_inner().as_ref().map(|p|p.0),Some(1));
    // Deliberately mutated guard rejects match and consumes a different ticket.
    let bad=Mutex::new(Some((1u32,String::from("wrong-key payload"))));
    assert!(mutant::call(&bad,1).is_err());
    assert_eq!(mutant::call(&bad,0).unwrap(),"wrong-key payload");
    // Separate epochs, same numeric ticket: two successes are possible.
    let reinit=Mutex::new(Some((1u32,String::from("epoch A"))));
    assert_eq!(original::call(&reinit,1).unwrap(),"epoch A");
    *reinit.lock().unwrap()=Some((1u32,String::from("epoch B")));
    assert_eq!(original::call(&reinit,1).unwrap(),"epoch B");
    println!("{{\"singleCases\":{single_cases},\"sequences\":{sequences},\"calls\":{calls},\"concurrentCalls\":16,\"concurrentSuccesses\":1,\"poisonRejected\":true,\"mutantMatchRejected\":true,\"mutantWrongKeyConsumed\":true,\"separateEpochSuccesses\":2}}");
}
