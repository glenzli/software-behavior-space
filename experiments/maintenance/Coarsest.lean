import Std

namespace SBS.Maintenance.Coarsest

universe u v

variable {H : Type u} {A : Type v}

/-- Two histories share an action that is permitted at both. -/
def Shares (permitted : H → A → Prop) (x y : H) : Prop :=
  ∃ a, permitted x a ∧ permitted y a

/-- The least equivalence relation containing all shared-action edges. -/
inductive Connected (permitted : H → A → Prop) : H → H → Prop where
  | refl (x : H) : Connected permitted x x
  | link {x y : H} : Shares permitted x y → Connected permitted x y
  | symm {x y : H} : Connected permitted x y → Connected permitted y x
  | trans {x y z : H} :
      Connected permitted x y → Connected permitted y z → Connected permitted x z

/-- Each class of the relation admits a common action. -/
def Feasible (permitted : H → A → Prop) (E : H → H → Prop) : Prop :=
  ∀ x, ∃ a, ∀ y, E x y → permitted y a

/-- A feasible equivalence relation containing every feasible equivalence relation. -/
def CoarsestFeasible (permitted : H → A → Prop) (E : H → H → Prop) : Prop :=
  Equivalence E ∧ Feasible permitted E ∧
    ∀ F : H → H → Prop, Equivalence F → Feasible permitted F →
      ∀ ⦃x y⦄, F x y → E x y

theorem connected_equivalence (permitted : H → A → Prop) :
    Equivalence (Connected permitted) :=
  ⟨Connected.refl, Connected.symm, Connected.trans⟩

private theorem connected_le {permitted : H → A → Prop} {E : H → H → Prop}
    (equiv : Equivalence E) (accept : ∀ ⦃x y⦄, Shares permitted x y → E x y) :
    ∀ ⦃x y⦄, Connected permitted x y → E x y := by
  intro x y path
  induction path with
  | refl x => exact equiv.refl x
  | link edge => exact accept edge
  | symm _ related => exact equiv.symm related
  | trans _ _ left right => exact equiv.trans left right

theorem feasible_le_connected {permitted : H → A → Prop} {E : H → H → Prop}
    (equiv : Equivalence E) (feasible : Feasible permitted E) :
    ∀ ⦃x y⦄, E x y → Connected permitted x y := by
  intro x y related
  obtain ⟨a, common⟩ := feasible x
  exact Connected.link ⟨a, common x (equiv.refl x), common y related⟩

/-- Group the histories that allow this action together, and leave the others in singletons. -/
private def ActionClass (permitted : H → A → Prop) (a : A) (x y : H) : Prop :=
  x = y ∨ (permitted x a ∧ permitted y a)

private theorem action_class_equivalence (permitted : H → A → Prop) (a : A) :
    Equivalence (ActionClass permitted a) where
  refl _ := Or.inl rfl
  symm := by
    intro x y related
    rcases related with eq | ⟨left, right⟩
    · exact Or.inl eq.symm
    · exact Or.inr ⟨right, left⟩
  trans := by
    intro x y z left right
    rcases left with eq | ⟨px, py⟩
    · cases eq
      exact right
    · rcases right with eq | ⟨_, pz⟩
      · cases eq
        exact Or.inr ⟨px, py⟩
      · exact Or.inr ⟨px, pz⟩

private theorem action_class_feasible {permitted : H → A → Prop} (a : A)
    (inhabited : ∀ x, ∃ b, permitted x b) :
    Feasible permitted (ActionClass permitted a) := by
  intro x
  rcases Classical.em (permitted x a) with allows | disallows
  · refine ⟨a, ?_⟩
    intro y related
    rcases related with eq | ⟨_, right⟩
    · exact eq ▸ allows
    · exact right
  · obtain ⟨b, localAllowed⟩ := inhabited x
    refine ⟨b, ?_⟩
    intro y related
    rcases related with eq | ⟨left, _⟩
    · exact eq ▸ localAllowed
    · exact False.elim (disallows left)

/-- If a coarsest feasible equivalence relation exists, its classes are exactly the components. -/
theorem coarsest_is_connected {permitted : H → A → Prop} {E : H → H → Prop}
    (inhabited : ∀ x, ∃ a, permitted x a) (coarsest : CoarsestFeasible permitted E) :
    ∀ ⦃x y⦄, E x y ↔ Connected permitted x y := by
  obtain ⟨equiv, feasible, dominates⟩ := coarsest
  have accept : ∀ ⦃h k⦄, Shares permitted h k → E h k := by
    intro h k edge
    obtain ⟨a, left, right⟩ := edge
    exact dominates (ActionClass permitted a) (action_class_equivalence permitted a)
      (action_class_feasible a inhabited) (Or.inr ⟨left, right⟩)
  intro x y
  exact ⟨fun related => feasible_le_connected equiv feasible related,
    fun path => connected_le equiv accept path⟩

/-- A coarsest feasible partition exists exactly when every component admits a common action. -/
theorem coarsest_feasible_iff (permitted : H → A → Prop)
    (inhabited : ∀ x, ∃ a, permitted x a) :
    (∃ E : H → H → Prop, CoarsestFeasible permitted E) ↔
      ∀ x, ∃ a, ∀ y, Connected permitted x y → permitted y a := by
  constructor
  · rintro ⟨E, coarsest⟩ x
    obtain ⟨a, common⟩ := coarsest.2.1 x
    exact ⟨a, fun y path => common y ((coarsest_is_connected inhabited coarsest).mpr path)⟩
  · intro components
    exact ⟨Connected permitted, connected_equivalence permitted, components,
      fun _ equiv feasible => feasible_le_connected equiv feasible⟩

end SBS.Maintenance.Coarsest

#print axioms SBS.Maintenance.Coarsest.connected_equivalence
#print axioms SBS.Maintenance.Coarsest.feasible_le_connected
#print axioms SBS.Maintenance.Coarsest.coarsest_is_connected
#print axioms SBS.Maintenance.Coarsest.coarsest_feasible_iff
