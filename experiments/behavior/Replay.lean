import Std

namespace SBS

structure State where
  gen : Nat
  active : Option (Nat × Nat)
  deriving DecidableEq

inductive Act
  | issue (token : Nat)
  | finish (token generation : Nat)
  | cancel
  | reset

-- BEGIN GENERATED
def extracted (m : Nat) (s : State) (a : Act) : State × Bool :=
  match a, s.active with
  | .issue t, none =>
    (if (t == 0) then (⟨s.gen, none⟩, false) else (⟨s.gen, some (t, s.gen)⟩, true))
  | .issue t, some (u, v) =>
    (if (t == 0) then (⟨s.gen, some (u, v)⟩, false) else (⟨s.gen, some (u, v)⟩, false))
  | .finish _ _, none =>
    (⟨s.gen, none⟩, false)
  | .finish t g, some (u, v) =>
    (if (u != t) then (⟨s.gen, some (u, v)⟩, false) else (if (v != g) then (⟨s.gen, some (u, v)⟩, false) else (if (g == s.gen) then (⟨s.gen, none⟩, true) else (⟨s.gen, none⟩, false))))
  | .cancel, none =>
    (⟨s.gen, none⟩, false)
  | .cancel, some (u, v) =>
    (if (s.gen == m) then (⟨s.gen, some (u, v)⟩, false) else (⟨(s.gen + 1), none⟩, true))
  | .reset, none =>
    (if (s.gen == m) then (⟨s.gen, none⟩, false) else (⟨(s.gen + 1), none⟩, false))
  | .reset, some (u, v) =>
    (if (s.gen == m) then (⟨s.gen, some (u, v)⟩, false) else (⟨(s.gen + 1), none⟩, true))
-- END GENERATED

/-- Independent contract. For cancel and reset the flag means a token was returned. -/
def spec (m : Nat) (s : State) : Act → State × Bool
  | .issue t =>
      if t ≠ 0 ∧ s.active = none then (⟨s.gen, some (t, s.gen)⟩, true) else (s, false)
  | .finish t g =>
      if s.active = some (t, g) then (⟨s.gen, none⟩, decide (g = s.gen)) else (s, false)
  | .cancel => if s.gen = m ∨ s.active = none then (s, false) else (⟨s.gen+1, none⟩, true)
  | .reset => if s.gen = m then (s, false) else (⟨s.gen+1, none⟩, s.active.isSome)

