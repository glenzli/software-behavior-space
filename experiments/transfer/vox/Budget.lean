import Init.Omega

namespace SBS.VoxWave

abbrev F := 67108864
abbrev T := 14400000
abbrev R := 384000

def satsub (finish start : Nat) : Nat :=
  if start ≤ finish then finish - start else 0

def rejects (replace : Bool) (bits frames width rate : Nat) : Prop :=
  replace = true ∧ (width * rate) % 2^bits < (frames * 1000) % 2^bits

theorem ordered_bounds
    (frames start finish rate : Nat) (hf : frames ≤ F)
    (hs : start ≤ finish) (he : finish ≤ T) (hr : rate ≤ R) :
    frames * 1000 < 2^64 ∧
    (finish - start) * rate < 2^64 ∧
    finish - start + start = finish := by
  have h₁ : frames * 1000 ≤ F * 1000 := Nat.mul_le_mul_right 1000 hf
  have h₂ : finish - start ≤ T := Nat.le_trans (Nat.sub_le ..) he
  have h₃ : (finish - start) * rate ≤ T * R := Nat.mul_le_mul h₂ hr
  constructor
  · exact Nat.lt_of_le_of_lt h₁ (by decide)
  constructor
  · exact Nat.lt_of_le_of_lt h₃ (by decide)
  · omega

theorem budget_equivalence
    (replace : Bool) (frames start finish rate : Nat)
    (hf : frames ≤ F) (hs : start ≤ finish) (he : finish ≤ T) (hr : rate ≤ R) :
    (rejects replace 128 frames (finish - start) rate ↔
      replace = true ∧ (finish - start) * rate < frames * 1000) ∧
    (rejects replace 64 frames (satsub finish start) rate ↔
      replace = true ∧ (finish - start) * rate < frames * 1000) := by
  obtain ⟨hl, hr', _⟩ := ordered_bounds frames start finish rate hf hs he hr
  have hbits : 2^64 < 2^128 := by decide
  have hl128 := Nat.lt_trans hl hbits
  have hr128 := Nat.lt_trans hr' hbits
  constructor
  · simp only [rejects, Nat.mod_eq_of_lt hl128, Nat.mod_eq_of_lt hr128]
  · simp [rejects, satsub, hs, Nat.mod_eq_of_lt hl, Nat.mod_eq_of_lt hr']

theorem accepts_exactly
    (replace : Bool) (frames width rate : Nat) :
    ¬ (replace = true ∧ width * rate < frames * 1000) ↔
    replace = false ∨ frames * 1000 ≤ width * rate := by
  cases replace <;> simp [Nat.not_lt]

def display (lhs rate : Nat) : Nat := max ((lhs + rate / 2) / rate) 1

theorem display_below
    (lhs width rate : Nat) (hr : 0 < rate)
    (h : display lhs rate < width) :
    lhs ≤ width * rate := by
  have h₁ : (lhs + rate / 2) / rate < width :=
    Nat.lt_of_le_of_lt (Nat.le_max_left ..) h
  have h₂ := (Nat.div_lt_iff_lt_mul hr).mp h₁
  omega

theorem display_above
    (lhs width rate : Nat) (hr : 0 < rate) (hw : 1 ≤ width)
    (h : width < display lhs rate) :
    width * rate < lhs := by
  have h₁ : ¬ ((lhs + rate / 2) / rate ≤ width) := by
    intro h'
    have h₂ := Nat.max_le.mpr ⟨h', hw⟩
    exact Nat.not_le_of_lt h h₂
  have h₃ : width + 1 ≤ (lhs + rate / 2) / rate := by omega
  have h₄ := (Nat.le_div_iff_mul_le hr).mp h₃
  rw [Nat.add_mul, Nat.one_mul] at h₄
  omega

theorem rounded_false_acceptance
    (lhs width rate : Nat) (hr : 0 < rate) (hw : 1 ≤ width) :
    (width * rate < lhs ∧ display lhs rate ≤ width) ↔
    (width * rate < lhs ∧ lhs < width * rate + (rate + 1) / 2) := by
  rw [display, Nat.max_le]
  constructor
  · intro ⟨hgt, hdiv, _⟩
    have h₁ : (lhs + rate / 2) / rate < width + 1 := by omega
    have h₂ := (Nat.div_lt_iff_lt_mul hr).mp h₁
    rw [Nat.add_mul, Nat.one_mul] at h₂
    exact ⟨hgt, by omega⟩
  · intro ⟨hgt, hlt⟩
    have h₂ : lhs + rate / 2 < (width + 1) * rate := by
      rw [Nat.add_mul, Nat.one_mul]
      omega
    have h₃ := (Nat.div_lt_iff_lt_mul hr).mpr h₂
    exact ⟨hgt, by omega, hw⟩

theorem adjacent_frames
    (width rate : Nat) (hw : 1 ≤ width) (hr : 8000 ≤ rate) :
    let q := (width * rate) / 1000
    q * 1000 ≤ width * rate ∧
    width * rate < (q + 1) * 1000 ∧
    display (q * 1000) rate = width ∧
    display ((q + 1) * 1000) rate = width := by
  dsimp
  let q := (width * rate) / 1000
  change q * 1000 ≤ width * rate ∧ width * rate < (q + 1) * 1000 ∧
    display (q * 1000) rate = width ∧ display ((q + 1) * 1000) rate = width
  have hd : (width * rate) % 1000 + 1000 * q = width * rate :=
    Nat.mod_add_div (width * rate) 1000
  have hm : (width * rate) % 1000 < 1000 := Nat.mod_lt _ (by decide)
  have hx : width * rate ≤ q * 1000 + rate / 2 := by omega
  have hy : (q + 1) * 1000 + rate / 2 < (width + 1) * rate := by
    simp only [Nat.add_mul, Nat.one_mul]
    omega
  have hrate : 0 < rate := by omega
  have same (ms : Nat) (hlo : q * 1000 ≤ ms) (hhi : ms ≤ (q + 1) * 1000) :
      display ms rate = width := by
    have h₁ : width ≤ (ms + rate / 2) / rate :=
      (Nat.le_div_iff_mul_le hrate).mpr (by omega)
    have h₂ : (ms + rate / 2) / rate < width + 1 :=
      (Nat.div_lt_iff_lt_mul hrate).mpr (by omega)
    have heq : (ms + rate / 2) / rate = width := by omega
    simp [display, heq, Nat.max_eq_left hw]
  exact ⟨by omega, by omega, same _ (by omega) (by omega), same _ (by omega) (by omega)⟩

end SBS.VoxWave
