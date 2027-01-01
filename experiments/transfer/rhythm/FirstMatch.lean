namespace SBS.Transfer.FirstMatch

set_option autoImplicit false

universe u v

variable {Key : Type u} {Id : Type v}

def first (match_key : Key → Key → Bool) : List (Key × Id) → Key → Option Id
  | [], _ => none
  | (key, id) :: tail, query =>
      if match_key key query then some id else first match_key tail query

structure State (Key : Type u) (Id : Type v) where
  history : List (Key × Id)
  working : Option Id

structure View (Key : Type u) (Id : Type v) where
  working : Option Id
  lookup : Key → Option Id

structure Action (Key : Type u) (Id : Type v) where
  key : Key
  proposed : Id
  advance : Bool

def view (match_key : Key → Key → Bool) (state : State Key Id) : View Key Id :=
  ⟨state.working, first match_key state.history⟩

def selected (advance : Bool) (working : Option Id) (resolved : Id) : Option Id :=
  if advance then some resolved else working

def step (match_key : Key → Key → Bool) (state : State Key Id)
    (action : Action Key Id) : State Key Id :=
  match first match_key state.history action.key with
  | some found => ⟨state.history, selected action.advance state.working found⟩
  | none =>
      ⟨state.history ++ [(action.key, action.proposed)],
        selected action.advance state.working action.proposed⟩

def update (match_key : Key → Key → Bool) (prior : View Key Id)
    (action : Action Key Id) : View Key Id :=
  match prior.lookup action.key with
  | some found => ⟨selected action.advance prior.working found, prior.lookup⟩
  | none =>
      ⟨selected action.advance prior.working action.proposed, fun query =>
        match prior.lookup query with
        | some found => some found
        | none => if match_key action.key query then some action.proposed else none⟩

theorem first_append_singleton (match_key : Key → Key → Bool) (history : List (Key × Id))
    (key query : Key) (id : Id) :
    first match_key (history ++ [(key, id)]) query =
      match first match_key history query with
      | some found => some found
      | none => if match_key key query then some id else none := by
  induction history with
  | nil => simp [first]
  | cons head tail ih =>
      rcases head with ⟨prior_key, prior_id⟩
      by_cases found : match_key prior_key query = true <;> simp [first, found, ih]

/-- The first matches before append survive, with new matches filled only for misses. -/
theorem view_step (match_key : Key → Key → Bool) (state : State Key Id)
    (action : Action Key Id) :
    view match_key (step match_key state action) = update match_key (view match_key state) action := by
  cases hit : first match_key state.history action.key with
  | some found => simp [step, update, view, hit]
  | none =>
      simp only [step, update, view, hit, View.mk.injEq, true_and]
      funext query
      exact first_append_singleton match_key state.history action.key query action.proposed

def observations (match_key : Key → Key → Bool) (state : State Key Id) :
    List (Action Key Id) → List (Option Id)
  | [] => [state.working]
  | action :: tail => state.working :: observations match_key (step match_key state action) tail

/-- Matching views produce matching working-ID traces for every finite continuation. -/
theorem observations_eq (match_key : Key → Key → Bool) (future : List (Action Key Id))
    (left right : State Key Id) (equal : view match_key left = view match_key right) :
    observations match_key left future = observations match_key right future := by
  induction future generalizing left right with
  | nil =>
      have working_eq : left.working = right.working := congrArg View.working equal
      simp [observations, working_eq]
  | cons action future ih =>
      have working_eq : left.working = right.working := congrArg View.working equal
      have next_eq : view match_key (step match_key left action) =
          view match_key (step match_key right action) := by
        rw [view_step, view_step, equal]
      simp [observations, working_eq, ih _ _ next_eq]

theorem advance_uses_first (match_key : Key → Key → Bool) (state : State Key Id)
    (key : Key) (proposed : Id) :
    (step match_key state ⟨key, proposed, true⟩).working =
      some ((first match_key state.history key).getD proposed) := by
  cases hit : first match_key state.history key <;> simp [step, hit, selected]

theorem distinct_defaults (left right : Option Id) (different : left ≠ right)
    (fresh : ∀ id : Id, ∃ other, other ≠ id) :
    ∃ proposed, left.getD proposed ≠ right.getD proposed := by
  cases left with
  | none =>
      cases right with
      | none => exact False.elim (different rfl)
      | some id => simpa using fresh id
  | some id =>
      cases right with
      | none =>
          obtain ⟨other, unequal⟩ := fresh id
          exact ⟨other, fun equal => unequal equal.symm⟩
      | some other => exact ⟨id, fun equal => different (congrArg some equal)⟩

/-- A difference in view has an empty or one-action distinguisher when every key can be advanced
    with an ID chosen to differ from a given ID. -/
theorem view_necessary (match_key : Key → Key → Bool) (left right : State Key Id)
    (fresh : ∀ id : Id, ∃ other, other ≠ id)
    (different : view match_key left ≠ view match_key right) :
    ∃ future : List (Action Key Id), future.length ≤ 1 ∧
      observations match_key left future ≠ observations match_key right future := by
  classical
  by_cases working_eq : left.working = right.working
  · have not_pointwise : ¬ (∀ query, first match_key left.history query = first match_key right.history query) := by
      intro pointwise
      have lookup_eq := funext pointwise
      apply different
      simp [view, working_eq, lookup_eq]
    obtain ⟨query, lookup_diff⟩ := Classical.not_forall.mp not_pointwise
    obtain ⟨id, resolved_diff⟩ := distinct_defaults _ _ lookup_diff fresh
    refine ⟨[⟨query, id, true⟩], by simp, ?_⟩
    intro equal_observations
    have last_eq := congrArg List.getLast? equal_observations
    exact resolved_diff (by simpa [observations, advance_uses_first] using last_eq)
  · exact ⟨[], by simp, by simpa [observations] using working_eq⟩

def repeated : State Unit Nat := ⟨[((), 1), ((), 2)], none⟩
def single : State Unit Nat := ⟨[((), 2)], none⟩
def same_key : Unit → Unit → Bool := fun _ _ => true

/-- The last match agrees on the one possible query, but the original first-match actions disagree. -/
theorem last_match_insufficient :
    (repeated.working, first same_key repeated.history.reverse ()) =
      (single.working, first same_key single.history.reverse ()) ∧
    observations same_key repeated [⟨(), 3, true⟩] ≠
      observations same_key single [⟨(), 3, true⟩] := by decide

#print axioms view_step
#print axioms observations_eq
#print axioms view_necessary
#print axioms last_match_insufficient

end SBS.Transfer.FirstMatch
