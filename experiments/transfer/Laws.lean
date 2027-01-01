import Std

namespace SBS.Transfer

def Includes {α : Type u} (A B : α → Prop) : Prop :=
  ∀ ⦃x⦄, A x → B x

theorem nonempty_guarantee {α : Type u} {L R U P : α → Prop}
    (lower : Includes L R) (upper : Includes R U)
    (witness : ∃ x, L x) (safe : ∀ x, U x → P x) :
    (∃ x, R x) ∧ (∀ x, R x → P x) := by
  obtain ⟨x, hx⟩ := witness
  exact ⟨⟨x, lower hx⟩, fun y hy => safe y (upper hy)⟩

theorem refuted {α : Type u} {L R P : α → Prop}
    (lower : Includes L R) (witness : ∃ x, L x ∧ ¬ P x) :
    ∃ x, R x ∧ ¬ P x := by
  obtain ⟨x, hx, bad⟩ := witness
  exact ⟨x, lower hx, bad⟩

theorem unavoidable_violation {α : Type u} {L R U P : α → Prop}
    (lower : Includes L R) (upper : Includes R U)
    (witness : ∃ x, L x) (unsafeAll : ∀ x, U x → ¬ P x) :
    (∃ x, R x) ∧ (∀ x, R x → ¬ P x) :=
  nonempty_guarantee lower upper witness unsafeAll

theorem no_path {α : Type u} {R U : α → Prop}
    (upper : Includes R U) (empty : ¬ ∃ x, U x) :
    ¬ ∃ x, R x := by
  rintro ⟨x, hx⟩
  exact empty ⟨x, upper hx⟩

theorem robust_guarantee_iff {α : Type u} {L U P : α → Prop} (consistent : Includes L U) :
    (∀ R, Includes L R → Includes R U → (∃ x, R x) ∧ (∀ x, R x → P x)) ↔
      ((∃ x, L x) ∧ (∀ x, U x → P x)) := by
  constructor
  · intro every
    exact ⟨(every L (fun _ h => h) consistent).1, (every U consistent (fun _ h => h)).2⟩
  · intro bounds R lower upper
    exact nonempty_guarantee lower upper bounds.1 bounds.2

theorem robust_refutation_iff {α : Type u} {L U P : α → Prop} (consistent : Includes L U) :
    (∀ R, Includes L R → Includes R U → ∃ x, R x ∧ ¬ P x) ↔
      (∃ x, L x ∧ ¬ P x) := by
  constructor
  · intro every
    exact every L (fun _ h => h) consistent
  · intro witness R lower _
    exact refuted lower witness

theorem no_deterministic_predictor
    {State : Type u} {View : Type v} {Action : Type w} {Answer : Type z}
    (project : State → View) (executes : State → Action → Answer → Prop)
    {left right : State} {action : Action} {answerL answerR : Answer}
    (same : project left = project right)
    (witnessL : executes left action answerL) (witnessR : executes right action answerR)
    (difference : answerL ≠ answerR) :
    ¬ ∃ predict : View → Action → Answer,
      ∀ s a out, executes s a out → predict (project s) a = out := by
  rintro ⟨predict, correct⟩
  have hL := correct left action answerL witnessL
  have hR := correct right action answerR witnessR
  rw [same] at hL
  exact difference (hL.symm.trans hR)

theorem required_conflict {α : Type u} {P Q : α → Prop}
    (incompatible : ∀ x, P x → Q x → False) :
    ¬ ∃ x, P x ∧ Q x := by
  rintro ⟨x, hp, hq⟩
  exact incompatible x hp hq

theorem monotone_below (q : Nat → Nat) (mono : ∀ a b, a ≤ b → q a ≤ q b)
    {x b : Nat} (strict : q x < q b) : x ≤ b := by
  apply Nat.le_of_not_gt
  intro reversed
  exact Nat.not_lt_of_ge (mono b x (Nat.le_of_lt reversed)) strict

theorem monotone_above (q : Nat → Nat) (mono : ∀ a b, a ≤ b → q a ≤ q b)
    {x b : Nat} (strict : q b < q x) : ¬ x ≤ b := by
  intro accepted
  exact Nat.not_lt_of_ge (mono x b accepted) strict

theorem coarse_threshold_collision (q : Nat → Nat) {x y b : Nat}
    (allowed : x ≤ b) (denied : b < y) (collision : q x = q y) :
    ¬ ∃ predict : Nat → Bool, ∀ n, predict (q n) = true ↔ n ≤ b := by
  rintro ⟨predict, correct⟩
  have original := (correct x).2 allowed
  rw [collision] at original
  exact Nat.not_le_of_gt denied ((correct y).1 original)

inductive Executes {State : Type u} {Action : Type v} (step : State → Action → State → Prop) :
    State → List Action → State → Prop
  | nil (state) : Executes step state [] state
  | cons {a b c action rest} :
      step a action b → Executes step b rest c → Executes step a (action :: rest) c

theorem frame_finite {State : Type u} {Action : Type v} {View : Type w}
    {step : State → Action → State → Prop} (project : State → View)
    (keeps : ∀ a action b, step a action b → project a = project b)
    {a b : State} {actions : List Action} (executes : Executes step a actions b) :
    project a = project b := by
  induction executes with
  | nil => rfl
  | cons current _ later => exact (keeps _ _ _ current).trans later

end SBS.Transfer

#print axioms SBS.Transfer.nonempty_guarantee
#print axioms SBS.Transfer.refuted
#print axioms SBS.Transfer.unavoidable_violation
#print axioms SBS.Transfer.no_path
#print axioms SBS.Transfer.robust_guarantee_iff
#print axioms SBS.Transfer.robust_refutation_iff
#print axioms SBS.Transfer.no_deterministic_predictor
#print axioms SBS.Transfer.required_conflict
#print axioms SBS.Transfer.monotone_below
#print axioms SBS.Transfer.monotone_above
#print axioms SBS.Transfer.coarse_threshold_collision
#print axioms SBS.Transfer.frame_finite
