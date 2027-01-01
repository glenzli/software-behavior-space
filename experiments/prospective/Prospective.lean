import Std

namespace SBS.Prospective

def AnswerImage {W : Type u} {A : Type v} (feasible : W → Prop) (obs : W → A) (a : A) : Prop :=
  ∃ world, feasible world ∧ obs world = a

theorem reuse_image_iff {W : Type u} {A : Type v} (feasible : W → Prop) (obs : W → A) (old : A) :
    (∀ a, AnswerImage feasible obs a ↔ a = old) ↔
      ((∃ world, feasible world) ∧ ∀ world, feasible world → obs world = old) := by
  constructor
  · intro image
    obtain ⟨w, reachable, _⟩ := (image old).mpr rfl
    exact ⟨⟨w, reachable⟩, fun world reach => (image (obs world)).mp ⟨world, reach, rfl⟩⟩
  · rintro ⟨⟨w, reachable⟩, constant⟩ a
    constructor
    · rintro ⟨world, reach, rfl⟩
      exact constant world reach
    · rintro rfl
      exact ⟨w, reachable, constant w reachable⟩

theorem fine_reuse_implies_coarse {W : Type u} {F : Type v} {C : Type w}
    (feasible : W → Prop) (fine : W → F) (coarse : W → C) (forget : F → C) (old : F)
    (factor : ∀ x, coarse x = forget (fine x))
    (sameFine : ∀ a, AnswerImage feasible fine a ↔ a = old) :
    ∀ a, AnswerImage feasible coarse a ↔ a = forget old := by
  obtain ⟨existsWorld, constant⟩ := (reuse_image_iff feasible fine old).mp sameFine
  apply (reuse_image_iff feasible coarse (forget old)).mpr
  refine ⟨existsWorld, ?_⟩
  intro x reachable
  rw [factor x, constant x reachable]

theorem coarse_reuse_does_not_imply_fine :
    (∀ a : Unit, AnswerImage (fun _ : Bool => True) (fun _ => ()) a ↔ a = ()) ∧
      ¬ (∀ a : Bool, AnswerImage (fun _ : Bool => True) id a ↔ a = true) := by
  constructor
  · exact (reuse_image_iff (fun _ : Bool => True) (fun _ => ()) ()).mpr
      ⟨⟨false, True.intro⟩, fun _ _ => rfl⟩
  · intro fine
    have wrong := (fine false).mp ⟨false, True.intro, rfl⟩
    cases wrong

inductive JointExecution {L : Type u} {R : Type v} {A : Type w}
    (left : L → A → L → Prop) (right : R → A → R → Prop) :
    L → R → List A → L → R → Prop
  | nil (l r) : JointExecution left right l r [] l r
  | next {head tail a b c d e f} :
      left a head c → right b head d → JointExecution left right c d tail e f →
        JointExecution left right a b (head :: tail) e f

theorem finite_joint_suffix
    {L : Type u} {R : Type v} {A : Type w} {O : Type z}
    {left : L → A → L → Prop} {right : R → A → R → Prop}
    (rel : L → R → Prop) (observeL : L → O) (observeR : R → O)
    (equal : ∀ a b, rel a b → observeL a = observeR b)
    (closed : ∀ a b c d act, rel a b → left a act c → right b act d → rel c d)
    {a c : L} {b d : R} {suffix : List A} (start : rel a b)
    (executed : JointExecution left right a b suffix c d) :
    rel c d ∧ observeL c = observeR d := by
  induction executed with
  | nil => exact ⟨start, equal _ _ start⟩
  | next runL runR _ ih => exact ih (closed _ _ _ _ _ start runL runR)

theorem unobserved_worlds_no_exact_answer {W : Type u} {V : Type v} {A : Type w}
    (visible : W → V) (answer : W → A)
    {one other : W} (same : visible one = visible other) (differs : answer one ≠ answer other) :
    ¬ ∃ infer : V → A, ∀ w, infer (visible w) = answer w := by
  rintro ⟨infer, correct⟩
  have first := correct one
  rw [same] at first
  exact differs (first.symm.trans (correct other))

theorem fiber_constant_iff_separates
    {W : Type u} {Test : Type v} {Seen : Type w} {A : Type z}
    (selected : Test → Prop) (observe : Test → W → Seen) (accepts : W → A) :
    (∀ left right, (∀ t, selected t → observe t left = observe t right) →
      accepts left = accepts right) ↔
    (∀ left right, accepts left ≠ accepts right →
      ∃ t, selected t ∧ observe t left ≠ observe t right) := by
  constructor
  · intro constant left right different
    apply Classical.byContradiction
    intro noDistinction
    apply different (constant left right ?_)
    intro t admitted
    apply Classical.byContradiction
    intro diffView
    exact noDistinction ⟨t, admitted, diffView⟩
  · intro separates left right same
    apply Classical.byContradiction
    intro different
    obtain ⟨t, included, diffView⟩ := separates left right different
    exact diffView (same t included)

end SBS.Prospective

#print axioms SBS.Prospective.reuse_image_iff
#print axioms SBS.Prospective.fine_reuse_implies_coarse
#print axioms SBS.Prospective.coarse_reuse_does_not_imply_fine
#print axioms SBS.Prospective.finite_joint_suffix
#print axioms SBS.Prospective.unobserved_worlds_no_exact_answer
#print axioms SBS.Prospective.fiber_constant_iff_separates
