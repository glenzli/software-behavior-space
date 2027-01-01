import Std

namespace SBS.Prospective.Frontier

inductive Progress (S : Type u) (O : Type v) where
  | stop : O → Progress S O
  | proceed : S → Progress S O

inductive Line (S : Type u) (K : Type v) (O : Type w) where
  | shared : (S → Progress S O) → Line S K O
  | added : K → (S → O) → Line S K O

def run {S : Type u} {K : Type v} {O : Type w} [DecidableEq K]
    (enabled : Bool) (key : S → K) (suffix : S → O) : List (Line S K O) → S → O
  | [], s => suffix s
  | .shared current :: rest, s => match current s with
    | .stop answer => answer
    | .proceed next => run enabled key suffix rest next
  | .added chosen answer :: rest, s => match enabled with
    | true => if key s = chosen then answer s else run enabled key suffix rest s
    | false => run enabled key suffix rest s

def MissedOnOriginal {S : Type u} {K : Type v} {O : Type w} (key : S → K) :
    List (Line S K O) → S → Prop
  | [], _ => True
  | .shared current :: rest, s => match current s with
    | .stop _ => True
    | .proceed next => MissedOnOriginal key rest next
  | .added chosen _ :: rest, s => key s ≠ chosen ∧ MissedOnOriginal key rest s

theorem insertion_nonmatch {S : Type u} {K : Type v} {O : Type w} [DecidableEq K]
    (key : S → K) (suffix : S → O) (lines : List (Line S K O)) (s : S)
    (misses : MissedOnOriginal key lines s) : run false key suffix lines s = run true key suffix lines s := by
  induction lines generalizing s with
  | nil => rfl
  | cons head tail ih =>
    cases head with
    | shared step =>
      cases flow : step s with
      | stop answer => simp only [run, flow]
      | proceed next =>
        have later : MissedOnOriginal key tail next := by
          simpa only [MissedOnOriginal, flow] using misses
        simp only [run, flow, ih next later]
    | added expected answer =>
      have h : key s ≠ expected ∧ MissedOnOriginal key tail s := misses
      simp only [run, ite_eq_right h.1, ih s h.2]

theorem matching_guard_can_change :
    run false id (fun _ : Bool => false) [.added true (fun _ => true)] true ≠
      run true id (fun _ : Bool => false) [.added true (fun _ => true)] true := by
  decide

end SBS.Prospective.Frontier

#print axioms SBS.Prospective.Frontier.insertion_nonmatch
#print axioms SBS.Prospective.Frontier.matching_guard_can_change