theorem one_step (m : Nat) (s : State) (a : Act) :
    extracted m s a = spec m s a := by
  obtain ⟨n, _ | ⟨u, v⟩⟩ := s <;> cases a <;> simp [extracted, spec]
  all_goals (repeat' split) <;> simp_all

def Valid (m : Nat) (s : State) : Prop :=
  s.gen ≤ m ∧ ∀ t g, s.active = some (t,g) → t ≠ 0 ∧ g = s.gen

theorem invariant (m : Nat) (s : State) (a : Act) (h : Valid m s) :
    Valid m (extracted m s a).1 ∧ s.gen ≤ (extracted m s a).1.gen := by
  rw [one_step]
  obtain ⟨bound,live⟩ := h
  cases a <;> simp only [spec] <;> split <;> simp_all [Valid] <;> omega

-- The environment need only forbid issuing the watched pair again when idle.
def Allowed (w : Nat × Nat) (s : State) : Act → Prop
  | .issue t => s.active = none → (t,s.gen) ≠ w
  | _ => True

def Legal (m : Nat) (w : Nat × Nat) (s : State) : List Act → Prop
  | [] => True
  | a :: rest => Allowed w s a ∧ Legal m w (extracted m s a).1 rest

def run (m : Nat) (s : State) (xs : List Act) :=
  xs.foldl (fun z a => (extracted m z a).1) s

theorem absent (m : Nat) (w : Nat × Nat) (s : State) (a : Act)
    (h : s.active ≠ some w) (ok : Allowed w s a) :
    (extracted m s a).1.active ≠ some w := by
  rw [one_step]
  cases a <;> simp only [spec] <;> split <;> simp_all [Allowed]

theorem excludes (m : Nat) (w : Nat × Nat) (s : State) (xs : List Act)
    (h : s.active ≠ some w) (ok : Legal m w s xs) :
    (run m s xs).active ≠ some w := by
  induction xs generalizing s with
  | nil => exact h
  | cons a xs ih => exact ih _ (absent m w s a h ok.1) ok.2

/-- Any finite legal continuation after a successful completion rejects its replay
    and leaves even a different active request intact. -/
theorem no_replay (m t g : Nat) (s : State) (xs : List Act)
    (accepted : (extracted m s (.finish t g)).2 = true)
    (legal : Legal m (t,g) (extracted m s (.finish t g)).1 xs) :
    let z := run m (extracted m s (.finish t g)).1 xs
    extracted m z (.finish t g) = (z, false) := by
  have h : (extracted m s (.finish t g)).1.active = none := by
    rw [one_step] at accepted ⊢
    simp only [spec] at accepted ⊢
    split <;> simp_all
  have off := excludes m (t,g) _ xs (by rw [h]; simp) legal
  dsimp only
  rw [one_step]
  simp only [spec, ite_eq_right off]

/-- Once the generation has risen, even the same token can be issued again. -/
theorem later (m t g : Nat) (s : State) (xs : List Act)
    (h : Valid m s) (after : g < s.gen) : Legal m (t,g) s xs := by
  induction xs generalizing s with
  | nil => trivial
  | cons a xs ih =>
    obtain ⟨v,mono⟩ := invariant m s a h
    exact ⟨by cases a <;> simp [Allowed, Nat.ne_of_gt after], ih _ v (by omega)⟩

/-- One allocator may skip tokens. Each newly supplied token must exceed
    the watched one. No assumption is made on callback order. -/
theorem fresh (m t g : Nat) (s : State) (xs : List Act)
    (newer : ∀ u, Act.issue u ∈ xs → t < u) : Legal m (t,g) s xs := by
  induction xs generalizing s with
  | nil => trivial
  | cons a xs ih =>
    refine ⟨?_, ih _ (fun u h => newer u (by simp [h]))⟩
    cases a with
    | issue u => simp [Allowed, Nat.ne_of_gt (newer u (by simp))]
    | _ => trivial

-- Until the first reset or occupied cancellation, never issue token t.
-- After that barrier no restriction is imposed on the suffix.
def Barrier (m t : Nat) (s : State) : List Act → Prop
  | [] => True
  | .reset :: _ => True
  | .cancel :: _ => s.active ≠ none
  | .issue u :: xs => u ≠ t ∧ Barrier m t (extracted m s (.issue u)).1 xs
  | .finish u v :: xs => Barrier m t (extracted m s (.finish u v)).1 xs

theorem barrier_sound (m t g : Nat) (s : State) (xs : List Act)
    (h : Valid m s) (eq : s.gen = g) (room : g < m)
    (policy : Barrier m t s xs) : Legal m (t,g) s xs := by
  induction xs generalizing s with
  | nil => trivial
  | cons a xs ih =>
    have v := (invariant m s a h).1
    cases a with
    | issue u =>
      obtain ⟨ne, rest⟩ := policy
      refine ⟨by simp [Allowed, ne], ih _ v ?_ rest⟩
      rw [one_step]
      simp only [spec]
      split <;> exact eq
    | finish u k =>
      refine ⟨trivial, ih _ v ?_ policy⟩
      rw [one_step]
      simp only [spec]
      split <;> exact eq
    | reset =>
      refine ⟨trivial, later m t g _ xs v ?_⟩
      rw [one_step]
      simp [spec, eq, Nat.ne_of_lt room]
    | cancel =>
      have busy : s.active ≠ none := policy
      refine ⟨trivial, later m t g _ xs v ?_⟩
      rw [one_step]
      simp [spec, busy, eq, Nat.ne_of_lt room]

example : (extracted 9 (run 9 ⟨1, none⟩ [.issue 1, .finish 1 1, .issue 1]) (.finish 1 1)).2 = true := by
  decide
example : (extracted 1 (run 1 ⟨1, none⟩ [.issue 1, .reset]) (.finish 1 1)).2 = true := by
  decide

theorem valid_run (m : Nat) (s : State) (xs : List Act) (h : Valid m s) :
    Valid m (run m s xs) := by
  induction xs generalizing s with
  | nil => exact h
  | cons a xs ih => exact ih _ (invariant m s a h).1

/-- Exact precondition on a valid run, including runs in which reuse occurs. -/
theorem accepted_iff (m t g : Nat) (s : State) (xs : List Act) (h : Valid m s) :
    (extracted m (run m s xs) (.finish t g)).2 = true ↔
      (run m s xs).active = some (t,g) := by
  have v := (valid_run m s xs h).2
  rw [one_step]
  simp only [spec]
  split
  · rename_i live
    simp [live, (v t g live).2]
  · rename_i off
    simp [off]

-- BEGIN ALLOCATOR
def allocate (limit previous : Nat) : Nat × Option Nat :=
  if (previous + 1) ≤ limit then ((previous + 1), some (previous + 1)) else (previous, none)
-- END ALLOCATOR

/-- Contract for the linearized Rust counter, with explicit exhaustion. -/
theorem allocation (limit previous : Nat) :
    allocate limit previous =
      if previous < limit then (previous+1, some (previous+1)) else (previous, none) := by
  simp only [allocate]
  split <;> split <;> first | rfl | omega

inductive Command
  | request
  | skip
  | callback (t g : Nat)
  | cancel
  | reset

-- The service is neither replaced nor rewound inside the trace. A skip
-- consumes an allocation elsewhere. No ordering is imposed on callbacks.
def supply (limit n : Nat) : List Command → List Act
  | [] => []
  | .request :: xs =>
    let (next, issued) := allocate limit n
    issued.toList.map Act.issue ++ supply limit next xs
  | .skip :: xs => supply limit (allocate limit n).1 xs
  | .callback t g :: xs => .finish t g :: supply limit n xs
  | .cancel :: xs => .cancel :: supply limit n xs
  | .reset :: xs => .reset :: supply limit n xs

theorem supply_bound (limit n : Nat) (xs : List Command) :
    ∀ t, Act.issue t ∈ supply limit n xs → n < t := by
  induction xs generalizing n with
  | nil => simp [supply]
  | cons a xs ih =>
    intro t ht
    cases a with
    | request =>
      by_cases hn : n < limit
      · simp [supply, allocation, hn] at ht
        rcases ht with rfl | rest
        · omega
        · have := ih (n+1) t rest
          omega
      · simp [supply, allocation, hn] at ht
        exact ih n t ht
    | skip =>
      by_cases hn : n < limit
      · simp [supply, allocation, hn] at ht
        have := ih (n+1) t ht
        omega
      · simp [supply, allocation, hn] at ht
        exact ih n t ht
    | _ => simp [supply] at ht; exact ih n t ht

/-- Any finite continuation consuming the same counter satisfies the
    freshness premise, even if generations are exhausted. -/
theorem session_no_replay (limit m previous counter t g : Nat)
    (s : State) (xs : List Command)
    (origin : allocate limit previous = (counter, some t))
    (accepted : (extracted m s (.finish t g)).2 = true) :
    let z := run m (extracted m s (.finish t g)).1 (supply limit counter xs)
    extracted m z (.finish t g) = (z, false) := by
  have same : counter = t := by
    rw [allocation] at origin
    split at origin
    · simp at origin
      exact origin.1.symm.trans origin.2
    · simp at origin
  apply no_replay _ _ _ _ _ accepted
  apply fresh
  rw [← same]
  exact supply_bound limit counter xs

#print axioms accepted_iff
#print axioms allocation
#print axioms supply_bound
#print axioms session_no_replay
#print axioms one_step
#print axioms invariant
#print axioms no_replay
#print axioms later
#print axioms fresh
#print axioms barrier_sound
end SBS
