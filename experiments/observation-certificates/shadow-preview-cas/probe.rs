// Exact selected method and atomic gate compiled with actual std primitives;
// native app handles/registry/lookup are outside this controlled probe.
#[allow(dead_code)]
mod original { include!("original-module.rs"); }
#[allow(dead_code)]
mod mutant { include!("mutant-module.rs"); }
use std::sync::Arc;
use std::thread;
use original::{PreviewRenderRegistry as Registry,PreviewTerminalClaim as Claim,PreviewRenderRegistryError as E};
#[derive(Clone,Copy,Debug,Eq,PartialEq)]
enum Outcome{Completed,Cancelled,Already}
fn classify(a:Result<Claim,E>)->Outcome{match a{
    Ok(Claim::Completed)=>Outcome::Completed,
    Ok(Claim::Cancelled)=>Outcome::Cancelled,
    Err(E::TerminalAlreadyClaimed)=>Outcome::Already,
    x=>panic!("unexpected outcome: {:?}",x)
}}
fn main(){
    let mut sequences=0;let mut calls=0;
    for initial in [0u8,1,2]{
        for length in 0..=5{
            for bits in 0..(1usize<<length){
                let original=Registry::new(initial);
                let mut model=initial;let mut successes=0;
                for i in 0..length{
                    if bits&(1<<i)==0{
                        let won=model==0;
                        assert_eq!(original.cancel_gate(),won);
                        if won{model=1;}
                    }else{
                        let expect=match model{0=>Outcome::Completed,1=>Outcome::Cancelled,2=>Outcome::Already,_=>unreachable!()};
                        let got=classify(original.claim_terminal(1));
                        assert_eq!(got,expect);
                        if got!=Outcome::Already{model=2;successes+=1;}
                    }
                    assert_eq!(original.state_value(),model);
                    calls+=1;
                }
                assert!(successes<=usize::from(initial!=2));
                sequences+=1;
            }
        }
    }
    // Explicit cancel-before-claim ordering and repeated rejection.
    let c=Registry::new(0);assert!(c.cancel_gate());
    assert_eq!(classify(c.claim_terminal(1)),Outcome::Cancelled);
    assert!(!c.cancel_gate());assert_eq!(classify(c.claim_terminal(1)),Outcome::Already);
    // Controlled lookup refusal is wrapper-only evidence, not the real registry.
    assert_eq!(c.claim_terminal(0),Err(E::UnknownToken));
    // Native race observations are corroborating examples, not universal proof.
    let rounds=4;let mut successes=0;let mut cancellation_wins=0;
    for _ in 0..rounds{
        let reg=Arc::new(Registry::new(0));
        let cancel={let t=reg.clone();thread::spawn(move||t.cancel_gate())};
        let claimants=(0..8).map(|_|{let t=reg.clone();thread::spawn(move||classify(t.claim_terminal(1)))}).collect::<Vec<_>>();
        let won=cancel.join().unwrap();
        let result=claimants.into_iter().map(|t|t.join().unwrap()).filter(|x|*x!=Outcome::Already).collect::<Vec<_>>();
        assert_eq!(result,vec![if won{Outcome::Cancelled}else{Outcome::Completed}]);
        successes+=result.len();cancellation_wins+=usize::from(won);
        assert_eq!(reg.state_value(),2);
    }
    let bad=mutant::PreviewRenderRegistry::new(0);
    let first=bad.claim_terminal(1);let second=bad.claim_terminal(1);
    assert_eq!(first,Ok(mutant::PreviewTerminalClaim::Completed));
    assert_eq!(second,Ok(mutant::PreviewTerminalClaim::Completed));
    assert_eq!(bad.state_value(),0);
    println!("{{\"sequences\":{sequences},\"calls\":{calls},\"raceRounds\":{rounds},\"raceClaimantCalls\":{},\"raceCancelCalls\":{rounds},\"raceSuccessfulClaims\":{successes},\"raceCancellationWinsObserved\":{cancellation_wins},\"cancelBeforeClaim\":true,\"mutantDuplicateCompleted\":true,\"controlledUnknownToken\":true}}",8*rounds);
}
