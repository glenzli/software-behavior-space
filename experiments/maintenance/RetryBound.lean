import Std

namespace SBS.Maintenance

def trueCount (select : Bool × Bool → Bool) : List (Bool × Bool) → Nat
  | [] => 0
  | entry :: rest => (if select entry then 1 else 0) + trueCount select rest

theorem covered_attempts_le_counts (internal : List (Bool × Bool))
    (cover : ∀ entry ∈ internal, entry.1 = true ∨ entry.2 = true) :
    internal.length ≤ trueCount Prod.fst internal + trueCount Prod.snd internal := by
  induction internal with
  | nil => exact Nat.le_refl 0
  | cons entry tail ih =>
    have later := ih (fun item member => cover item (List.mem_cons_of_mem _ member))
    have first := cover entry (List.Mem.head _)
    obtain ⟨a,b⟩ := entry
    cases a <;> cases b <;> simp [trueCount] at first ⊢ <;> omega

theorem retry_bound (attempts budget : Nat) (internal : List (Bool × Bool))
    (counted : internal.length = attempts - 2)
    (cover : ∀ entry ∈ internal, entry.1 = true ∨ entry.2 = true)
    (byAttempts : trueCount Prod.fst internal ≤ budget)
    (byReads : trueCount Prod.snd internal ≤ budget) :
    attempts ≤ 2 * budget + 2 := by
  have accounted := covered_attempts_le_counts internal cover
  omega

end SBS.Maintenance

#print axioms SBS.Maintenance.covered_attempts_le_counts
#print axioms SBS.Maintenance.retry_bound
