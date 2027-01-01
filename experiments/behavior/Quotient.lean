import Std

namespace SBS

/- Exact partial deterministic actions. A missing successor means forbidden,
   never "unmodeled". State may include an observation or a bad-prefix bit.
   No cardinality assumption on states, payloads, or history lengths. -/
variable {S A Q B : Type}

def Path (step : S → A → Option S) : S → List A → Option S
  | s, [] => some s
  | s, a :: xs => (step s a).bind (fun t => Path step t xs)

def Projects (step : S → A → Option S) (next : Q → B → Option Q)
    (π : S → Q) (α : A → B) : Prop :=
  ∀ s a, (step s a).map π = next (π s) (α a)

def Can (step : S → A → Option S) (s : S) (n : Nat) (p : S → Prop) : Prop :=
  ∃ xs t, List.length xs = n ∧ Path step s xs = some t ∧ p t

/-- Nonempty universal postcondition. A blocked length cannot pass. -/
def Must (step : S → A → Option S) (s : S) (n : Nat) (p : S → Prop) : Prop :=
  Can step s n (fun _ => True) ∧ ¬ Can step s n (fun t => ¬ p t)

variable {step : S → A → Option S} {next : Q → B → Option Q}
    {π : S → Q} {α : A → B}

theorem path_projection (h : Projects step next π α) (s : S) (xs : List A) :
    (Path step s xs).map π = Path next (π s) (xs.map α) := by
  induction xs generalizing s with
  | nil => rfl
  | cons a xs ih =>
    simp only [List.map_cons, Path, ← h s a]
    cases step s a with
    | none => rfl
    | some t => exact ih t

theorem lift_word (onto : ∀ b, ∃ a, α a = b) (ys : List B) :
    ∃ xs, List.map α xs = ys := by
  induction ys with
  | nil => exact ⟨[], rfl⟩
  | cons b ys ih =>
    obtain ⟨a, rfl⟩ := onto b
    obtain ⟨xs, rfl⟩ := ih
    exact ⟨a :: xs, rfl⟩

theorem can_projection (h : Projects step next π α) (onto : ∀ b, ∃ a, α a = b)
    (s : S) (n : Nat) (p : Q → Prop) :
    Can step s n (fun x => p (π x)) ↔ Can next (π s) n p := by
  constructor
  · rintro ⟨xs, t, len, good, yes⟩
    exact ⟨xs.map α, π t, by simpa using len,
      by rw [← path_projection h, good]; rfl, yes⟩
  · rintro ⟨ys, q, len, good, yes⟩
    obtain ⟨xs, rfl⟩ := lift_word onto ys
    rw [← path_projection h] at good
    cases e : Path step s xs with
    | none => simp [e] at good
    | some t =>
      simp [e] at good
      exact ⟨xs, t, by simpa using len, e, by change p (π t); rwa [good]⟩

theorem must_projection (h : Projects step next π α) (onto : ∀ b, ∃ a, α a = b)
    (s : S) (n : Nat) (p : Q → Prop) :
    Must step s n (fun x => p (π x)) ↔ Must next (π s) n p :=
  and_congr (can_projection h onto s n (fun _ => True))
    (not_congr (can_projection h onto s n (fun q => ¬ p q)))

-- Two implementations can have entirely different concrete states and actions.
theorem reuse {T C : Type} {other : T → C → Option T} {ρ : T → Q} {β : C → B}
    (h : Projects step next π α) (k : Projects other next ρ β)
    (a : ∀ b, ∃ x, α x = b) (b : ∀ y, ∃ x, β x = y)
    (s : S) (t : T) (same : π s = ρ t) (n : Nat) (p : Q → Prop) :
    Must step s n (fun x => p (π x)) ↔ Must other t n (fun y => p (ρ y)) := by
  rw [must_projection h a, must_projection k b, same]

#print axioms path_projection
#print axioms can_projection
#print axioms must_projection
#print axioms reuse
end SBS
