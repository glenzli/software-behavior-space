import Std

namespace SBS.Prospective.GuardMove

def guard {X : Type u} {E : Type v} (bad : X → Bool) (error : E) (x : X) : Except E X :=
  match bad x with
  | false => .ok x
  | true => .error error

theorem move_pure_guard {I : Type u} {X : Type v} {Y : Type w} {E : Type z}
    (generate : I → Except E X) (bad : X → Bool) (rejection : E) (next : X → Except E Y)
    (input : I) :
    ((generate input).bind (guard bad rejection)).bind next =
      (generate input).bind (fun x => (guard bad rejection x).bind next) := by
  cases generate input <;> rfl

def early {X : Type u} {Y : Type v} {E : Type w} {Trace : Type z}
    (state : Except E X) (bad : X → Bool) (reject : E) (empty : Trace)
    (middle : X → X × Trace) (next : X → Except E Y) : Except E Y × Trace :=
  match state with
  | .error cause => (.error cause, empty)
  | .ok x =>
    match bad x with
    | true => (.error reject, empty)
    | false =>
      let processed := middle x
      (next processed.1, processed.2)

def late {X : Type u} {Y : Type v} {E : Type w} {Trace : Type z}
    (state : Except E X) (bad : X → Bool) (reject : E) (empty : Trace)
    (middle : X → X × Trace) (next : X → Except E Y) : Except E Y × Trace :=
  match state with
  | .error cause => (.error cause, empty)
  | .ok x =>
    let processed := middle x
    match bad processed.1 with
    | true => (.error reject, processed.2)
    | false => (next processed.1, processed.2)

theorem move_guard_across_middle {X : Type u} {Y : Type v} {E : Type w} {Trace : Type z}
    (state : Except E X) (bad : X → Bool) (reject : E) (empty : Trace)
    (middle : X → X × Trace) (next : X → Except E Y)
    (keepsPass : ∀ x, bad x = false → bad (middle x).1 = false)
    (keepsReject : ∀ x, bad x = true → bad (middle x).1 = true ∧ (middle x).2 = empty) :
    early state bad reject empty middle next = late state bad reject empty middle next := by
  cases state with
  | error cause => rfl
  | ok x =>
    cases verdict : bad x with
    | false => simp only [early, late, verdict, keepsPass x verdict]
    | true =>
      obtain ⟨still, trace⟩ := keepsReject x verdict
      simp only [early, late, verdict, still, trace]

theorem logging_before_reject_is_observable :
    early (.ok ()) (fun _ => true) () ([] : List Unit) (fun x => (x, [()])) (fun _ => .ok ()) ≠
      late (.ok ()) (fun _ => true) () ([] : List Unit) (fun x => (x, [()])) (fun _ => .ok ()) := by
  intro equality
  have impossible : ([] : List Unit) = [()] := congrArg Prod.snd equality
  cases impossible

end SBS.Prospective.GuardMove

#print axioms SBS.Prospective.GuardMove.move_pure_guard
#print axioms SBS.Prospective.GuardMove.move_guard_across_middle
#print axioms SBS.Prospective.GuardMove.logging_before_reject_is_observable
