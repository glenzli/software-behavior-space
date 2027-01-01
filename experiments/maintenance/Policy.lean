import Std

namespace SBS.Maintenance

def PolicyWorks {History : Type u} {View : Type v} {Action : Type w}
    (actual : History → Prop) (observe : History → View) (allowed : History → Action → Prop) : Prop :=
  ∃ act : View → Action, ∀ h, actual h → allowed h (act (observe h))

theorem policy_fiber_iff {History : Type u} {View : Type v} {Action : Type w}
    (actual : History → Prop) (observe : History → View) (allowed : History → Action → Prop)
    (default : Action) :
    PolicyWorks actual observe allowed ↔
      ∀ v, (∃ h, actual h ∧ observe h = v) → ∃ a, ∀ h, actual h → observe h = v → allowed h a := by
  constructor
  · rintro ⟨act, works⟩ v _
    refine ⟨act v, ?_⟩
    intro h reached same
    rw [← same]
    exact works h reached
  · intro fibers
    classical
    let act := fun v => if reach : ∃ h, actual h ∧ observe h = v
      then Classical.choose (fibers v reach) else default
    refine ⟨act, ?_⟩
    intro h reached
    have evidence : ∃ k, actual k ∧ observe k = observe h := ⟨h, reached, rfl⟩
    simp only [act, dite_eq_left evidence]
    exact Classical.choose_spec (fibers (observe h) evidence) h reached rfl

theorem refined_policy {History : Type u} {View : Type v} {Detail : Type x} {Action : Type w}
    (actual : History → Prop) (coarse : History → View) (fine : History → Detail)
    (allowed : History → Action → Prop) (forget : Detail → View)
    (factor : ∀ h, coarse h = forget (fine h)) (works : PolicyWorks actual coarse allowed) :
    PolicyWorks actual fine allowed := by
  obtain ⟨act, correct⟩ := works
  refine ⟨fun detail => act (forget detail), ?_⟩
  intro h actualH
  change allowed h (act (forget (fine h)))
  rw [← factor h]
  exact correct h actualH

theorem incompatible_histories {History : Type u} {View : Type v} {Action : Type w}
    {actual : History → Prop} {observe : History → View} {allowed : History → Action → Prop}
    {left right : History} (reachedL : actual left) (reachedR : actual right)
    (same : observe left = observe right) (disjoint : ∀ a, ¬ (allowed left a ∧ allowed right a)) :
    ¬ PolicyWorks actual observe allowed := by
  rintro ⟨act, correct⟩
  have okL := correct left reachedL
  have okR := correct right reachedR
  rw [same] at okL
  exact disjoint (act (observe right)) ⟨okL, okR⟩

end SBS.Maintenance

#print axioms SBS.Maintenance.policy_fiber_iff
#print axioms SBS.Maintenance.refined_policy
#print axioms SBS.Maintenance.incompatible_histories
