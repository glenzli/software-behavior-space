// AST-only wrapper: both pinned translation units, rename mutant namespace only.
#include "original/edit_raw_foundation_state.cpp"
#define shadow shadow_mutant
#include "mutant/edit_raw_foundation_state.cpp"
#undef shadow
