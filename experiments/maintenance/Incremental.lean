import Std

namespace SBS.Maintenance

inductive Decision (Key : Type u) (Value : Type v) (Output : Type w) where
  | finish : Output → Decision Key Value Output
  | read : Key → (Value → Decision Key Value Output) → Decision Key Value Output

def run {Key : Type u} {Value : Type v} {Output : Type w}
    (source : Key → Value) : Decision Key Value Output → Output × List (Key × Value)
  | .finish answer => (answer, [])
  | .read key next =>
      let value := source key
      let tail := run source (next value)
      (tail.1, (key, value) :: tail.2)

def AgreeOn {Key : Type u} {Value : Type v}
    (trace : List (Key × Value)) (source : Key → Value) : Prop :=
  ∀ key value, (key, value) ∈ trace → source key = value

theorem read_agreement_reuses {Key : Type u} {Value : Type v} {Output : Type w}
    (tree : Decision Key Value Output) (old fresh : Key → Value)
    (agree : AgreeOn (run old tree).2 fresh) : run fresh tree = run old tree := by
  induction tree with
  | finish output => rfl
  | read key next ih =>
    have same : fresh key = old key := agree key (old key) (List.Mem.head _)
    have rest : AgreeOn (run old (next (old key))).2 fresh := by
      intro k value member
      exact agree k value (List.mem_cons_of_mem _ member)
    unfold run
    rw [same]
    dsimp only
    rw [ih (old key) rest]

theorem trace_bindings {Key : Type u} {Value : Type v} {Output : Type w}
    (tree : Decision Key Value Output) (source : Key → Value) :
    AgreeOn (run source tree).2 source := by
  induction tree with
  | finish output =>
    intro k value member
    cases member
  | read key next ih =>
    intro k value member
    change (k, value) ∈ (key, source key) :: (run source (next (source key))).2 at member
    cases member with
    | head => rfl
    | tail _ tail => exact ih (source key) k value tail

theorem equal_trace_implies_agreement {Key : Type u} {Value : Type v} {Output : Type w}
    (tree : Decision Key Value Output) (old fresh : Key → Value)
    (same : (run old tree).2 = (run fresh tree).2) : AgreeOn (run old tree).2 fresh := by
  rw [same]
  exact trace_bindings tree fresh

theorem equal_output_can_lose_trace :
    ∃ (tree : Decision Unit Bool Bool) (old fresh : Unit → Bool),
      (run old tree).1 = (run fresh tree).1 ∧ (run old tree).2 ≠ (run fresh tree).2 := by
  refine ⟨.read () (fun _ => .finish true), (fun _ => false), (fun _ => true), rfl, ?_⟩
  decide

def refresh {Cell : Type x} {Key : Type u} {Value : Type v} {Output : Type w}
    (queries : Cell → Decision Key Value Output) (prior : Cell → Option (Key → Value))
    (reuse : Cell → Bool) (fresh : Cell → Key → Value) (cell : Cell) :
    Output × List (Key × Value) :=
  match prior cell with
  | none => run (fresh cell) (queries cell)
  | some old => match reuse cell with
    | false => run (fresh cell) (queries cell)
    | true => run old (queries cell)

theorem refresh_eq_cold_on_new_domain
    {Cell : Type x} {Key : Type u} {Value : Type v} {Output : Type w}
    (queries : Cell → Decision Key Value Output) (prior : Cell → Option (Key → Value))
    (reuse : Cell → Bool) (fresh : Cell → Key → Value) (newDomain : Cell → Prop)
    (checked : ∀ cell source, newDomain cell → prior cell = some source →
      reuse cell = true → AgreeOn (run source (queries cell)).2 (fresh cell)) :
    ∀ cell, newDomain cell → refresh queries prior reuse fresh cell = run (fresh cell) (queries cell) := by
  intro cell admitted
  cases remembered : prior cell with
  | none => unfold refresh; rw [remembered]
  | some old =>
    cases allowed : reuse cell with
    | false => unfold refresh; rw [remembered, allowed]
    | true =>
      have same := read_agreement_reuses (queries cell) old (fresh cell)
        (checked cell old admitted remembered allowed)
      unfold refresh
      rw [remembered, allowed]
      exact same.symm

end SBS.Maintenance

#print axioms SBS.Maintenance.read_agreement_reuses
#print axioms SBS.Maintenance.trace_bindings
#print axioms SBS.Maintenance.equal_trace_implies_agreement
#print axioms SBS.Maintenance.equal_output_can_lose_trace
#print axioms SBS.Maintenance.refresh_eq_cold_on_new_domain
